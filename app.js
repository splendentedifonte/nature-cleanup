import {
  registerUser,
  verifyAndLoadData,
  analyzePhotos,
  estimateBags,
  saveCleanup,
  updateCleanup,
  deleteCleanup,
  analyzeReport,
  saveReport,
  resolveReport,
  changePin,
  estimateFootprint,
  updateFootprintWithNote,
  reverseGeocode,
  searchPlaces,
  extractComuneForCommunity,
  normalizeCleanupRecord,
  normalizeReportRecord
} from './api.js?v=11';
import {
  processPhotoFile,
  getBrowserLocation,
  toDatetimeLocalValue,
  MAX_PHOTOS
} from './media.js?v=8';
import {
  IMPACT_CONFIG,
  calculateImpact,
  calculateAiFootprint,
  calculateNetImpact,
  calculateEquivalences,
  calculateBaseFootprint,
  formatInt,
  formatKg,
  formatCo2,
  formatTonnesOrKgCo2,
  formatCo2Smart,
  formatCo2Grams,
  formatLiters,
  formatWaterSmart,
  formatWaterMl,
  formatLitersFull,
  formatDateTime
} from './impact.js?v=11';

const STORAGE_AUTH_KEY = 'natura_pulita_auth_v1';
const STORAGE_CACHE_KEY = 'natura_pulita_cleanups_cache_v1';
const STORAGE_REPORTS_CACHE_KEY = 'natura_pulita_reports_cache_v1';
const STORAGE_FOOTPRINT_CACHE_KEY = 'natura_pulita_footprint_cache_v1';
const STORAGE_SOUNDS_KEY = 'natura_pulita_sounds_v1';
const STORAGE_WATER_GOAL_KEY = 'natura_pulita_water_goal_v1';

// Uniform linear SVG icons for dynamic UI
const SVG_SPARKLE = '<svg class="ui-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m12 3-1.9 5.8a2 2 0 0 1-1.3 1.3L3 12l5.8 1.9a2 2 0 0 1 1.3 1.3L12 21l1.9-5.8a2 2 0 0 1 1.3-1.3L21 12l-5.8-1.9a2 2 0 0 1-1.3-1.3Z"/></svg>';
const SVG_CHEVRON = '<svg class="ui-icon ui-icon--xs" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="6 9 12 15 18 9"/></svg>';
const SVG_CAMERA = '<svg class="ui-icon ui-icon--sm" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3l-2.5-3z"/><circle cx="12" cy="13" r="3"/></svg>';
const SVG_IMAGE = '<svg class="ui-icon ui-icon--sm" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect width="18" height="18" x="3" y="3" rx="2"/><circle cx="9" cy="9" r="2"/><path d="m21 15-3.1-3.1a2 2 0 0 0-2.8 0L6 21"/></svg>';
const SVG_COMPASS = '<svg class="ui-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="3 11 22 2 13 21 11 13 3 11"/></svg>';

const MAX_BAGS = 10;
const BAG_VOLUME_PRESETS = ['10', '30', '60', '110'];
const BAG_CONTENT_TYPES = ['Misto', 'Plastica', 'Indifferenziato', 'Vetro', 'Metallo'];
const PERSONAL_LIST_LIMIT = 5;
const COMMUNITY_LIST_LIMIT = 10;

const PREDEFINED_REPORT_EQUIPMENT = [
  'Guanti monouso',
  'Guanti da lavoro spessi',
  'Guanti antitaglio',
  'Sacchi pesanti',
  'Pinza raccoglitrice',
  'Scarpe chiuse / da trekking',
  'Stivali impermeabili',
  'Carriola / carrello',
  'Scopa e paletta',
  'Auto / furgone'
];

let nextBagId = 1;
function createEmptyBag() {
  return {
    id: nextBagId++,
    peso: '',
    pesoUnknown: false,
    volume: '',
    volumeUnknown: true,
    contenutoTipo: 'Misto',
    descrizione: '',
    photo: null // { dataUrl, base64, mimeType, width, height, sizeKB, exif }
  };
}

const initialBag = createEmptyBag();

const state = {
  auth: null, // { nome, password }
  authMode: 'login', // 'login' | 'signup'
  cleanups: [],
  reports: [],
  footprintProfile: null,
  footprintDialogTab: 'note', // 'note' | 'full'
  footprintPendingAiCalls: 0,
  isSavingFootprint: false,
  activeView: 'new', // 'personal' | 'new' | 'community'
  newEntryMode: 'cleanup', // 'cleanup' | 'report'
  cleanupInputMode: 'photo', // 'photo' | 'bags'
  editingCleanupId: null,
  pendingDeleteCleanupId: null,
  lastResolvedReport: null,
  personalTimeFilter: 'all', // 'today' | 'week' | 'month' | 'year' | 'all'
  communityTimeFilter: 'all',
  communityReportsTimeFilter: 'all',
  personalHistoryExpanded: false,
  personalReportsExpanded: false,
  communityTab: 'cleanups', // 'cleanups' | 'reports'
  reportStatusFilter: 'all', // 'all' (mostra aperte rosse + risolte verdi) | 'open'
  photos: [], // Array<{ id, dataUrl, base64, mimeType, width, height, sizeKB, exif }>
  aiCalls: 0,
  hasExifDateApplied: false,
  location: {
    lat: null,
    lng: null,
    source: null // 'exif' | 'gps' | 'search' | 'manual'
  },
  // Modalità Sacchi (accordion multi-sacco + foto opzionale per sacco)
  bags: [initialBag],
  activeBagId: initialBag.id,
  bagWeightAutoSynced: false,
  // Modalità Segnalazione
  reportPhotos: [],
  reportAiCalls: 0,
  reportHazards: [],
  reportSelectedPredefined: new Set(),
  reportCustomEquipment: [],
  reportLocation: {
    lat: null,
    lng: null,
    source: null
  },
  mapPickerTarget: 'cleanup', // 'cleanup' | 'report'
  isAnalyzing: false,
  isEstimatingBag: false,
  isAnalyzingReport: false,
  isSaving: false,
  isSavingReport: false,
  isLoadingData: false,
  uiSoundsEnabled: true,
  waterGoalLiters: IMPACT_CONFIG.defaultWaterGoalLiters,
  deferredInstallPrompt: null
};

let nextPhotoId = 1;

// Autocompletamento luoghi Nominatim (condiviso tra Raccolta e Segnalazione)
const placeSearchCache = new Map();

// Leaflet map instances (Personal, Community Cleanups, Community Reports)
const personalMapState = {
  map: null,
  layer: null,
  markersById: new Map()
};

const communityMapState = {
  map: null,
  layer: null,
  markersById: new Map()
};

const reportsMapState = {
  map: null,
  layer: null,
  markersById: new Map()
};

let pickerMap = null;
let pickerMarker = null;
let pickerTempCoords = null;

// DOM references
const $ = (id) => document.getElementById(id);

const els = {
  offlineBanner: $('offline-banner'),
  installBanner: $('install-banner'),
  btnInstallApp: $('btn-install-app'),
  btnDismissInstall: $('btn-dismiss-install'),

  authScreen: $('auth-screen'),
  authTabLogin: $('auth-tab-login'),
  authTabSignup: $('auth-tab-signup'),
  authIntro: $('auth-intro'),
  loginForm: $('login-form'),
  loginNome: $('login-nome'),
  loginPin: $('login-pin'),
  loginPinHint: $('login-pin-hint'),
  btnTogglePin: $('btn-toggle-pin'),
  signupConfirmField: $('signup-confirm-field'),
  signupPasswordConfirm: $('signup-password-confirm'),
  signupConfirmError: $('signup-confirm-error'),
  loginServerError: $('login-server-error'),
  btnLoginSubmit: $('btn-login-submit'),

  appShell: $('app-shell'),
  btnAccountSettings: $('btn-account-settings'),
  headerUserName: $('header-user-name'),
  mainContent: $('main-content'),
  ptrIndicator: $('ptr-indicator'),
  ptrSpinner: $('ptr-spinner'),
  ptrLabel: $('ptr-label'),

  viewPersonal: $('view-personal'),
  viewNew: $('view-new'),
  viewCommunity: $('view-community'),
  navBtnPersonal: $('nav-btn-personal'),
  navBtnNew: $('nav-btn-new'),
  navBtnCommunity: $('nav-btn-community'),

  // Nuova Raccolta / Segnalazione (+)
  headingNew: $('heading-new'),
  headingNewSubtitle: $('heading-new-subtitle'),
  tabEntryCleanup: $('tab-entry-cleanup'),
  tabEntryReport: $('tab-entry-report'),
  editCleanupBanner: $('edit-cleanup-banner'),
  editCleanupBannerText: $('edit-cleanup-banner-text'),
  btnCancelEdit: $('btn-cancel-edit'),

  cleanupForm: $('cleanup-form'),
  btnResetForm: $('btn-reset-form'),
  tabCleanupPhoto: $('tab-cleanup-photo'),
  tabCleanupBags: $('tab-cleanup-bags'),
  panelCleanupPhoto: $('panel-cleanup-photo'),
  panelCleanupBags: $('panel-cleanup-bags'),

  inputPhotoCamera: $('input-photo-camera'),
  inputPhotoGallery: $('input-photo-gallery'),
  exifBadge: $('exif-badge'),
  photoPreviewBox: $('photo-preview-box'),
  photoGrid: $('photo-grid'),
  photoPreviewMeta: $('photo-preview-meta'),
  btnRemovePhoto: $('btn-remove-photo'),
  aiBlock: $('ai-block'),
  btnAnalyzeAi: $('btn-analyze-ai'),
  aiFeedback: $('ai-feedback'),

  // Sacchi (accordion multi-sacco)
  bagsSummaryBadge: $('bags-summary-badge'),
  bagsList: $('bags-list'),
  btnAddBag: $('btn-add-bag'),
  bagsLiveWeight: $('bags-live-weight'),
  bagsLivePieces: $('bags-live-pieces'),
  bagsLiveImpact: $('bags-live-impact'),
  bagsLiveAi: $('bags-live-ai'),
  btnEstimateBag: $('btn-estimate-bag'),
  bagAiFeedback: $('bag-ai-feedback'),
  cleanupHazardBanner: $('cleanup-hazard-banner'),
  cleanupHazardList: $('cleanup-hazard-list'),

  gpsSourceBadge: $('gps-source-badge'),
  coordsDisplay: $('coords-display'),
  btnGpsNow: $('btn-gps-now'),
  btnPickMap: $('btn-pick-map'),
  gpsDeniedBox: $('gps-denied-box'),
  btnGpsDeniedGuide: $('btn-gps-denied-guide'),
  fieldLuogo: $('field-luogo'),
  placeSearchStatus: $('place-search-status'),
  placeSuggestions: $('place-suggestions'),
  fieldDatetime: $('field-datetime'),

  totalPiecesBadge: $('total-pieces-badge'),
  fieldPeso: $('field-peso'),
  countPlastica: $('count-plastica'),
  countMetallo: $('count-metallo'),
  countVetro: $('count-vetro'),
  countMozziconi: $('count-mozziconi'),
  countIndifferenziato: $('count-indifferenziato'),
  fieldNote: $('field-note'),

  previewCo2: $('preview-co2'),
  previewCo2Eq: $('preview-co2-eq'),
  previewWater: $('preview-water'),
  previewWaterEq: $('preview-water-eq'),
  previewBalAvoided: $('preview-bal-avoided'),
  previewBalAiLabel: $('preview-bal-ai-label'),
  previewBalAiCost: $('preview-bal-ai-cost'),
  previewBalNet: $('preview-bal-net'),
  saveErrorBox: $('save-error-box'),
  btnSaveCleanup: $('btn-save-cleanup'),

  // Modulo Segnalazione
  reportForm: $('report-form'),
  inputReportCamera: $('input-report-camera'),
  inputReportGallery: $('input-report-gallery'),
  reportExifBadge: $('report-exif-badge'),
  reportPhotoPreviewBox: $('report-photo-preview-box'),
  reportPhotoGrid: $('report-photo-grid'),
  reportPhotoMeta: $('report-photo-meta'),
  btnRemoveReportPhotos: $('btn-remove-report-photos'),
  btnAnalyzeReport: $('btn-analyze-report'),
  reportAiFeedback: $('report-ai-feedback'),
  reportHazardBanner: $('report-hazard-banner'),
  reportHazardList: $('report-hazard-list'),
  reportGpsSourceBadge: $('report-gps-source-badge'),
  reportCoordsDisplay: $('report-coords-display'),
  btnReportGpsNow: $('btn-report-gps-now'),
  btnReportPickMap: $('btn-report-pick-map'),
  reportGpsDeniedBox: $('report-gps-denied-box'),
  btnReportGpsDeniedGuide: $('btn-report-gps-denied-guide'),
  fieldReportLuogo: $('field-report-luogo'),
  reportPlaceSearchStatus: $('report-place-search-status'),
  reportPlaceSuggestions: $('report-place-suggestions'),
  fieldReportDesc: $('field-report-desc'),
  reportEquipmentPredefined: $('report-equipment-predefined'),
  reportEquipmentCustom: $('report-equipment-custom'),
  btnOpenCustomEquip: $('btn-open-custom-equip'),
  customEquipInline: $('custom-equip-inline'),
  inputCustomEquip: $('input-custom-equip'),
  btnConfirmCustomEquip: $('btn-confirm-custom-equip'),
  btnCancelCustomEquip: $('btn-cancel-custom-equip'),
  fieldReportNote: $('field-report-note'),
  reportSaveError: $('report-save-error'),
  btnSaveReport: $('btn-save-report'),

  // Scheda Personale (Sinistra)
  personalSubtitle: $('personal-subtitle'),
  personalWaterFill: $('personal-water-fill'),
  personalCo2Card: $('personal-co2-card'),
  personalKpiKg: $('personal-kpi-kg'),
  personalKpiCountSummary: $('personal-kpi-count-summary'),
  personalKpiWater: $('personal-kpi-water'),
  personalKpiWaterSub: $('personal-kpi-water-sub'),
  personalKpiCo2: $('personal-kpi-co2'),
  personalKpiCo2Sub: $('personal-kpi-co2-sub'),
  personalAiCallsBadge: $('personal-ai-calls-badge'),
  personalBalAvoided: $('personal-bal-avoided'),
  personalBalAiLabel: $('personal-bal-ai-label'),
  personalBalAiCost: $('personal-bal-ai-cost'),
  personalBalNet: $('personal-bal-net'),
  personalEquivalencesList: $('personal-equivalences-list'),
  personalMapStage: $('personal-map-stage'),
  btnExpandPersonalMap: $('btn-expand-personal-map'),
  personalMapPinsBadge: $('personal-map-pins-badge'),
  personalMapEl: $('personal-map'),
  personalMapDetail: $('personal-map-detail'),
  personalMapEmptyNote: $('personal-map-empty-note'),
  personalHistoryCountBadge: $('personal-history-count-badge'),
  personalHistoryList: $('personal-history-list'),
  personalHistoryFooter: $('personal-history-footer'),
  btnTogglePersonalHistory: $('btn-toggle-personal-history'),
  personalHistoryEmpty: $('personal-history-empty'),
  personalReportsCountBadge: $('personal-reports-count-badge'),
  personalReportsList: $('personal-reports-list'),
  personalReportsFooter: $('personal-reports-footer'),
  btnTogglePersonalReports: $('btn-toggle-personal-reports'),
  personalReportsEmpty: $('personal-reports-empty'),

  // La mia impronta annuale (Card Personale + Dialog)
  footprintEmptyState: $('footprint-empty-state'),
  footprintFilledState: $('footprint-filled-state'),
  btnOpenFootprintStart: $('btn-open-footprint-start'),
  btnOpenFootprintUpdate: $('btn-open-footprint-update'),
  footprintTotalVal: $('footprint-total-val'),
  footprintCompVal: $('footprint-comp-val'),
  footprintProgressLabel: $('footprint-progress-label'),
  footprintProgressPct: $('footprint-progress-pct'),
  footprintProgressBar: $('footprint-progress-bar'),
  footprintProgressFill: $('footprint-progress-fill'),
  footprintProgressDetail: $('footprint-progress-detail'),
  footprintMetaLine: $('footprint-meta-line'),
  footprintBreakdownList: $('footprint-breakdown-list'),

  footprintDialog: $('footprint-dialog'),
  footprintDialogTitle: $('footprint-dialog-title'),
  btnCloseFootprint: $('btn-close-footprint'),
  footprintDialogTabs: $('footprint-dialog-tabs'),
  tabFootprintNote: $('tab-footprint-note'),
  tabFootprintFull: $('tab-footprint-full'),
  panelFootprintNote: $('panel-footprint-note'),
  panelFootprintFull: $('panel-footprint-full'),
  footprintNoteRecap: $('footprint-note-recap'),
  footprintNoteForm: $('footprint-note-form'),
  fieldFootprintNote: $('field-footprint-note'),
  footprintNoteClarifyBox: $('footprint-note-clarify-box'),
  footprintNoteClarifyList: $('footprint-note-clarify-list'),
  btnFootprintNoteRetry: $('btn-footprint-note-retry'),
  btnFootprintNoteForce: $('btn-footprint-note-force'),
  footprintNoteFeedback: $('footprint-note-feedback'),
  btnSubmitFootprintNote: $('btn-submit-footprint-note'),

  footprintFullForm: $('footprint-full-form'),
  fpKmRow: $('fp-km-row'),
  fieldFpKm: $('field-fp-km'),
  footprintBasePreview: $('footprint-base-preview'),
  fieldFootprintFree: $('field-footprint-free'),
  footprintFullClarifyBox: $('footprint-full-clarify-box'),
  footprintFullClarifyList: $('footprint-full-clarify-list'),
  btnFootprintFullRetry: $('btn-footprint-full-retry'),
  btnFootprintFullForce: $('btn-footprint-full-force'),
  footprintFullFeedback: $('footprint-full-feedback'),
  btnSubmitFootprintFull: $('btn-submit-footprint-full'),

  // Scheda Community (Destra)
  communitySubtitle: $('community-subtitle'),
  tabCommunityCleanups: $('tab-community-cleanups'),
  tabCommunityReports: $('tab-community-reports'),
  communityOpenReportsBadge: $('community-open-reports-badge'),
  communityCleanupsPanel: $('community-cleanups-panel'),
  communityReportsPanel: $('community-reports-panel'),
  reportsStatusFilter: $('reports-status-filter'),
  reportsMapStage: $('reports-map-stage'),
  btnExpandReportsMap: $('btn-expand-reports-map'),
  reportsMapPinsBadge: $('reports-map-pins-badge'),
  reportsMapEl: $('reports-map'),
  reportsMapDetail: $('reports-map-detail'),
  reportsMapEmptyNote: $('reports-map-empty-note'),
  reportsCountBadge: $('reports-count-badge'),
  reportsList: $('reports-list'),
  communityReportsLimitNote: $('community-reports-limit-note'),
  reportsEmpty: $('reports-empty'),

  communityWaterFill: $('community-water-fill'),
  communityCo2Card: $('community-co2-card'),
  communityKpiKg: $('community-kpi-kg'),
  communityKpiCountSummary: $('community-kpi-count-summary'),
  communityKpiWater: $('community-kpi-water'),
  communityKpiWaterSub: $('community-kpi-water-sub'),
  communityKpiCo2: $('community-kpi-co2'),
  communityKpiCo2Sub: $('community-kpi-co2-sub'),
  communityAiCallsBadge: $('community-ai-calls-badge'),
  communityBalAvoided: $('community-bal-avoided'),
  communityBalAiLabel: $('community-bal-ai-label'),
  communityBalAiCost: $('community-bal-ai-cost'),
  communityBalNet: $('community-bal-net'),
  communityEquivalencesList: $('community-equivalences-list'),
  communityMapStage: $('community-map-stage'),
  btnExpandCommunityMap: $('btn-expand-community-map'),
  communityMapPinsBadge: $('community-map-pins-badge'),
  communityMapEl: $('community-map'),
  communityMapDetail: $('community-map-detail'),
  communityMapEmptyNote: $('community-map-empty-note'),
  communityMembersCount: $('community-members-count'),
  communityContributorsList: $('community-contributors-list'),
  communityHistoryCountBadge: $('community-history-count-badge'),
  communityHistoryList: $('community-history-list'),
  communityHistoryLimitNote: $('community-history-limit-note'),
  communityHistoryEmpty: $('community-history-empty'),

  // Dialogs
  mapPickerDialog: $('map-picker-dialog'),
  pickerMapEl: $('picker-map'),
  pickerCoordsLabel: $('picker-coords-label'),
  btnClosePicker: $('btn-close-picker'),
  btnCancelPicker: $('btn-cancel-picker'),
  btnConfirmPicker: $('btn-confirm-picker'),

  deleteCleanupDialog: $('delete-cleanup-dialog'),
  deleteCleanupSummary: $('delete-cleanup-summary'),
  btnCancelDeleteCleanup: $('btn-cancel-delete-cleanup'),
  btnConfirmDeleteCleanup: $('btn-confirm-delete-cleanup'),

  accountDialog: $('account-dialog'),
  btnCloseAccount: $('btn-close-account'),
  accountUsername: $('account-username'),
  accountCurrentPinDisplay: $('account-current-pin-display'),
  btnToggleAccountPin: $('btn-toggle-account-pin'),
  changePinForm: $('change-pin-form'),
  inputOldPin: $('input-old-pin'),
  inputNewPin: $('input-new-pin'),
  inputConfirmNewPin: $('input-confirm-new-pin'),
  changePinFeedback: $('change-pin-feedback'),
  btnSubmitChangePin: $('btn-submit-change-pin'),
  accountGpsSection: $('account-gps-section'),
  toggleUiSounds: $('toggle-ui-sounds'),
  inputWaterGoal: $('input-water-goal'),
  btnSaveWaterGoal: $('btn-save-water-goal'),
  gpsPermissionBadge: $('gps-permission-badge'),
  btnAccountCheckGps: $('btn-account-check-gps'),
  btnAccountLogout: $('btn-account-logout'),

  resolveReportDialog: $('resolve-report-dialog'),
  resolveReportCollectorText: $('resolve-report-collector-text'),
  btnResolveClose: $('btn-resolve-close'),
  btnResolveLogCleanup: $('btn-resolve-log-cleanup'),

  logoutDialog: $('logout-dialog'),
  btnCancelLogout: $('btn-cancel-logout'),
  btnConfirmLogout: $('btn-confirm-logout'),

  fxOverlay: $('fx-overlay'),
  toastRegion: $('toast-region'),
  srAnnouncer: $('sr-announcer')
};

/* ==========================================================================
   Utilities & Safe HTML
   ========================================================================== */

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function parseDecimalInput(raw) {
  if (raw === null || raw === undefined) return 0;
  const normalized = String(raw).replace(',', '.').replace(/[^0-9.]/g, '');
  const n = Number.parseFloat(normalized);
  return Number.isFinite(n) && n >= 0 ? n : 0;
}

function parseIntInput(raw) {
  const n = Number.parseInt(String(raw ?? '').replace(/[^0-9]/g, ''), 10);
  return Number.isFinite(n) && n >= 0 ? n : 0;
}

function formatWeightForInput(num) {
  const rounded = Math.round(Math.max(0, num) * 100) / 100;
  return String(rounded).replace('.', ',');
}

/* ==========================================================================
   Procedural Web Audio API Feedback & Ephemeral SVG Micro-Animations
   ========================================================================== */

let audioCtx = null;

function getAudioContext() {
  if (!state.uiSoundsEnabled) return null;
  if (typeof window === 'undefined') return null;
  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (!Ctx) return null;
  try {
    if (!audioCtx) audioCtx = new Ctx();
    if (audioCtx.state === 'suspended') audioCtx.resume().catch(() => {});
    return audioCtx;
  } catch {
    return null;
  }
}

const soundFx = {
  playTone({ freq = 660, endFreq = null, duration = 0.08, type = 'sine', gain = 0.05, delay = 0 } = {}) {
    const ctx = getAudioContext();
    if (!ctx) return;
    try {
      const now = ctx.currentTime + delay;
      const osc = ctx.createOscillator();
      const amp = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);
      if (endFreq !== null) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), now + duration);
      }
      amp.gain.setValueAtTime(0.0001, now);
      amp.gain.linearRampToValueAtTime(gain, now + 0.01);
      amp.gain.exponentialRampToValueAtTime(0.0001, now + duration);
      osc.connect(amp);
      amp.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + duration + 0.02);
    } catch {
      // ignore blocked audio
    }
  },
  playSaveCleanup() {
    this.playTone({ freq: 523.25, duration: 0.14, type: 'sine', gain: 0.06, delay: 0 });
    this.playTone({ freq: 783.99, duration: 0.24, type: 'triangle', gain: 0.05, delay: 0.09 });
  },
  playSaveReport() {
    this.playTone({ freq: 620, endFreq: 880, duration: 0.1, type: 'sine', gain: 0.055 });
  },
  playError() {
    this.playTone({ freq: 220, endFreq: 160, duration: 0.12, type: 'sine', gain: 0.05 });
  },
  playTick() {
    this.playTone({ freq: 920, duration: 0.024, type: 'sine', gain: 0.022 });
  }
};

function prefersReducedMotion() {
  return Boolean(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
}

function triggerCelebrationFx(btnEl) {
  if (prefersReducedMotion()) return;
  if (btnEl) {
    btnEl.classList.remove('btn--celebrate');
    void btnEl.offsetWidth;
    btnEl.classList.add('btn--celebrate');
    window.setTimeout(() => btnEl.classList.remove('btn--celebrate'), 700);
  }
  if (!els.fxOverlay) return;
  const angles = [0, 45, 90, 135, 180, 225, 270, 315];
  const colors = ['#059669', '#047857', '#0e7490', '#10b981'];
  const dots = angles.map((deg, i) => {
    const rad = (deg * Math.PI) / 180;
    const dist = i % 2 === 0 ? 52 : 38;
    const tx = `${Math.round(Math.cos(rad) * dist)}px`;
    const ty = `${Math.round(Math.sin(rad) * dist)}px`;
    return `<circle class="fx-dot" cx="70" cy="70" r="${i % 2 === 0 ? 5 : 3.5}" fill="${colors[i % colors.length]}" style="--tx:${tx};--ty:${ty}"/>`;
  }).join('');
  els.fxOverlay.innerHTML = `<svg class="fx-burst" viewBox="0 0 140 140">${dots}<circle cx="70" cy="70" r="18" fill="#047857"/><path d="M62 70l5.5 5.5L78.5 64" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
  window.setTimeout(() => { els.fxOverlay.innerHTML = ''; }, 720);
}

function triggerReportRadarFx() {
  if (prefersReducedMotion() || !els.fxOverlay) return;
  els.fxOverlay.innerHTML = '<svg class="fx-burst" viewBox="0 0 100 100"><circle class="fx-radar-ring" cx="50" cy="50" r="24" fill="none" stroke="#047857" stroke-width="2.5"/><circle cx="50" cy="50" r="12" fill="#047857"/><circle cx="50" cy="50" r="4" fill="#ffffff"/></svg>';
  window.setTimeout(() => { els.fxOverlay.innerHTML = ''; }, 760);
}

function loadAppPreferences() {
  try {
    const rawSound = localStorage.getItem(STORAGE_SOUNDS_KEY);
    state.uiSoundsEnabled = rawSound === null ? true : rawSound === 'true';
    const rawGoal = Number(localStorage.getItem(STORAGE_WATER_GOAL_KEY));
    state.waterGoalLiters = Number.isFinite(rawGoal) && rawGoal >= 100 ? Math.round(rawGoal) : IMPACT_CONFIG.defaultWaterGoalLiters;
  } catch {
    state.uiSoundsEnabled = true;
    state.waterGoalLiters = IMPACT_CONFIG.defaultWaterGoalLiters;
  }
}

function saveUiSoundsPref(enabled) {
  state.uiSoundsEnabled = Boolean(enabled);
  try {
    localStorage.setItem(STORAGE_SOUNDS_KEY, String(state.uiSoundsEnabled));
  } catch {
    // ignore
  }
  if (els.toggleUiSounds) {
    els.toggleUiSounds.setAttribute('aria-checked', String(state.uiSoundsEnabled));
  }
}

function saveWaterGoalPref(liters) {
  const clean = Math.max(100, Math.min(10000000, Math.round(Number(liters) || IMPACT_CONFIG.defaultWaterGoalLiters)));
  state.waterGoalLiters = clean;
  try {
    localStorage.setItem(STORAGE_WATER_GOAL_KEY, String(clean));
  } catch {
    // ignore
  }
  if (els.inputWaterGoal) {
    els.inputWaterGoal.value = String(clean);
  }
  renderActiveDataView();
}

function showToast(message, type = 'info') {
  const toast = document.createElement('div');
  toast.className = `toast ${type === 'success' ? 'toast--success' : type === 'error' ? 'toast--error' : ''}`;
  if (type === 'error') {
    soundFx.playError();
  }
  const iconSvg =
    type === 'success'
      ? '<svg class="ui-icon ui-icon--sm" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12"/></svg>'
      : type === 'error'
        ? '<svg class="ui-icon ui-icon--sm" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>'
        : '<svg class="ui-icon ui-icon--sm" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/></svg>';

  const iconSpan = document.createElement('span');
  iconSpan.innerHTML = iconSvg;

  const textSpan = document.createElement('span');
  textSpan.textContent = message;

  toast.append(iconSpan, textSpan);
  els.toastRegion.replaceChildren(toast);

  window.setTimeout(() => {
    if (toast.parentNode === els.toastRegion) {
      toast.remove();
    }
  }, 4200);
}

function setButtonLoading(btn, isLoading, loadingText, idleHtml) {
  btn.disabled = isLoading;
  if (isLoading) {
    btn.replaceChildren();
    const spin = document.createElement('span');
    spin.className = 'spinner';
    spin.setAttribute('aria-hidden', 'true');
    const txt = document.createElement('span');
    txt.textContent = loadingText;
    btn.append(spin, txt);
  } else {
    btn.innerHTML = idleHtml;
  }
}

/* ==========================================================================
   Accessible Validation ARIA Sync (:user-invalid)
   ========================================================================== */

function initValidationAriaSync() {
  const flagged = new WeakSet();

  const linkError = (el, shown) => {
    const errorId = el.dataset.error;
    if (!errorId) return;
    const errorEl = $(errorId);
    if (errorEl) {
      errorEl.classList.toggle('is-visible', shown);
    }
    const ids = (el.getAttribute('aria-describedby') || '')
      .split(/\s+/)
      .filter((id) => id && id !== errorId);
    if (shown) ids.push(errorId);
    if (ids.length) el.setAttribute('aria-describedby', ids.join(' '));
    else el.removeAttribute('aria-describedby');
  };

  const syncAria = (el) => {
    if (!el || !el.matches?.('input, select, textarea')) return;
    const supportsUserInvalid = CSS.supports('selector(:user-invalid)');
    const invalid = supportsUserInvalid
      ? el.matches(':user-invalid')
      : el.classList.contains('user-invalid-fallback');

    if (invalid) {
      el.setAttribute('aria-invalid', 'true');
      linkError(el, true);
      flagged.add(el);
    } else if (flagged.has(el) || el.getAttribute('aria-invalid') !== 'true') {
      el.setAttribute('aria-invalid', 'false');
      linkError(el, false);
      flagged.delete(el);
    }
  };

  document.querySelectorAll('input, select, textarea').forEach((el) => {
    el.setAttribute('aria-invalid', 'false');
  });

  document.addEventListener('blur', (e) => {
    const el = e.target;
    if (!el.matches?.('input, select, textarea')) return;
    if (!CSS.supports('selector(:user-invalid)') && el.value !== '') {
      el.classList.toggle('user-invalid-fallback', !el.validity.valid);
    }
    syncAria(el);
  }, true);

  document.addEventListener('input', (e) => {
    const el = e.target;
    if (!el.matches?.('input, select, textarea')) return;
    if (!CSS.supports('selector(:user-invalid)')) {
      el.classList.toggle('user-invalid-fallback', !el.validity.valid);
    }
    syncAria(el);
  });

  document.addEventListener('invalid', (e) => {
    const el = e.target;
    if (!CSS.supports('selector(:user-invalid)')) {
      el.classList.add('user-invalid-fallback');
    }
    syncAria(el);
  }, true);
}

/* ==========================================================================
   Storage & Auth
   ========================================================================== */

function loadSavedAuth() {
  try {
    const raw = localStorage.getItem(STORAGE_AUTH_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    const password = parsed?.password || parsed?.pin;
    if (parsed?.nome && password) {
      const migrated = { nome: String(parsed.nome), password: String(password) };
      if (!parsed.password && parsed.pin) {
        localStorage.setItem(STORAGE_AUTH_KEY, JSON.stringify(migrated));
      }
      return migrated;
    }
  } catch {
    // ignore corrupted localStorage
  }
  return null;
}

function saveAuth(auth) {
  state.auth = {
    nome: String(auth.nome),
    password: String(auth.password ?? auth.pin ?? '')
  };
  localStorage.setItem(STORAGE_AUTH_KEY, JSON.stringify(state.auth));
}

function clearAuth() {
  state.auth = null;
  state.cleanups = [];
  state.reports = [];
  state.footprintProfile = null;
  state.footprintPendingAiCalls = 0;
  state.editingCleanupId = null;
  localStorage.removeItem(STORAGE_AUTH_KEY);
  localStorage.removeItem(STORAGE_CACHE_KEY);
  localStorage.removeItem(STORAGE_REPORTS_CACHE_KEY);
  localStorage.removeItem(STORAGE_FOOTPRINT_CACHE_KEY);
}

function loadCachedFootprint(expectedUser) {
  try {
    const raw = localStorage.getItem(STORAGE_FOOTPRINT_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return null;
    if (
      expectedUser &&
      parsed.utente &&
      parsed.utente.trim().toLowerCase() !== expectedUser.trim().toLowerCase()
    ) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function saveCachedFootprint(profile) {
  try {
    if (!profile) {
      localStorage.removeItem(STORAGE_FOOTPRINT_CACHE_KEY);
    } else {
      localStorage.setItem(STORAGE_FOOTPRINT_CACHE_KEY, JSON.stringify(profile));
    }
  } catch {
    // ignore quota error
  }
}

function loadCachedCleanups() {
  try {
    const raw = localStorage.getItem(STORAGE_CACHE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveCachedCleanups(cleanups) {
  try {
    localStorage.setItem(STORAGE_CACHE_KEY, JSON.stringify(cleanups));
  } catch {
    // quota exceeded: ignore cache error
  }
}

function loadCachedReports() {
  try {
    const raw = localStorage.getItem(STORAGE_REPORTS_CACHE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveCachedReports(reports) {
  try {
    localStorage.setItem(STORAGE_REPORTS_CACHE_KEY, JSON.stringify(reports));
  } catch {
    // ignore quota error
  }
}

function updateOpenReportsBadge() {
  const openCount = state.reports.filter((r) => r.stato !== 'Risolta').length;
  els.communityOpenReportsBadge.textContent = String(openCount);
  els.communityOpenReportsBadge.hidden = openCount === 0;
}

function enterAppShell() {
  els.authScreen.hidden = true;
  els.appShell.hidden = false;
  els.headerUserName.textContent = state.auth?.nome || '';
  if (!els.fieldDatetime.value) {
    els.fieldDatetime.value = toDatetimeLocalValue(new Date());
  }
  updateOpenReportsBadge();
  updateLiveImpactPreview();
  switchView(state.activeView, false);
}

function setAuthMode(mode) {
  state.authMode = mode === 'signup' ? 'signup' : 'login';
  const isSignup = state.authMode === 'signup';

  els.authTabLogin.setAttribute('aria-pressed', String(!isSignup));
  els.authTabSignup.setAttribute('aria-pressed', String(isSignup));

  els.authIntro.textContent = isSignup
    ? 'Scegli nome utente e password. Resterai connesso su questo dispositivo.'
    : 'Inserisci nome utente e password per accedere.';

  els.loginPinHint.textContent = isSignup
    ? 'Scegli una password di almeno 4 caratteri.'
    : 'La password del tuo account (o il tuo PIN esistente).';

  els.loginPin.setAttribute('autocomplete', isSignup ? 'new-password' : 'current-password');
  els.loginPin.setAttribute('enterkeyhint', isSignup ? 'next' : 'done');

  els.signupConfirmField.hidden = !isSignup;
  els.signupPasswordConfirm.required = isSignup;
  els.signupPasswordConfirm.type = els.loginPin.type;
  if (!isSignup) {
    els.signupPasswordConfirm.value = '';
    els.signupPasswordConfirm.setCustomValidity('');
    els.signupPasswordConfirm.setAttribute('aria-invalid', 'false');
    els.signupConfirmError.classList.remove('is-visible');
  }

  els.btnLoginSubmit.innerHTML = isSignup ? '<span>Crea account</span>' : '<span>Accedi</span>';
  els.loginServerError.hidden = true;
}

function showAuthScreen(errorMessage = '') {
  els.appShell.hidden = true;
  els.authScreen.hidden = false;
  setAuthMode(state.authMode);
  if (errorMessage) {
    els.loginServerError.textContent = errorMessage;
    els.loginServerError.hidden = false;
  } else {
    els.loginServerError.hidden = true;
  }
}

async function refreshCleanups({ silent = false } = {}) {
  if (!state.auth || state.isLoadingData) return;
  state.isLoadingData = true;
  if (!silent && els.ptrIndicator) {
    els.ptrIndicator.classList.remove('is-pulling');
    els.ptrIndicator.classList.add('is-refreshing');
    els.ptrIndicator.style.height = '48px';
    if (els.ptrLabel) els.ptrLabel.textContent = 'Aggiornamento...';
  }

  try {
    const result = await verifyAndLoadData(state.auth.nome, state.auth.password);
    state.cleanups = result.cleanups;
    state.reports = result.reports || [];
    state.footprintProfile = result.footprintProfile ?? null;
    saveCachedCleanups(state.cleanups);
    saveCachedReports(state.reports);
    saveCachedFootprint(state.footprintProfile);
    updateOpenReportsBadge();
    renderActiveDataView();
    if (!silent) {
      showToast(`Aggiornato (${state.cleanups.length} raccolte · ${state.reports.length} segnalazioni).`, 'success');
    }
  } catch (err) {
    if (err.isAuthError) {
      clearAuth();
      state.authMode = 'login';
      showAuthScreen(err.message || 'Credenziali non più valide. Effettua nuovamente l’accesso.');
      return;
    }
    if (!silent) {
      showToast(err.message || 'Errore di connessione durante l’aggiornamento.', 'error');
    }
  } finally {
    state.isLoadingData = false;
    if (els.ptrIndicator) {
      els.ptrIndicator.classList.remove('is-pulling', 'is-refreshing');
      els.ptrIndicator.style.height = '0px';
      if (els.ptrLabel) els.ptrLabel.textContent = 'Trascina per aggiornare';
    }
  }
}

function initPullToRefresh() {
  if (!els.ptrIndicator) return;
  let startY = 0;
  let startX = 0;
  let pulling = false;
  let currentPull = 0;
  const THRESHOLD = 52;
  const MAX_PULL = 74;

  const canStartPull = (target) => {
    if (!state.auth || state.isLoadingData) return false;
    if (state.activeView !== 'personal' && state.activeView !== 'community') return false;
    if (window.scrollY > 2) return false;
    if (expandedMapCtx) return false;
    if (document.querySelector('dialog[open]')) return false;
    if (target?.closest?.('.map-container, .map-picker-container, .time-filter-bar[data-time-scope]')) {
      return false;
    }
    return true;
  };

  document.addEventListener(
    'touchstart',
    (e) => {
      if (e.touches.length !== 1 || !canStartPull(e.target)) {
        pulling = false;
        return;
      }
      startY = e.touches[0].clientY;
      startX = e.touches[0].clientX;
      currentPull = 0;
      pulling = true;
    },
    { passive: true }
  );

  document.addEventListener(
    'touchmove',
    (e) => {
      if (!pulling || e.touches.length !== 1) return;
      const dy = e.touches[0].clientY - startY;
      const dx = Math.abs(e.touches[0].clientX - startX);
      if (dy <= 0 || dx > dy) {
        if (currentPull === 0) pulling = false;
        return;
      }
      if (window.scrollY > 2) {
        pulling = false;
        return;
      }
      currentPull = Math.min(MAX_PULL, dy * 0.45);
      els.ptrIndicator.classList.add('is-pulling');
      els.ptrIndicator.style.height = `${Math.round(currentPull)}px`;
      if (els.ptrSpinner) {
        els.ptrSpinner.style.transform = `rotate(${Math.round(currentPull * 5)}deg)`;
      }
      if (els.ptrLabel) {
        els.ptrLabel.textContent =
          currentPull >= THRESHOLD ? 'Rilascia per aggiornare' : 'Trascina per aggiornare';
      }
    },
    { passive: true }
  );

  const finishPull = () => {
    if (!pulling) return;
    pulling = false;
    if (currentPull >= THRESHOLD && !state.isLoadingData) {
      refreshCleanups({ silent: false });
    } else {
      els.ptrIndicator.classList.remove('is-pulling');
      els.ptrIndicator.style.height = '0px';
    }
    currentPull = 0;
  };

  document.addEventListener('touchend', finishPull, { passive: true });
  document.addEventListener('touchcancel', finishPull, { passive: true });
}

/* ==========================================================================
   Navigation (3-tab bottom bar: Personale | + Raccolta | Community)
   ========================================================================== */

function switchView(view, moveFocus = true) {
  const validView = view === 'personal' || view === 'community' ? view : 'new';
  state.activeView = validView;

  const isPersonal = validView === 'personal';
  const isNew = validView === 'new';
  const isCommunity = validView === 'community';

  els.viewPersonal.hidden = !isPersonal;
  els.viewNew.hidden = !isNew;
  els.viewCommunity.hidden = !isCommunity;

  els.navBtnPersonal.setAttribute('aria-current', isPersonal ? 'page' : 'false');
  els.navBtnNew.setAttribute('aria-current', isNew ? 'page' : 'false');
  els.navBtnCommunity.setAttribute('aria-current', isCommunity ? 'page' : 'false');

  if (isPersonal) {
    renderPersonalView();
    window.setTimeout(() => {
      if (personalMapState.map) {
        personalMapState.map.invalidateSize();
        renderPersonalMap(getFilteredPersonalCleanups());
      }
    }, 80);
  } else if (isCommunity) {
    renderCommunityView();
    window.setTimeout(() => {
      if (state.communityTab === 'reports') {
        if (reportsMapState.map) {
          reportsMapState.map.invalidateSize();
          renderReportsMap(getFilteredReports());
        }
      } else if (communityMapState.map) {
        communityMapState.map.invalidateSize();
        renderCommunityMap(getFilteredCommunityCleanups());
      }
    }, 80);
  }

  if (moveFocus) {
    window.scrollTo({ top: 0, behavior: 'instant' });
    els.mainContent.focus();
  }
}

/* ==========================================================================
   Location, Reusable Place Autocomplete (Nominatim) & Reverse Geocoding
   ========================================================================== */

function createPlaceAutocompleteController({ inputEl, statusEl, listEl, onSelect }) {
  let timer = null;
  let abortCtrl = null;
  let items = [];
  let activeIndex = -1;

  function close() {
    items = [];
    activeIndex = -1;
    listEl.hidden = true;
    listEl.replaceChildren();
    inputEl.setAttribute('aria-expanded', 'false');
  }

  function cancelPending() {
    if (timer) {
      window.clearTimeout(timer);
      timer = null;
    }
    if (abortCtrl) {
      abortCtrl.abort();
      abortCtrl = null;
    }
    statusEl.hidden = true;
    close();
  }

  function select(item) {
    if (!item) return;
    inputEl.value = item.label;
    close();
    onSelect(item);
  }

  function render(nextItems) {
    items = nextItems || [];
    activeIndex = -1;
    if (items.length === 0) {
      close();
      return;
    }

    listEl.replaceChildren(
      ...items.map((item, idx) => {
        const li = document.createElement('li');
        li.setAttribute('role', 'option');
        li.setAttribute('aria-selected', 'false');

        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'place-suggestion-btn';
        btn.dataset.index = String(idx);

        const main = document.createElement('span');
        main.className = 'place-suggestion__main';
        main.textContent = item.label;
        btn.append(main);

        if (item.sublabel) {
          const sub = document.createElement('span');
          sub.className = 'place-suggestion__sub';
          sub.textContent = item.sublabel;
          btn.append(sub);
        }

        btn.addEventListener('click', () => select(item));
        li.append(btn);
        return li;
      })
    );

    listEl.hidden = false;
    inputEl.setAttribute('aria-expanded', 'true');
  }

  function updateActive(nextIdx) {
    const buttons = listEl.querySelectorAll('.place-suggestion-btn');
    if (buttons.length === 0) return;
    activeIndex = (nextIdx + buttons.length) % buttons.length;
    buttons.forEach((btn, idx) => {
      const active = idx === activeIndex;
      btn.classList.toggle('is-active', active);
      btn.parentElement?.setAttribute('aria-selected', String(active));
      if (active) btn.scrollIntoView({ block: 'nearest' });
    });
  }

  function schedule(rawQuery) {
    const query = String(rawQuery || '').trim();
    if (timer) {
      window.clearTimeout(timer);
      timer = null;
    }
    if (abortCtrl) {
      abortCtrl.abort();
      abortCtrl = null;
    }

    if (query.length < 3) {
      statusEl.hidden = true;
      close();
      return;
    }

    const cacheKey = query.toLowerCase();
    if (placeSearchCache.has(cacheKey)) {
      statusEl.hidden = true;
      render(placeSearchCache.get(cacheKey));
      return;
    }

    timer = window.setTimeout(async () => {
      timer = null;
      if (!navigator.onLine) {
        statusEl.hidden = true;
        close();
        return;
      }

      abortCtrl = new AbortController();
      statusEl.hidden = false;

      try {
        const results = await searchPlaces(query, { signal: abortCtrl.signal });
        if (placeSearchCache.size >= 30) {
          const firstKey = placeSearchCache.keys().next().value;
          placeSearchCache.delete(firstKey);
        }
        placeSearchCache.set(cacheKey, results);

        if (inputEl.value.trim().toLowerCase() === cacheKey) {
          render(results);
        }
      } catch (err) {
        if (err?.name !== 'AbortError') {
          close();
        }
      } finally {
        statusEl.hidden = true;
      }
    }, 420);
  }

  inputEl.addEventListener('input', (e) => schedule(e.target.value));
  inputEl.addEventListener('keydown', (e) => {
    if (listEl.hidden || items.length === 0) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      updateActive(activeIndex + 1);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      updateActive(activeIndex <= 0 ? items.length - 1 : activeIndex - 1);
    } else if (e.key === 'Enter' && activeIndex >= 0) {
      e.preventDefault();
      select(items[activeIndex]);
    } else if (e.key === 'Escape') {
      e.preventDefault();
      close();
    }
  });

  return { close, cancelPending };
}

let cleanupPlaceAutocomplete = null;
let reportPlaceAutocomplete = null;

function updateLocationUI() {
  const { lat, lng, source } = state.location;

  if (lat !== null && lng !== null) {
    els.coordsDisplay.textContent = `${lat.toFixed(5)}, ${lng.toFixed(5)}`;
    els.gpsDeniedBox.hidden = true;

    const labels = {
      exif: 'GPS da foto (EXIF)',
      gps: 'GPS dispositivo',
      search: 'Ricerca luogo',
      manual: 'Punto su mappa'
    };
    els.gpsSourceBadge.textContent = labels[source] || 'Impostata';
    els.gpsSourceBadge.className = 'card__badge card__badge--water';
  } else {
    els.coordsDisplay.textContent = 'Coordinate non impostate';
    els.gpsSourceBadge.textContent = 'Da impostare';
    els.gpsSourceBadge.className = 'card__badge';
  }
}

async function applyCoordinates(lat, lng, source, { autoGeocode = true } = {}) {
  cleanupPlaceAutocomplete?.cancelPending();

  state.location = {
    lat: Number(Number(lat).toFixed(6)),
    lng: Number(Number(lng).toFixed(6)),
    source
  };
  updateLocationUI();

  if (autoGeocode) {
    const prevPlaceholder = els.fieldLuogo.placeholder;
    els.fieldLuogo.placeholder = 'Ricerca nome del luogo su OpenStreetMap...';
    try {
      const placeName = await reverseGeocode(state.location.lat, state.location.lng);
      els.fieldLuogo.value = placeName;
    } catch {
      if (!els.fieldLuogo.value.trim()) {
        els.fieldLuogo.value = `${state.location.lat.toFixed(4)}, ${state.location.lng.toFixed(4)}`;
      }
    } finally {
      els.fieldLuogo.placeholder = prevPlaceholder;
    }
  }
}

async function triggerBrowserGps({ silent = false } = {}) {
  const idleHtml = `${SVG_COMPASS}<span>GPS attuale</span>`;
  setButtonLoading(els.btnGpsNow, true, 'Ricerca GPS...', idleHtml);
  try {
    const pos = await getBrowserLocation();
    els.gpsDeniedBox.hidden = true;
    await applyCoordinates(pos.lat, pos.lng, 'gps', { autoGeocode: true });
    if (!silent) {
      showToast('Posizione GPS acquisita.', 'success');
    }
  } catch (err) {
    if (err?.isPermissionDenied) {
      els.gpsDeniedBox.hidden = false;
    }
    if (!silent) {
      showToast(err.message, 'error');
    }
  } finally {
    setButtonLoading(els.btnGpsNow, false, '', idleHtml);
  }
}

function updateReportLocationUI() {
  const { lat, lng, source } = state.reportLocation;
  if (lat !== null && lng !== null) {
    els.reportCoordsDisplay.textContent = `${lat.toFixed(5)}, ${lng.toFixed(5)}`;
    els.reportGpsDeniedBox.hidden = true;
    const labels = {
      exif: 'GPS da foto (EXIF)',
      gps: 'GPS dispositivo',
      search: 'Ricerca luogo',
      manual: 'Punto su mappa'
    };
    els.reportGpsSourceBadge.textContent = labels[source] || 'Impostata';
    els.reportGpsSourceBadge.className = 'card__badge card__badge--water';
  } else {
    els.reportCoordsDisplay.textContent = 'Coordinate non impostate';
    els.reportGpsSourceBadge.textContent = 'Da impostare';
    els.reportGpsSourceBadge.className = 'card__badge';
  }
}

async function applyReportCoordinates(lat, lng, source, { autoGeocode = true } = {}) {
  reportPlaceAutocomplete?.cancelPending();

  state.reportLocation = {
    lat: Number(Number(lat).toFixed(6)),
    lng: Number(Number(lng).toFixed(6)),
    source
  };
  updateReportLocationUI();

  if (autoGeocode) {
    const prevPlaceholder = els.fieldReportLuogo.placeholder;
    els.fieldReportLuogo.placeholder = 'Ricerca nome del luogo su OpenStreetMap...';
    try {
      const placeName = await reverseGeocode(state.reportLocation.lat, state.reportLocation.lng);
      els.fieldReportLuogo.value = placeName;
    } catch {
      if (!els.fieldReportLuogo.value.trim()) {
        els.fieldReportLuogo.value = `${state.reportLocation.lat.toFixed(4)}, ${state.reportLocation.lng.toFixed(4)}`;
      }
    } finally {
      els.fieldReportLuogo.placeholder = prevPlaceholder;
    }
  }
}

async function triggerReportBrowserGps({ silent = false } = {}) {
  const idleHtml = `${SVG_COMPASS}<span>GPS attuale</span>`;
  setButtonLoading(els.btnReportGpsNow, true, 'Ricerca GPS...', idleHtml);
  try {
    const pos = await getBrowserLocation();
    els.reportGpsDeniedBox.hidden = true;
    await applyReportCoordinates(pos.lat, pos.lng, 'gps', { autoGeocode: true });
    if (!silent) {
      showToast('Posizione GPS della segnalazione acquisita.', 'success');
    }
  } catch (err) {
    if (err?.isPermissionDenied) {
      els.reportGpsDeniedBox.hidden = false;
    }
    if (!silent) {
      showToast(err.message, 'error');
    }
  } finally {
    setButtonLoading(els.btnReportGpsNow, false, '', idleHtml);
  }
}

/* ==========================================================================
   Photo Handling (Multi-Photo), EXIF & AI Analysis
   ========================================================================== */

function getAnalyzeIdleHtml() {
  const count = state.photos.length;
  const label = count > 1 ? `Analizza ${count} foto con IA` : 'Analizza foto con IA';
  return `${SVG_SPARKLE}<span>${label}</span>`;
}

function renderPhotosUI() {
  const photos = state.photos;
  const count = photos.length;

  if (count === 0) {
    els.photoGrid.replaceChildren();
    els.photoPreviewBox.hidden = true;
    els.aiBlock.hidden = true;
    els.aiFeedback.hidden = true;
    els.exifBadge.hidden = true;
    return;
  }

  els.photoGrid.classList.toggle('photo-grid--single', count === 1);
  els.photoGrid.replaceChildren(
    ...photos.map((photo, idx) => {
      const card = document.createElement('div');
      card.className = 'photo-thumb';

      const img = document.createElement('img');
      img.className = 'photo-preview-img';
      img.src = photo.dataUrl;
      img.alt = `Foto raccolta ${idx + 1} di ${count}`;

      const badge = document.createElement('span');
      badge.className = 'photo-thumb__badge tnum';
      badge.textContent = photo.exif?.hasGps ? `#${idx + 1} · 📍` : `#${idx + 1}`;

      const sizeBadge = document.createElement('span');
      sizeBadge.className = 'photo-thumb__size tnum';
      sizeBadge.textContent = `${photo.sizeKB} KB`;

      const removeBtn = document.createElement('button');
      removeBtn.type = 'button';
      removeBtn.className = 'photo-thumb__remove';
      removeBtn.setAttribute('aria-label', `Rimuovi foto ${idx + 1}`);
      removeBtn.textContent = '✕';
      removeBtn.addEventListener('click', () => removePhotoById(photo.id));

      card.append(img, badge, sizeBadge, removeBtn);
      return card;
    })
  );

  const totalKB = photos.reduce((sum, p) => sum + (p.sizeKB || 0), 0);
  els.photoPreviewMeta.textContent =
    count === 1
      ? `1/${MAX_PHOTOS} foto · ${photos[0].width}×${photos[0].height}px · ${totalKB} KB`
      : `${count}/${MAX_PHOTOS} foto · ${totalKB} KB totali`;
  els.btnRemovePhoto.textContent = count === 1 ? 'Rimuovi' : 'Rimuovi tutte';

  els.photoPreviewBox.hidden = false;
  els.aiBlock.hidden = false;
  if (!state.isAnalyzing) {
    els.btnAnalyzeAi.innerHTML = getAnalyzeIdleHtml();
  }

  const anyGps = photos.some((p) => p.exif?.hasGps);
  const anyDate = photos.some((p) => p.exif?.hasDate);
  const exifParts = [];
  if (anyGps) exifParts.push('GPS');
  if (anyDate) exifParts.push('Data/Ora');

  if (exifParts.length > 0) {
    els.exifBadge.textContent = `${count}/${MAX_PHOTOS} · EXIF ${exifParts.join('+')}`;
    els.exifBadge.className = 'card__badge card__badge--water';
  } else {
    els.exifBadge.textContent = `${count}/${MAX_PHOTOS} foto`;
    els.exifBadge.className = 'card__badge card__badge--amber';
  }
  els.exifBadge.hidden = false;
}

function removePhotoById(id) {
  state.photos = state.photos.filter((p) => p.id !== id);
  if (state.photos.length === 0) {
    state.hasExifDateApplied = false;
  }
  els.aiFeedback.hidden = true;
  renderPhotosUI();
}

async function handlePhotoSelected(event) {
  const inputEl = event.target;
  const files = Array.from(inputEl.files || []);
  if (files.length === 0) return;

  try {
    const remaining = MAX_PHOTOS - state.photos.length;
    if (remaining <= 0) {
      showToast(`Hai già raggiunto il limite massimo di ${MAX_PHOTOS} foto per raccolta.`, 'error');
      return;
    }

    let filesToProcess = files;
    if (files.length > remaining) {
      filesToProcess = files.slice(0, remaining);
      showToast(`Puoi aggiungere al massimo ${MAX_PHOTOS} foto: carico le prime ${remaining}.`, 'info');
    } else {
      showToast(
        filesToProcess.length === 1
          ? 'Elaborazione foto ed estrazione metadati EXIF...'
          : `Elaborazione di ${filesToProcess.length} foto in corso...`,
        'info'
      );
    }

    const hadPhotosBefore = state.photos.length > 0;
    els.aiFeedback.hidden = true;

    const newlyAdded = [];
    let failedCount = 0;

    for (const file of filesToProcess) {
      try {
        const processed = await processPhotoFile(file);
        const item = { id: nextPhotoId++, ...processed };
        state.photos.push(item);
        newlyAdded.push(item);
        renderPhotosUI();
      } catch (err) {
        failedCount += 1;
        console.warn('Errore elaborazione foto:', err);
      }
    }

    if (newlyAdded.length === 0) {
      showToast('Impossibile elaborare le foto selezionate. Controlla che siano immagini valide.', 'error');
      return;
    }

    // Applica data EXIF se presente e non ancora impostata da una foto
    if (!state.hasExifDateApplied) {
      const withDate = newlyAdded.find((p) => p.exif?.hasDate && p.exif?.timestamp);
      if (withDate) {
        els.fieldDatetime.value = toDatetimeLocalValue(withDate.exif.timestamp);
        state.hasExifDateApplied = true;
      }
    }

    // Applica coordinate GPS EXIF se non ancora impostate
    const withGps = newlyAdded.find((p) => p.exif?.hasGps);
    if (state.location.lat === null && withGps) {
      await applyCoordinates(withGps.exif.lat, withGps.exif.lng, 'exif', { autoGeocode: true });
      showToast(
        newlyAdded.length === 1
          ? 'Foto aggiunta! Coordinate e luogo estratti dai metadati EXIF.'
          : `${newlyAdded.length} foto aggiunte! Coordinate estratte dai metadati EXIF.`,
        'success'
      );
    } else if (!hadPhotosBefore && state.location.lat === null) {
      showToast('Foto senza GPS EXIF: provo a rilevare la posizione attuale...', 'info');
      await triggerBrowserGps({ silent: false });
    } else {
      const msg =
        newlyAdded.length === 1
          ? `Foto aggiunta (${state.photos.length}/${MAX_PHOTOS}).`
          : `${newlyAdded.length} foto aggiunte (${state.photos.length}/${MAX_PHOTOS}).`;
      showToast(failedCount > 0 ? `${msg} (${failedCount} scartate)` : msg, 'success');
    }
  } finally {
    // Resetta l'input DOPO aver letto i file (evita invalidazione su Safari/Android)
    inputEl.value = '';
  }
}

function clearPhotoState() {
  state.photos = [];
  state.hasExifDateApplied = false;
  renderPhotosUI();
}

function renderHazardBanner(bannerEl, listEl, hazards) {
  const list = Array.isArray(hazards) ? hazards.filter(Boolean) : [];
  if (list.length === 0) {
    bannerEl.hidden = true;
    listEl.replaceChildren();
    return;
  }
  listEl.replaceChildren(
    ...list.map((h) => {
      const li = document.createElement('li');
      li.textContent = h;
      return li;
    })
  );
  bannerEl.hidden = false;
}

function showAiFeedback(el, message, kind = 'success') {
  const clsMap = {
    success: 'ai-feedback ai-feedback--success',
    warning: 'ai-feedback ai-feedback--warning',
    ratelimit: 'ai-feedback ai-feedback--ratelimit',
    error: 'ai-feedback ai-feedback--error'
  };
  el.className = clsMap[kind] || 'ai-feedback';
  el.textContent = message;
  el.hidden = false;
}

function setNewEntryMode(mode) {
  const isReport = mode === 'report';
  if (isReport && state.editingCleanupId) {
    cancelEditCleanup();
  }
  state.newEntryMode = isReport ? 'report' : 'cleanup';

  els.tabEntryCleanup.setAttribute('aria-pressed', String(!isReport));
  els.tabEntryReport.setAttribute('aria-pressed', String(isReport));
  els.cleanupForm.hidden = isReport;
  els.reportForm.hidden = !isReport;
  els.editCleanupBanner.hidden = isReport || !state.editingCleanupId;

  if (isReport) {
    els.headingNew.textContent = 'Nuova Segnalazione';
    els.headingNewSubtitle.textContent = 'Segnala rifiuti da recuperare in un secondo momento.';
  } else if (state.editingCleanupId) {
    els.headingNew.textContent = 'Modifica Raccolta';
    els.headingNewSubtitle.textContent = 'Aggiorna i dati della tua raccolta.';
  } else {
    els.headingNew.textContent = 'Nuova Raccolta';
    els.headingNewSubtitle.textContent = 'Foto, sacchi chiusi o inserimento manuale.';
  }
}

function setCleanupInputMode(mode) {
  const isBags = mode === 'bags';
  state.cleanupInputMode = isBags ? 'bags' : 'photo';
  els.tabCleanupPhoto.setAttribute('aria-pressed', String(!isBags));
  els.tabCleanupBags.setAttribute('aria-pressed', String(isBags));
  els.panelCleanupPhoto.hidden = isBags;
  els.panelCleanupBags.hidden = !isBags;
}

function applyCleanupAiResult(result, { feedbackEl, sourceLabel, hadManualValues }) {
  // Aggiorna automaticamente il selettore Ambiente se riconosciuto dall'IA
  let detectedEnvApplied = null;
  if (result.ambiente) {
    const radio = els.cleanupForm.querySelector(`input[name="ambiente"][value="${CSS.escape(result.ambiente)}"]`);
    if (radio) {
      radio.checked = true;
      detectedEnvApplied = result.ambiente;
    }
  }

  renderHazardBanner(els.cleanupHazardBanner, els.cleanupHazardList, result.materialiPericolosi);

  if (result.contieneRifiuti === false) {
    if (!hadManualValues) {
      els.countPlastica.value = '0';
      els.countMetallo.value = '0';
      els.countVetro.value = '0';
      els.countMozziconi.value = '0';
      els.countIndifferenziato.value = '0';
      els.fieldPeso.value = '0';
    }

    updateLiveImpactPreview();

    const descNote = result.descrizione ? ` (${result.descrizione})` : '';
    const preserveNote = hadManualValues
      ? ' I valori già inseriti manualmente non sono stati sovrascritti.'
      : ' Tutti i contatori e il peso sono stati impostati a 0.';

    showAiFeedback(
      feedbackEl,
      `L'IA non ha rilevato rifiuti${descNote}.${preserveNote}`,
      'warning'
    );
    showToast("L'IA non ha rilevato rifiuti.", 'info');
    return;
  }

  els.countPlastica.value = String(result.plastica);
  els.countMetallo.value = String(result.metallo);
  els.countVetro.value = String(result.vetro);
  els.countMozziconi.value = String(result.mozziconi);
  els.countIndifferenziato.value = String(result.indifferenziato);

  if (result.peso_kg > 0) {
    els.fieldPeso.value = formatWeightForInput(result.peso_kg);
  }

  if (result.descrizione && !els.fieldNote.value.trim()) {
    els.fieldNote.value = result.descrizione;
  }

  updateLiveImpactPreview();

  const envSummary = detectedEnvApplied ? ` · Ambiente: ${detectedEnvApplied}` : '';
  showAiFeedback(
    feedbackEl,
    result.descrizione
      ? `Stima IA${sourceLabel}${envSummary}: ${result.descrizione} — Controlla il peso e modifica i campi se necessario.`
      : `Stima IA completata${sourceLabel}${envSummary}! Controlla peso e contatori prima di salvare.`,
    'success'
  );
  showToast(`Contatori pre-compilati dall’IA${sourceLabel}.`, 'success');
}

async function handleAnalyzeWithAi() {
  if (state.photos.length === 0 || !state.auth || state.isAnalyzing) return;

  const photoCount = state.photos.length;
  const existingVals = readFormMaterials();
  const existingImpact = calculateImpact(existingVals);
  const hadManualValues = existingVals.peso_kg > 0 || existingImpact.totalPieces > 0;

  state.isAnalyzing = true;
  const idleHtml = getAnalyzeIdleHtml();
  const loadingText =
    photoCount > 1 ? `Analisi IA di ${photoCount} foto in corso...` : 'Analisi IA in corso...';
  setButtonLoading(els.btnAnalyzeAi, true, loadingText, idleHtml);
  els.aiFeedback.hidden = true;

  try {
    const result = await analyzePhotos({
      nome: state.auth.nome,
      password: state.auth.password,
      images: state.photos
    });

    state.aiCalls += photoCount;
    const sourceLabel = photoCount > 1 ? ` (${photoCount} foto)` : '';
    applyCleanupAiResult(result, {
      feedbackEl: els.aiFeedback,
      sourceLabel,
      hadManualValues
    });
  } catch (err) {
    const isRate = Boolean(err?.isRateLimit || err?.errorCode === 'AI_RATE_LIMIT');
    showAiFeedback(
      els.aiFeedback,
      err.message || 'Analisi IA non riuscita. Puoi inserire i dati manualmente.',
      isRate ? 'ratelimit' : 'error'
    );
    showToast(isRate ? 'Servizio IA momentaneamente affollato.' : 'Analisi IA non riuscita.', 'error');
  } finally {
    state.isAnalyzing = false;
    setButtonLoading(els.btnAnalyzeAi, false, '', getAnalyzeIdleHtml());
  }
}

function getEstimateBagsIdleHtml() {
  const n = state.bags.length;
  const photoCount = state.bags.filter((b) => Boolean(b.photo?.base64)).length;
  const baseLabel = n > 1 ? `Stima tutti i ${n} sacchi con IA` : 'Stima sacco con IA';
  const label = photoCount > 0 ? `${baseLabel} (+${photoCount} foto)` : baseLabel;
  return `${SVG_SPARKLE}<span>${label}</span>`;
}

function formatBagSummaryLine(bag, idx) {
  const parts = [`Sacco ${idx + 1}`, bag.contenutoTipo || 'Misto'];
  const vol = !bag.volumeUnknown ? parseIntInput(bag.volume) : 0;
  const kg = !bag.pesoUnknown ? parseDecimalInput(bag.peso) : 0;
  if (vol > 0) parts.push(`~${vol} L`);
  if (kg > 0) parts.push(formatKg(kg));
  if (vol <= 0 && kg <= 0) parts.push('Da stimare');
  if (bag.photo) parts.push('📷');
  return parts.join(' · ');
}

function updateBagsSummaryAndWeight({ syncWeightField = false } = {}) {
  const count = state.bags.length;
  let declaredKg = 0;
  let declaredCount = 0;
  let photoCount = 0;
  for (const b of state.bags) {
    if (b.photo?.base64) photoCount += 1;
    if (!b.pesoUnknown) {
      const w = parseDecimalInput(b.peso);
      if (w > 0) {
        declaredKg += w;
        declaredCount += 1;
      }
    }
  }
  declaredKg = Math.round(declaredKg * 100) / 100;

  const bagWord = count === 1 ? 'sacco' : 'sacchi';
  const badgeParts = [`${count} ${bagWord}`];
  if (photoCount > 0) badgeParts.push(`${photoCount} 📷`);
  if (declaredKg > 0) badgeParts.push(formatKg(declaredKg));
  els.bagsSummaryBadge.textContent = badgeParts.join(' · ');

  if (!state.isEstimatingBag) {
    els.btnEstimateBag.innerHTML = getEstimateBagsIdleHtml();
  }
  els.btnAddBag.disabled = count >= MAX_BAGS;

  if (syncWeightField && state.cleanupInputMode === 'bags') {
    if (declaredCount > 0) {
      els.fieldPeso.value = formatWeightForInput(declaredKg);
      state.bagWeightAutoSynced = true;
      updateLiveImpactPreview();
    } else if (state.bagWeightAutoSynced) {
      els.fieldPeso.value = '0';
      state.bagWeightAutoSynced = false;
      updateLiveImpactPreview();
    }
  }
}

async function handleBagPhotoFile(bag, idx, inputEl) {
  const file = inputEl.files && inputEl.files[0];
  if (!file) return;
  try {
    showToast(`Elaborazione foto Sacco ${idx + 1}...`, 'info');
    const processed = await processPhotoFile(file);
    bag.photo = processed;

    if (!state.hasExifDateApplied && processed.exif?.hasDate && processed.exif?.timestamp) {
      els.fieldDatetime.value = toDatetimeLocalValue(processed.exif.timestamp);
      state.hasExifDateApplied = true;
    }
    if (state.location.lat === null && processed.exif?.hasGps) {
      await applyCoordinates(processed.exif.lat, processed.exif.lng, 'exif', { autoGeocode: true });
      showToast(`Foto Sacco ${idx + 1} aggiunta! Posizione estratta dai metadati EXIF.`, 'success');
    } else {
      showToast(`Foto aggiunta al Sacco ${idx + 1} (${processed.sizeKB} KB).`, 'success');
    }

    renderBagsList();
  } catch (err) {
    showToast(err.message || 'Impossibile leggere la foto del sacco.', 'error');
  } finally {
    inputEl.value = '';
  }
}

function renderBagsList() {
  if (state.bags.length === 0) {
    const fresh = createEmptyBag();
    state.bags = [fresh];
    state.activeBagId = fresh.id;
  } else if (
    state.activeBagId !== null &&
    !state.bags.some((b) => b.id === state.activeBagId)
  ) {
    state.activeBagId = state.bags[state.bags.length - 1].id;
  }

  const total = state.bags.length;
  els.bagsList.replaceChildren(
    ...state.bags.map((bag, idx) => {
      const isOpen = bag.id === state.activeBagId;
      const bodyId = `bag-body-${bag.id}`;

      const card = document.createElement('div');
      card.className = `bag-card ${isOpen ? 'bag-card--open' : 'bag-card--collapsed'}`;
      card.dataset.bagId = String(bag.id);

      const header = document.createElement('div');
      header.className = 'bag-card__header';

      const toggleBtn = document.createElement('button');
      toggleBtn.type = 'button';
      toggleBtn.className = 'bag-card__toggle';
      toggleBtn.setAttribute('aria-expanded', String(isOpen));
      toggleBtn.setAttribute('aria-controls', bodyId);

      const summaryEl = document.createElement('span');
      summaryEl.className = 'bag-card__summary tnum';
      summaryEl.textContent = formatBagSummaryLine(bag, idx);

      const chevron = document.createElement('span');
      chevron.className = 'bag-card__chevron';
      chevron.setAttribute('aria-hidden', 'true');
      chevron.textContent = '▾';

      toggleBtn.append(summaryEl, chevron);
      toggleBtn.addEventListener('click', () => {
        state.activeBagId = isOpen ? null : bag.id;
        soundFx.playTick();
        renderBagsList();
      });

      header.append(toggleBtn);

      if (total > 1) {
        const rmBtn = document.createElement('button');
        rmBtn.type = 'button';
        rmBtn.className = 'bag-card__remove';
        rmBtn.setAttribute('aria-label', `Elimina Sacco ${idx + 1}`);
        rmBtn.title = `Elimina Sacco ${idx + 1}`;
        rmBtn.textContent = '✕';
        rmBtn.addEventListener('click', () => {
          state.bags = state.bags.filter((b) => b.id !== bag.id);
          soundFx.playError();
          if (state.activeBagId === bag.id) {
            const fallbackIdx = Math.min(idx, state.bags.length - 1);
            state.activeBagId = state.bags[fallbackIdx]?.id ?? null;
          }
          renderBagsList();
          updateBagsSummaryAndWeight({ syncWeightField: true });
        });
        header.append(rmBtn);
      }
      card.append(header);

      const body = document.createElement('div');
      body.id = bodyId;
      body.className = 'bag-card__body';
      body.hidden = !isOpen;

      const refreshSummaryHeader = () => {
        summaryEl.textContent = formatBagSummaryLine(bag, idx);
      };

      // Foto opzionale del sacco (aiuta l'IA a stimare volume e peso)
      const photoField = document.createElement('div');
      photoField.className = 'field';
      const photoLabel = document.createElement('span');
      photoLabel.className = 'field-group-label';
      photoLabel.textContent = 'Foto del sacco (opzionale)';
      const photoHint = document.createElement('p');
      photoHint.className = 'field__hint';
      photoHint.textContent = "Aiuta l'IA a stimare in modo più realistico volume e peso, soprattutto se hai segnato \"Non so\".";
      photoField.append(photoLabel, photoHint);

      if (bag.photo) {
        const preview = document.createElement('div');
        preview.className = 'bag-photo-preview';

        const thumb = document.createElement('img');
        thumb.className = 'bag-photo-thumb';
        thumb.src = bag.photo.dataUrl;
        thumb.alt = `Foto Sacco ${idx + 1}`;

        const meta = document.createElement('div');
        meta.className = 'bag-photo-meta';
        const strong = document.createElement('strong');
        strong.textContent = `Foto Sacco ${idx + 1}`;
        const sub = document.createElement('span');
        sub.className = 'tnum';
        sub.textContent = `${bag.photo.sizeKB} KB${bag.photo.exif?.hasGps ? ' · 📍 EXIF' : ''}`;
        meta.append(strong, sub);

        const removePhotoBtn = document.createElement('button');
        removePhotoBtn.type = 'button';
        removePhotoBtn.className = 'btn btn--secondary btn--sm';
        removePhotoBtn.textContent = 'Rimuovi';
        removePhotoBtn.addEventListener('click', () => {
          bag.photo = null;
          renderBagsList();
        });

        preview.append(thumb, meta, removePhotoBtn);
        photoField.append(preview);
      } else {
        const actions = document.createElement('div');
        actions.className = 'bag-photo-actions';

        const camId = `bag-photo-cam-${bag.id}`;
        const galId = `bag-photo-gal-${bag.id}`;

        const camLabel = document.createElement('label');
        camLabel.className = 'bag-photo-btn';
        camLabel.setAttribute('for', camId);
        camLabel.innerHTML = `${SVG_CAMERA}<span>Scatta</span>`;

        const camInput = document.createElement('input');
        camInput.type = 'file';
        camInput.id = camId;
        camInput.accept = 'image/*';
        camInput.setAttribute('capture', 'environment');
        camInput.className = 'sr-only';
        camInput.addEventListener('change', () => handleBagPhotoFile(bag, idx, camInput));

        const galLabel = document.createElement('label');
        galLabel.className = 'bag-photo-btn';
        galLabel.setAttribute('for', galId);
        galLabel.innerHTML = `${SVG_IMAGE}<span>Galleria</span>`;

        const galInput = document.createElement('input');
        galInput.type = 'file';
        galInput.id = galId;
        galInput.accept = 'image/*';
        galInput.className = 'sr-only';
        galInput.addEventListener('change', () => handleBagPhotoFile(bag, idx, galInput));

        actions.append(camLabel, camInput, galLabel, galInput);
        photoField.append(actions);
      }
      body.append(photoField);

      // Peso del sacco
      const pesoField = document.createElement('div');
      pesoField.className = 'field';
      const pesoTop = document.createElement('div');
      pesoTop.className = 'bag-field-top';

      const pesoLabel = document.createElement('label');
      const pesoInputId = `bag-peso-${bag.id}`;
      pesoLabel.setAttribute('for', pesoInputId);
      pesoLabel.textContent = 'Peso (kg)';

      const pesoUnknownBtn = document.createElement('button');
      pesoUnknownBtn.type = 'button';
      pesoUnknownBtn.className = 'time-chip';
      pesoUnknownBtn.setAttribute('aria-pressed', String(bag.pesoUnknown));
      pesoUnknownBtn.textContent = 'Non so';

      pesoTop.append(pesoLabel, pesoUnknownBtn);

      const pesoInput = document.createElement('input');
      pesoInput.type = 'text';
      pesoInput.id = pesoInputId;
      pesoInput.className = 'input tnum';
      pesoInput.setAttribute('inputmode', 'decimal');
      pesoInput.placeholder = 'Es. 2,5';
      pesoInput.value = bag.peso;

      pesoUnknownBtn.addEventListener('click', () => {
        bag.pesoUnknown = !bag.pesoUnknown;
        pesoUnknownBtn.setAttribute('aria-pressed', String(bag.pesoUnknown));
        if (bag.pesoUnknown) {
          bag.peso = '';
          pesoInput.value = '';
        } else {
          pesoInput.focus();
        }
        refreshSummaryHeader();
        updateBagsSummaryAndWeight({ syncWeightField: true });
      });

      pesoInput.addEventListener('input', () => {
        bag.peso = pesoInput.value;
        if (bag.peso.trim() && bag.pesoUnknown) {
          bag.pesoUnknown = false;
          pesoUnknownBtn.setAttribute('aria-pressed', 'false');
        }
        refreshSummaryHeader();
        updateBagsSummaryAndWeight({ syncWeightField: true });
      });

      pesoField.append(pesoTop, pesoInput);
      body.append(pesoField);

      // Volume / litraggio
      const volField = document.createElement('div');
      volField.className = 'field';
      const volLabel = document.createElement('label');
      const volInputId = `bag-vol-${bag.id}`;
      volLabel.setAttribute('for', volInputId);
      volLabel.textContent = 'Volume / litraggio';

      const volPresets = document.createElement('div');
      volPresets.className = 'time-filter-bar';
      volPresets.setAttribute('role', 'group');
      volPresets.setAttribute('aria-label', `Volume Sacco ${idx + 1}`);

      const volInput = document.createElement('input');
      volInput.type = 'text';
      volInput.id = volInputId;
      volInput.className = 'input tnum';
      volInput.setAttribute('inputmode', 'numeric');
      volInput.placeholder = 'Oppure inserisci i litri (es. 45)';
      volInput.value = bag.volume;

      const syncVolPresetButtons = () => {
        volPresets.querySelectorAll('button').forEach((b) => {
          const v = b.dataset.bagVol;
          const active = v === 'unknown' ? bag.volumeUnknown : (!bag.volumeUnknown && bag.volume.trim() === v);
          b.setAttribute('aria-pressed', String(active));
        });
      };

      [...BAG_VOLUME_PRESETS, 'unknown'].forEach((v) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'time-chip';
        b.dataset.bagVol = v;
        b.textContent = v === 'unknown' ? 'Non so' : `${v} L`;
        b.addEventListener('click', () => {
          bag.volumeUnknown = v === 'unknown';
          bag.volume = bag.volumeUnknown ? '' : v;
          volInput.value = bag.volume;
          syncVolPresetButtons();
          refreshSummaryHeader();
        });
        volPresets.append(b);
      });
      syncVolPresetButtons();

      volInput.addEventListener('input', () => {
        bag.volume = volInput.value;
        bag.volumeUnknown = !bag.volume.trim();
        syncVolPresetButtons();
        refreshSummaryHeader();
      });

      volField.append(volLabel, volPresets, volInput);
      body.append(volField);

      // Tipo prevalente
      const typeField = document.createElement('div');
      typeField.className = 'field';
      const typeLabel = document.createElement('span');
      typeLabel.className = 'field-group-label';
      typeLabel.textContent = 'Tipo prevalente di contenuto';
      const typeBar = document.createElement('div');
      typeBar.className = 'time-filter-bar';
      typeBar.setAttribute('role', 'group');
      typeBar.setAttribute('aria-label', `Tipo contenuto Sacco ${idx + 1}`);

      BAG_CONTENT_TYPES.forEach((t) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'time-chip';
        b.textContent = t;
        b.setAttribute('aria-pressed', String(bag.contenutoTipo === t));
        b.addEventListener('click', () => {
          bag.contenutoTipo = t;
          typeBar.querySelectorAll('button').forEach((btn) => {
            btn.setAttribute('aria-pressed', String(btn.textContent === t));
          });
          refreshSummaryHeader();
        });
        typeBar.append(b);
      });

      typeField.append(typeLabel, typeBar);
      body.append(typeField);

      // Descrizione contenuto
      const descField = document.createElement('div');
      descField.className = 'field';
      const descLabel = document.createElement('label');
      const descInputId = `bag-desc-${bag.id}`;
      descLabel.setAttribute('for', descInputId);
      descLabel.textContent = 'Descrizione contenuto';

      const descTa = document.createElement('textarea');
      descTa.id = descInputId;
      descTa.className = 'textarea';
      descTa.maxLength = 300;
      descTa.placeholder = 'Es. Sacco giallo quasi pieno di bottiglie schiacciate e vaschette...';
      descTa.value = bag.descrizione;
      descTa.addEventListener('input', () => {
        bag.descrizione = descTa.value;
      });

      descField.append(descLabel, descTa);
      body.append(descField);

      card.append(body);
      return card;
    })
  );

  updateBagsSummaryAndWeight({ syncWeightField: false });
}

function buildBagsNoteSummary() {
  if (state.cleanupInputMode !== 'bags' || state.bags.length === 0) return '';
  const parts = state.bags.map((b, idx) => {
    const volStr = !b.volumeUnknown && parseIntInput(b.volume) > 0 ? `${parseIntInput(b.volume)}L` : 'vol. n/d';
    const kgVal = !b.pesoUnknown ? parseDecimalInput(b.peso) : 0;
    const pesoStr = kgVal > 0 ? `${formatWeightForInput(kgVal)}kg` : 'peso stimato';
    const photoStr = b.photo ? ', foto' : '';
    const descPart = b.descrizione.trim() ? `: ${b.descrizione.trim()}` : '';
    return `Sacco ${idx + 1} (${volStr}, ${b.contenutoTipo}, ${pesoStr}${photoStr}${descPart})`;
  });
  return `[${state.bags.length} ${state.bags.length === 1 ? 'sacco' : 'sacchi'}] ${parts.join(' | ')}`;
}

async function handleEstimateBag() {
  if (!state.auth || state.isEstimatingBag) return;

  const normalizedBags = state.bags.map((b) => {
    const pesoKg = b.pesoUnknown ? 0 : parseDecimalInput(b.peso);
    const volumeLitri = b.volumeUnknown ? 0 : parseIntInput(b.volume);
    const descrizione = b.descrizione.trim();
    const item = {
      pesoKg,
      pesoNonSo: b.pesoUnknown || pesoKg <= 0,
      volumeLitri,
      volumeNonSo: b.volumeUnknown || volumeLitri <= 0,
      contenutoTipo: b.contenutoTipo || 'Misto',
      descrizione
    };
    if (b.photo?.base64) {
      item.imageBase64 = b.photo.base64;
      item.mimeType = b.photo.mimeType || 'image/jpeg';
    }
    return item;
  });

  const hasAnySignal = normalizedBags.some(
    (b) => b.pesoKg > 0 || b.volumeLitri > 0 || b.descrizione.length >= 3 || Boolean(b.imageBase64)
  );
  if (!hasAnySignal) {
    showAiFeedback(
      els.bagAiFeedback,
      'Aggiungi una foto oppure compila peso, volume o una breve descrizione su almeno un sacco per avviare la stima IA.',
      'warning'
    );
    return;
  }

  const existingVals = readFormMaterials();
  const existingImpact = calculateImpact(existingVals);
  const hadManualValues = existingVals.peso_kg > 0 || existingImpact.totalPieces > 0;

  state.isEstimatingBag = true;
  const bagCount = normalizedBags.length;
  const photoCount = normalizedBags.filter((b) => Boolean(b.imageBase64)).length;
  const loadingText =
    bagCount > 1
      ? `Stima IA di ${bagCount} sacchi${photoCount > 0 ? ` (${photoCount} foto)` : ''}...`
      : `Stima sacco${photoCount > 0 ? ' con foto' : ''} in corso...`;
  setButtonLoading(els.btnEstimateBag, true, loadingText, getEstimateBagsIdleHtml());
  els.bagAiFeedback.hidden = true;

  try {
    const result = await estimateBags({
      nome: state.auth.nome,
      password: state.auth.password,
      bags: normalizedBags
    });

    state.aiCalls += 1;
    state.bagWeightAutoSynced = false;
    const sourceSuffix =
      bagCount > 1
        ? ` (${bagCount} sacchi${photoCount > 0 ? `, ${photoCount} foto` : ''})`
        : (photoCount > 0 ? ' (Sacco + foto)' : ' (Sacco)');
    applyCleanupAiResult(result, {
      feedbackEl: els.bagAiFeedback,
      sourceLabel: sourceSuffix,
      hadManualValues
    });
  } catch (err) {
    const isRate = Boolean(err?.isRateLimit || err?.errorCode === 'AI_RATE_LIMIT');
    showAiFeedback(
      els.bagAiFeedback,
      err.message || 'Stima IA non riuscita. Puoi compilare i contatori a mano.',
      isRate ? 'ratelimit' : 'error'
    );
    showToast(isRate ? 'Servizio IA momentaneamente affollato.' : 'Stima sacchi non riuscita.', 'error');
  } finally {
    state.isEstimatingBag = false;
    setButtonLoading(els.btnEstimateBag, false, '', getEstimateBagsIdleHtml());
  }
}

/* ==========================================================================
   Form Counters, Weight & Live Impact Preview (con Bilancio Netto IA)
   ========================================================================== */

function readFormMaterials() {
  return {
    peso_kg: parseDecimalInput(els.fieldPeso.value),
    plastica: parseIntInput(els.countPlastica.value),
    metallo: parseIntInput(els.countMetallo.value),
    vetro: parseIntInput(els.countVetro.value),
    mozziconi: parseIntInput(els.countMozziconi.value),
    indifferenziato: parseIntInput(els.countIndifferenziato.value)
  };
}

function renderNetBalancePanel({
  co2Kg,
  waterLiters,
  aiCalls,
  avoidedEl,
  aiLabelEl,
  aiCostEl,
  netEl,
  badgeEl = null
}) {
  const net = calculateNetImpact({ co2Kg, waterLiters, aiCalls });
  const calls = net.ai.aiCalls;

  if (badgeEl) {
    badgeEl.textContent = `${formatInt(calls)} ${calls === 1 ? 'analisi IA' : 'analisi IA'}`;
  }

  avoidedEl.textContent = `${formatCo2Smart(net.avoidedCo2Kg, { signed: true })} · ~+${formatWaterSmart(net.avoidedWaterLiters)}`;
  avoidedEl.classList.toggle('ai-balance-val--positive', net.avoidedCo2Kg >= 0);
  avoidedEl.classList.toggle('ai-balance-val--negative', net.avoidedCo2Kg < 0);

  if (calls === 0) {
    aiLabelEl.textContent = 'Costo stimato analisi IA (0 analisi)';
    aiCostEl.textContent = '0 g CO₂e · 0 mL';
  } else {
    aiLabelEl.textContent = `Costo stimato analisi IA (${formatInt(calls)} analisi)`;
    aiCostEl.textContent = `−${formatCo2Grams(net.ai.co2Grams)} · −${formatWaterMl(net.ai.waterMl)}`;
  }

  netEl.textContent = `${formatCo2Smart(net.netCo2Kg, { signed: true })} · ~${formatWaterSmart(net.netWaterLiters, { signed: true })}`;
  netEl.classList.toggle('ai-balance-val--negative', net.netCo2Kg < 0);
}

function updateLiveImpactPreview() {
  const vals = readFormMaterials();
  const impact = calculateImpact(vals);
  const eq = calculateEquivalences({
    totalKg: vals.peso_kg,
    totalPlastica: vals.plastica,
    co2Kg: impact.co2_kg,
    waterLiters: impact.acqua_litri
  });

  els.totalPiecesBadge.textContent = `${formatInt(impact.totalPieces)} ${impact.totalPieces === 1 ? 'pezzo' : 'pezzi'}`;
  els.previewCo2.textContent = formatCo2(impact.co2_kg, { signed: true });
  els.previewCo2.classList.toggle('is-negative', impact.co2_kg < 0);
  els.previewCo2Eq.textContent =
    impact.co2_kg < 0
      ? 'Malus smaltimento indiff.'
      : `≈ ${formatInt(eq.carKmAvoided)} km auto evitati`;
  els.previewWater.textContent = `~${formatLiters(impact.acqua_litri)}`;
  els.previewWaterEq.textContent =
    eq.bathtubsEquivalent >= 2
      ? `≈ ${formatInt(eq.bathtubsEquivalent)} vasche`
      : `≈ ${formatInt(eq.showersEquivalent)} docce`;

  // Totali sempre visibili sotto la lista accordion dei sacchi
  els.bagsLiveWeight.textContent = formatKg(vals.peso_kg);
  els.bagsLivePieces.textContent = `${formatInt(impact.totalPieces)} pz`;
  els.bagsLiveImpact.textContent = `${formatCo2(impact.co2_kg, { signed: true })} · ~${formatLiters(impact.acqua_litri)}`;
  els.bagsLiveAi.textContent = `${formatInt(state.aiCalls)} IA`;

  renderNetBalancePanel({
    co2Kg: impact.co2_kg,
    waterLiters: impact.acqua_litri,
    aiCalls: state.aiCalls,
    avoidedEl: els.previewBalAvoided,
    aiLabelEl: els.previewBalAiLabel,
    aiCostEl: els.previewBalAiCost,
    netEl: els.previewBalNet
  });
}

function resetBagInputs() {
  const fresh = createEmptyBag();
  state.bags = [fresh];
  state.activeBagId = fresh.id;
  state.bagWeightAutoSynced = false;
  els.bagAiFeedback.hidden = true;
  renderBagsList();
}

function resetCleanupForm() {
  els.cleanupForm.reset();
  clearPhotoState();
  resetBagInputs();
  renderHazardBanner(els.cleanupHazardBanner, els.cleanupHazardList, []);
  cleanupPlaceAutocomplete?.cancelPending();
  state.editingCleanupId = null;
  state.aiCalls = 0;
  state.location = { lat: null, lng: null, source: null };
  updateLocationUI();
  els.gpsDeniedBox.hidden = true;
  els.editCleanupBanner.hidden = true;
  els.btnSaveCleanup.innerHTML = '<span>Salva Raccolta</span>';
  els.fieldLuogo.value = '';
  els.fieldPeso.value = '0';
  els.countPlastica.value = '0';
  els.countMetallo.value = '0';
  els.countVetro.value = '0';
  els.countMozziconi.value = '0';
  els.countIndifferenziato.value = '0';
  els.fieldNote.value = '';
  els.fieldDatetime.value = toDatetimeLocalValue(new Date());
  els.saveErrorBox.hidden = true;
  setCleanupInputMode('photo');
  if (state.newEntryMode === 'cleanup') {
    els.headingNew.textContent = 'Nuova Raccolta';
    els.headingNewSubtitle.textContent = 'Foto, sacchi chiusi o inserimento manuale.';
  }
  updateLiveImpactPreview();
}

function startEditCleanup(cleanup) {
  if (!cleanup || !cleanup.id) return;
  resetCleanupForm();
  state.editingCleanupId = cleanup.id;
  state.aiCalls = Number(cleanup.aiCalls) || 0;
  setNewEntryMode('cleanup');
  setCleanupInputMode(cleanup.modalita === 'Sacchi' ? 'bags' : 'photo');

  els.editCleanupBannerText.textContent = `${cleanup.luogo} · ${formatDateTime(cleanup.timestamp)}`;
  els.editCleanupBanner.hidden = false;
  els.headingNew.textContent = 'Modifica Raccolta';
  els.headingNewSubtitle.textContent = 'Aggiorna i campi desiderati e salva le modifiche.';
  els.btnSaveCleanup.innerHTML = '<span>Salva modifiche</span>';

  els.fieldLuogo.value = cleanup.luogo || '';
  if (cleanup.lat !== null && cleanup.lng !== null) {
    state.location = { lat: cleanup.lat, lng: cleanup.lng, source: 'manual' };
  } else {
    state.location = { lat: null, lng: null, source: null };
  }
  updateLocationUI();

  els.fieldDatetime.value = toDatetimeLocalValue(cleanup.timestamp || new Date());
  els.fieldPeso.value = formatWeightForInput(cleanup.peso_kg);
  els.countPlastica.value = String(cleanup.plastica || 0);
  els.countMetallo.value = String(cleanup.metallo || 0);
  els.countVetro.value = String(cleanup.vetro || 0);
  els.countMozziconi.value = String(cleanup.mozziconi || 0);
  els.countIndifferenziato.value = String(cleanup.indifferenziato || 0);
  els.fieldNote.value = cleanup.note || '';

  const radio = els.cleanupForm.querySelector(`input[name="ambiente"][value="${CSS.escape(cleanup.ambiente)}"]`);
  if (radio) radio.checked = true;

  updateLiveImpactPreview();
  switchView('new', true);
  showToast('Raccolta caricata in modalità modifica.', 'info');
}

function cancelEditCleanup() {
  resetCleanupForm();
  showToast('Modifica annullata.', 'info');
}

function openDeleteCleanupDialog(cleanup) {
  if (!cleanup || !cleanup.id) return;
  state.pendingDeleteCleanupId = cleanup.id;
  els.deleteCleanupSummary.textContent = `Vuoi eliminare definitivamente la raccolta a "${cleanup.luogo}" (${formatKg(cleanup.peso_kg)}) del ${formatDateTime(cleanup.timestamp)}?`;
  els.deleteCleanupDialog.showModal();
}

async function confirmDeleteCleanup() {
  const targetId = state.pendingDeleteCleanupId;
  if (!targetId || !state.auth) return;

  const idleHtml = 'Elimina';
  setButtonLoading(els.btnConfirmDeleteCleanup, true, 'Elimino...', idleHtml);

  try {
    await deleteCleanup({
      nome: state.auth.nome,
      password: state.auth.password,
      id: targetId
    });

    state.cleanups = state.cleanups.filter((c) => c.id !== targetId);
    saveCachedCleanups(state.cleanups);
    if (state.editingCleanupId === targetId) {
      resetCleanupForm();
    }
    state.pendingDeleteCleanupId = null;
    els.deleteCleanupDialog.close();
    renderActiveDataView();
    showToast('Raccolta eliminata definitivamente.', 'success');
  } catch (err) {
    showToast(err.message || 'Impossibile eliminare la raccolta.', 'error');
  } finally {
    setButtonLoading(els.btnConfirmDeleteCleanup, false, '', idleHtml);
  }
}

async function handleSaveCleanup(event) {
  event.preventDefault();
  if (!state.auth || state.isSaving) return;

  els.saveErrorBox.hidden = true;
  const vals = readFormMaterials();
  const impact = calculateImpact(vals);

  if (vals.peso_kg <= 0 && impact.totalPieces <= 0) {
    els.saveErrorBox.textContent =
      'Inserisci almeno il peso in kg (dal dinamometro) oppure il conteggio di almeno un materiale raccolto.';
    els.saveErrorBox.hidden = false;
    els.fieldPeso.focus();
    return;
  }

  const envChecked = els.cleanupForm.querySelector('input[name="ambiente"]:checked');
  const ambiente = envChecked ? envChecked.value : 'Bosco/Sentiero';

  const dtVal = els.fieldDatetime.value;
  const parsedDate = dtVal ? new Date(dtVal) : new Date();
  const dataOra = Number.isNaN(parsedDate.getTime())
    ? new Date().toISOString()
    : parsedDate.toISOString();

  const luogo =
    els.fieldLuogo.value.trim() ||
    (state.location.lat !== null && state.location.lng !== null
      ? `${state.location.lat.toFixed(4)}, ${state.location.lng.toFixed(4)}`
      : ambiente);

  const isEditing = Boolean(state.editingCleanupId);
  const editId = state.editingCleanupId;

  let finalNote = els.fieldNote.value.trim();
  if (state.cleanupInputMode === 'bags' && !isEditing) {
    const bagsSummary = buildBagsNoteSummary();
    if (bagsSummary && !finalNote.includes('[') && finalNote.length < 300) {
      finalNote = finalNote ? `${finalNote} — ${bagsSummary}` : bagsSummary;
    }
  }

  const data = {
    dataOra,
    latitudine: state.location.lat,
    longitudine: state.location.lng,
    luogo,
    ambiente,
    pesoKg: Math.round(vals.peso_kg * 100) / 100,
    plasticaPz: vals.plastica,
    metalloPz: vals.metallo,
    vetroPz: vals.vetro,
    mozziconiPz: vals.mozziconi,
    indifferenziatoPz: vals.indifferenziato,
    co2RisparmiataKg: impact.co2_kg,
    acquaSalvataLitri: impact.acqua_litri,
    chiamateIA: state.aiCalls,
    modalita: state.cleanupInputMode === 'bags' ? 'Sacchi' : 'Foto/Manuale',
    note: finalNote
  };

  state.isSaving = true;
  const idleHtml = isEditing ? '<span>Salva modifiche</span>' : '<span>Salva Raccolta</span>';
  setButtonLoading(els.btnSaveCleanup, true, isEditing ? 'Aggiornamento...' : 'Salvataggio in corso...', idleHtml);

  try {
    if (isEditing) {
      await updateCleanup({
        nome: state.auth.nome,
        password: state.auth.password,
        id: editId,
        data
      });

      const updatedRecord = normalizeCleanupRecord({
        ...data,
        ID: editId,
        Utente: state.auth.nome
      });
      state.cleanups = state.cleanups.map((c) => (c.id === editId ? updatedRecord : c));
      saveCachedCleanups(state.cleanups);
      resetCleanupForm();
      showToast('Raccolta aggiornata con successo!', 'success');
      switchView('personal', true);
      refreshCleanups({ silent: true });
    } else {
      const savedRes = await saveCleanup({
        nome: state.auth.nome,
        password: state.auth.password,
        data
      });

      const optimisticRecord = normalizeCleanupRecord({
        ...data,
        ID: savedRes?.id || `RC-${Date.now()}`,
        Utente: state.auth.nome
      });
      state.cleanups = [optimisticRecord, ...state.cleanups];
      saveCachedCleanups(state.cleanups);

      resetCleanupForm();
      soundFx.playSaveCleanup();
      triggerCelebrationFx(els.btnSaveCleanup);
      showToast('Raccolta salvata!', 'success');
      switchView('personal', true);
      refreshCleanups({ silent: true });
    }
  } catch (err) {
    els.saveErrorBox.textContent = err.message || 'Impossibile salvare la raccolta. Controlla la connessione e riprova.';
    els.saveErrorBox.hidden = false;
    showToast('Errore nel salvataggio.', 'error');
  } finally {
    state.isSaving = false;
    setButtonLoading(els.btnSaveCleanup, false, '', state.editingCleanupId ? '<span>Salva modifiche</span>' : '<span>Salva Raccolta</span>');
  }
}

/* ==========================================================================
   Segnalazioni (Rifiuti non raccolti) — Form, IA & Invio
   ========================================================================== */

function renderReportPhotosUI() {
  const photos = state.reportPhotos;
  const count = photos.length;

  if (count === 0) {
    els.reportPhotoGrid.replaceChildren();
    els.reportPhotoPreviewBox.hidden = true;
    els.reportExifBadge.hidden = true;
    return;
  }

  els.reportPhotoGrid.classList.toggle('photo-grid--single', count === 1);
  els.reportPhotoGrid.replaceChildren(
    ...photos.map((photo, idx) => {
      const card = document.createElement('div');
      card.className = 'photo-thumb';

      const img = document.createElement('img');
      img.className = 'photo-preview-img';
      img.src = photo.dataUrl;
      img.alt = `Foto segnalazione ${idx + 1} di ${count}`;

      const badge = document.createElement('span');
      badge.className = 'photo-thumb__badge tnum';
      badge.textContent = photo.exif?.hasGps ? `#${idx + 1} · 📍` : `#${idx + 1}`;

      const sizeBadge = document.createElement('span');
      sizeBadge.className = 'photo-thumb__size tnum';
      sizeBadge.textContent = `${photo.sizeKB} KB`;

      const removeBtn = document.createElement('button');
      removeBtn.type = 'button';
      removeBtn.className = 'photo-thumb__remove';
      removeBtn.setAttribute('aria-label', `Rimuovi foto segnalazione ${idx + 1}`);
      removeBtn.textContent = '✕';
      removeBtn.addEventListener('click', () => {
        state.reportPhotos = state.reportPhotos.filter((p) => p.id !== photo.id);
        renderReportPhotosUI();
      });

      card.append(img, badge, sizeBadge, removeBtn);
      return card;
    })
  );

  const totalKB = photos.reduce((sum, p) => sum + (p.sizeKB || 0), 0);
  els.reportPhotoMeta.textContent =
    count === 1
      ? `1/${MAX_PHOTOS} foto · ${totalKB} KB`
      : `${count}/${MAX_PHOTOS} foto · ${totalKB} KB totali`;
  els.btnRemoveReportPhotos.textContent = count === 1 ? 'Rimuovi' : 'Rimuovi tutte';
  els.reportPhotoPreviewBox.hidden = false;

  const anyGps = photos.some((p) => p.exif?.hasGps);
  els.reportExifBadge.textContent = anyGps ? `${count}/${MAX_PHOTOS} · EXIF GPS` : `${count}/${MAX_PHOTOS} foto`;
  els.reportExifBadge.className = anyGps ? 'card__badge card__badge--water' : 'card__badge card__badge--amber';
  els.reportExifBadge.hidden = false;
}

async function handleReportPhotosSelected(event) {
  const inputEl = event.target;
  const files = Array.from(inputEl.files || []);
  if (files.length === 0) return;

  try {
    const remaining = MAX_PHOTOS - state.reportPhotos.length;
    if (remaining <= 0) {
      showToast(`Massimo ${MAX_PHOTOS} foto per segnalazione.`, 'error');
      return;
    }

    const filesToProcess = files.slice(0, remaining);
    const hadBefore = state.reportPhotos.length > 0;
    const newlyAdded = [];

    for (const file of filesToProcess) {
      try {
        const processed = await processPhotoFile(file);
        const item = { id: nextPhotoId++, ...processed };
        state.reportPhotos.push(item);
        newlyAdded.push(item);
        renderReportPhotosUI();
      } catch (err) {
        console.warn('Errore foto segnalazione:', err);
      }
    }

    if (newlyAdded.length === 0) {
      showToast('Impossibile leggere le immagini selezionate.', 'error');
      return;
    }

    const withGps = newlyAdded.find((p) => p.exif?.hasGps);
    if (state.reportLocation.lat === null && withGps) {
      await applyReportCoordinates(withGps.exif.lat, withGps.exif.lng, 'exif', { autoGeocode: true });
      showToast('Coordinate segnalazione estratte dalla foto!', 'success');
    } else if (!hadBefore && state.reportLocation.lat === null) {
      await triggerReportBrowserGps({ silent: false });
    }
  } finally {
    inputEl.value = '';
  }
}

function findPredefinedEquipmentMatch(raw) {
  const norm = String(raw || '').trim().toLowerCase();
  if (!norm) return null;
  for (const preset of PREDEFINED_REPORT_EQUIPMENT) {
    const pLower = preset.toLowerCase();
    if (pLower === norm) return preset;
  }
  // Corrispondenze mirate solo per sinonimi reali delle voci predefinite
  if (norm.includes('antitaglio')) return 'Guanti antitaglio';
  if (norm.includes('monouso') && norm.includes('guant')) return 'Guanti monouso';
  if (norm.includes('guant') && (norm.includes('lavoro') || norm.includes('spess') || norm.includes('robust'))) return 'Guanti da lavoro spessi';
  if (/^sacchi(?:\s+(?:pesanti|robusti|resistenti|spazzatura|neri|grandi|110\s*l))?$/.test(norm)) return 'Sacchi pesanti';
  if (norm.includes('pinz')) return 'Pinza raccoglitrice';
  if (norm.includes('stival')) return 'Stivali impermeabili';
  if (norm.includes('scarp') || norm.includes('trekking')) return 'Scarpe chiuse / da trekking';
  if (norm.includes('carriol') || norm.includes('carrell')) return 'Carriola / carrello';
  if (norm.includes('scop') && norm.includes('palett')) return 'Scopa e paletta';
  if (/^(?:auto|furgone|auto\s*\/\s*furgone)$/.test(norm)) return 'Auto / furgone';
  return null;
}

function renderReportEquipmentUI() {
  els.reportEquipmentPredefined.replaceChildren(
    ...PREDEFINED_REPORT_EQUIPMENT.map((label) => {
      const selected = state.reportSelectedPredefined.has(label);
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'equip-pill';
      btn.setAttribute('aria-pressed', String(selected));
      btn.textContent = selected ? `✓ ${label}` : label;
      btn.addEventListener('click', () => {
        if (state.reportSelectedPredefined.has(label)) {
          state.reportSelectedPredefined.delete(label);
        } else {
          state.reportSelectedPredefined.add(label);
        }
        soundFx.playTick();
        renderReportEquipmentUI();
      });
      return btn;
    })
  );

  els.reportEquipmentCustom.replaceChildren(
    ...state.reportCustomEquipment.map((label) => {
      const pill = document.createElement('span');
      pill.className = 'equip-pill equip-pill--custom';

      const txt = document.createElement('span');
      txt.textContent = `✓ ${label}`;

      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'equip-pill__del';
      delBtn.setAttribute('aria-label', `Elimina ${label}`);
      delBtn.textContent = '×';
      delBtn.addEventListener('click', () => {
        state.reportCustomEquipment = state.reportCustomEquipment.filter((x) => x !== label);
        renderReportEquipmentUI();
      });

      pill.append(txt, delBtn);
      return pill;
    })
  );
}

function addCustomEquipmentItem(raw) {
  const clean = String(raw || '').trim();
  if (!clean) return;
  const presetMatch = findPredefinedEquipmentMatch(clean);
  if (presetMatch && presetMatch.toLowerCase() === clean.toLowerCase()) {
    state.reportSelectedPredefined.add(presetMatch);
  } else {
    const exists = state.reportCustomEquipment.some((x) => x.toLowerCase() === clean.toLowerCase());
    if (!exists) {
      state.reportCustomEquipment.push(clean);
    }
  }
  renderReportEquipmentUI();
}

function applyAiEquipmentList(aiList) {
  const list = Array.isArray(aiList) ? aiList : [];
  for (const rawItem of list) {
    const clean = String(rawItem || '').trim();
    if (!clean) continue;
    const match = findPredefinedEquipmentMatch(clean);
    if (match) {
      state.reportSelectedPredefined.add(match);
    } else {
      const exists = state.reportCustomEquipment.some((x) => x.toLowerCase() === clean.toLowerCase());
      if (!exists) {
        state.reportCustomEquipment.push(clean);
      }
    }
  }
  renderReportEquipmentUI();
}

function getSelectedReportEquipment() {
  return [
    ...PREDEFINED_REPORT_EQUIPMENT.filter((x) => state.reportSelectedPredefined.has(x)),
    ...state.reportCustomEquipment
  ];
}

function closeCustomEquipInline() {
  els.customEquipInline.hidden = true;
  els.inputCustomEquip.value = '';
  els.btnOpenCustomEquip.setAttribute('aria-expanded', 'false');
}

async function handleAnalyzeReport() {
  if (!state.auth || state.isAnalyzingReport) return;
  const userDesc = els.fieldReportDesc.value.trim();
  if (state.reportPhotos.length === 0 && userDesc.length < 3) {
    showAiFeedback(
      els.reportAiFeedback,
      'Aggiungi almeno una foto oppure scrivi una breve descrizione del rifiuto per avviare l’analisi IA.',
      'warning'
    );
    return;
  }

  state.isAnalyzingReport = true;
  const idleHtml = `${SVG_SPARKLE}<span>Analizza segnalazione con IA</span>`;
  setButtonLoading(els.btnAnalyzeReport, true, 'Analisi segnalazione IA...', idleHtml);
  els.reportAiFeedback.hidden = true;

  try {
    const result = await analyzeReport({
      nome: state.auth.nome,
      password: state.auth.password,
      images: state.reportPhotos,
      descrizione: userDesc
    });

    state.reportAiCalls += Math.max(1, state.reportPhotos.length);
    state.reportHazards = result.materialiPericolosi || [];
    renderHazardBanner(els.reportHazardBanner, els.reportHazardList, state.reportHazards);

    if (result.contieneRifiuti === false) {
      showAiFeedback(
        els.reportAiFeedback,
        `L'IA non ha rilevato rifiuti da recuperare${result.descrizione ? ` (${result.descrizione})` : ''}.`,
        'warning'
      );
      return;
    }

    if (result.descrizione) {
      els.fieldReportDesc.value = result.descrizione;
    }
    if (result.attrezzaturaConsigliata.length > 0) {
      applyAiEquipmentList(result.attrezzaturaConsigliata);
    }

    showAiFeedback(
      els.reportAiFeedback,
      'Analisi completata! Descrizione e pillole attrezzatura sono state aggiornate (puoi attivarle, disattivarle o eliminarle liberamente).',
      'success'
    );
    showToast('Segnalazione analizzata dall’IA.', 'success');
  } catch (err) {
    const isRate = Boolean(err?.isRateLimit || err?.errorCode === 'AI_RATE_LIMIT');
    showAiFeedback(
      els.reportAiFeedback,
      err.message || 'Analisi IA non riuscita. Compila la descrizione manualmente.',
      isRate ? 'ratelimit' : 'error'
    );
    showToast(isRate ? 'Servizio IA momentaneamente affollato.' : 'Analisi segnalazione non riuscita.', 'error');
  } finally {
    state.isAnalyzingReport = false;
    setButtonLoading(els.btnAnalyzeReport, false, '', idleHtml);
  }
}

function resetReportForm() {
  els.reportForm.reset();
  state.reportPhotos = [];
  state.reportAiCalls = 0;
  state.reportHazards = [];
  state.reportSelectedPredefined = new Set();
  state.reportCustomEquipment = [];
  state.reportLocation = { lat: null, lng: null, source: null };
  reportPlaceAutocomplete?.cancelPending();
  renderReportPhotosUI();
  updateReportLocationUI();
  renderHazardBanner(els.reportHazardBanner, els.reportHazardList, []);
  renderReportEquipmentUI();
  closeCustomEquipInline();
  els.reportAiFeedback.hidden = true;
  els.reportGpsDeniedBox.hidden = true;
  els.reportSaveError.hidden = true;
}

async function handleSaveReport(event) {
  event.preventDefault();
  if (!state.auth || state.isSavingReport) return;

  els.reportSaveError.hidden = true;
  const descrizione = els.fieldReportDesc.value.trim();
  if (descrizione.length < 3) {
    els.reportSaveError.textContent = 'Inserisci una breve descrizione dei rifiuti da segnalare (almeno 3 caratteri).';
    els.reportSaveError.hidden = false;
    els.fieldReportDesc.focus();
    return;
  }

  const luogo =
    els.fieldReportLuogo.value.trim() ||
    (state.reportLocation.lat !== null && state.reportLocation.lng !== null
      ? `${state.reportLocation.lat.toFixed(4)}, ${state.reportLocation.lng.toFixed(4)}`
      : 'Località non indicata');

  const equipmentArr = getSelectedReportEquipment();

  const data = {
    dataOra: new Date().toISOString(),
    latitudine: state.reportLocation.lat,
    longitudine: state.reportLocation.lng,
    luogo,
    descrizione,
    attrezzaturaConsigliata: equipmentArr,
    materialiPericolosi: state.reportHazards,
    chiamateIA: state.reportAiCalls,
    note: els.fieldReportNote.value.trim()
  };

  state.isSavingReport = true;
  const idleHtml = '<span>Invia Segnalazione</span>';
  setButtonLoading(els.btnSaveReport, true, 'Invio segnalazione...', idleHtml);

  try {
    const res = await saveReport({
      nome: state.auth.nome,
      password: state.auth.password,
      data
    });

    const optimisticReport = normalizeReportRecord({
      ID: res?.id || `SG-${Date.now()}`,
      DataOra: data.dataOra,
      Utente: state.auth.nome,
      Latitudine: data.latitudine,
      Longitudine: data.longitudine,
      Luogo: data.luogo,
      Descrizione: data.descrizione,
      Stato: 'Aperta',
      AttrezzaturaConsigliata: data.attrezzaturaConsigliata,
      MaterialiPericolosi: data.materialiPericolosi,
      ChiamateIA: data.chiamateIA,
      Note: data.note
    });
    state.reports = [optimisticReport, ...state.reports];
    saveCachedReports(state.reports);
    updateOpenReportsBadge();

    resetReportForm();
    state.communityTab = 'reports';
    soundFx.playSaveReport();
    triggerReportRadarFx();
    showToast('Segnalazione inviata!', 'success');
    switchView('community', true);
    refreshCleanups({ silent: true });
  } catch (err) {
    els.reportSaveError.textContent = err.message || 'Impossibile inviare la segnalazione.';
    els.reportSaveError.hidden = false;
    showToast('Errore invio segnalazione.', 'error');
  } finally {
    state.isSavingReport = false;
    setButtonLoading(els.btnSaveReport, false, '', idleHtml);
  }
}

/* ==========================================================================
   Manual Map Picker Dialog (Leaflet — condiviso tra Raccolta e Segnalazione)
   ========================================================================== */

function openMapPicker(target = 'cleanup') {
  state.mapPickerTarget = target === 'report' ? 'report' : 'cleanup';
  const focusInput = state.mapPickerTarget === 'report' ? els.fieldReportLuogo : els.fieldLuogo;
  const loc = state.mapPickerTarget === 'report' ? state.reportLocation : state.location;

  if (!window.L) {
    showToast('Libreria mappa non disponibile offline. Digita il nome del luogo qui sotto.', 'error');
    focusInput.focus();
    return;
  }

  pickerTempCoords =
    loc.lat !== null && loc.lng !== null
      ? { lat: loc.lat, lng: loc.lng }
      : null;

  els.btnConfirmPicker.disabled = !pickerTempCoords;
  els.pickerCoordsLabel.textContent = pickerTempCoords
    ? `${pickerTempCoords.lat.toFixed(5)}, ${pickerTempCoords.lng.toFixed(5)}`
    : 'Tocca la mappa per scegliere';

  els.mapPickerDialog.showModal();

  window.setTimeout(() => {
    const startCenter = pickerTempCoords
      ? [pickerTempCoords.lat, pickerTempCoords.lng]
      : [42.5, 12.5];
    const startZoom = pickerTempCoords ? 14 : 5;

    if (!pickerMap) {
      pickerMap = window.L.map(els.pickerMapEl, { zoomControl: true }).setView(startCenter, startZoom);
      window.L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '&copy; OpenStreetMap',
        maxZoom: 19
      }).addTo(pickerMap);

      pickerMap.on('click', (e) => {
        const { lat, lng } = e.latlng;
        pickerTempCoords = {
          lat: Number(lat.toFixed(6)),
          lng: Number(lng.toFixed(6))
        };
        if (pickerMarker) {
          pickerMarker.setLatLng([lat, lng]);
        } else {
          pickerMarker = window.L.marker([lat, lng]).addTo(pickerMap);
        }
        els.pickerCoordsLabel.textContent = `${pickerTempCoords.lat.toFixed(5)}, ${pickerTempCoords.lng.toFixed(5)}`;
        els.btnConfirmPicker.disabled = false;
      });
    } else {
      pickerMap.setView(startCenter, startZoom);
      if (pickerTempCoords) {
        if (pickerMarker) {
          pickerMarker.setLatLng([pickerTempCoords.lat, pickerTempCoords.lng]);
        } else {
          pickerMarker = window.L.marker([pickerTempCoords.lat, pickerTempCoords.lng]).addTo(pickerMap);
        }
      } else if (pickerMarker) {
        pickerMarker.remove();
        pickerMarker = null;
      }
    }

    pickerMap.invalidateSize();
  }, 60);
}

/* ==========================================================================
   Time Period Filtering & Personal / Community Views Rendering
   ========================================================================== */

const TIME_PERIOD_LABELS = {
  today: 'Oggi',
  week: 'Questa settimana',
  month: 'Questo mese',
  year: "Quest'anno",
  all: 'Sempre'
};

function getPeriodStartMs(period, now = new Date()) {
  if (!period || period === 'all') return null;
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);

  if (period === 'today') {
    return start.getTime();
  }
  if (period === 'week') {
    // Settimana europea: da Lunedì 00:00
    const daysSinceMonday = (start.getDay() + 6) % 7;
    start.setDate(start.getDate() - daysSinceMonday);
    return start.getTime();
  }
  if (period === 'month') {
    return new Date(now.getFullYear(), now.getMonth(), 1, 0, 0, 0, 0).getTime();
  }
  if (period === 'year') {
    return new Date(now.getFullYear(), 0, 1, 0, 0, 0, 0).getTime();
  }
  return null;
}

function sortByNewestFirst(records) {
  return [...records].sort((a, b) => {
    const ta = Date.parse(a?.timestamp);
    const tb = Date.parse(b?.timestamp);
    const va = Number.isFinite(ta) ? ta : -Infinity;
    const vb = Number.isFinite(tb) ? tb : -Infinity;
    return vb - va;
  });
}

function filterRecordsByPeriod(records, period) {
  const startMs = getPeriodStartMs(period);
  if (startMs === null) return sortByNewestFirst(records);
  return sortByNewestFirst(
    records.filter((r) => {
      const ts = Date.parse(r.timestamp);
      return Number.isFinite(ts) && ts >= startMs;
    })
  );
}

function getPersonalCleanups() {
  const me = (state.auth?.nome || '').trim().toLowerCase();
  return state.cleanups.filter((c) => c.nome.trim().toLowerCase() === me);
}

function getFilteredPersonalCleanups() {
  return filterRecordsByPeriod(getPersonalCleanups(), state.personalTimeFilter);
}

function getPersonalReports() {
  const me = (state.auth?.nome || '').trim().toLowerCase();
  return state.reports.filter((r) => r.nome.trim().toLowerCase() === me);
}

function getFilteredPersonalReports() {
  return filterRecordsByPeriod(getPersonalReports(), state.personalTimeFilter);
}

function getFilteredCommunityCleanups() {
  return filterRecordsByPeriod(state.cleanups, state.communityTimeFilter);
}

function syncTimeFilterChips(scope, activePeriod) {
  const bar = document.querySelector(`.time-filter-bar[data-time-scope="${scope}"]`);
  if (!bar) return;
  bar.querySelectorAll('.time-chip').forEach((btn) => {
    btn.setAttribute('aria-pressed', String(btn.dataset.period === activePeriod));
  });
}

function computeSummaryStats(cleanups) {
  let totalKg = 0;
  let totalCo2 = 0;
  let totalWater = 0;
  let totalPieces = 0;
  let totalPlastica = 0;
  let totalMozziconi = 0;
  let totalAiCalls = 0;
  const participants = new Set();

  for (const c of cleanups) {
    totalKg += c.peso_kg;
    totalCo2 += c.co2_kg;
    totalWater += c.acqua_litri;
    totalPlastica += c.plastica;
    totalMozziconi += c.mozziconi;
    totalAiCalls += Number(c.aiCalls) || 0;
    totalPieces += c.plastica + c.metallo + c.vetro + c.mozziconi + c.indifferenziato;
    if (c.nome) participants.add(c.nome.trim().toLowerCase());
  }

  const eq = calculateEquivalences({
    totalKg,
    totalPlastica,
    co2Kg: totalCo2,
    waterLiters: totalWater
  });

  return {
    totalKg,
    totalCo2,
    totalWater,
    totalPieces,
    totalPlastica,
    totalMozziconi,
    totalAiCalls,
    participantCount: participants.size,
    eq
  };
}

function renderActiveDataView() {
  if (state.activeView === 'personal') {
    renderPersonalView();
  } else if (state.activeView === 'community') {
    renderCommunityView();
  }
}

function updateHeroTrio({
  waterFillEl,
  co2CardEl,
  kgEl,
  countEl,
  waterEl,
  waterSubEl,
  co2El,
  co2SubEl,
  stats,
  recordCount,
  isCommunity = false
}) {
  const net = calculateNetImpact({
    co2Kg: stats.totalCo2,
    waterLiters: stats.totalWater,
    aiCalls: stats.totalAiCalls
  });
  const netCo2 = net.netCo2Kg;

  // Centro statico: peso e pezzi
  kgEl.textContent = formatKg(stats.totalKg);
  const runWord = recordCount === 1 ? 'uscita' : 'uscite';
  countEl.textContent = isCommunity && stats.participantCount > 0
    ? `${formatInt(stats.totalPieces)} pz · ${recordCount} ${runWord}`
    : `${formatInt(stats.totalPieces)} pz · ${recordCount} ${runWord}`;

  // Sinistra: Acqua protetta con onda proporzionale all'obiettivo configurabile
  const goal = Math.max(100, state.waterGoalLiters || IMPACT_CONFIG.defaultWaterGoalLiters);
  const waterPct = stats.totalWater > 0
    ? Math.min(100, Math.max(12, Math.round((stats.totalWater / goal) * 100)))
    : 5;
  if (waterFillEl) {
    waterFillEl.style.setProperty('--water-pct', `${waterPct}%`);
  }
  waterEl.textContent = `~${formatLiters(stats.totalWater)}`;
  waterSubEl.textContent =
    stats.eq.bathtubsEquivalent >= 2
      ? `${formatInt(stats.eq.bathtubsEquivalent)} vasche`
      : `${formatInt(stats.eq.showersEquivalent)} docce`;

  // Destra: Bilancio CO2e dinamico (segno esplicito + / −)
  const isNeg = netCo2 < 0;
  if (co2CardEl) {
    co2CardEl.dataset.co2State = isNeg ? 'negative' : 'positive';
  }
  co2El.textContent = formatCo2(netCo2, { signed: true, unit: 'kg' });
  co2SubEl.textContent = isNeg
    ? 'malus netto'
    : `${formatInt(stats.eq.carKmAvoided)} km auto`;
}

function renderPersonalView() {
  syncTimeFilterChips('personal', state.personalTimeFilter);
  const mine = getFilteredPersonalCleanups();
  const stats = computeSummaryStats(mine);
  const periodLabel = TIME_PERIOD_LABELS[state.personalTimeFilter] || 'Sempre';

  els.personalSubtitle.textContent =
    state.personalTimeFilter === 'all' ? 'Tutti i periodi' : periodLabel;

  updateHeroTrio({
    waterFillEl: els.personalWaterFill,
    co2CardEl: els.personalCo2Card,
    kgEl: els.personalKpiKg,
    countEl: els.personalKpiCountSummary,
    waterEl: els.personalKpiWater,
    waterSubEl: els.personalKpiWaterSub,
    co2El: els.personalKpiCo2,
    co2SubEl: els.personalKpiCo2Sub,
    stats,
    recordCount: mine.length
  });

  renderNetBalancePanel({
    co2Kg: stats.totalCo2,
    waterLiters: stats.totalWater,
    aiCalls: stats.totalAiCalls,
    avoidedEl: els.personalBalAvoided,
    aiLabelEl: els.personalBalAiLabel,
    aiCostEl: els.personalBalAiCost,
    netEl: els.personalBalNet,
    badgeEl: els.personalAiCallsBadge
  });

  renderPersonalFootprintCard();
  renderEquivalencesInto(els.personalEquivalencesList, stats);
  renderPersonalMap(mine);
  if (mine.length <= PERSONAL_LIST_LIMIT) {
    state.personalHistoryExpanded = false;
  }
  renderHistoryInto({
    listEl: els.personalHistoryList,
    countBadgeEl: els.personalHistoryCountBadge,
    emptyEl: els.personalHistoryEmpty,
    cleanups: mine,
    mapState: personalMapState,
    mapEl: els.personalMapEl,
    privacyMode: false,
    allowActions: true,
    limit: PERSONAL_LIST_LIMIT,
    expanded: state.personalHistoryExpanded,
    footerEl: els.personalHistoryFooter,
    toggleBtnEl: els.btnTogglePersonalHistory
  });
  renderPersonalReportsSection();
}

function getFilteredReports() {
  const byPeriod = filterRecordsByPeriod(state.reports, state.communityReportsTimeFilter);
  if (state.reportStatusFilter === 'all') return byPeriod;
  return byPeriod.filter((r) => r.stato !== 'Risolta');
}

function setCommunityTab(tab) {
  const isReports = tab === 'reports';
  state.communityTab = isReports ? 'reports' : 'cleanups';
  els.tabCommunityCleanups.setAttribute('aria-pressed', String(!isReports));
  els.tabCommunityReports.setAttribute('aria-pressed', String(isReports));
  els.communityCleanupsPanel.hidden = isReports;
  els.communityReportsPanel.hidden = !isReports;

  if (isReports) {
    renderCommunityReportsView();
    window.setTimeout(() => {
      if (reportsMapState.map) {
        reportsMapState.map.invalidateSize();
        renderReportsMap(getFilteredReports());
      }
    }, 80);
  } else {
    renderCommunityCleanupsSubView();
    window.setTimeout(() => {
      if (communityMapState.map) {
        communityMapState.map.invalidateSize();
        renderCommunityMap(getFilteredCommunityCleanups());
      }
    }, 80);
  }
}

function renderCommunityView() {
  updateOpenReportsBadge();
  const isReports = state.communityTab === 'reports';
  els.tabCommunityCleanups.setAttribute('aria-pressed', String(!isReports));
  els.tabCommunityReports.setAttribute('aria-pressed', String(isReports));
  els.communityCleanupsPanel.hidden = isReports;
  els.communityReportsPanel.hidden = !isReports;

  if (isReports) {
    renderCommunityReportsView();
  } else {
    renderCommunityCleanupsSubView();
  }
}

function renderCommunityCleanupsSubView() {
  syncTimeFilterChips('community', state.communityTimeFilter);
  const all = getFilteredCommunityCleanups();
  const stats = computeSummaryStats(all);
  const periodLabel = TIME_PERIOD_LABELS[state.communityTimeFilter] || 'Sempre';
  const periodSuffix = state.communityTimeFilter === 'all' ? '' : ` · ${periodLabel}`;

  els.communitySubtitle.textContent =
    stats.participantCount > 0
      ? `${stats.participantCount} ${stats.participantCount === 1 ? 'partecipante' : 'partecipanti'}${periodSuffix}`
      : (state.communityTimeFilter === 'all' ? 'Tutti i periodi' : periodLabel);

  updateHeroTrio({
    waterFillEl: els.communityWaterFill,
    co2CardEl: els.communityCo2Card,
    kgEl: els.communityKpiKg,
    countEl: els.communityKpiCountSummary,
    waterEl: els.communityKpiWater,
    waterSubEl: els.communityKpiWaterSub,
    co2El: els.communityKpiCo2,
    co2SubEl: els.communityKpiCo2Sub,
    stats,
    recordCount: all.length,
    isCommunity: true
  });

  renderNetBalancePanel({
    co2Kg: stats.totalCo2,
    waterLiters: stats.totalWater,
    aiCalls: stats.totalAiCalls,
    avoidedEl: els.communityBalAvoided,
    aiLabelEl: els.communityBalAiLabel,
    aiCostEl: els.communityBalAiCost,
    netEl: els.communityBalNet,
    badgeEl: els.communityAiCallsBadge
  });

  renderEquivalencesInto(els.communityEquivalencesList, stats);
  renderCommunityMap(all);
  renderContributorsList(all, stats.totalKg);
  renderHistoryInto({
    listEl: els.communityHistoryList,
    countBadgeEl: els.communityHistoryCountBadge,
    emptyEl: els.communityHistoryEmpty,
    cleanups: all,
    mapState: communityMapState,
    mapEl: els.communityMapEl,
    privacyMode: true,
    allowActions: false,
    limit: COMMUNITY_LIST_LIMIT,
    limitNoteEl: els.communityHistoryLimitNote
  });
}

/* ==========================================================================
   Map Stage Expand/Fullscreen & Zero-Clipping Pin Detail Cards
   ========================================================================== */

let expandedMapCtx = null;

function collapseAnyExpandedMap() {
  if (!expandedMapCtx) return;
  const { stageEl, btnEl, mapState } = expandedMapCtx;
  stageEl.classList.remove('map-stage--expanded');
  btnEl.setAttribute('aria-expanded', 'false');
  btnEl.textContent = '⛶ Espandi';
  document.body.style.overflow = '';
  expandedMapCtx = null;
  if (mapState?.map) {
    window.setTimeout(() => mapState.map.invalidateSize(), 60);
  }
}

function toggleMapExpand(stageEl, btnEl, mapState) {
  const isSame = expandedMapCtx && expandedMapCtx.stageEl === stageEl;
  if (expandedMapCtx) {
    collapseAnyExpandedMap();
  }
  if (isSame) return;

  stageEl.classList.add('map-stage--expanded');
  btnEl.setAttribute('aria-expanded', 'true');
  btnEl.textContent = '✕ Riduci';
  document.body.style.overflow = 'hidden';
  expandedMapCtx = { stageEl, btnEl, mapState };

  if (mapState?.map) {
    window.setTimeout(() => mapState.map.invalidateSize(), 60);
  }
}

function hideMapDetail(detailEl) {
  if (!detailEl) return;
  detailEl.hidden = true;
  detailEl.replaceChildren();
}

function showCleanupMapDetail(detailEl, c, { privacyMode = false } = {}) {
  if (!detailEl || !c) return;
  const displayPlace = privacyMode ? extractComuneForCommunity(c.luogo) : c.luogo;

  const head = document.createElement('div');
  head.className = 'map-detail-card__head';

  const info = document.createElement('div');
  const title = document.createElement('h3');
  title.className = 'map-detail-card__title';
  title.textContent = displayPlace;

  const meta = document.createElement('p');
  meta.className = 'map-detail-card__meta';
  const modeSuffix = c.modalita === 'Sacchi' ? ' · 🛍️ Sacchi' : '';
  meta.textContent = `${c.nome} · ${c.ambiente}${modeSuffix} · ${formatDateTime(c.timestamp)}`;
  info.append(title, meta);

  const closeBtn = document.createElement('button');
  closeBtn.type = 'button';
  closeBtn.className = 'icon-btn icon-btn--subtle map-detail-card__close';
  closeBtn.setAttribute('aria-label', 'Chiudi dettaglio pin');
  closeBtn.textContent = '✕';
  closeBtn.addEventListener('click', () => hideMapDetail(detailEl));

  head.append(info, closeBtn);

  const chips = document.createElement('div');
  chips.className = 'history-item__chips';
  const addChip = (txt, cls = '') => {
    const sp = document.createElement('span');
    sp.className = `mini-chip tnum ${cls}`.trim();
    sp.textContent = txt;
    chips.append(sp);
  };
  addChip(formatKg(c.peso_kg));
  addChip(`~${formatLiters(c.acqua_litri)} acqua`, 'mini-chip--water');
  addChip(formatCo2(c.co2_kg, { signed: true }), `mini-chip--co2 ${c.co2_kg < 0 ? 'is-negative' : ''}`.trim());
  if (c.plastica) addChip(`Plastica ${c.plastica}`);
  if (c.metallo) addChip(`Metallo ${c.metallo}`);
  if (c.vetro) addChip(`Vetro ${c.vetro}`);
  if (c.mozziconi) addChip(`Mozziconi ${c.mozziconi}`);
  if (c.indifferenziato) addChip(`Indiff. ${c.indifferenziato}`);

  const frag = document.createDocumentFragment();
  frag.append(head, chips);

  if (c.note) {
    const desc = document.createElement('p');
    desc.className = 'map-detail-card__desc';
    desc.textContent = c.note;
    frag.append(desc);
  }

  detailEl.replaceChildren(frag);
  detailEl.hidden = false;
  if (!expandedMapCtx) {
    detailEl.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }
}

function showReportMapDetail(detailEl, r) {
  if (!detailEl || !r) return;
  const isResolved = r.stato === 'Risolta';
  const displayPlace = extractComuneForCommunity(r.luogo);

  const head = document.createElement('div');
  head.className = 'map-detail-card__head';

  const info = document.createElement('div');
  const title = document.createElement('h3');
  title.className = 'map-detail-card__title';
  title.textContent = displayPlace;

  const meta = document.createElement('p');
  meta.className = 'map-detail-card__meta';
  meta.textContent = `Segnalata da ${r.nome} · ${formatDateTime(r.timestamp)}`;
  info.append(title, meta);

  const rightBox = document.createElement('div');
  rightBox.style.display = 'flex';
  rightBox.style.alignItems = 'center';
  rightBox.style.gap = '0.35rem';

  const statusPill = document.createElement('span');
  statusPill.className = `report-status-pill ${isResolved ? 'report-status-pill--resolved' : 'report-status-pill--open'}`;
  statusPill.textContent = isResolved ? '✓ Risolta' : 'Aperta';

  const closeBtn = document.createElement('button');
  closeBtn.type = 'button';
  closeBtn.className = 'icon-btn icon-btn--subtle map-detail-card__close';
  closeBtn.setAttribute('aria-label', 'Chiudi dettaglio segnalazione');
  closeBtn.textContent = '✕';
  closeBtn.addEventListener('click', () => hideMapDetail(detailEl));

  rightBox.append(statusPill, closeBtn);
  head.append(info, rightBox);

  const frag = document.createDocumentFragment();
  frag.append(head);

  if (r.descrizione) {
    const desc = document.createElement('p');
    desc.className = 'map-detail-card__desc';
    desc.textContent = r.descrizione;
    frag.append(desc);
  }

  if (r.materialiPericolosi.length > 0 || r.attrezzaturaConsigliata.length > 0) {
    const chips = document.createElement('div');
    chips.className = 'history-item__chips';
    for (const h of r.materialiPericolosi) {
      const sp = document.createElement('span');
      sp.className = 'mini-chip mini-chip--hazard';
      sp.textContent = `⚠️ ${h}`;
      chips.append(sp);
    }
    for (const eq of r.attrezzaturaConsigliata) {
      const sp = document.createElement('span');
      sp.className = 'mini-chip mini-chip--equip';
      sp.textContent = `🧰 ${eq}`;
      chips.append(sp);
    }
    frag.append(chips);
  }

  if (r.note) {
    const noteP = document.createElement('p');
    noteP.className = 'history-item__note';
    noteP.textContent = r.note;
    frag.append(noteP);
  }

  if (!isResolved) {
    const actions = document.createElement('div');
    actions.className = 'map-detail-card__actions';
    const resolveBtn = document.createElement('button');
    resolveBtn.type = 'button';
    resolveBtn.className = 'btn btn--primary btn--sm';
    resolveBtn.textContent = '✓ Segna come risolta';
    resolveBtn.addEventListener('click', () => handleResolveReport(r, resolveBtn));
    actions.append(resolveBtn);
    frag.append(actions);
  }

  detailEl.replaceChildren(frag);
  detailEl.hidden = false;
  if (!expandedMapCtx) {
    detailEl.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }
}

function buildReportPinIcon(isResolved) {
  return window.L.divIcon({
    className: '',
    html: `<div class="cleanup-pin ${isResolved ? 'cleanup-pin--report-resolved' : 'cleanup-pin--report-open'}"><span class="cleanup-pin__dot"></span></div>`,
    iconSize: [30, 30],
    iconAnchor: [15, 30],
    popupAnchor: [0, -28]
  });
}

function renderReportsMap(reports) {
  const geotagged = reports.filter((r) => r.lat !== null && r.lng !== null);
  els.reportsMapPinsBadge.textContent = `${geotagged.length} pin`;
  els.reportsMapEmptyNote.hidden = geotagged.length > 0;
  els.reportsMapEmptyNote.textContent = 'Nessuna segnalazione geotaggata in questo filtro.';
  hideMapDetail(els.reportsMapDetail);

  if (!window.L) {
    els.reportsMapEmptyNote.hidden = false;
    els.reportsMapEmptyNote.textContent = 'Mappa non disponibile senza connessione internet.';
    return;
  }

  if (!reportsMapState.map) {
    reportsMapState.map = window.L.map(els.reportsMapEl, { zoomControl: true }).setView([42.5, 12.5], 5);
    window.L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 19
    }).addTo(reportsMapState.map);
    reportsMapState.layer = window.L.layerGroup().addTo(reportsMapState.map);
  }

  reportsMapState.layer.clearLayers();
  reportsMapState.markersById.clear();

  const bounds = [];
  for (const r of geotagged) {
    const isResolved = r.stato === 'Risolta';
    const displayPlace = extractComuneForCommunity(r.luogo);
    const marker = window.L.marker([r.lat, r.lng], {
      icon: buildReportPinIcon(isResolved),
      title: `${displayPlace} (${r.stato})`
    });
    // Mostra la scheda completa sotto la mappa (mai testo tagliato nei popup!)
    marker.on('click', () => {
      reportsMapState.map.panTo([r.lat, r.lng], { animate: true });
      showReportMapDetail(els.reportsMapDetail, r);
    });
    marker.addTo(reportsMapState.layer);
    reportsMapState.markersById.set(r.id, { marker, record: r });
    bounds.push([r.lat, r.lng]);
  }

  if (bounds.length === 1) {
    reportsMapState.map.setView(bounds[0], 13);
  } else if (bounds.length > 1) {
    reportsMapState.map.fitBounds(bounds, { padding: [32, 32], maxZoom: 14 });
  } else {
    reportsMapState.map.setView([42.5, 12.5], 5);
  }
}

function startCleanupFromResolvedReport(report) {
  if (!report) return;
  collapseAnyExpandedMap();
  resetCleanupForm();
  setNewEntryMode('cleanup');
  setCleanupInputMode('photo');

  if (report.lat !== null && report.lng !== null) {
    state.location = { lat: report.lat, lng: report.lng, source: 'manual' };
    updateLocationUI();
  }
  els.fieldLuogo.value = report.luogo || '';
  els.fieldDatetime.value = toDatetimeLocalValue(new Date());
  const shortDesc = report.descrizione ? report.descrizione.slice(0, 140) : '';
  els.fieldNote.value = shortDesc ? `Pulizia da segnalazione: ${shortDesc}` : 'Pulizia da segnalazione risolta';

  switchView('new', true);
  showToast(`Registra i rifiuti raccolti: l'impatto verrà accreditato a ${state.auth?.nome || 'te'}.`, 'info');
}

async function handleResolveReport(report, btnEl) {
  if (!state.auth || !report?.id) return;
  const idleHtml = '✓ Segna come risolta';
  setButtonLoading(btnEl, true, 'Aggiorno...', idleHtml);

  try {
    await resolveReport({
      nome: state.auth.nome,
      password: state.auth.password,
      id: report.id
    });

    const resolvedTag = `Risolta da ${state.auth.nome}`;
    const nextNote =
      report.note && report.note.includes(resolvedTag)
        ? report.note
        : report.note
          ? `${report.note} | ${resolvedTag}`
          : resolvedTag;

    const updatedReport = {
      ...report,
      stato: 'Risolta',
      note: nextNote
    };

    state.reports = state.reports.map((r) => (r.id === report.id ? updatedReport : r));
    saveCachedReports(state.reports);
    updateOpenReportsBadge();
    renderActiveDataView();
    if (state.activeView === 'community' && state.communityTab === 'reports') {
      // Mostra subito il pin aggiornato (ora verde!) nel pannello dettagli
      showReportMapDetail(els.reportsMapDetail, updatedReport);
    }
    soundFx.playSaveCleanup();
    showToast('Segnalazione risolta!', 'success');
    refreshCleanups({ silent: true });

    // Offri a chi ha raccolto di registrare subito la raccolta a proprio nome (attribuzione merito corretta)
    state.lastResolvedReport = updatedReport;
    els.resolveReportCollectorText.textContent = `Hai raccolto tu questi rifiuti? Registrando ora la raccolta, tutto l'impatto (kg, CO₂ e acqua) verrà accreditato al tuo profilo (${state.auth.nome}) e non a chi aveva aperto la segnalazione.`;
    els.resolveReportDialog.showModal();
  } catch (err) {
    showToast(err.message || 'Impossibile aggiornare la segnalazione.', 'error');
    setButtonLoading(btnEl, false, '', idleHtml);
  }
}

function renderReportListItem(r, { privacyMode = true, allowMapFocus = false } = {}) {
  const isResolved = r.stato === 'Risolta';
  const li = document.createElement('li');
  li.className = 'history-item';

  const summaryBtn = document.createElement('button');
  summaryBtn.type = 'button';
  summaryBtn.className = 'history-item__summary-btn';
  summaryBtn.setAttribute('aria-expanded', 'false');

  const top = document.createElement('div');
  top.className = 'history-item__top';

  const place = document.createElement('h3');
  place.className = 'history-item__place';
  place.textContent = privacyMode ? extractComuneForCommunity(r.luogo) : r.luogo;

  const statusPill = document.createElement('span');
  statusPill.className = `report-status-pill ${isResolved ? 'report-status-pill--resolved' : 'report-status-pill--open'}`;
  statusPill.textContent = isResolved ? 'Risolta' : 'Aperta';

  top.append(place, statusPill);

  const metaRow = document.createElement('div');
  metaRow.className = 'history-item__meta-row';

  const meta = document.createElement('p');
  meta.className = 'history-item__meta';
  const hazardTag = r.materialiPericolosi.length > 0 ? ' · Attenzione' : '';
  meta.textContent = `${r.nome} · ${formatDateTime(r.timestamp)}${hazardTag}`;

  const chev = document.createElement('span');
  chev.className = 'history-item__chevron';
  chev.innerHTML = `<span>Dettagli</span>${SVG_CHEVRON}`;

  metaRow.append(meta, chev);
  summaryBtn.append(top, metaRow);
  li.append(summaryBtn);

  // Dettagli completi a comparsa (Progressive Disclosure)
  const details = document.createElement('div');
  details.className = 'history-item__details';
  details.hidden = true;

  if (r.descrizione) {
    const descP = document.createElement('p');
    descP.className = 'history-item__note';
    descP.style.fontStyle = 'normal';
    descP.style.color = 'var(--ink-primary)';
    descP.textContent = r.descrizione;
    details.append(descP);
  }

  if (r.materialiPericolosi.length > 0 || r.attrezzaturaConsigliata.length > 0) {
    const chips = document.createElement('div');
    chips.className = 'history-item__chips';
    for (const h of r.materialiPericolosi) {
      const sp = document.createElement('span');
      sp.className = 'mini-chip mini-chip--hazard';
      sp.textContent = h;
      chips.append(sp);
    }
    for (const eq of r.attrezzaturaConsigliata) {
      const sp = document.createElement('span');
      sp.className = 'mini-chip mini-chip--equip';
      sp.textContent = eq;
      chips.append(sp);
    }
    details.append(chips);
  }

  if (r.note) {
    const noteP = document.createElement('p');
    noteP.className = 'history-item__note';
    noteP.textContent = r.note;
    details.append(noteP);
  }

  const footer = document.createElement('div');
  footer.className = 'history-item__footer';

  if (allowMapFocus && r.lat !== null && r.lng !== null && window.L) {
    const mapBtn = document.createElement('button');
    mapBtn.type = 'button';
    mapBtn.className = 'btn btn--secondary btn--sm';
    mapBtn.textContent = 'Su mappa';
    mapBtn.addEventListener('click', () => {
      els.reportsMapStage.scrollIntoView({ behavior: 'smooth', block: 'center' });
      if (reportsMapState.map) {
        reportsMapState.map.setView([r.lat, r.lng], 14, { animate: true });
      }
      showReportMapDetail(els.reportsMapDetail, r);
    });
    footer.append(mapBtn);
  }

  if (!isResolved) {
    const resolveBtn = document.createElement('button');
    resolveBtn.type = 'button';
    resolveBtn.className = 'btn btn--primary btn--sm';
    resolveBtn.textContent = 'Segna risolta';
    resolveBtn.addEventListener('click', () => handleResolveReport(r, resolveBtn));
    footer.append(resolveBtn);
  }

  if (footer.childNodes.length > 0) {
    details.append(footer);
  }

  summaryBtn.addEventListener('click', () => {
    const willOpen = details.hidden;
    details.hidden = !willOpen;
    summaryBtn.setAttribute('aria-expanded', String(willOpen));
    soundFx.playTick();
  });

  li.append(details);
  return li;
}

function renderPersonalReportsSection() {
  const myReports = getFilteredPersonalReports();
  els.personalReportsCountBadge.textContent = String(myReports.length);
  els.personalReportsEmpty.hidden = myReports.length > 0;

  if (myReports.length <= PERSONAL_LIST_LIMIT) {
    state.personalReportsExpanded = false;
  }

  const visible = state.personalReportsExpanded
    ? myReports
    : myReports.slice(0, PERSONAL_LIST_LIMIT);

  if (visible.length === 0) {
    els.personalReportsList.replaceChildren();
    els.personalReportsFooter.hidden = true;
    return;
  }

  els.personalReportsList.replaceChildren(
    ...visible.map((r) => renderReportListItem(r, { privacyMode: false, allowMapFocus: false }))
  );

  if (myReports.length > PERSONAL_LIST_LIMIT) {
    els.personalReportsFooter.hidden = false;
    els.btnTogglePersonalReports.textContent = state.personalReportsExpanded
      ? 'Mostra meno'
      : `Mostra tutte (${formatInt(myReports.length)})`;
  } else {
    els.personalReportsFooter.hidden = true;
  }
}

function renderCommunityReportsView() {
  syncTimeFilterChips('community-reports', state.communityReportsTimeFilter);
  els.reportsStatusFilter.querySelectorAll('[data-report-filter]').forEach((btn) => {
    btn.setAttribute('aria-pressed', String(btn.dataset.reportFilter === state.reportStatusFilter));
  });

  const filtered = getFilteredReports();
  const openCount = filtered.filter((r) => r.stato !== 'Risolta').length;
  const periodLabel = TIME_PERIOD_LABELS[state.communityReportsTimeFilter] || 'Sempre';
  const periodSuffix = state.communityReportsTimeFilter === 'all' ? '' : ` · ${periodLabel}`;

  els.communitySubtitle.textContent =
    openCount > 0
      ? `${openCount} ${openCount === 1 ? 'zona segnalata' : 'zone segnalate'} in attesa di recupero${periodSuffix}.`
      : `Nessuna segnalazione aperta${periodSuffix}.`;

  // La mappa mostra TUTTE le segnalazioni del periodo/stato filtrato (non solo le ultime 10 in lista)
  renderReportsMap(filtered);

  els.reportsCountBadge.textContent = String(filtered.length);
  els.reportsEmpty.hidden = filtered.length > 0;

  if (filtered.length === 0) {
    els.reportsList.replaceChildren();
    els.communityReportsLimitNote.hidden = true;
    return;
  }

  const visible = filtered.slice(0, COMMUNITY_LIST_LIMIT);
  els.reportsList.replaceChildren(
    ...visible.map((r) => renderReportListItem(r, { privacyMode: true, allowMapFocus: true }))
  );

  if (filtered.length > COMMUNITY_LIST_LIMIT) {
    els.communityReportsLimitNote.textContent =
      `Visualizzate le ultime ${COMMUNITY_LIST_LIMIT} di ${formatInt(filtered.length)} nel periodo selezionato`;
    els.communityReportsLimitNote.hidden = false;
  } else {
    els.communityReportsLimitNote.hidden = true;
  }
}

function renderEquivalencesInto(listEl, { eq, totalWater, totalCo2, totalMozziconi }) {
  const iconBottle = '<svg class="ui-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M10 2h4"/><path d="M10 2v4l-2 3v11a2 2 0 0 0 2 2h4a2 2 0 0 0 2-2V9l-2-3V2"/></svg>';
  const iconDrop = '<svg class="ui-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22a7 7 0 0 0 7-7c0-2-1-3.9-3-5.5s-3.5-4-4-6.5c-.5 2.5-2 4.9-4 6.5C6 11.1 5 13 5 15a7 7 0 0 0 7 7z"/></svg>';
  const iconWind = '<svg class="ui-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M17.7 7.7a2.5 2.5 0 1 1 1.8 4.3H2"/><path d="M9.6 4.6A2 2 0 1 1 11 8H2"/><path d="M12.6 19.4A2 2 0 1 0 14 16H2"/></svg>';
  const iconCig = '<svg class="ui-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M18 12H2v4h16"/><path d="M22 12v4"/><path d="M7 12v4"/></svg>';

  const items = [
    {
      icon: iconBottle,
      strong: `${formatInt(eq.bottlesEquivalent)} bottiglie PET`,
      rest: ' equivalenti (0,5 L) rimosse'
    },
    {
      icon: iconDrop,
      strong: `~${formatLitersFull(totalWater)}`,
      rest: ` d'acqua protetti (≈ ${formatInt(eq.showersEquivalent)} docce)`
    },
    totalCo2 < 0
      ? {
          icon: iconWind,
          strong: formatCo2(totalCo2, { signed: true }),
          rest: ' bilancio CO₂e (prevale indifferenziata non riciclabile)'
        }
      : {
          icon: iconWind,
          strong: `${formatInt(eq.carKmAvoided)} km in auto`,
          rest: ` evitati (${formatCo2(totalCo2, { signed: true })} · ~${eq.treesYear} alberi/anno)`
        }
  ];

  if (totalMozziconi > 0) {
    items.push({
      icon: iconCig,
      strong: `${formatInt(totalMozziconi)} mozziconi`,
      rest: ` (~${formatLitersFull(totalMozziconi * 500)} protetti)`
    });
  }

  listEl.replaceChildren(
    ...items.map((item) => {
      const li = document.createElement('li');
      li.className = 'equiv-item';

      const icon = document.createElement('span');
      icon.className = 'equiv-item__icon';
      icon.setAttribute('aria-hidden', 'true');
      icon.innerHTML = item.icon;

      const text = document.createElement('span');
      text.className = 'equiv-item__text';
      const strong = document.createElement('strong');
      strong.className = 'tnum';
      strong.textContent = item.strong;
      text.append(strong, document.createTextNode(item.rest));

      li.append(icon, text);
      return li;
    })
  );
}

function renderContributorsList(allCleanups, communityTotalKg) {
  const map = new Map();
  for (const c of allCleanups) {
    const key = c.nome.trim().toLowerCase();
    const prev = map.get(key) || {
      nome: c.nome,
      kg: 0,
      count: 0,
      water: 0
    };
    prev.kg += c.peso_kg;
    prev.count += 1;
    prev.water += c.acqua_litri;
    map.set(key, prev);
  }

  const contributors = [...map.values()].sort((a, b) => b.kg - a.kg || b.count - a.count);
  const maxKg = contributors[0]?.kg || 1;
  const meKey = (state.auth?.nome || '').trim().toLowerCase();

  els.communityMembersCount.textContent =
    `${contributors.length} ${contributors.length === 1 ? 'partecipante' : 'partecipanti'}`;

  if (contributors.length === 0) {
    const li = document.createElement('li');
    li.className = 'empty-state';
    li.textContent =
      state.communityTimeFilter === 'all'
        ? 'Nessuna raccolta ancora registrata nella community.'
        : 'Nessuna raccolta registrata in questo periodo.';
    els.communityContributorsList.replaceChildren(li);
    return;
  }

  els.communityContributorsList.replaceChildren(
    ...contributors.map((entry) => {
      const isMe = entry.nome.trim().toLowerCase() === meKey;
      const li = document.createElement('li');
      li.className = `leader-row ${isMe ? 'leader-row--me' : ''}`;

      const top = document.createElement('div');
      top.className = 'leader-row__top';

      const who = document.createElement('div');
      who.className = 'leader-row__who';

      const avatar = document.createElement('span');
      avatar.className = 'contributor-avatar';
      avatar.setAttribute('aria-hidden', 'true');
      avatar.textContent = (entry.nome.trim()[0] || '?').toUpperCase();

      const nameEl = document.createElement('span');
      nameEl.textContent = isMe ? `${entry.nome} (tu)` : entry.nome;

      who.append(avatar, nameEl);

      const right = document.createElement('div');
      right.style.textAlign = 'right';

      const sharePct = communityTotalKg > 0 ? Math.round((entry.kg / communityTotalKg) * 100) : 0;

      const kgEl = document.createElement('div');
      kgEl.className = 'leader-row__metrics tnum';
      kgEl.textContent = formatKg(entry.kg);

      const subEl = document.createElement('div');
      subEl.className = 'leader-row__sub tnum';
      subEl.textContent = `${entry.count} ${entry.count === 1 ? 'uscita' : 'uscite'} · ${formatLiters(entry.water)}${sharePct > 0 ? ` · ${sharePct}%` : ''}`;

      right.append(kgEl, subEl);
      top.append(who, right);

      const bar = document.createElement('div');
      bar.className = 'leader-bar';
      const fill = document.createElement('div');
      fill.className = 'leader-bar__fill';
      const pct = maxKg > 0 ? Math.max(8, Math.round((entry.kg / maxKg) * 100)) : 8;
      fill.style.width = `${pct}%`;
      bar.append(fill);

      li.append(top, bar);
      return li;
    })
  );
}

function buildPinIcon(isMine) {
  return window.L.divIcon({
    className: '',
    html: `<div class="cleanup-pin ${isMine ? 'cleanup-pin--mine' : 'cleanup-pin--group'}"><span class="cleanup-pin__dot"></span></div>`,
    iconSize: [30, 30],
    iconAnchor: [15, 30],
    popupAnchor: [0, -28]
  });
}

function renderCleanupsMap(
  mapState,
  { mapEl, detailEl, pinsBadgeEl, emptyNoteEl, cleanups, defaultEmptyText, privacyMode = false }
) {
  const geotagged = cleanups.filter((c) => c.lat !== null && c.lng !== null);
  pinsBadgeEl.textContent = `${geotagged.length} pin`;
  emptyNoteEl.hidden = geotagged.length > 0;
  emptyNoteEl.textContent = defaultEmptyText;
  hideMapDetail(detailEl);

  if (!window.L) {
    emptyNoteEl.hidden = false;
    emptyNoteEl.textContent = 'Mappa non disponibile senza connessione internet.';
    return;
  }

  if (!mapState.map) {
    mapState.map = window.L.map(mapEl, { zoomControl: true }).setView([42.5, 12.5], 5);
    window.L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 19
    }).addTo(mapState.map);
    mapState.layer = window.L.layerGroup().addTo(mapState.map);
  }

  mapState.layer.clearLayers();
  mapState.markersById.clear();

  const meKey = (state.auth?.nome || '').trim().toLowerCase();
  const bounds = [];

  for (const c of geotagged) {
    const isMine = c.nome.trim().toLowerCase() === meKey;
    const displayPlace = privacyMode ? extractComuneForCommunity(c.luogo) : c.luogo;
    const marker = window.L.marker([c.lat, c.lng], {
      icon: buildPinIcon(isMine),
      title: `${displayPlace} (${formatKg(c.peso_kg)})`
    });
    // Scheda completa sotto la mappa (niente testo tagliato nei popup!)
    marker.on('click', () => {
      mapState.map.panTo([c.lat, c.lng], { animate: true });
      showCleanupMapDetail(detailEl, c, { privacyMode });
    });
    marker.addTo(mapState.layer);
    mapState.markersById.set(c.id, { marker, record: c });
    bounds.push([c.lat, c.lng]);
  }

  if (bounds.length === 1) {
    mapState.map.setView(bounds[0], 13);
  } else if (bounds.length > 1) {
    mapState.map.fitBounds(bounds, { padding: [32, 32], maxZoom: 14 });
  } else {
    mapState.map.setView([42.5, 12.5], 5);
  }
}

function renderPersonalMap(mineCleanups) {
  renderCleanupsMap(personalMapState, {
    mapEl: els.personalMapEl,
    detailEl: els.personalMapDetail,
    pinsBadgeEl: els.personalMapPinsBadge,
    emptyNoteEl: els.personalMapEmptyNote,
    cleanups: mineCleanups,
    defaultEmptyText: 'Non hai ancora raccolte geotaggate in questo periodo. Quando registri una raccolta con GPS comparirà qui.',
    privacyMode: false
  });
}

function renderCommunityMap(allCleanups) {
  renderCleanupsMap(communityMapState, {
    mapEl: els.communityMapEl,
    detailEl: els.communityMapDetail,
    pinsBadgeEl: els.communityMapPinsBadge,
    emptyNoteEl: els.communityMapEmptyNote,
    cleanups: allCleanups,
    defaultEmptyText: 'Nessuna raccolta geotaggata in questo periodo nella community. Le uscite con GPS compariranno qui come pin cliccabili.',
    privacyMode: true
  });
}

function renderHistoryInto({
  listEl,
  countBadgeEl,
  emptyEl,
  cleanups,
  mapState,
  mapEl,
  privacyMode = false,
  allowActions = false,
  limit = null,
  expanded = false,
  footerEl = null,
  toggleBtnEl = null,
  limitNoteEl = null
}) {
  const effectiveExpanded = Boolean(expanded && limit && cleanups.length > limit);
  const recent = limit && !effectiveExpanded ? cleanups.slice(0, limit) : cleanups;
  countBadgeEl.textContent = String(cleanups.length);
  emptyEl.hidden = recent.length > 0;

  if (footerEl && toggleBtnEl) {
    if (limit && cleanups.length > limit) {
      footerEl.hidden = false;
      toggleBtnEl.textContent = effectiveExpanded
        ? 'Mostra meno'
        : `Mostra tutte (${formatInt(cleanups.length)})`;
    } else {
      footerEl.hidden = true;
    }
  }

  if (limitNoteEl) {
    if (limit && cleanups.length > limit) {
      limitNoteEl.textContent =
        `Visualizzate le ultime ${limit} di ${formatInt(cleanups.length)} nel periodo selezionato`;
      limitNoteEl.hidden = false;
    } else {
      limitNoteEl.hidden = true;
    }
  }

  if (recent.length === 0) {
    listEl.replaceChildren();
    return;
  }

  listEl.replaceChildren(
    ...recent.map((c) => {
      const li = document.createElement('li');
      li.className = 'history-item';

      const summaryBtn = document.createElement('button');
      summaryBtn.type = 'button';
      summaryBtn.className = 'history-item__summary-btn';
      summaryBtn.setAttribute('aria-expanded', 'false');

      const top = document.createElement('div');
      top.className = 'history-item__top';

      const place = document.createElement('h3');
      place.className = 'history-item__place';
      place.textContent = privacyMode ? extractComuneForCommunity(c.luogo) : c.luogo;

      const right = document.createElement('div');
      right.className = 'history-item__right';

      const weight = document.createElement('span');
      weight.className = 'history-item__weight tnum';
      weight.textContent = formatKg(c.peso_kg);

      const co2Span = document.createElement('span');
      co2Span.className = `history-item__co2 tnum ${c.co2_kg < 0 ? 'is-negative' : ''}`.trim();
      co2Span.textContent = formatCo2(c.co2_kg, { signed: true });

      right.append(weight, co2Span);
      top.append(place, right);

      const metaRow = document.createElement('div');
      metaRow.className = 'history-item__meta-row';

      const meta = document.createElement('p');
      meta.className = 'history-item__meta';
      meta.textContent = privacyMode
        ? `${c.nome} · ${formatDateTime(c.timestamp)}`
        : `${c.ambiente} · ${formatDateTime(c.timestamp)}`;

      const chev = document.createElement('span');
      chev.className = 'history-item__chevron';
      chev.innerHTML = `<span>Dettagli</span>${SVG_CHEVRON}`;

      metaRow.append(meta, chev);
      summaryBtn.append(top, metaRow);
      li.append(summaryBtn);

      // Dettagli completi a comparsa (Progressive Disclosure)
      const details = document.createElement('div');
      details.className = 'history-item__details';
      details.hidden = true;

      const chips = document.createElement('div');
      chips.className = 'history-item__chips';

      const addChip = (text, extraClass = '') => {
        const span = document.createElement('span');
        span.className = `mini-chip tnum ${extraClass}`.trim();
        span.textContent = text;
        chips.append(span);
      };

      addChip(c.ambiente);
      if (c.modalita === 'Sacchi') addChip('Sacchi');
      addChip(`~${formatLiters(c.acqua_litri)} acqua`, 'mini-chip--water');
      if (c.plastica) addChip(`Plastica ${c.plastica}`);
      if (c.metallo) addChip(`Metallo ${c.metallo}`);
      if (c.vetro) addChip(`Vetro ${c.vetro}`);
      if (c.mozziconi) addChip(`Mozziconi ${c.mozziconi}`);
      if (c.indifferenziato) addChip(`Indiff. ${c.indifferenziato}`);

      details.append(chips);

      if (c.note) {
        const noteP = document.createElement('p');
        noteP.className = 'history-item__note';
        noteP.textContent = c.note;
        details.append(noteP);
      }

      const hasMapBtn = c.lat !== null && c.lng !== null && window.L;
      if (hasMapBtn || allowActions) {
        const footer = document.createElement('div');
        footer.className = 'history-item__footer';

        if (hasMapBtn) {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'btn btn--secondary btn--sm';
          btn.textContent = 'Su mappa';
          btn.addEventListener('click', () => {
            const detailEl = privacyMode ? els.communityMapDetail : els.personalMapDetail;
            const stageEl = privacyMode ? els.communityMapStage : els.personalMapStage;
            stageEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
            if (mapState.map) {
              mapState.map.setView([c.lat, c.lng], 14, { animate: true });
            }
            showCleanupMapDetail(detailEl, c, { privacyMode });
          });
          footer.append(btn);
        }

        if (allowActions) {
          const editBtn = document.createElement('button');
          editBtn.type = 'button';
          editBtn.className = 'btn btn--secondary btn--sm';
          editBtn.textContent = 'Modifica';
          editBtn.addEventListener('click', () => startEditCleanup(c));

          const deleteBtn = document.createElement('button');
          deleteBtn.type = 'button';
          deleteBtn.className = 'btn btn--danger btn--sm';
          deleteBtn.textContent = 'Elimina';
          deleteBtn.addEventListener('click', () => openDeleteCleanupDialog(c));

          footer.append(editBtn, deleteBtn);
        }

        details.append(footer);
      }

      summaryBtn.addEventListener('click', () => {
        const willOpen = details.hidden;
        details.hidden = !willOpen;
        summaryBtn.setAttribute('aria-expanded', String(willOpen));
        soundFx.playTick();
      });

      li.append(details);
      return li;
    })
  );
}

/* ==========================================================================
   La mia impronta annuale (Privata — Card Personale + Dialog Ibrido + IA)
   ========================================================================== */

function getCurrentYearPersonalNetCo2Kg() {
  const yearMine = filterRecordsByPeriod(getPersonalCleanups(), 'year');
  const stats = computeSummaryStats(yearMine);
  const footprintAiCalls = state.footprintProfile?.chiamateIA || 0;
  const totalAiCalls = stats.totalAiCalls + footprintAiCalls;
  const net = calculateNetImpact({
    co2Kg: stats.totalCo2,
    waterLiters: stats.totalWater,
    aiCalls: totalAiCalls
  });
  return {
    yearCount: yearMine.length,
    avoidedCo2Kg: stats.totalCo2,
    netCo2Kg: Math.max(0, net.netCo2Kg),
    footprintAiCalls
  };
}

function renderFootprintBreakdown(profileObj) {
  const groups = [
    { title: 'Fondamentali annuali', items: profileObj?.vociBase || [] },
    { title: 'Altre voci generali', items: profileObj?.vociGeneraliExtra || [] },
    { title: 'Quota compensabile (hobby & extra)', items: profileObj?.vociCompensabili || [] }
  ].filter((g) => g.items.length > 0);

  if (groups.length === 0) {
    els.footprintBreakdownList.replaceChildren();
    return;
  }

  els.footprintBreakdownList.replaceChildren(
    ...groups.map((g) => {
      const wrap = document.createElement('div');
      const heading = document.createElement('h4');
      heading.className = 'footprint-group__title';
      heading.textContent = g.title;

      const ul = document.createElement('ul');
      ul.className = 'footprint-group__list';
      ul.append(
        ...g.items.map((item) => {
          const li = document.createElement('li');
          li.className = 'footprint-item-row';

          const left = document.createElement('div');
          const name = document.createElement('span');
          name.className = 'footprint-item-row__name';
          name.textContent = item.nome;
          left.append(name);
          if (item.notaBreve) {
            const note = document.createElement('span');
            note.className = 'footprint-item-row__note';
            note.textContent = item.notaBreve;
            left.append(note);
          }

          const kg = document.createElement('span');
          kg.className = 'footprint-item-row__kg tnum';
          kg.textContent = `${formatInt(item.co2KgAnno)} kg/anno`;

          li.append(left, kg);
          return li;
        })
      );

      wrap.append(heading, ul);
      return wrap;
    })
  );
}

function renderPersonalFootprintCard() {
  const fp = state.footprintProfile;
  if (!fp || !fp.profilo) {
    els.footprintEmptyState.hidden = false;
    els.footprintFilledState.hidden = true;
    return;
  }

  els.footprintEmptyState.hidden = true;
  els.footprintFilledState.hidden = false;

  const totalKg = fp.totaleCO2eKgAnno || 0;
  const compKg = fp.quotaCompensabileKgAnno || 0;
  const yearNow = new Date().getFullYear();
  const yearStats = getCurrentYearPersonalNetCo2Kg();

  els.footprintTotalVal.textContent = `~${formatTonnesOrKgCo2(totalKg)} / anno`;
  els.footprintCompVal.textContent = `${formatInt(compKg)} kg CO₂e / anno`;

  if (compKg > 0) {
    const rawPct = (yearStats.netCo2Kg / compKg) * 100;
    const clampedPct = Math.max(0, Math.min(100, Math.round(rawPct)));
    els.footprintProgressLabel.textContent = `Compensazione quota hobby & extra (${yearNow})`;
    els.footprintProgressPct.textContent = `${rawPct >= 100 ? Math.round(rawPct) : clampedPct}%`;
    els.footprintProgressBar.setAttribute('aria-valuenow', String(clampedPct));
    els.footprintProgressFill.style.width = `${clampedPct}%`;
    els.footprintProgressDetail.textContent =
      rawPct >= 100
        ? `Obiettivo hobby & extra superato! ${formatCo2Smart(yearStats.netCo2Kg)} netti risparmiati nel ${yearNow} su ${formatInt(compKg)} kg CO₂e.`
        : `${formatCo2Smart(yearStats.netCo2Kg)} netti risparmiati dalle raccolte ${yearNow} su ${formatInt(compKg)} kg CO₂e di quota hobby & extra.`;
  } else {
    const totalPct = totalKg > 0 ? Math.min(100, Math.round((yearStats.netCo2Kg / totalKg) * 100)) : 0;
    els.footprintProgressLabel.textContent = `Raccolte ${yearNow} vs impronta totale`;
    els.footprintProgressPct.textContent = `${totalPct}%`;
    els.footprintProgressBar.setAttribute('aria-valuenow', String(totalPct));
    els.footprintProgressFill.style.width = `${totalPct}%`;
    els.footprintProgressDetail.textContent =
      `Nessuna quota hobby/extra separata: hai evitato ${formatCo2Smart(yearStats.netCo2Kg)} netti nel ${yearNow}. Aggiungi i tuoi hobby per tracciare la quota compensabile.`;
  }

  const aiFootprint = calculateAiFootprint(fp.chiamateIA || 0);
  const metaParts = [];
  if (fp.dataAggiornamento) {
    metaParts.push(`Aggiornata il ${formatDateTime(fp.dataAggiornamento)}`);
  }
  if (fp.chiamateIA > 0) {
    metaParts.push(`IA impronta: ${fp.chiamateIA} ${fp.chiamateIA === 1 ? 'chiamata' : 'chiamate'} (−${formatCo2Grams(aiFootprint.co2Grams)} · −${formatWaterMl(aiFootprint.waterMl)})`);
  }
  if (fp.profilo.riepilogoModifiche) {
    metaParts.push(fp.profilo.riepilogoModifiche);
  }
  els.footprintMetaLine.textContent = metaParts.join(' · ');

  renderFootprintBreakdown(fp.profilo);
}

function readFootprintBaseAnswers() {
  const getRadioVal = (name, fallback) => {
    const checked = els.footprintFullForm.querySelector(`input[name="${name}"]:checked`);
    return checked ? checked.value : fallback;
  };
  const commuteMode = getRadioVal('fp_commute', 'auto');
  const kmSettimana = commuteMode === 'bici_piedi' ? 0 : parseIntInput(els.fieldFpKm.value);

  return {
    dieta: getRadioVal('fp_dieta', 'onnivora_media'),
    commuteMode,
    kmSettimana,
    voli: getRadioVal('fp_voli', '0'),
    energiaCasa: getRadioVal('fp_energia', 'medio')
  };
}

function updateFootprintBasePreview() {
  const answers = readFootprintBaseAnswers();
  const isZeroCommute = answers.commuteMode === 'bici_piedi';
  els.fpKmRow.hidden = isZeroCommute;
  els.fieldFpKm.disabled = isZeroCommute;

  const base = calculateBaseFootprint(answers);
  els.footprintBasePreview.textContent =
    `Stima fondamentali: ~${formatTonnesOrKgCo2(base.totaleBaseKgAnno)} / anno`;
  return base;
}

function populateFootprintFullFormFromProfile(fp) {
  const f = fp?.profilo?.fondamentali;
  const setRadio = (name, val) => {
    if (!val) return;
    const radio = els.footprintFullForm.querySelector(`input[name="${name}"][value="${CSS.escape(String(val))}"]`);
    if (radio) radio.checked = true;
  };

  if (f) {
    setRadio('fp_dieta', f.dieta);
    setRadio('fp_commute', f.commuteMode);
    els.fieldFpKm.value = String(f.kmSettimana ?? 0);
    setRadio('fp_voli', f.voli);
    setRadio('fp_energia', f.energiaCasa);
  } else {
    els.footprintFullForm.reset();
    els.fieldFpKm.value = '80';
  }
  els.fieldFootprintFree.value = fp?.profilo?.testoLibero || '';
  updateFootprintBasePreview();
}

function setFootprintDialogTab(tab) {
  const hasProfile = Boolean(state.footprintProfile?.profilo);
  const effectiveTab = hasProfile && tab === 'note' ? 'note' : 'full';
  state.footprintDialogTab = effectiveTab;

  els.footprintDialogTabs.hidden = !hasProfile;
  els.tabFootprintNote.setAttribute('aria-pressed', String(effectiveTab === 'note'));
  els.tabFootprintFull.setAttribute('aria-pressed', String(effectiveTab === 'full'));
  els.panelFootprintNote.hidden = effectiveTab !== 'note';
  els.panelFootprintFull.hidden = effectiveTab !== 'full';

  if (hasProfile) {
    const fp = state.footprintProfile;
    els.footprintNoteRecap.textContent =
      `Profilo attuale: ~${formatTonnesOrKgCo2(fp.totaleCO2eKgAnno)} / anno · Quota hobby & extra: ${formatInt(fp.quotaCompensabileKgAnno)} kg/anno`;
  }
}

function hideFootprintClarifyBoxes() {
  els.footprintFullClarifyBox.hidden = true;
  els.footprintFullClarifyList.replaceChildren();
  els.footprintNoteClarifyBox.hidden = true;
  els.footprintNoteClarifyList.replaceChildren();
}

function showClarifyQuestions(boxEl, listEl, questions) {
  const list = Array.isArray(questions) ? questions.filter(Boolean).slice(0, 3) : [];
  if (list.length === 0) {
    boxEl.hidden = true;
    listEl.replaceChildren();
    return;
  }
  listEl.replaceChildren(
    ...list.map((q) => {
      const li = document.createElement('li');
      li.textContent = q;
      return li;
    })
  );
  boxEl.hidden = false;
  boxEl.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}

function openFootprintDialog() {
  if (!state.auth) return;
  const hasProfile = Boolean(state.footprintProfile?.profilo);
  state.footprintPendingAiCalls = 0;

  hideFootprintClarifyBoxes();
  els.footprintFullFeedback.hidden = true;
  els.footprintNoteFeedback.hidden = true;
  els.fieldFootprintNote.value = '';
  populateFootprintFullFormFromProfile(state.footprintProfile);

  els.footprintDialogTitle.textContent = hasProfile
    ? 'Aggiorna la tua impronta'
    : 'Calcola la tua impronta';

  setFootprintDialogTab(hasProfile ? 'note' : 'full');

  if (!els.footprintDialog.open) {
    els.footprintDialog.showModal();
  }
}

async function submitFootprintFull({ forceEstimate = false } = {}) {
  if (!state.auth || state.isSavingFootprint) return;

  const base = calculateBaseFootprint(readFootprintBaseAnswers());
  const testoLibero = els.fieldFootprintFree.value.trim();
  const usesAi = testoLibero.length >= 3;

  state.isSavingFootprint = true;
  const idleHtml = '<span>Calcola e salva impronta</span>';
  const loadingText = usesAi
    ? (forceEstimate ? 'Salvataggio con stima media...' : 'Analisi IA e calcolo impronta...')
    : 'Salvataggio impronta...';
  setButtonLoading(els.btnSubmitFootprintFull, true, loadingText, idleHtml);
  els.btnFootprintFullRetry.disabled = true;
  els.btnFootprintFullForce.disabled = true;
  els.footprintFullFeedback.hidden = true;

  try {
    const res = await estimateFootprint({
      nome: state.auth.nome,
      password: state.auth.password,
      fondamentali: base.risposte,
      vociBase: base.vociBase,
      testoLibero,
      forceEstimate,
      pendingAiCalls: state.footprintPendingAiCalls
    });

    if (!res.datiSufficienti && !forceEstimate && res.domandeChiarimento.length > 0) {
      // NON salvare e NON sovrascrivere il profilo; lascia il testo originale nella textarea
      state.footprintPendingAiCalls += res.aiCallsDelta || 1;
      showClarifyQuestions(
        els.footprintFullClarifyBox,
        els.footprintFullClarifyList,
        res.domandeChiarimento
      );
      els.fieldFootprintFree.focus();
      showToast('Aggiungi i dettagli richiesti nel testo o scegli "Salva comunque con stima media".', 'info');
      return;
    }

    hideFootprintClarifyBoxes();
    state.footprintPendingAiCalls = 0;
    if (res.profilo) {
      state.footprintProfile = res.profilo;
      saveCachedFootprint(res.profilo);
    }
    renderPersonalFootprintCard();
    els.footprintDialog.close();
    showToast('La tua impronta annuale è stata salvata!', 'success');
  } catch (err) {
    const isRate = Boolean(err?.isRateLimit || err?.errorCode === 'AI_RATE_LIMIT');
    showAiFeedback(
      els.footprintFullFeedback,
      err.message || 'Impossibile calcolare o salvare l’impronta. Riprova tra poco.',
      isRate ? 'ratelimit' : 'error'
    );
    showToast(isRate ? 'Servizio IA momentaneamente affollato.' : 'Errore nel salvataggio impronta.', 'error');
  } finally {
    state.isSavingFootprint = false;
    setButtonLoading(els.btnSubmitFootprintFull, false, '', idleHtml);
    els.btnFootprintFullRetry.disabled = false;
    els.btnFootprintFullForce.disabled = false;
  }
}

async function submitFootprintNote({ forceEstimate = false } = {}) {
  if (!state.auth || state.isSavingFootprint) return;

  const nota = els.fieldFootprintNote.value.trim();
  if (nota.length < 3) {
    showAiFeedback(
      els.footprintNoteFeedback,
      'Scrivi brevemente cosa è cambiato (almeno 3 caratteri).',
      'warning'
    );
    els.fieldFootprintNote.focus();
    return;
  }

  state.isSavingFootprint = true;
  const idleHtml = `${SVG_SPARKLE}<span>Aggiorna impronta con IA</span>`;
  const loadingText = forceEstimate ? 'Aggiornamento con stima media...' : 'Aggiornamento impronta con IA...';
  setButtonLoading(els.btnSubmitFootprintNote, true, loadingText, idleHtml);
  els.btnFootprintNoteRetry.disabled = true;
  els.btnFootprintNoteForce.disabled = true;
  els.footprintNoteFeedback.hidden = true;

  try {
    const res = await updateFootprintWithNote({
      nome: state.auth.nome,
      password: state.auth.password,
      nota,
      forceEstimate,
      pendingAiCalls: state.footprintPendingAiCalls
    });

    if (!res.datiSufficienti && !forceEstimate && res.domandeChiarimento.length > 0) {
      // NON salvare e NON sovrascrivere il profilo; lascia la nota originale nella textarea
      state.footprintPendingAiCalls += res.aiCallsDelta || 1;
      showClarifyQuestions(
        els.footprintNoteClarifyBox,
        els.footprintNoteClarifyList,
        res.domandeChiarimento
      );
      els.fieldFootprintNote.focus();
      showToast('Aggiungi i dettagli richiesti nella nota o scegli "Salva comunque con stima media".', 'info');
      return;
    }

    hideFootprintClarifyBoxes();
    state.footprintPendingAiCalls = 0;
    if (res.profilo) {
      state.footprintProfile = res.profilo;
      saveCachedFootprint(res.profilo);
    }
    renderPersonalFootprintCard();
    setFootprintDialogTab('note');
    els.fieldFootprintNote.value = '';

    const deltaSign = res.deltaKgAnno > 0 ? '+' : '';
    const deltaLabel = res.deltaKgAnno !== 0 ? ` (${deltaSign}${formatInt(res.deltaKgAnno)} kg CO₂e/anno)` : '';
    const msg = res.riepilogoModifiche
      ? `${res.riepilogoModifiche}${deltaLabel && !res.riepilogoModifiche.includes('kg') ? deltaLabel : ''}`
      : `Impronta aggiornata${deltaLabel}!`;

    showAiFeedback(els.footprintNoteFeedback, msg, 'success');
    showToast('Impronta aggiornata con successo!', 'success');
  } catch (err) {
    const isRate = Boolean(err?.isRateLimit || err?.errorCode === 'AI_RATE_LIMIT');
    showAiFeedback(
      els.footprintNoteFeedback,
      err.message || 'Impossibile aggiornare l’impronta con la nota. Riprova tra poco.',
      isRate ? 'ratelimit' : 'error'
    );
    showToast(isRate ? 'Servizio IA momentaneamente affollato.' : 'Errore aggiornamento impronta.', 'error');
  } finally {
    state.isSavingFootprint = false;
    setButtonLoading(els.btnSubmitFootprintNote, false, '', idleHtml);
    els.btnFootprintNoteRetry.disabled = false;
    els.btnFootprintNoteForce.disabled = false;
  }
}

/* ==========================================================================
   Impostazioni Account (Profilo, Cambio PIN, Permesso GPS, Logout)
   ========================================================================== */

async function refreshGpsPermissionStatus() {
  if (!('geolocation' in navigator)) {
    els.gpsPermissionBadge.textContent = 'Non supportato';
    els.gpsPermissionBadge.className = 'card__badge card__badge--amber';
    return;
  }

  if (navigator.permissions && typeof navigator.permissions.query === 'function') {
    try {
      const status = await navigator.permissions.query({ name: 'geolocation' });
      const applyBadge = (st) => {
        if (st === 'granted') {
          els.gpsPermissionBadge.textContent = 'Consentito';
          els.gpsPermissionBadge.className = 'card__badge card__badge--water';
        } else if (st === 'denied') {
          els.gpsPermissionBadge.textContent = 'Negato';
          els.gpsPermissionBadge.className = 'card__badge card__badge--amber';
        } else {
          els.gpsPermissionBadge.textContent = 'Da richiedere';
          els.gpsPermissionBadge.className = 'card__badge';
        }
      };
      applyBadge(status.state);
      status.onchange = () => applyBadge(status.state);
      return;
    } catch {
      // Safari iOS o browser senza Permissions API per geolocation
    }
  }

  els.gpsPermissionBadge.textContent = 'Verifica manuale';
  els.gpsPermissionBadge.className = 'card__badge';
}

function openAccountDialog({ focusGps = false } = {}) {
  if (!state.auth) return;
  els.accountUsername.value = state.auth.nome;
  els.accountCurrentPinDisplay.value = state.auth.password;
  els.accountCurrentPinDisplay.type = 'password';
  els.btnToggleAccountPin.setAttribute('aria-pressed', 'false');
  els.btnToggleAccountPin.setAttribute('aria-label', 'Mostra PIN attuale');
  const iconShow = $('icon-acc-pin-show');
  const iconHide = $('icon-acc-pin-hide');
  if (iconShow && iconHide) {
    iconShow.hidden = false;
    iconHide.hidden = true;
  }

  els.changePinForm.reset();
  els.changePinFeedback.hidden = true;
  if (els.toggleUiSounds) {
    els.toggleUiSounds.setAttribute('aria-checked', String(state.uiSoundsEnabled));
  }
  if (els.inputWaterGoal) {
    els.inputWaterGoal.value = String(state.waterGoalLiters);
  }
  refreshGpsPermissionStatus();

  if (!els.accountDialog.open) {
    els.accountDialog.showModal();
  }

  if (focusGps) {
    window.setTimeout(() => {
      els.accountGpsSection.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 60);
  }
}

async function handleChangePinSubmit(event) {
  event.preventDefault();
  if (!state.auth) return;

  els.changePinFeedback.hidden = true;
  const oldPin = els.inputOldPin.value.trim();
  const newPin = els.inputNewPin.value.trim();
  const confirmPin = els.inputConfirmNewPin.value.trim();

  if (!oldPin) {
    showAiFeedback(els.changePinFeedback, 'Inserisci il PIN / password attuale.', 'error');
    els.inputOldPin.focus();
    return;
  }
  if (newPin.length < 4 || newPin.length > 64) {
    showAiFeedback(els.changePinFeedback, 'Il nuovo PIN / password deve avere almeno 4 caratteri.', 'error');
    els.inputNewPin.focus();
    return;
  }
  if (newPin !== confirmPin) {
    showAiFeedback(els.changePinFeedback, 'I due nuovi PIN / password non coincidono.', 'error');
    els.inputConfirmNewPin.focus();
    return;
  }

  const idleHtml = 'Aggiorna PIN / Password';
  setButtonLoading(els.btnSubmitChangePin, true, 'Aggiornamento...', idleHtml);

  try {
    await changePin({
      nome: state.auth.nome,
      currentPassword: oldPin,
      newPassword: newPin
    });

    saveAuth({ nome: state.auth.nome, password: newPin });
    els.accountCurrentPinDisplay.value = newPin;
    els.changePinForm.reset();
    showAiFeedback(els.changePinFeedback, 'PIN / password aggiornato e salvato su questo dispositivo!', 'success');
    showToast('PIN / password aggiornato con successo.', 'success');
  } catch (err) {
    showAiFeedback(els.changePinFeedback, err.message || 'Impossibile aggiornare il PIN.', 'error');
  } finally {
    setButtonLoading(els.btnSubmitChangePin, false, '', idleHtml);
  }
}

/* ==========================================================================
   Event Wiring & Initialization
   ========================================================================== */

function bindEvents() {
  // Online / Offline indicator
  const syncOnlineState = () => {
    els.offlineBanner.hidden = navigator.onLine;
  };
  window.addEventListener('online', syncOnlineState);
  window.addEventListener('offline', syncOnlineState);
  syncOnlineState();

  // PWA Install Prompt
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    state.deferredInstallPrompt = e;
    els.installBanner.hidden = false;
  });

  els.btnInstallApp.addEventListener('click', async () => {
    if (!state.deferredInstallPrompt) return;
    state.deferredInstallPrompt.prompt();
    await state.deferredInstallPrompt.userChoice;
    state.deferredInstallPrompt = null;
    els.installBanner.hidden = true;
  });

  els.btnDismissInstall.addEventListener('click', () => {
    els.installBanner.hidden = true;
  });

  // Auth mode tabs (Accedi / Registrati)
  els.authTabLogin.addEventListener('click', () => {
    setAuthMode('login');
    els.loginNome.focus();
  });

  els.authTabSignup.addEventListener('click', () => {
    setAuthMode('signup');
    els.loginNome.focus();
  });

  // Password visibility toggle
  els.btnTogglePin.addEventListener('click', () => {
    const isPassword = els.loginPin.type === 'password';
    els.loginPin.type = isPassword ? 'text' : 'password';
    if (!els.signupConfirmField.hidden) {
      els.signupPasswordConfirm.type = isPassword ? 'text' : 'password';
    }
    els.btnTogglePin.setAttribute('aria-pressed', String(isPassword));
    els.btnTogglePin.setAttribute('aria-label', isPassword ? 'Nascondi password' : 'Mostra password');
    const iconShow = $('icon-pin-show');
    const iconHide = $('icon-pin-hide');
    if (iconShow && iconHide) {
      iconShow.hidden = isPassword;
      iconHide.hidden = !isPassword;
    }
  });

  // Live password-confirm validation in signup mode
  const syncPasswordConfirmValidity = () => {
    if (state.authMode !== 'signup') {
      els.signupPasswordConfirm.setCustomValidity('');
      return;
    }
    const p1 = els.loginPin.value;
    const p2 = els.signupPasswordConfirm.value;
    if (p2 && p1 !== p2) {
      els.signupPasswordConfirm.setCustomValidity('Le due password non coincidono.');
    } else {
      els.signupPasswordConfirm.setCustomValidity('');
    }
  };
  els.loginPin.addEventListener('input', syncPasswordConfirmValidity);
  els.signupPasswordConfirm.addEventListener('input', syncPasswordConfirmValidity);

  // Login / Sign Up Form
  els.loginForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    els.loginServerError.hidden = true;
    syncPasswordConfirmValidity();

    if (!els.loginForm.checkValidity()) {
      const firstInvalid = els.loginForm.querySelector(':invalid');
      if (firstInvalid) {
        firstInvalid.dispatchEvent(new Event('invalid', { cancelable: true }));
        firstInvalid.focus();
      }
      return;
    }

    const isSignup = state.authMode === 'signup';
    const nome = els.loginNome.value.trim();
    const password = els.loginPin.value.trim();

    if (isSignup && password !== els.signupPasswordConfirm.value.trim()) {
      els.signupPasswordConfirm.setCustomValidity('Le due password non coincidono.');
      els.signupPasswordConfirm.dispatchEvent(new Event('invalid', { cancelable: true }));
      els.signupPasswordConfirm.focus();
      return;
    }

    const idleHtml = isSignup ? '<span>Crea account</span>' : '<span>Accedi</span>';
    setButtonLoading(
      els.btnLoginSubmit,
      true,
      isSignup ? 'Creazione account...' : 'Accesso in corso...',
      idleHtml
    );

    try {
      const res = isSignup
        ? await registerUser(nome, password)
        : await verifyAndLoadData(nome, password);

      saveAuth({ nome: res.user.nome || nome, password });
      state.cleanups = res.cleanups;
      state.reports = res.reports || [];
      state.footprintProfile = res.footprintProfile ?? null;
      saveCachedCleanups(state.cleanups);
      saveCachedReports(state.reports);
      saveCachedFootprint(state.footprintProfile);
      els.loginForm.reset();
      els.loginPin.type = 'password';
      els.signupPasswordConfirm.type = 'password';
      els.btnTogglePin.setAttribute('aria-pressed', 'false');
      els.btnTogglePin.setAttribute('aria-label', 'Mostra password');
      const iconShow = $('icon-pin-show');
      const iconHide = $('icon-pin-hide');
      if (iconShow && iconHide) {
        iconShow.hidden = false;
        iconHide.hidden = true;
      }
      enterAppShell();
      showToast(
        isSignup
          ? `Account creato! Benvenuto/a, ${state.auth.nome}!`
          : `Benvenuto/a, ${state.auth.nome}!`,
        'success'
      );
    } catch (err) {
      els.loginServerError.textContent =
        err.message ||
        (isSignup
          ? 'Registrazione non riuscita. Riprova tra qualche istante.'
          : 'Accesso fallito. Controlla nome utente e password.');
      els.loginServerError.hidden = false;
    } finally {
      setButtonLoading(els.btnLoginSubmit, false, '', idleHtml);
    }
  });

  // Header Account Settings button & dialog
  els.btnAccountSettings.addEventListener('click', () => openAccountDialog({ focusGps: false }));
  els.btnCloseAccount.addEventListener('click', () => els.accountDialog.close());

  els.btnToggleAccountPin.addEventListener('click', () => {
    const isPassword = els.accountCurrentPinDisplay.type === 'password';
    els.accountCurrentPinDisplay.type = isPassword ? 'text' : 'password';
    els.btnToggleAccountPin.setAttribute('aria-pressed', String(isPassword));
    els.btnToggleAccountPin.setAttribute('aria-label', isPassword ? 'Nascondi PIN attuale' : 'Mostra PIN attuale');
    const iconShow = $('icon-acc-pin-show');
    const iconHide = $('icon-acc-pin-hide');
    if (iconShow && iconHide) {
      iconShow.hidden = isPassword;
      iconHide.hidden = !isPassword;
    }
  });

  els.changePinForm.addEventListener('submit', handleChangePinSubmit);

  els.toggleUiSounds.addEventListener('click', () => {
    const next = !state.uiSoundsEnabled;
    saveUiSoundsPref(next);
    if (next) soundFx.playTick();
  });

  els.btnSaveWaterGoal.addEventListener('click', () => {
    const val = parseIntInput(els.inputWaterGoal.value);
    if (val < 100) {
      showToast('Inserisci un obiettivo di almeno 100 litri.', 'error');
      els.inputWaterGoal.focus();
      return;
    }
    saveWaterGoalPref(val);
    soundFx.playTick();
    showToast(`Obiettivo acqua aggiornato a ${formatInt(val)} L/anno.`, 'success');
  });

  els.btnAccountCheckGps.addEventListener('click', async () => {
    const idleHtml = `${SVG_COMPASS}<span>Verifica GPS</span>`;
    setButtonLoading(els.btnAccountCheckGps, true, 'Verifica GPS...', idleHtml);
    try {
      const pos = await getBrowserLocation();
      await refreshGpsPermissionStatus();
      els.gpsDeniedBox.hidden = true;
      els.reportGpsDeniedBox.hidden = true;
      showToast(`GPS attivo (${pos.lat.toFixed(4)}, ${pos.lng.toFixed(4)}).`, 'success');
    } catch (err) {
      await refreshGpsPermissionStatus();
      showToast(err.message || 'Impossibile accedere al GPS.', 'error');
    } finally {
      setButtonLoading(els.btnAccountCheckGps, false, '', idleHtml);
    }
  });

  els.btnAccountLogout.addEventListener('click', () => {
    els.accountDialog.close();
    els.logoutDialog.showModal();
  });

  // Delete cleanup confirmation dialog
  els.btnCancelDeleteCleanup.addEventListener('click', () => {
    state.pendingDeleteCleanupId = null;
    els.deleteCleanupDialog.close();
  });
  els.btnConfirmDeleteCleanup.addEventListener('click', confirmDeleteCleanup);

  // Post-resolution collector attribution dialog
  els.btnResolveClose.addEventListener('click', () => {
    state.lastResolvedReport = null;
    els.resolveReportDialog.close();
  });
  els.btnResolveLogCleanup.addEventListener('click', () => {
    const resolved = state.lastResolvedReport;
    state.lastResolvedReport = null;
    els.resolveReportDialog.close();
    startCleanupFromResolvedReport(resolved);
  });

  // Logout confirmation dialog (aperto esclusivamente da Impostazioni Account)
  els.btnCancelLogout.addEventListener('click', () => {
    els.logoutDialog.close();
  });

  els.btnConfirmLogout.addEventListener('click', () => {
    els.logoutDialog.close();
    collapseAnyExpandedMap();
    clearAuth();
    state.personalTimeFilter = 'all';
    state.communityTimeFilter = 'all';
    state.communityReportsTimeFilter = 'all';
    state.reportStatusFilter = 'all';
    state.personalHistoryExpanded = false;
    state.personalReportsExpanded = false;
    resetCleanupForm();
    resetReportForm();
    showAuthScreen();
    els.loginNome.focus();
  });

  // Bottom Navigation (Personale | + Raccolta | Community)
  [els.navBtnPersonal, els.navBtnNew, els.navBtnCommunity].forEach((btn) => {
    btn.addEventListener('click', () => {
      collapseAnyExpandedMap();
      switchView(btn.dataset.view, true);
    });
  });

  // Expand / Fullscreen buttons sulle 3 mappe + Escape per ridurre
  els.btnExpandPersonalMap.addEventListener('click', () => {
    toggleMapExpand(els.personalMapStage, els.btnExpandPersonalMap, personalMapState);
  });
  els.btnExpandCommunityMap.addEventListener('click', () => {
    toggleMapExpand(els.communityMapStage, els.btnExpandCommunityMap, communityMapState);
  });
  els.btnExpandReportsMap.addEventListener('click', () => {
    toggleMapExpand(els.reportsMapStage, els.btnExpandReportsMap, reportsMapState);
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && expandedMapCtx) {
      collapseAnyExpandedMap();
    }
  });

  // Entry mode toggle (Raccolta vs Segnalazione) & Cleanup sub-mode (Foto vs Sacchi)
  els.tabEntryCleanup.addEventListener('click', () => { soundFx.playTick(); setNewEntryMode('cleanup'); });
  els.tabEntryReport.addEventListener('click', () => { soundFx.playTick(); setNewEntryMode('report'); });
  els.tabCleanupPhoto.addEventListener('click', () => { soundFx.playTick(); setCleanupInputMode('photo'); });
  els.tabCleanupBags.addEventListener('click', () => { soundFx.playTick(); setCleanupInputMode('bags'); });
  els.btnCancelEdit.addEventListener('click', cancelEditCleanup);

  // Multi-bag controls (Sacchi — accordion: apre il nuovo sacco e chiude gli altri)
  els.btnAddBag.addEventListener('click', () => {
    if (state.bags.length >= MAX_BAGS) {
      showToast(`Massimo ${MAX_BAGS} sacchi per raccolta.`, 'info');
      return;
    }
    const newBag = createEmptyBag();
    state.bags.push(newBag);
    state.activeBagId = newBag.id;
    renderBagsList();
    const newCard = els.bagsList.querySelector(`[data-bag-id="${newBag.id}"]`);
    if (newCard) {
      newCard.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
    showToast(`Aggiunto Sacco ${state.bags.length}.`, 'info');
  });
  els.btnEstimateBag.addEventListener('click', handleEstimateBag);

  // Photo inputs (Raccolta)
  els.inputPhotoCamera.addEventListener('change', handlePhotoSelected);
  els.inputPhotoGallery.addEventListener('change', handlePhotoSelected);
  els.btnRemovePhoto.addEventListener('click', clearPhotoState);
  els.btnAnalyzeAi.addEventListener('click', handleAnalyzeWithAi);

  // Photo inputs, IA & Interactive Equipment Pills (Segnalazione)
  els.inputReportCamera.addEventListener('change', handleReportPhotosSelected);
  els.inputReportGallery.addEventListener('change', handleReportPhotosSelected);
  els.btnRemoveReportPhotos.addEventListener('click', () => {
    state.reportPhotos = [];
    renderReportPhotosUI();
  });
  els.btnAnalyzeReport.addEventListener('click', handleAnalyzeReport);

  els.btnOpenCustomEquip.addEventListener('click', () => {
    const willOpen = els.customEquipInline.hidden;
    els.customEquipInline.hidden = !willOpen;
    els.btnOpenCustomEquip.setAttribute('aria-expanded', String(willOpen));
    if (willOpen) {
      els.inputCustomEquip.focus();
    }
  });
  els.btnConfirmCustomEquip.addEventListener('click', () => {
    const val = els.inputCustomEquip.value.trim();
    if (!val) return;
    addCustomEquipmentItem(val);
    closeCustomEquipInline();
  });
  els.btnCancelCustomEquip.addEventListener('click', closeCustomEquipInline);
  els.inputCustomEquip.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      const val = els.inputCustomEquip.value.trim();
      if (val) {
        addCustomEquipmentItem(val);
        closeCustomEquipInline();
      }
    } else if (e.key === 'Escape') {
      e.preventDefault();
      closeCustomEquipInline();
    }
  });

  els.reportForm.addEventListener('submit', handleSaveReport);

  // Location actions & Reusable Place Autocomplete (Raccolta + Segnalazione)
  els.btnGpsNow.addEventListener('click', () => triggerBrowserGps({ silent: false }));
  els.btnPickMap.addEventListener('click', () => openMapPicker('cleanup'));
  els.btnGpsDeniedGuide.addEventListener('click', () => openAccountDialog({ focusGps: true }));

  els.btnReportGpsNow.addEventListener('click', () => triggerReportBrowserGps({ silent: false }));
  els.btnReportPickMap.addEventListener('click', () => openMapPicker('report'));
  els.btnReportGpsDeniedGuide.addEventListener('click', () => openAccountDialog({ focusGps: true }));

  cleanupPlaceAutocomplete = createPlaceAutocompleteController({
    inputEl: els.fieldLuogo,
    statusEl: els.placeSearchStatus,
    listEl: els.placeSuggestions,
    onSelect: (item) => {
      applyCoordinates(item.lat, item.lng, 'search', { autoGeocode: false });
      showToast('Luogo e coordinate impostati dalla ricerca.', 'success');
    }
  });

  reportPlaceAutocomplete = createPlaceAutocompleteController({
    inputEl: els.fieldReportLuogo,
    statusEl: els.reportPlaceSearchStatus,
    listEl: els.reportPlaceSuggestions,
    onSelect: (item) => {
      applyReportCoordinates(item.lat, item.lng, 'search', { autoGeocode: false });
      showToast('Luogo segnalazione impostato dalla ricerca.', 'success');
    }
  });

  document.addEventListener('click', (e) => {
    if (!e.target.closest('.place-autocomplete')) {
      cleanupPlaceAutocomplete?.close();
      reportPlaceAutocomplete?.close();
    }
  });

  // Map picker dialog actions
  const closePicker = () => els.mapPickerDialog.close();
  els.btnClosePicker.addEventListener('click', closePicker);
  els.btnCancelPicker.addEventListener('click', closePicker);
  els.btnConfirmPicker.addEventListener('click', async () => {
    if (!pickerTempCoords) return;
    els.mapPickerDialog.close();
    if (state.mapPickerTarget === 'report') {
      await applyReportCoordinates(pickerTempCoords.lat, pickerTempCoords.lng, 'manual', { autoGeocode: true });
    } else {
      await applyCoordinates(pickerTempCoords.lat, pickerTempCoords.lng, 'manual', { autoGeocode: true });
    }
    showToast('Punto sulla mappa confermato.', 'success');
  });

  // Material stepper +/- buttons
  els.cleanupForm.querySelectorAll('[data-step-target]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const target = $(btn.dataset.stepTarget);
      if (!target) return;
      const delta = Number(btn.dataset.step) || 0;
      const next = Math.max(0, parseIntInput(target.value) + delta);
      target.value = String(next);
      updateLiveImpactPreview();
    });
  });

  // Live impact updates on manual typing
  els.fieldPeso.addEventListener('input', () => {
    state.bagWeightAutoSynced = false;
    updateLiveImpactPreview();
  });
  [
    els.countPlastica,
    els.countMetallo,
    els.countVetro,
    els.countMozziconi,
    els.countIndifferenziato
  ].forEach((input) => {
    input.addEventListener('input', updateLiveImpactPreview);
  });

  els.btnResetForm.addEventListener('click', () => {
    if (state.newEntryMode === 'report') {
      resetReportForm();
    } else {
      resetCleanupForm();
    }
    showToast('Modulo azzerato.', 'info');
  });

  els.cleanupForm.addEventListener('submit', handleSaveCleanup);

  // La mia impronta annuale (Personale + Dialog)
  els.btnOpenFootprintStart.addEventListener('click', openFootprintDialog);
  els.btnOpenFootprintUpdate.addEventListener('click', openFootprintDialog);
  els.btnCloseFootprint.addEventListener('click', () => els.footprintDialog.close());
  els.tabFootprintNote.addEventListener('click', () => setFootprintDialogTab('note'));
  els.tabFootprintFull.addEventListener('click', () => setFootprintDialogTab('full'));

  els.footprintFullForm.addEventListener('change', updateFootprintBasePreview);
  els.fieldFpKm.addEventListener('input', updateFootprintBasePreview);

  els.footprintFullForm.addEventListener('submit', (e) => {
    e.preventDefault();
    submitFootprintFull({ forceEstimate: false });
  });
  els.btnFootprintFullRetry.addEventListener('click', () => submitFootprintFull({ forceEstimate: false }));
  els.btnFootprintFullForce.addEventListener('click', () => submitFootprintFull({ forceEstimate: true }));

  els.footprintNoteForm.addEventListener('submit', (e) => {
    e.preventDefault();
    submitFootprintNote({ forceEstimate: false });
  });
  els.btnFootprintNoteRetry.addEventListener('click', () => submitFootprintNote({ forceEstimate: false }));
  els.btnFootprintNoteForce.addEventListener('click', () => submitFootprintNote({ forceEstimate: true }));

  // Personal & Community Mostra tutte/meno toggles, Community sub-tabs, Reports filter & Time period filters
  els.btnTogglePersonalHistory.addEventListener('click', () => {
    state.personalHistoryExpanded = !state.personalHistoryExpanded;
    renderPersonalView();
  });
  els.btnTogglePersonalReports.addEventListener('click', () => {
    state.personalReportsExpanded = !state.personalReportsExpanded;
    renderPersonalReportsSection();
  });
  els.tabCommunityCleanups.addEventListener('click', () => setCommunityTab('cleanups'));
  els.tabCommunityReports.addEventListener('click', () => setCommunityTab('reports'));

  els.reportsStatusFilter.querySelectorAll('[data-report-filter]').forEach((btn) => {
    btn.addEventListener('click', () => {
      soundFx.playTick();
      state.reportStatusFilter = btn.dataset.reportFilter === 'all' ? 'all' : 'open';
      renderCommunityReportsView();
    });
  });

  document.querySelectorAll('.time-filter-bar[data-time-scope]').forEach((bar) => {
    const scope = bar.dataset.timeScope;
    bar.querySelectorAll('.time-chip').forEach((chip) => {
      chip.addEventListener('click', () => {
        soundFx.playTick();
        const period = chip.dataset.period || 'all';
        if (scope === 'personal') {
          state.personalTimeFilter = period;
          state.personalHistoryExpanded = false;
          state.personalReportsExpanded = false;
          renderPersonalView();
        } else if (scope === 'community') {
          state.communityTimeFilter = period;
          renderCommunityCleanupsSubView();
        } else if (scope === 'community-reports') {
          state.communityReportsTimeFilter = period;
          renderCommunityReportsView();
        }
      });
    });
  });
}

function registerServiceWorker() {
  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      navigator.serviceWorker
        .register('./sw.js', { updateViaCache: 'none' })
        .then((reg) => reg.update().catch(() => {}))
        .catch((err) => {
          console.warn('Service Worker non registrato:', err);
        });
    });
  }
}

function init() {
  loadAppPreferences();
  initValidationAriaSync();
  renderBagsList();
  renderReportEquipmentUI();
  bindEvents();
  initPullToRefresh();
  registerServiceWorker();

  const savedAuth = loadSavedAuth();
  if (savedAuth) {
    state.auth = savedAuth;
    state.cleanups = loadCachedCleanups();
    state.reports = loadCachedReports();
    state.footprintProfile = loadCachedFootprint(savedAuth.nome);
    enterAppShell();
    refreshCleanups({ silent: true });
  } else {
    showAuthScreen();
  }
}

init();
