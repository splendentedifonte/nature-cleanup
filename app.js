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
  deleteReport,
  changePin,
  deleteAccount,
  estimateFootprint,
  updateFootprintWithNote,
  reverseGeocode,
  searchPlaces,
  extractComuneForCommunity,
  normalizeCleanupRecord,
  normalizeReportRecord
} from './api.js?v=14';
import {
  processPhotoFile,
  getBrowserLocation,
  toDatetimeLocalValue,
  MAX_PHOTOS
} from './media.js?v=8';
import {
  IMPACT_CONFIG,
  calculateImpact,
  calculateQuickAdd,
  estimateBagOffline,
  calculateAiFootprint,
  calculateEquivalences,
  calculateBaseFootprint,
  resolveAnnualFootprints,
  computeAllDifficultyTargets,
  getCommunityRegisteredCount as computeCommunityMemberCount,
  computeCommunityGoals,
  parseSafeNumber,
  toNonNegativeInt,
  round2,
  round4,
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
} from './impact.js?v=12';

const STORAGE_AUTH_KEY = 'natura_pulita_auth_v1';
const STORAGE_CACHE_KEY = 'natura_pulita_cleanups_cache_v1';
const STORAGE_REPORTS_CACHE_KEY = 'natura_pulita_reports_cache_v1';
const STORAGE_FOOTPRINT_CACHE_KEY = 'natura_pulita_footprint_cache_v1';
const STORAGE_SOUNDS_KEY = 'natura_pulita_sounds_v1';
const STORAGE_DIFFICULTY_KEY = 'natura_pulita_difficulty_v1';
const STORAGE_THEME_KEY = 'np_theme';
const STORAGE_ONBOARDING_KEY = 'natura_pulita_onboarding_v1';
const STORAGE_QUICK_ADD_USED_KEY = 'natura_pulita_quick_add_used_v1';
const SESSION_FIRST_HINT_DISMISSED_KEY = 'natura_pulita_first_hint_dismissed_v1';
const SESSION_QUICK_HINT_DISMISSED_KEY = 'natura_pulita_quick_hint_dismissed_v1';
const THEME_META_COLORS = {
  dark: '#081e22',
  light: '#F3F7F5'
};

const DIFFICULTY_META = {
  easy: {
    ...IMPACT_CONFIG.CHALLENGE_LEVELS.levels.easy,
    shortSub: '0,5% CO₂ · 5% Acqua',
    fact: 'Vive solo in alcuni canali del Messico ed è in pericolo critico in natura.'
  },
  medium: {
    ...IMPACT_CONFIG.CHALLENGE_LEVELS.levels.medium,
    shortSub: '1,5% CO₂ · 15% Acqua',
    fact: 'È il cetaceo più raro al mondo: ne restano pochissimi esemplari.'
  },
  hard: {
    ...IMPACT_CONFIG.CHALLENGE_LEVELS.levels.hard,
    shortSub: '5% CO₂ · 40% Acqua',
    fact: 'Era scomparso dall’Europa, oggi sta tornando grazie a progetti di reintroduzione.'
  },
  hardcore: {
    ...IMPACT_CONFIG.CHALLENGE_LEVELS.levels.hardcore,
    shortSub: '100% CO₂ · 100% Acqua',
    fact: 'È il mammifero più trafficato al mondo, protetto dalle sue caratteristiche scaglie.'
  }
};

// Silhouette SVG articolate con parti mobili in gruppi <g> distinti sui giunti anatomici (viewBox 88x52)
const SPECIES_SVGS = {
  // Easy — Axolotl: branchie a ciuffo (L/R), coda flessibile e zampette articolate
  easy: `<svg class="sp-svg" viewBox="0 0 88 52" fill="none" aria-hidden="true">
    <g class="sp-part sp-axo-tail">
      <path d="M 6 27 C 14 17, 26 19, 34 25 L 34 29 C 26 35, 14 36, 6 27 Z" fill="currentColor" opacity="0.48"/>
      <path d="M 9 27 Q 21 25.5 34 27" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/>
    </g>
    <g class="sp-part sp-axo-leg-b" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" opacity="0.82">
      <path d="M 39 32 L 35 41 M 35 41 L 32 42 M 35 41 L 37 43"/>
    </g>
    <path d="M 31 27 C 36 20, 49 20, 57 24 C 61 26, 61 32, 56 34 C 49 36, 36 35, 31 27 Z" fill="currentColor"/>
    <g class="sp-part sp-axo-leg-f" stroke="currentColor" stroke-width="2.3" stroke-linecap="round">
      <path d="M 51 32 L 54 41 M 54 41 L 57 42 M 54 41 L 52 43"/>
    </g>
    <g class="sp-part sp-axo-gills-l" stroke="currentColor" stroke-width="2.1" stroke-linecap="round">
      <path d="M 56 21 L 49 11 M 59 19 L 55 9 M 62 19 L 63 10"/>
    </g>
    <g class="sp-part sp-axo-gills-r" stroke="currentColor" stroke-width="2.1" stroke-linecap="round">
      <path d="M 56 33 L 49 43 M 59 35 L 56 45 M 62 35 L 63 44"/>
    </g>
    <ellipse cx="67" cy="27" rx="11.5" ry="9" fill="currentColor"/>
    <circle cx="72.5" cy="24.5" r="1.6" fill="#081e22"/>
    <path d="M 69.5 30 Q 74 32 77 29.5" stroke="#081e22" stroke-width="1.5" stroke-linecap="round"/>
  </svg>`,

  // Medium — Vaquita: pinna caudale propulsiva + pinne pettorali stabilizzatrici + bolle
  medium: `<svg class="sp-svg" viewBox="0 0 88 52" fill="none" aria-hidden="true">
    <circle class="sp-bubble-1" cx="74" cy="13" r="2.2" stroke="currentColor" stroke-width="1.4" opacity="0.75"/>
    <circle class="sp-bubble-2" cx="80" cy="19" r="1.4" fill="currentColor" opacity="0.65"/>
    <g class="sp-part sp-vaq-tail">
      <path d="M 28 28 C 22 28, 17 29, 14 30 L 6 23 C 9 28, 9 32, 6 38 L 15 32 C 19 32, 24 33, 28 32 Z" fill="currentColor"/>
    </g>
    <g class="sp-part sp-vaq-pec-b">
      <path d="M 54 32 C 52 37, 48 40, 46 39 C 47 36, 49 33, 52 32 Z" fill="currentColor" opacity="0.56"/>
    </g>
    <path d="M 25 28 C 32 24, 39 20, 44 11 C 47 16, 49 20, 53 21 C 63 21, 73 24, 76 29 C 77 32, 74 36, 67 37 C 55 39, 39 36, 25 32 Z" fill="currentColor"/>
    <g class="sp-part sp-vaq-pec-f">
      <path d="M 51 33 C 48 39, 43 43, 40 42 C 42 38, 45 34, 48 33 Z" fill="currentColor"/>
    </g>
    <circle cx="69" cy="28.5" r="2.6" fill="#081e22" opacity="0.55"/>
    <circle cx="69.3" cy="28.3" r="1.1" fill="#f8fafc"/>
  </svg>`,

  // Hard — Ibis eremita: ala anteriore, ala posteriore e testa/collo con cresta e becco curvo
  hard: `<svg class="sp-svg" viewBox="0 0 88 52" fill="none" aria-hidden="true">
    <g class="sp-part sp-ibis-wing-b">
      <path d="M 42 25 C 36 16, 28 11, 21 14 C 27 20, 33 25, 40 28 Z" fill="currentColor" opacity="0.6"/>
    </g>
    <path d="M 12 31 L 27 26 C 35 24, 47 24, 57 26 L 56 31 C 47 33, 35 34, 24 33 L 15 36 Z" fill="currentColor"/>
    <g class="sp-part sp-ibis-wing-f">
      <path d="M 46 26 C 42 13, 31 6, 19 9 C 26 17, 34 24, 42 29 Z" fill="currentColor" opacity="0.9"/>
    </g>
    <g class="sp-part sp-ibis-head">
      <path d="M 54 26 C 59 24, 63 22, 67 23 C 70 23.5, 71 26, 68 28.5 C 64 31, 59 31, 54 30.5 Z" fill="currentColor"/>
      <path d="M 68 25 C 75 26, 80 30, 83 38" stroke="currentColor" stroke-width="2.1" stroke-linecap="round"/>
      <path d="M 62 23 L 56 17 M 64 22 L 59 15 M 66 22 L 64 15" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/>
      <circle cx="66.5" cy="25.2" r="1.2" fill="#081e22"/>
    </g>
  </svg>`,

  // Hardcore — Pangolino: 4 zampe articolate con passo alternato, coda bilanciere, corpo a scaglie e testa
  hardcore: `<svg class="sp-svg" viewBox="0 0 88 52" fill="none" aria-hidden="true">
    <g class="sp-part sp-pan-tail">
      <path d="M 35 32 C 26 35, 17 37, 8 36 C 14 40, 25 40, 36 37 Z" fill="currentColor"/>
      <path d="M 27 36 L 30 37.5 L 27 39 M 19 37 L 22 38.2 L 19 39.2" stroke="#081e22" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round" opacity="0.65"/>
    </g>
    <g class="sp-part sp-pan-leg-bl" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" opacity="0.62">
      <path d="M 39 34 L 37 43 L 40 43"/>
    </g>
    <g class="sp-part sp-pan-leg-fl" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" opacity="0.62">
      <path d="M 56 34 L 55 43 L 58 43"/>
    </g>
    <g class="sp-part sp-pan-torso">
      <path d="M 32 33 C 37 21, 51 16, 63 23 C 68 26, 70 32, 66 36 L 35 37 Z" fill="currentColor"/>
      <path d="M 41 24 L 45 27 L 41 30 M 49 22 L 53 26 L 49 30 M 57 23 L 61 27 L 57 31 M 45 28 L 49 32 L 45 35 M 53 28 L 57 32 L 53 35" stroke="#081e22" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" opacity="0.72"/>
    </g>
    <g class="sp-part sp-pan-head">
      <path d="M 64 26 C 72 27, 78 31, 82 35 C 77 37, 70 36, 64 34 Z" fill="currentColor"/>
      <circle cx="72" cy="31" r="1.15" fill="#081e22"/>
    </g>
    <g class="sp-part sp-pan-leg-br" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round">
      <path d="M 43 34 L 41 43 L 44 43"/>
    </g>
    <g class="sp-part sp-pan-leg-fr" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round">
      <path d="M 60 34 L 59 43 L 62 43"/>
    </g>
  </svg>`
};

// Sfera corazzata del Pangolino quando si appallottola nell'easter egg (stessa tinta del Pangolino aperto, solchi scuri per profondità)
const SVG_PANGOLIN_BALL = `<svg class="sp-svg" viewBox="0 0 48 48" fill="none" aria-hidden="true">
  <circle cx="24" cy="24" r="18" fill="currentColor"/>
  <path d="M 13 18 L 19 22 L 14 28 M 20 12 L 26 17 L 20 23 M 28 14 L 34 20 L 28 26 M 18 26 L 25 30 L 20 36 M 27 26 L 34 31 L 28 36" stroke="#081e22" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" opacity="0.72"/>
  <circle cx="24" cy="24" r="17.5" stroke="#081e22" stroke-width="1.2" opacity="0.34"/>
</svg>`;

// Uniform linear SVG icons for dynamic UI
const SVG_SPARKLE = '<svg class="ui-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m12 3-1.9 5.8a2 2 0 0 1-1.3 1.3L3 12l5.8 1.9a2 2 0 0 1 1.3 1.3L12 21l1.9-5.8a2 2 0 0 1 1.3-1.3L21 12l-5.8-1.9a2 2 0 0 1-1.3-1.3Z"/></svg>';
const SVG_CHEVRON = '<svg class="ui-icon ui-icon--xs" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="6 9 12 15 18 9"/></svg>';
const SVG_CAMERA = '<svg class="ui-icon ui-icon--sm" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3l-2.5-3z"/><circle cx="12" cy="13" r="3"/></svg>';
const SVG_IMAGE = '<svg class="ui-icon ui-icon--sm" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect width="18" height="18" x="3" y="3" rx="2"/><circle cx="9" cy="9" r="2"/><path d="m21 15-3.1-3.1a2 2 0 0 0-2.8 0L6 21"/></svg>';
const SVG_COMPASS = '<svg class="ui-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="3 11 22 2 13 21 11 13 3 11"/></svg>';
const SVG_TRASH = '<svg class="ui-icon ui-icon--xs" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/><path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/></svg>';

const BAG_VOLUME_PRESETS = IMPACT_CONFIG.BAG_VOLUME_PRESETS;
const BAG_CONTENT_TYPES = ['Misto', 'Plastica', 'Alluminio', 'Altro metallo', 'Vetro', 'Indifferenziato'];
const PERSONAL_LIST_LIMIT = 5;
const COMMUNITY_LIST_LIMIT = 10;

const PREDEFINED_REPORT_EQUIPMENT = [
  'Guanti',
  'Sacchi',
  'Scarpe robuste',
  'Zaino / Borse',
  'Auto',
  '2 persone'
];

const MAX_ENTRIES = 16;
const MATERIAL_FIELDS = IMPACT_CONFIG.CATEGORIES.map((key) => ({
  key,
  label: IMPACT_CONFIG.CATEGORY_LABELS[key]
}));

function createEmptyKgByCategory(prefill = {}) {
  const src = prefill && typeof prefill === 'object' ? prefill : {};
  return {
    plastica: round4(Math.max(0, Number(src.plastica) || 0)),
    alluminio: round4(Math.max(0, Number(src.alluminio) || 0)),
    altro_metallo: round4(Math.max(0, Number(src.altro_metallo) || 0)),
    vetro: round4(Math.max(0, Number(src.vetro) || 0)),
    mozziconi: round4(Math.max(0, Number(src.mozziconi) || 0)),
    indifferenziato: round4(Math.max(0, Number(src.indifferenziato) || 0))
  };
}

let nextEntryId = 1;
function createEmptyLooseEntry(prefill = {}) {
  return {
    id: nextEntryId++,
    kind: 'loose',
    photos: [], // Array<{ id, dataUrl, base64, mimeType, width, height, sizeKB, exif }>
    peso: prefill.peso !== undefined ? String(prefill.peso) : '0',
    plastica: Number(prefill.plastica) || 0,
    alluminio: Number(prefill.alluminio) || 0,
    altro_metallo: Number(prefill.altro_metallo) || 0,
    vetro: Number(prefill.vetro) || 0,
    mozziconi: Number(prefill.mozziconi) || 0,
    indifferenziato: Number(prefill.indifferenziato) || 0,
    kgByCategory: createEmptyKgByCategory(prefill.kgByCategory),
    note: prefill.note || '',
    aiCalls: 0,
    aiFeedback: '',
    aiFeedbackType: '',
    hazards: [],
    isBusy: false
  };
}

function createEmptyBagEntry() {
  return {
    id: nextEntryId++,
    kind: 'bag',
    peso: '',
    pesoUnknown: false,
    volume: '',
    volumeUnknown: true,
    contenutoTipo: 'Misto',
    descrizione: '',
    photo: null, // { dataUrl, base64, mimeType, width, height, sizeKB, exif }
    estimated: false,
    usedOfflineFallback: false,
    estPesoKg: 0,
    plastica: 0,
    alluminio: 0,
    altro_metallo: 0,
    vetro: 0,
    mozziconi: 0,
    indifferenziato: 0,
    kgByCategory: createEmptyKgByCategory(),
    aiCalls: 0,
    aiFeedback: '',
    aiFeedbackType: '',
    hazards: [],
    isBusy: false
  };
}

const state = {
  auth: null, // { nome, password }
  authMode: 'login', // 'login' | 'signup'
  cleanups: [],
  reports: [],
  footprintProfile: null,
  footprintDialogTab: 'note', // 'note' | 'full'
  footprintPendingAiCalls: 0,
  isSavingFootprint: false,
  footprintMandatoryOnboarding: false,
  activeView: 'new', // 'impact' | 'new' | 'map'
  impactScope: 'me', // 'me' | 'community'
  impactTimeFilter: 'all', // 'today' | 'week' | 'month' | 'year' | 'all'
  impactSelectedYear: new Date().getFullYear(),
  equivTab: 'bottles', // 'bottles' | 'water' | 'car'
  celebratedGoals: new Set(),
  newEntryMode: 'cleanup', // 'cleanup' | 'report'
  editingCleanupId: null,
  editingBaseAiCalls: 0,
  linkedReport: null, // { id, reporter } quando la raccolta risolve una segnalazione
  pendingDeleteCleanupId: null,
  pendingDeleteReportId: null,
  lastResolvedReport: null,
  tourDemoBackup: null,
  tourPreviewedAccount: false,
  personalHistoryExpanded: false,
  personalReportsExpanded: false,
  communityContributorsExpanded: false,
  mapFilters: {
    cleanups: true,
    openReports: true,
    resolvedReports: true,
    onlyMine: false
  },
  mapSelectedItem: null,
  mapHasInitialFit: false,
  hasExifDateApplied: false,
  location: {
    lat: null,
    lng: null,
    source: null // 'exif' | 'gps' | 'search' | 'manual'
  },
  // Raccolta mista unificata (parte vuota di default: l'utente aggiunge Sacchi o Sfusi)
  cleanupEntries: [],
  activeEntryId: null,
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
  isAnalyzingReport: false,
  isEstimatingAllBags: false,
  isSaving: false,
  isSavingReport: false,
  isLoadingData: false,
  hasSyncedInitialData: false,
  uiSoundsEnabled: true,
  difficulty: 'easy',
  theme: 'dark',
  quickAddCounts: {},
  deferredInstallPrompt: null,
  // Tour guidato interattivo (su richiesta)
  tourActive: false,
  tourIndex: 0
};

let nextPhotoId = 1;

// Autocompletamento luoghi Nominatim (condiviso tra Raccolta e Segnalazione)
const placeSearchCache = new Map();

// Unified fullscreen Leaflet map instance (Tab Destra: Mappa)
const unifiedMapState = {
  map: null,
  layer: null,
  markersByKey: new Map()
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
  desktopEcosystem: $('desktop-ecosystem'),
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
  signupBetaNotice: $('signup-beta-notice'),
  loginServerError: $('login-server-error'),
  btnLoginSubmit: $('btn-login-submit'),

  appShell: $('app-shell'),
  headerBrandLogo: $('header-brand-logo'),
  btnStartTour: $('btn-start-tour'),
  btnAccountSettings: $('btn-account-settings'),
  headerUserName: $('header-user-name'),
  mainContent: $('main-content'),
  ptrIndicator: $('ptr-indicator'),
  ptrSpinner: $('ptr-spinner'),
  ptrLabel: $('ptr-label'),

  viewImpact: $('view-impact'),
  viewNew: $('view-new'),
  viewMap: $('view-map'),
  navBtnImpact: $('nav-btn-impact'),
  navBtnNew: $('nav-btn-new'),
  navBtnMap: $('nav-btn-map'),
  navCenterRapidLabel: $('nav-center-rapid-label'),
  navCenterSrLabel: $('nav-center-sr-label'),
  navHintFirst: $('nav-hint-first'),
  btnNavHintFirstGo: $('btn-nav-hint-first-go'),
  btnNavHintFirstClose: $('btn-nav-hint-first-close'),
  navHintQuick: $('nav-hint-quick'),
  btnNavHintQuickGo: $('btn-nav-hint-quick-go'),
  btnNavHintQuickClose: $('btn-nav-hint-quick-close'),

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
  exifBadge: $('exif-badge'),
  entriesSummaryBadge: $('entries-summary-badge'),
  entriesAddBar: $('entries-add-bar'),
  btnAddBagEntry: $('btn-add-bag-entry'),
  btnAddLooseEntry: $('btn-add-loose-entry'),
  entriesList: $('entries-list'),
  entriesEmptyHint: $('entries-empty-hint'),
  entriesLiveWeight: $('entries-live-weight'),
  entriesLivePieces: $('entries-live-pieces'),
  entriesLiveImpact: $('entries-live-impact'),
  entriesLiveAi: $('entries-live-ai'),
  entriesEstimateAllWrap: $('entries-estimate-all-wrap'),
  btnEstimateAllBags: $('btn-estimate-all-bags'),
  entriesAiFeedback: $('entries-ai-feedback'),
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
  summaryTotalWeight: $('summary-total-weight'),
  summaryModeLabel: $('summary-mode-label'),
  summaryBreakdownLine: $('summary-breakdown-line'),
  summaryMaterialsChips: $('summary-materials-chips'),
  fieldNote: $('field-note'),

  previewCo2Label: $('preview-co2-label'),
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
  btnOpenCustomEquip: $('btn-open-custom-equip'),
  customEquipInline: $('custom-equip-inline'),
  inputCustomEquip: $('input-custom-equip'),
  btnConfirmCustomEquip: $('btn-confirm-custom-equip'),
  btnCancelCustomEquip: $('btn-cancel-custom-equip'),
  fieldReportNote: $('field-report-note'),
  reportSaveError: $('report-save-error'),
  btnSaveReport: $('btn-save-report'),

  // Scheda Impatto unificata (Sinistra — Io | Community)
  tabImpactMe: $('tab-impact-me'),
  tabImpactCommunity: $('tab-impact-community'),
  impactYearPickerWrap: $('impact-year-picker-wrap'),
  btnYearPrev: $('btn-year-prev'),
  btnYearNext: $('btn-year-next'),
  impactYearLabel: $('impact-year-label'),
  impactWaterCard: $('impact-water-card'),
  impactWaterFill: $('impact-water-fill'),
  impactWaterFishLayer: $('impact-water-fish-layer'),
  impactCo2Card: $('impact-co2-card'),
  impactCo2Tree: $('impact-co2-tree'),
  impactCo2Label: $('impact-co2-label'),
  impactKpiKg: $('impact-kpi-kg'),
  impactKpiCountSummary: $('impact-kpi-count-summary'),
  impactKpiWater: $('impact-kpi-water'),
  impactKpiWaterSub: $('impact-kpi-water-sub'),
  impactKpiCo2: $('impact-kpi-co2'),
  impactKpiCo2Sub: $('impact-kpi-co2-sub'),
  personalDirectCreditNote: $('personal-direct-credit-note'),
  equivHeadlineStat: $('equiv-headline-stat'),
  equivStage: $('equiv-stage'),
  equivPills: $('equiv-pills'),
  impactAiCallsBadge: $('impact-ai-calls-badge'),
  impactBalAvoided: $('impact-bal-avoided'),
  impactBalAiLabel: $('impact-bal-ai-label'),
  impactBalAiCost: $('impact-bal-ai-cost'),
  impactMeSlot: $('impact-me-slot'),
  impactCommunitySlot: $('impact-community-slot'),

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

  // La mia impronta annuale (Slot Io + Dialog)
  personalFootprintCard: $('personal-footprint-card'),
  footprintSpeciesBtn: $('footprint-species-btn'),
  footprintSpeciesWalker: $('footprint-species-walker'),
  footprintSpeciesMeter: $('footprint-species-meter'),
  footprintPangolinBall: $('footprint-pangolin-ball'),
  footprintSpeciesLabel: $('footprint-species-label'),
  footprintEmptyState: $('footprint-empty-state'),
  footprintFilledState: $('footprint-filled-state'),
  btnOpenFootprintStart: $('btn-open-footprint-start'),
  btnOpenFootprintUpdate: $('btn-open-footprint-update'),
  footprintTotalVal: $('footprint-total-val'),
  footprintTotalSub: $('footprint-total-sub'),
  footprintCompLabel: $('footprint-comp-label'),
  footprintCompVal: $('footprint-comp-val'),
  footprintCompSub: $('footprint-comp-sub'),
  footprintProgressLabel: $('footprint-progress-label'),
  footprintProgressPct: $('footprint-progress-pct'),
  footprintWaterTargetSub: $('footprint-water-target-sub'),
  footprintProgressBar: $('footprint-progress-bar'),
  footprintCo2ProgressLabel: $('footprint-co2-progress-label'),
  footprintCo2ProgressPct: $('footprint-co2-progress-pct'),
  footprintCo2TargetSub: $('footprint-co2-target-sub'),
  footprintCo2ProgressBar: $('footprint-co2-progress-bar'),
  footprintDetailsWrap: $('footprint-details-wrap'),
  btnToggleFootprintDetails: $('btn-toggle-footprint-details'),
  footprintDetailsPanel: $('footprint-details-panel'),
  footprintMetaLine: $('footprint-meta-line'),
  footprintBreakdownList: $('footprint-breakdown-list'),

  footprintDialog: $('footprint-dialog'),
  footprintDialogTitle: $('footprint-dialog-title'),
  footprintOnboardingNotice: $('footprint-onboarding-notice'),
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

  // Slot Community (dentro Impatto)
  communityGoalsCard: $('community-goals-card'),
  communityGoalsScaleBadge: $('community-goals-scale-badge'),
  communityGoalKgLabel: $('community-goal-kg-label'),
  communityGoalKgPct: $('community-goal-kg-pct'),
  communityGoalKgBar: $('community-goal-kg-bar'),
  communityGoalKgSub: $('community-goal-kg-sub'),
  communityGoalWaterLabel: $('community-goal-water-label'),
  communityGoalWaterPct: $('community-goal-water-pct'),
  communityGoalWaterBar: $('community-goal-water-bar'),
  communityGoalWaterSub: $('community-goal-water-sub'),
  communityMembersCount: $('community-members-count'),
  communityContributorsList: $('community-contributors-list'),
  communityContributorsFooter: $('community-contributors-footer'),
  btnToggleCommunityContributors: $('btn-toggle-community-contributors'),
  communityHistoryCountBadge: $('community-history-count-badge'),
  communityHistoryList: $('community-history-list'),
  communityHistoryLimitNote: $('community-history-limit-note'),
  communityHistoryEmpty: $('community-history-empty'),

  // Scheda Mappa Fullscreen (Destra)
  mapFilterCleanups: $('map-filter-cleanups'),
  mapFilterOpen: $('map-filter-open'),
  mapFilterResolved: $('map-filter-resolved'),
  mapFilterMine: $('map-filter-mine'),
  mapScopeAll: $('map-scope-all'),
  mapScopeMe: $('map-scope-me'),
  unifiedMapEl: $('unified-map'),
  mapCountPill: $('map-count-pill'),
  mapBottomSheet: $('map-bottom-sheet'),

  // Dialogs
  mapPickerDialog: $('map-picker-dialog'),
  pickerMapEl: $('picker-map'),
  pickerCoordsLabel: $('picker-coords-label'),
  btnClosePicker: $('btn-close-picker'),
  btnCancelPicker: $('btn-cancel-picker'),
  btnConfirmPicker: $('btn-confirm-picker'),

  deleteCleanupDialog: $('delete-cleanup-dialog'),
  quickAddDialog: $('quick-add-dialog'),
  btnCloseQuickAdd: $('btn-close-quick-add'),
  quickAddItems: $('quick-add-items'),
  btnQuickAddSave: $('btn-quick-add-save'),
  deleteCleanupSummary: $('delete-cleanup-summary'),
  btnCancelDeleteCleanup: $('btn-cancel-delete-cleanup'),
  btnConfirmDeleteCleanup: $('btn-confirm-delete-cleanup'),

  deleteReportDialog: $('delete-report-dialog'),
  deleteReportSummary: $('delete-report-summary'),
  deleteReportError: $('delete-report-error'),
  btnCancelDeleteReport: $('btn-cancel-delete-report'),
  btnConfirmDeleteReport: $('btn-confirm-delete-report'),

  accountDialog: $('account-dialog'),
  btnCloseAccount: $('btn-close-account'),
  accountUsername: $('account-username'),
  accountCurrentPinDisplay: $('account-current-pin-display'),
  btnToggleAccountPin: $('btn-toggle-account-pin'),
  changePinForm: $('change-pin-form'),
  inputNewPin: $('input-new-pin'),
  inputConfirmNewPin: $('input-confirm-new-pin'),
  changePinFeedback: $('change-pin-feedback'),
  btnSubmitChangePin: $('btn-submit-change-pin'),
  accountGpsSection: $('account-gps-section'),
  metaThemeColor: $('meta-theme-color'),
  themeSelector: $('theme-selector'),
  btnThemeDark: $('btn-theme-dark'),
  btnThemeLight: $('btn-theme-light'),
  toggleUiSounds: $('toggle-ui-sounds'),
  difficultySelector: $('difficulty-selector'),
  difficultyDesc: $('difficulty-desc'),
  gpsPermissionBadge: $('gps-permission-badge'),
  btnAccountCheckGps: $('btn-account-check-gps'),
  btnAccountLogout: $('btn-account-logout'),
  btnOpenDeleteAccount: $('btn-open-delete-account'),
  deleteAccountDialog: $('delete-account-dialog'),
  btnCloseDeleteAccount: $('btn-close-delete-account'),
  deleteAccountForm: $('delete-account-form'),
  inputDeleteAccountPhrase: $('input-delete-account-phrase'),
  deleteAccountError: $('delete-account-error'),
  btnCancelDeleteAccount: $('btn-cancel-delete-account'),
  btnConfirmDeleteAccount: $('btn-confirm-delete-account'),

  resolveReportDialog: $('resolve-report-dialog'),
  resolveReportCollectorText: $('resolve-report-collector-text'),
  btnResolveClose: $('btn-resolve-close'),
  onboardingWelcomeDialog: $('onboarding-welcome-dialog'),
  onboardingWelcomeTitle: $('onboarding-welcome-title'),
  btnOnboardingStart: $('btn-onboarding-start'),
  btnResolveLogCleanup: $('btn-resolve-log-cleanup'),

  logoutDialog: $('logout-dialog'),
  btnCancelLogout: $('btn-cancel-logout'),
  btnConfirmLogout: $('btn-confirm-logout'),

  infoPopoverDialog: $('info-popover-dialog'),
  infoPopoverTitle: $('info-popover-title'),
  infoPopoverBody: $('info-popover-body'),
  btnCloseInfoPopover: $('btn-close-info-popover'),

  tourIntroDialog: $('tour-intro-dialog'),
  btnCloseTourIntro: $('btn-close-tour-intro'),
  btnBeginTour: $('btn-begin-tour'),
  tourOverlay: $('tour-overlay'),
  tourBackdrop: $('tour-backdrop'),
  tourSpotlight: $('tour-spotlight'),
  tourNavSpotlight: $('tour-nav-spotlight'),
  tourTooltip: $('tour-tooltip'),
  tourStepCounter: $('tour-step-counter'),
  btnTourSkip: $('btn-tour-skip'),
  tourTitle: $('tour-title'),
  tourBody: $('tour-body'),
  btnTourPrev: $('btn-tour-prev'),
  btnTourNext: $('btn-tour-next'),

  fxOverlay: $('fx-overlay'),
  toastRegion: $('toast-region'),
  srAnnouncer: $('sr-announcer')
};

/* ==========================================================================
   Utilities & Safe HTML
   ========================================================================== */

// Convenzione fisica/contabile CO2e:
//   savedKg > 0 (evitata/risparmiata) -> segno MENO "−" (verde/positivo per l'ambiente)
//   savedKg < 0 (emessa/malus)        -> segno PIU "+"  (corallo/ambra)
function formatCo2Delta(savedKg, { unit = 'kg CO₂e', smart = false } = {}) {
  const n = Number(savedKg) || 0;
  if (Math.abs(n) < 1e-6) return smart ? '0 kg CO₂e' : `0 ${unit}`;
  const sign = n > 0 ? '−' : '+';
  const raw = smart
    ? formatCo2Smart(Math.abs(n), { signed: false })
    : formatCo2(Math.abs(n), { signed: false, unit });
  return `${sign}${raw}`;
}

// Formatta l'acqua con punto delle migliaia (es. "4.393 L") e senza "+" senza doppio segno
function formatWaterDisplay(litersValue) {
  const n = Number(litersValue) || 0;
  const raw = formatWaterSmart(Math.abs(n));
  const grouped = raw.replace(/^(\d{4,})(?=\s|,|$)/, (m) => m.replace(/\B(?=(\d{3})+(?!\d))/g, '.'));
  return n < -1e-6 ? `−${grouped}` : grouped;
}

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
  const cleaned = String(raw).trim();
  if (!cleaned) return 0;
  const n = parseSafeNumber(cleaned, NaN);
  return Number.isFinite(n) && n >= 0 ? n : 0;
}

function parseIntInput(raw) {
  if (raw === null || raw === undefined) return 0;
  const cleaned = String(raw).trim();
  if (!cleaned) return 0;
  return toNonNegativeInt(cleaned);
}

function formatWeightForInput(num) {
  const rounded = round4(Math.max(0, Number(num) || 0));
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
  // Solo onde sinusoidali filtrate low-pass: calde, morbide, mai metalliche
  playTone({ freq = 360, endFreq = null, duration = 0.09, gain = 0.04, delay = 0, cutoff = 900, attack = 0.014 } = {}) {
    const ctx = getAudioContext();
    if (!ctx) return;
    try {
      const now = ctx.currentTime + delay;
      const osc = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const amp = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(Math.max(60, freq), now);
      if (endFreq !== null) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(55, endFreq), now + duration);
      }
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(cutoff, now);
      filter.Q.setValueAtTime(0.55, now);

      amp.gain.setValueAtTime(0.0001, now);
      amp.gain.linearRampToValueAtTime(gain, now + Math.min(attack, duration * 0.4));
      amp.gain.exponentialRampToValueAtTime(0.0001, now + duration);

      osc.connect(filter);
      filter.connect(amp);
      amp.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + duration + 0.03);
    } catch {
      // ignore blocked audio
    }
  },
  playTick() {
    // Leggero "toc" di legno/goccia basso e discreto
    this.playTone({ freq: 290, endFreq: 145, duration: 0.048, gain: 0.042, cutoff: 620, attack: 0.006 });
  },
  playKalimbaArpeggio() {
    // Arpeggio caldo e ovattato stile kalimba / gocce d'acqua (F4 - A4 - C5 - G5)
    this.playTone({ freq: 349.23, duration: 0.34, gain: 0.04, delay: 0, cutoff: 860, attack: 0.016 });
    this.playTone({ freq: 440.0,  duration: 0.36, gain: 0.036, delay: 0.085, cutoff: 900, attack: 0.016 });
    this.playTone({ freq: 523.25, duration: 0.4,  gain: 0.034, delay: 0.17, cutoff: 940, attack: 0.018 });
    this.playTone({ freq: 783.99, duration: 0.48, gain: 0.022, delay: 0.26, cutoff: 1020, attack: 0.02 });
  },
  playSaveCleanup() {
    this.playKalimbaArpeggio();
  },
  playGoalFanfare() {
    this.playKalimbaArpeggio();
  },
  playSaveReport() {
    this.playTone({ freq: 360, endFreq: 500, duration: 0.14, gain: 0.038, cutoff: 780 });
  },
  playError() {
    this.playTone({ freq: 185, endFreq: 132, duration: 0.14, gain: 0.038, cutoff: 460 });
  },
  playWaterBubbles() {
    // Gocce d'acqua morbide e arrotondate
    this.playTone({ freq: 250, endFreq: 450, duration: 0.09, gain: 0.028, delay: 0, cutoff: 760 });
    this.playTone({ freq: 310, endFreq: 520, duration: 0.085, gain: 0.024, delay: 0.085, cutoff: 800 });
    this.playTone({ freq: 370, endFreq: 600, duration: 0.08, gain: 0.02, delay: 0.17, cutoff: 820 });
    this.playTone({ freq: 290, endFreq: 490, duration: 0.08, gain: 0.018, delay: 0.255, cutoff: 760 });
  },
  playWaterRustle() {
    // Leggero fruscio d'acqua morbido (rumore filtrato bandpass con fade soffice)
    const ctx = getAudioContext();
    if (!ctx) return;
    try {
      const dur = 0.62;
      const sampleRate = ctx.sampleRate;
      const buffer = ctx.createBuffer(1, Math.floor(sampleRate * dur), sampleRate);
      const data = buffer.getChannelData(0);
      let last = 0;
      for (let i = 0; i < data.length; i++) {
        const white = Math.random() * 2 - 1;
        // Leggera integrazione per rumore rosa/marrone più naturale
        last = (last + 0.08 * white) / 1.08;
        data[i] = last * 3.2;
      }
      const noise = ctx.createBufferSource();
      noise.buffer = buffer;
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      const now = ctx.currentTime;
      filter.frequency.setValueAtTime(580, now);
      filter.frequency.exponentialRampToValueAtTime(340, now + dur);
      filter.Q.setValueAtTime(0.85, now);

      const amp = ctx.createGain();
      amp.gain.setValueAtTime(0.0001, now);
      amp.gain.linearRampToValueAtTime(0.036, now + 0.14);
      amp.gain.exponentialRampToValueAtTime(0.0001, now + dur);

      noise.connect(filter);
      filter.connect(amp);
      amp.connect(ctx.destination);
      noise.start(now);
      noise.stop(now + dur + 0.02);
    } catch {
      // ignore
    }
  },
  playWoodyChime() {
    // Colpetti caldi stile legno / marimba
    this.playTone({ freq: 300, endFreq: 270, duration: 0.11, gain: 0.038, delay: 0, cutoff: 720 });
    this.playTone({ freq: 400, endFreq: 380, duration: 0.14, gain: 0.032, delay: 0.08, cutoff: 780 });
    this.playTone({ freq: 520, duration: 0.18, gain: 0.022, delay: 0.16, cutoff: 840 });
  }
};

const SVG_FISH_HTML = '<svg viewBox="0 0 28 14" width="22" height="11" fill="none" aria-hidden="true"><path d="M18.2 7 L25.6 1.8 L23.5 7 L25.6 12.2 Z" fill="var(--fish-fin, currentColor)"/><path d="M11 3.6 Q14.2 1.2 16.5 3.8 Z" fill="var(--fish-fin, currentColor)" opacity="0.9"/><path d="M2 7 C5.5 2.6 12.6 1.5 19.2 4.6 L19.2 9.4 C12.6 12.5 5.5 11.4 2 7 Z" fill="var(--fish-body, currentColor)"/><path d="M11.6 8.6 Q14 10.6 15.6 9 Z" fill="var(--fish-fin, currentColor)" opacity="0.85"/><circle cx="7.2" cy="6.6" r="1.1" fill="#081e22" opacity="0.72"/></svg>';

const FISH_PALETTE_CLASSES = [
  'water-fish--coral',
  'water-fish--amber',
  'water-fish--aqua',
  'water-fish--sky'
];

function triggerWaterEasterEgg() {
  soundFx.playWaterBubbles();
  if (prefersReducedMotion() || !els.impactWaterFishLayer) return;
  const layer = els.impactWaterFishLayer;
  const palette = FISH_PALETTE_CLASSES.slice();
  for (let i = palette.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [palette[i], palette[j]] = [palette[j], palette[i]];
  }
  const configs = [
    { bottom: 4,  w: 20, dur: 2.5, delay: 0,    dir: 'rtl', op: 0.88, tone: palette[0] },
    { bottom: 15, w: 23, dur: 2.9, delay: 0.22, dir: 'ltr', op: 0.84, tone: palette[1] },
    { bottom: 27, w: 18, dur: 2.4, delay: 0.45, dir: 'rtl', op: 0.90, tone: palette[2] },
    { bottom: 40, w: 21, dur: 2.8, delay: 0.68, dir: 'ltr', op: 0.85, tone: palette[3] }
  ];
  for (const cfg of configs) {
    const fish = document.createElement('span');
    fish.className = `water-fish water-fish--${cfg.dir} ${cfg.tone}`;
    fish.innerHTML = SVG_FISH_HTML;
    fish.style.bottom = `${cfg.bottom}px`;
    fish.style.setProperty('--fish-w', `${cfg.w}px`);
    fish.style.setProperty('--fish-dur', `${cfg.dur}s`);
    fish.style.setProperty('--fish-delay', `${cfg.delay}s`);
    fish.style.setProperty('--fish-op', String(cfg.op));
    // La bocca dell'SVG è a sinistra: capovolgi solo quando nuota verso destra
    const svg = fish.querySelector('svg');
    if (svg && cfg.dir === 'ltr') {
      svg.style.transform = 'scaleX(-1)';
    }
    layer.appendChild(fish);
    window.setTimeout(() => fish.remove(), Math.round((cfg.dur + cfg.delay) * 1000) + 120);
  }
}

const SVG_LEAF_HTML = '<svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor" aria-hidden="true"><path d="M17 8C8 10 5.9 16.17 3.82 21.34l1.89.66.95-2.3c.48.17.98.3 1.34.3C19 20 22 3 22 3c-1 2-8 2.25-13 3.25S2 11.5 2 13.5s1.75 3.75 1.75 3.75C7 8 17 8 17 8Z"/></svg>';

function spawnFallingLeaves(originEl, count = 5, mode = 'bloom') {
  if (prefersReducedMotion() || !els.fxOverlay || !originEl) return;
  const rect = originEl.getBoundingClientRect();
  if (rect.width === 0 && rect.height === 0) return;
  const cx = Math.min(window.innerWidth - 20, Math.max(20, rect.left + rect.width / 2));
  const cy = mode === 'fall' ? rect.bottom - 4 : rect.top + rect.height * 0.42;
  const tints = ['', 'fx-leaf--mint', 'fx-leaf--teal', 'fx-leaf--gold'];

  for (let i = 0; i < count; i++) {
    const leaf = document.createElement('span');
    leaf.className = `fx-leaf ${tints[i % tints.length]}`.trim();
    leaf.innerHTML = SVG_LEAF_HTML;
    const spread = ((i - (count - 1) / 2) / Math.max(1, count - 1)) * 2;
    const mx = Math.round(spread * (26 + Math.random() * 18));
    const dx = Math.round(spread * (48 + Math.random() * 34) + (Math.random() - 0.5) * 20);
    const my = mode === 'fall' ? Math.round(28 + Math.random() * 24) : Math.round(-28 - Math.random() * 22);
    const dy = mode === 'fall' ? Math.round(92 + Math.random() * 54) : Math.round(32 + Math.random() * 44);
    const r0 = Math.round((Math.random() - 0.5) * 80);
    const r1 = r0 + Math.round((spread >= 0 ? 1 : -1) * (80 + Math.random() * 60));
    const r2 = r1 + Math.round((spread >= 0 ? 1 : -1) * (90 + Math.random() * 70));
    const dur = (1.1 + Math.random() * 0.45).toFixed(2);
    leaf.style.left = `${Math.round(cx + spread * 12)}px`;
    leaf.style.top = `${Math.round(cy)}px`;
    leaf.style.setProperty('--mx', `${mx}px`);
    leaf.style.setProperty('--my', `${my}px`);
    leaf.style.setProperty('--dx', `${dx}px`);
    leaf.style.setProperty('--dy', `${dy}px`);
    leaf.style.setProperty('--r0', `${r0}deg`);
    leaf.style.setProperty('--r1', `${r1}deg`);
    leaf.style.setProperty('--r2', `${r2}deg`);
    leaf.style.setProperty('--dur', `${dur}s`);
    els.fxOverlay.appendChild(leaf);
    window.setTimeout(() => leaf.remove(), Math.round(Number(dur) * 1000) + 80);
  }
}

function spawnGoalLeaves(cardEl) {
  if (prefersReducedMotion() || !els.fxOverlay || !cardEl) return;
  const rect = cardEl.getBoundingClientRect();
  if (rect.width === 0 && rect.height === 0) return;
  const tints = ['', 'fx-leaf--mint', 'fx-leaf--gold', 'fx-leaf--teal'];
  for (let i = 0; i < 6; i++) {
    const isLeft = i % 2 === 0;
    const leaf = document.createElement('span');
    leaf.className = `fx-leaf ${tints[i % tints.length]}`.trim();
    leaf.innerHTML = SVG_LEAF_HTML;
    const startX = isLeft ? rect.left + 8 : rect.right - 8;
    const startY = rect.top + 18 + Math.floor(i / 2) * Math.min(28, rect.height * 0.24);
    const dir = isLeft ? -1 : 1;
    leaf.style.left = `${Math.round(startX)}px`;
    leaf.style.top = `${Math.round(startY)}px`;
    leaf.style.setProperty('--mx', `${dir * (22 + Math.random() * 14)}px`);
    leaf.style.setProperty('--my', `${-22 - Math.random() * 18}px`);
    leaf.style.setProperty('--dx', `${dir * (44 + Math.random() * 26)}px`);
    leaf.style.setProperty('--dy', `${26 + Math.random() * 34}px`);
    leaf.style.setProperty('--r0', `${dir * -20}deg`);
    leaf.style.setProperty('--r1', `${dir * 95}deg`);
    leaf.style.setProperty('--r2', `${dir * 200}deg`);
    leaf.style.setProperty('--dur', '1.35s');
    els.fxOverlay.appendChild(leaf);
    window.setTimeout(() => leaf.remove(), 1450);
  }
}

function triggerGoalCelebrationOnce(goalKey, cardEl) {
  if (!goalKey || state.celebratedGoals.has(goalKey)) return;
  if (state.activeView !== 'impact') return;
  state.celebratedGoals.add(goalKey);
  soundFx.playGoalFanfare();
  spawnGoalLeaves(cardEl);
}

function triggerTreeEasterEgg(originEl, mode = 'bloom') {
  soundFx.playWoodyChime();
  if (els.impactCo2Card && mode === 'bloom') {
    els.impactCo2Card.classList.remove('is-tree-pop');
    void els.impactCo2Card.offsetWidth;
    els.impactCo2Card.classList.add('is-tree-pop');
    window.setTimeout(() => els.impactCo2Card.classList.remove('is-tree-pop'), 460);
  }
  spawnFallingLeaves(originEl, mode === 'fall' ? 6 : 5, mode);
}

/* ==========================================================================
   Living Companion Habitat Trail + On-Trail Special Moves (La mia impronta)
   ========================================================================== */

const HABITAT_SPEEDS = {
  easy: 26,     // Axolotl: nuoto dolce
  medium: 42,   // Vaquita: nuoto fluido
  hard: 48,     // Ibis eremita: planata scorrevole
  hardcore: 22  // Pangolino: zampettio pacato
};

const habitatTrailState = {
  x: 12,
  dir: 1,
  lastTs: 0,
  rafId: 0,
  pausedUntil: 0,
  boostUntil: 0,
  boostMult: 1,
  specialTimer: 0,
  splashTimer: 0
};

function spawnHabitatBubbles(walkerEl, count = 2, { straight = false } = {}) {
  if (prefersReducedMotion() || !els.fxOverlay || !walkerEl) return;
  const r = walkerEl.getBoundingClientRect();
  if (r.width === 0 || r.height === 0) return;
  const baseX = r.left + r.width * (habitatTrailState.dir > 0 ? 0.78 : 0.22);
  const baseY = r.top + r.height * 0.34;
  for (let i = 0; i < count; i++) {
    const b = document.createElement('span');
    b.className = 'fx-species-bubble';
    const spreadX = straight ? (i - (count - 1) / 2) * 5 : (i - 1) * 9;
    b.style.left = `${Math.round(baseX + spreadX)}px`;
    b.style.top = `${Math.round(baseY)}px`;
    b.style.setProperty('--b-s', `${5 + i * 2}px`);
    b.style.setProperty('--b-x', straight ? '0px' : `${(i - 1) * 10}px`);
    b.style.setProperty('--b-d', `${(i * 0.18).toFixed(2)}s`);
    els.fxOverlay.appendChild(b);
    window.setTimeout(() => b.remove(), 1450);
  }
}

function spawnVaquitaSplash(walkerEl) {
  if (prefersReducedMotion() || !els.fxOverlay || !walkerEl) return;
  const r = walkerEl.getBoundingClientRect();
  if (r.width === 0 || r.height === 0) return;
  const cx = Math.min(window.innerWidth - 24, Math.max(24, r.left + r.width * 0.5));
  const cy = Math.min(window.innerHeight - 20, r.bottom - 4);

  const ripple = document.createElement('span');
  ripple.className = 'fx-vaquita-ripple';
  ripple.style.left = `${Math.round(cx)}px`;
  ripple.style.top = `${Math.round(cy)}px`;
  els.fxOverlay.appendChild(ripple);
  window.setTimeout(() => ripple.remove(), 700);

  const drops = [
    { dx: -22, dy: -20 },
    { dx: -9,  dy: -28 },
    { dx: 10,  dy: -26 },
    { dx: 23,  dy: -18 }
  ];
  for (const d of drops) {
    const el = document.createElement('span');
    el.className = 'fx-vaquita-drop';
    el.style.left = `${Math.round(cx)}px`;
    el.style.top = `${Math.round(cy - 2)}px`;
    el.style.setProperty('--dx', `${d.dx}px`);
    el.style.setProperty('--dy', `${d.dy}px`);
    els.fxOverlay.appendChild(el);
    window.setTimeout(() => el.remove(), 680);
  }
}

function applyHabitatWalkerTransform() {
  if (!els.footprintSpeciesWalker) return;
  els.footprintSpeciesWalker.style.transform =
    `translate3d(${habitatTrailState.x.toFixed(1)}px, 0, 0) scaleX(${habitatTrailState.dir})`;
}

function tickHabitatPatrol(ts) {
  habitatTrailState.rafId = 0;
  const trail = els.footprintSpeciesBtn;
  const walker = els.footprintSpeciesWalker;
  if (!trail || !walker) return;

  if (prefersReducedMotion()) {
    habitatTrailState.x = 14;
    habitatTrailState.dir = 1;
    applyHabitatWalkerTransform();
    return;
  }

  const isVisible =
    !document.hidden &&
    state.activeView === 'impact' &&
    state.impactScope === 'me' &&
    trail.clientWidth > 0;

  if (!isVisible) {
    habitatTrailState.lastTs = 0;
    habitatTrailState.rafId = window.requestAnimationFrame(tickHabitatPatrol);
    return;
  }

  const dt = habitatTrailState.lastTs ? Math.min(0.05, (ts - habitatTrailState.lastTs) / 1000) : 0;
  habitatTrailState.lastTs = ts;

  const pad = 8;
  const walkerW = walker.offsetWidth || 56;
  const maxX = Math.max(pad, trail.clientWidth - walkerW - pad);

  if (ts >= habitatTrailState.pausedUntil && maxX > pad) {
    const baseSpeed = HABITAT_SPEEDS[state.difficulty] || 28;
    const mult = ts < habitatTrailState.boostUntil ? habitatTrailState.boostMult : 1;
    habitatTrailState.x += habitatTrailState.dir * baseSpeed * mult * dt;
    if (habitatTrailState.x >= maxX) {
      habitatTrailState.x = maxX;
      habitatTrailState.dir = -1;
    } else if (habitatTrailState.x <= pad) {
      habitatTrailState.x = pad;
      habitatTrailState.dir = 1;
    }
  } else {
    habitatTrailState.x = Math.max(pad, Math.min(maxX, habitatTrailState.x));
  }

  applyHabitatWalkerTransform();
  habitatTrailState.rafId = window.requestAnimationFrame(tickHabitatPatrol);
}

function ensureHabitatPatrolLoop() {
  if (!els.footprintSpeciesWalker) return;
  if (prefersReducedMotion()) {
    habitatTrailState.x = 14;
    habitatTrailState.dir = 1;
    applyHabitatWalkerTransform();
    return;
  }
  if (!habitatTrailState.rafId) {
    habitatTrailState.lastTs = 0;
    habitatTrailState.rafId = window.requestAnimationFrame(tickHabitatPatrol);
  }
}

function triggerHabitatSpecialMove() {
  if (prefersReducedMotion() || !els.footprintSpeciesWalker) return;
  const walker = els.footprintSpeciesWalker;
  const key = DIFFICULTY_META[state.difficulty] ? state.difficulty : 'easy';
  const clsMap = {
    // Axolotl: fermo sul fondo, sventaglia le branchie + 2 bolle verticali
    easy:     { cls: 'is-special-axolotl',  dur: 1080, pause: 1080, boost: 0,    bubbles: 2, straight: true,  splashAt: 0 },
    // Vaquita: accelera in avanti + salto parabolico alto + spruzzo al rientro
    medium:   { cls: 'is-special-vaquita',  dur: 1140, pause: 0,    boost: 1020, bubbles: 0, straight: false, splashAt: 920 },
    // Ibis eremita: due battiti decisi verso l'alto
    hard:     { cls: 'is-special-ibis',     dur: 1360, pause: 220,  boost: 0,    bubbles: 0, straight: false, splashAt: 0 },
    // Pangolino: si ferma, si appallottola, rotola 360°, si riapre
    hardcore: { cls: 'is-special-pangolin', dur: 1360, pause: 1380, boost: 0,    bubbles: 0, straight: false, splashAt: 0 }
  };
  const cfg = clsMap[key];

  window.clearTimeout(habitatTrailState.specialTimer);
  window.clearTimeout(habitatTrailState.splashTimer);
  walker.classList.remove(
    'is-special-axolotl',
    'is-special-vaquita',
    'is-special-ibis',
    'is-special-pangolin'
  );
  void walker.offsetWidth;
  walker.classList.add(cfg.cls);

  const now = performance.now();
  habitatTrailState.pausedUntil = cfg.pause > 0 ? now + cfg.pause : 0;
  habitatTrailState.boostUntil = cfg.boost > 0 ? now + cfg.boost : 0;
  habitatTrailState.boostMult = cfg.boost > 0 ? 2.35 : 1;

  if (cfg.bubbles > 0) {
    spawnHabitatBubbles(walker, cfg.bubbles, { straight: cfg.straight });
  }
  if (cfg.splashAt > 0) {
    habitatTrailState.splashTimer = window.setTimeout(() => {
      spawnVaquitaSplash(walker);
    }, cfg.splashAt);
  }

  habitatTrailState.specialTimer = window.setTimeout(() => {
    walker.classList.remove(cfg.cls);
  }, cfg.dur);
}

function hydrateSpeciesCards() {
  if (!els.difficultySelector) return;
  els.difficultySelector.querySelectorAll('[data-species-art]').forEach((slot) => {
    const key = slot.dataset.speciesArt;
    if (SPECIES_SVGS[key] && !slot.dataset.hydrated) {
      slot.innerHTML = SPECIES_SVGS[key];
      slot.dataset.hydrated = '1';
    }
  });
}

/* ==========================================================================
   Desktop-Only Dynamic Lateral Ecosystems (>= 1024px) + Rare Sighting Shadow
   ========================================================================== */

const DESKTOP_ECOSYSTEM_SVGS = {
  // Easy — Axolotl: lago d'acqua dolce calmo (Xochimilco) con giunchi/alghe, ninfee e pochissime micro-bolle
  easy: `
    <div class="eco-scene">
      <div class="eco-wing eco-wing--left">
        <svg class="eco-svg eco-svg--bottom" viewBox="0 0 360 620" preserveAspectRatio="xMinYMax slice" fill="none">
          <path d="M -10 598 Q 95 588 185 596 T 345 592" stroke="currentColor" stroke-width="1.4" opacity="0.45"/>
          <path d="M 10 572 Q 110 564 210 572" stroke="currentColor" stroke-width="1.1" opacity="0.32"/>
          <g class="eco-reed eco-reed--a">
            <path d="M 42 620 C 32 520, 56 430, 34 318" stroke="currentColor" stroke-width="3.2" stroke-linecap="round"/>
            <path d="M 44 510 C 66 476, 80 440, 86 392" stroke="currentColor" stroke-width="2" stroke-linecap="round" opacity="0.72"/>
            <path d="M 38 446 C 18 416, 12 384, 16 346" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" opacity="0.64"/>
          </g>
          <g class="eco-reed eco-reed--b">
            <path d="M 94 620 C 108 532, 86 446, 112 356" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" opacity="0.82"/>
            <path d="M 96 520 C 122 486, 134 456, 146 420" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" opacity="0.58"/>
          </g>
          <g class="eco-reed eco-reed--c">
            <path d="M 152 620 C 142 560, 164 504, 150 436" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" opacity="0.65"/>
            <ellipse cx="150" cy="444" rx="5.5" ry="18" fill="currentColor" opacity="0.72"/>
          </g>
          <g class="eco-lily">
            <path d="M 192 508 A 42 15 0 1 1 258 504 L 228 508 Z" fill="currentColor" opacity="0.56"/>
            <path d="M 218 498 C 216 485, 224 476, 228 474 C 232 476, 240 485, 238 498 Z" fill="currentColor" opacity="0.78"/>
            <path d="M 212 498 C 206 488, 212 480, 222 486 Z M 244 498 C 250 488, 244 480, 234 486 Z" fill="currentColor" opacity="0.55"/>
          </g>
          <g class="eco-lily" style="animation-delay: -3.2s;">
            <path d="M 46 276 A 28 10 0 1 1 92 273 L 71 276 Z" fill="currentColor" opacity="0.38"/>
          </g>
          <circle class="eco-lake-bubble" cx="122" cy="568" r="3.4" stroke="currentColor" stroke-width="1.4"/>
          <circle class="eco-lake-bubble eco-lake-bubble--2" cx="134" cy="586" r="2.2" fill="currentColor"/>
          <circle class="eco-lake-bubble eco-lake-bubble--3" cx="238" cy="562" r="2.6" stroke="currentColor" stroke-width="1.2"/>
        </svg>
      </div>
      <div class="eco-wing eco-wing--right">
        <svg class="eco-svg eco-svg--bottom" viewBox="0 0 360 620" preserveAspectRatio="xMaxYMax slice" fill="none">
          <path d="M 18 594 Q 130 584 240 594 T 370 590" stroke="currentColor" stroke-width="1.4" opacity="0.45"/>
          <g class="eco-reed eco-reed--b">
            <path d="M 314 620 C 326 516, 302 426, 326 308" stroke="currentColor" stroke-width="3.2" stroke-linecap="round"/>
            <path d="M 314 504 C 292 470, 276 436, 268 386" stroke="currentColor" stroke-width="2" stroke-linecap="round" opacity="0.72"/>
            <path d="M 320 432 C 338 400, 344 370, 340 334" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" opacity="0.62"/>
          </g>
          <g class="eco-reed eco-reed--a">
            <path d="M 260 620 C 246 534, 268 456, 246 372" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" opacity="0.78"/>
            <ellipse cx="246" cy="382" rx="5.2" ry="17" fill="currentColor" opacity="0.68"/>
          </g>
          <g class="eco-reed eco-reed--c">
            <path d="M 206 620 C 216 566, 198 516, 212 460" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" opacity="0.56"/>
          </g>
          <g class="eco-lily" style="animation-delay: -1.8s;">
            <path d="M 96 488 A 38 14 0 1 1 156 484 L 128 488 Z" fill="currentColor" opacity="0.5"/>
            <path d="M 120 479 C 118 468, 125 460, 128 458 C 132 460, 138 468, 136 479 Z" fill="currentColor" opacity="0.72"/>
          </g>
          <circle class="eco-lake-bubble eco-lake-bubble--2" cx="222" cy="574" r="3" stroke="currentColor" stroke-width="1.3"/>
          <circle class="eco-lake-bubble eco-lake-bubble--3" cx="284" cy="552" r="2.1" fill="currentColor"/>
        </svg>
      </div>
    </div>`,

  // Medium — Vaquita: mare aperto con lunghe correnti orizzontali / isobate e piccoli banchi di pesciolini lontani
  medium: `
    <div class="eco-scene">
      <div class="eco-wing eco-wing--left">
        <svg class="eco-svg eco-svg--full" viewBox="0 0 380 860" preserveAspectRatio="xMinYMid slice" fill="none">
          <path class="eco-current" d="M -20 185 C 65 156, 145 210, 245 182 S 345 162, 390 176" stroke="currentColor" stroke-width="2" stroke-linecap="round" opacity="0.78"/>
          <path class="eco-current eco-current--slow" d="M -20 228 C 75 206, 165 252, 265 224 S 355 206, 395 218" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" opacity="0.48"/>
          <path class="eco-current eco-current--slow" d="M -20 430 C 80 398, 155 462, 260 426 S 350 404, 395 420" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" opacity="0.72"/>
          <path class="eco-current" d="M -20 470 C 70 446, 160 494, 255 464 S 345 446, 390 458" stroke="currentColor" stroke-width="1.2" stroke-linecap="round" opacity="0.46"/>
          <path class="eco-current" d="M -20 676 C 90 644, 175 708, 280 672 S 355 654, 395 668" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" opacity="0.65"/>
          <path class="eco-current eco-current--slow" d="M -20 714 C 85 692, 180 740, 275 708 S 355 692, 395 704" stroke="currentColor" stroke-width="1.1" stroke-linecap="round" opacity="0.38"/>
          <g class="eco-fish-school" opacity="0.72">
            <path d="M 88 308 C 96 303, 106 303, 112 308 C 106 313, 96 313, 88 308 Z M 88 308 L 81 303 L 83 308 L 81 313 Z" fill="currentColor"/>
            <path d="M 118 294 C 125 290, 133 290, 138 294 C 133 298, 125 298, 118 294 Z M 118 294 L 112 290 L 114 294 L 112 298 Z" fill="currentColor" opacity="0.82"/>
            <path d="M 112 322 C 118 318, 126 318, 130 322 C 126 326, 118 326, 112 322 Z M 112 322 L 107 318 L 108 322 L 107 326 Z" fill="currentColor" opacity="0.74"/>
            <path d="M 146 310 C 151 307, 158 307, 162 310 C 158 313, 151 313, 146 310 Z M 146 310 L 141 307 L 143 310 L 141 313 Z" fill="currentColor" opacity="0.65"/>
            <path d="M 68 292 C 73 289, 80 289, 84 292 C 80 295, 73 295, 68 292 Z M 68 292 L 64 289 L 65 292 L 64 295 Z" fill="currentColor" opacity="0.58"/>
          </g>
        </svg>
      </div>
      <div class="eco-wing eco-wing--right">
        <svg class="eco-svg eco-svg--full" viewBox="0 0 380 860" preserveAspectRatio="xMaxYMid slice" fill="none">
          <path class="eco-current eco-current--slow" d="M -10 210 C 75 182, 160 236, 260 206 S 355 186, 400 200" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" opacity="0.74"/>
          <path class="eco-current" d="M -10 250 C 80 228, 175 274, 270 246 S 360 228, 400 240" stroke="currentColor" stroke-width="1.2" stroke-linecap="round" opacity="0.45"/>
          <path class="eco-current" d="M -10 462 C 85 430, 175 492, 275 458 S 360 438, 400 452" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" opacity="0.72"/>
          <path class="eco-current eco-current--slow" d="M -10 502 C 75 478, 165 526, 265 496 S 355 478, 400 490" stroke="currentColor" stroke-width="1.2" stroke-linecap="round" opacity="0.44"/>
          <path class="eco-current eco-current--slow" d="M -10 698 C 90 666, 180 726, 285 692 S 360 676, 400 688" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" opacity="0.62"/>
          <g class="eco-fish-school eco-fish-school--alt" opacity="0.68">
            <path d="M 244 584 C 236 579, 226 579, 220 584 C 226 589, 236 589, 244 584 Z M 244 584 L 251 579 L 249 584 L 251 589 Z" fill="currentColor"/>
            <path d="M 214 570 C 207 566, 199 566, 194 570 C 199 574, 207 574, 214 570 Z M 214 570 L 220 566 L 218 570 L 220 574 Z" fill="currentColor" opacity="0.8"/>
            <path d="M 222 598 C 216 594, 208 594, 204 598 C 208 602, 216 602, 222 598 Z M 222 598 L 227 594 L 226 598 L 227 602 Z" fill="currentColor" opacity="0.72"/>
            <path d="M 188 586 C 183 583, 176 583, 172 586 C 176 589, 183 589, 188 586 Z M 188 586 L 193 583 L 191 586 L 193 589 Z" fill="currentColor" opacity="0.62"/>
          </g>
        </svg>
      </div>
    </div>`,

  // Hard — Ibis eremita: cime alpine lontane e nuvole sottili e rade che scorrono lentamente in orizzontale
  hard: `
    <div class="eco-scene">
      <div class="eco-wing eco-wing--left">
        <svg class="eco-svg eco-svg--top" viewBox="0 0 380 340" preserveAspectRatio="xMinYMin slice" fill="none">
          <g class="eco-cloud">
            <path d="M 48 118 H 188 C 184 106, 170 100, 156 104 C 148 88, 124 84, 110 96 C 96 90, 78 96, 74 108 C 60 108, 52 112, 48 118 Z" fill="currentColor" opacity="0.58"/>
          </g>
          <g class="eco-cloud eco-cloud--slow">
            <path d="M 140 202 H 254 C 250 192, 238 188, 226 191 C 218 179, 198 177, 188 187 C 176 184, 162 188, 158 195 C 148 195, 143 198, 140 202 Z" fill="currentColor" opacity="0.42"/>
          </g>
        </svg>
        <svg class="eco-svg eco-svg--bottom" viewBox="0 0 380 440" preserveAspectRatio="xMinYMax slice" fill="none">
          <path d="M -20 440 L -20 278 L 48 198 L 106 254 L 182 162 L 266 268 L 352 346 L 380 440 Z" fill="currentColor" opacity="0.34"/>
          <path d="M -20 440 L -20 332 L 74 248 L 146 312 L 222 252 L 320 364 L 380 440 Z" fill="currentColor" opacity="0.52"/>
          <path d="M 48 198 L 76 230 M 182 162 L 214 206" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" opacity="0.48"/>
        </svg>
      </div>
      <div class="eco-wing eco-wing--right">
        <svg class="eco-svg eco-svg--top" viewBox="0 0 380 340" preserveAspectRatio="xMaxYMin slice" fill="none">
          <g class="eco-cloud eco-cloud--slow">
            <path d="M 118 136 H 264 C 260 124, 246 118, 230 122 C 220 104, 194 100, 180 114 C 166 108, 148 114, 144 126 C 130 126, 122 130, 118 136 Z" fill="currentColor" opacity="0.54"/>
          </g>
          <g class="eco-cloud">
            <path d="M 44 234 H 148 C 145 225, 134 221, 123 224 C 116 213, 98 212, 88 221 C 76 218, 63 222, 60 228 C 51 228, 46 230, 44 234 Z" fill="currentColor" opacity="0.38"/>
          </g>
        </svg>
        <svg class="eco-svg eco-svg--bottom" viewBox="0 0 380 440" preserveAspectRatio="xMaxYMax slice" fill="none">
          <path d="M 0 440 L 56 322 L 150 222 L 222 282 L 302 174 L 395 276 L 395 440 Z" fill="currentColor" opacity="0.34"/>
          <path d="M 18 440 L 116 332 L 194 268 L 266 320 L 342 238 L 395 304 L 395 440 Z" fill="currentColor" opacity="0.52"/>
          <path d="M 150 222 L 122 256 M 302 174 L 270 218" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" opacity="0.48"/>
        </svg>
      </div>
    </div>`,

  // Hardcore — Pangolino: sottobosco con felci, foglie e curve di livello topografiche del terreno
  hardcore: `
    <div class="eco-scene">
      <div class="eco-wing eco-wing--left">
        <svg class="eco-svg eco-svg--bottom" viewBox="0 0 380 620" preserveAspectRatio="xMinYMax slice" fill="none">
          <path d="M -18 524 C 76 500, 152 544, 244 574 C 292 590, 336 604, 376 622" stroke="currentColor" stroke-width="1.35" opacity="0.45"/>
          <path d="M -18 476 C 88 450, 178 498, 272 534 C 316 550, 350 564, 386 582" stroke="currentColor" stroke-width="1.2" opacity="0.36"/>
          <path d="M -18 426 C 92 404, 190 452, 288 492" stroke="currentColor" stroke-width="1.05" stroke-dasharray="6 6" opacity="0.28"/>
          <g class="eco-fern eco-fern--a">
            <path d="M 48 620 C 48 530, 74 440, 134 358" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/>
            <path d="M 56 566 L 28 548 M 62 540 L 92 536 M 66 516 L 34 498 M 74 490 L 108 486 M 82 464 L 52 446 M 92 440 L 126 436 M 102 416 L 76 398 M 114 394 L 142 392 M 124 376 L 106 364" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" opacity="0.82"/>
          </g>
          <g class="eco-fern eco-fern--b">
            <path d="M 146 620 C 160 554, 190 496, 238 446" stroke="currentColor" stroke-width="2" stroke-linecap="round" opacity="0.72"/>
            <path d="M 156 576 L 134 558 M 166 552 L 194 552 M 176 528 L 154 510 M 188 506 L 216 508 M 202 486 L 184 470 M 216 468 L 238 470" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" opacity="0.68"/>
          </g>
          <path d="M 24 620 C 8 588, 12 552, 34 532 C 52 556, 52 590, 24 620 Z" fill="currentColor" opacity="0.46"/>
          <path d="M 246 620 C 234 592, 246 562, 274 552 C 282 578, 272 604, 246 620 Z" fill="currentColor" opacity="0.4"/>
        </svg>
      </div>
      <div class="eco-wing eco-wing--right">
        <svg class="eco-svg eco-svg--bottom" viewBox="0 0 380 620" preserveAspectRatio="xMaxYMax slice" fill="none">
          <path d="M 398 518 C 304 494, 224 538, 134 570 C 88 586, 44 602, 4 622" stroke="currentColor" stroke-width="1.35" opacity="0.45"/>
          <path d="M 398 468 C 292 444, 202 492, 108 530 C 64 548, 30 562, -6 580" stroke="currentColor" stroke-width="1.2" opacity="0.36"/>
          <path d="M 398 420 C 286 398, 190 448, 92 488" stroke="currentColor" stroke-width="1.05" stroke-dasharray="6 6" opacity="0.28"/>
          <g class="eco-fern eco-fern--b">
            <path d="M 332 620 C 330 528, 304 438, 244 356" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/>
            <path d="M 324 566 L 352 548 M 318 540 L 288 536 M 314 516 L 346 498 M 306 490 L 272 486 M 298 464 L 328 446 M 288 440 L 254 436 M 278 416 L 304 398 M 266 394 L 238 392 M 256 376 L 274 364" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" opacity="0.82"/>
          </g>
          <g class="eco-fern eco-fern--a">
            <path d="M 234 620 C 220 554, 190 498, 142 448" stroke="currentColor" stroke-width="2" stroke-linecap="round" opacity="0.72"/>
            <path d="M 224 576 L 246 558 M 214 552 L 186 552 M 204 528 L 226 510 M 192 506 L 164 508 M 178 486 L 196 470 M 164 468 L 142 470" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" opacity="0.68"/>
          </g>
          <path d="M 356 620 C 372 588, 368 552, 346 532 C 328 556, 328 590, 356 620 Z" fill="currentColor" opacity="0.46"/>
        </svg>
      </div>
    </div>`
};

const desktopEcosystemState = {
  mql: null,
  timerId: 0,
  cleanupId: 0,
  microTimerId: 0,
  microCleanupId: 0,
  breezeTimerId: 0,
  dirRtl: false,
  microSideRight: false,
  microVariant: false,
  renderedKey: null
};

function clearDesktopSightingTimers() {
  window.clearTimeout(desktopEcosystemState.timerId);
  window.clearTimeout(desktopEcosystemState.cleanupId);
  window.clearTimeout(desktopEcosystemState.microTimerId);
  window.clearTimeout(desktopEcosystemState.microCleanupId);
  window.clearTimeout(desktopEcosystemState.breezeTimerId);
  desktopEcosystemState.timerId = 0;
  desktopEcosystemState.cleanupId = 0;
  desktopEcosystemState.microTimerId = 0;
  desktopEcosystemState.microCleanupId = 0;
  desktopEcosystemState.breezeTimerId = 0;
}

function isDesktopEcosystemEnabled() {
  return Boolean(
    els.desktopEcosystem &&
    window.matchMedia &&
    window.matchMedia('(min-width: 1024px)').matches
  );
}

function scheduleNextDesktopSighting({ initial = false } = {}) {
  window.clearTimeout(desktopEcosystemState.timerId);
  window.clearTimeout(desktopEcosystemState.cleanupId);
  if (!isDesktopEcosystemEnabled() || prefersReducedMotion()) return;
  // Primo passaggio dopo 2.5–3.5s, poi ciclo regolare ogni 20–25 secondi
  const delayMs = initial
    ? 2500 + Math.round(Math.random() * 1000)
    : 20000 + Math.round(Math.random() * 5000);
  desktopEcosystemState.timerId = window.setTimeout(spawnDesktopWildlifeSighting, delayMs);
}

function scheduleNextDesktopMicroEvent() {
  window.clearTimeout(desktopEcosystemState.microTimerId);
  window.clearTimeout(desktopEcosystemState.microCleanupId);
  if (!isDesktopEcosystemEnabled() || prefersReducedMotion()) return;
  // Micro-evento ambientale discreto ogni 12–20 secondi
  const delayMs = 12000 + Math.round(Math.random() * 8000);
  desktopEcosystemState.microTimerId = window.setTimeout(spawnDesktopMicroEvent, delayMs);
}

function spawnDesktopMicroEvent() {
  if (!isDesktopEcosystemEnabled() || prefersReducedMotion()) {
    clearDesktopSightingTimers();
    return;
  }
  if (document.hidden || state.activeView === 'map') {
    scheduleNextDesktopMicroEvent();
    return;
  }
  const layer = els.desktopEcosystem.querySelector('.eco-micro-layer');
  if (!layer) return;

  const key = DIFFICULTY_META[state.difficulty] ? state.difficulty : 'easy';
  const onRight = desktopEcosystemState.microSideRight;
  desktopEcosystemState.microSideRight = !onRight;
  const alt = desktopEcosystemState.microVariant;
  desktopEcosystemState.microVariant = !alt;

  layer.replaceChildren();
  const created = [];
  let cleanupMs = 9000;

  if (key === 'easy') {
    if (!alt) {
      // Axolotl A: grappolo di 3-4 bollicine lente che nascono dal fondo del margine
      const baseX = 5 + Math.random() * 12;
      const count = 3 + (Math.random() > 0.5 ? 1 : 0);
      for (let i = 0; i < count; i++) {
        const b = document.createElement('span');
        b.className = 'eco-micro-bubble';
        const size = 5 + Math.round(Math.random() * 5);
        b.style.width = `${size}px`;
        b.style.height = `${size}px`;
        const posPct = (baseX + i * 1.4).toFixed(1);
        if (onRight) b.style.right = `${posPct}%`;
        else b.style.left = `${posPct}%`;
        b.style.setProperty('--wx', `${Math.round((i % 2 === 0 ? 1 : -1) * (8 + Math.random() * 6))}px`);
        b.style.setProperty('--dur', `${(6.2 + i * 0.55).toFixed(2)}s`);
        b.style.setProperty('--delay', `${(i * 0.42).toFixed(2)}s`);
        layer.appendChild(b);
        created.push(b);
      }
      cleanupMs = 8800;
    } else {
      // Axolotl B: lieve increspatura circolare (ripple) sulla superficie vicino alle ninfee
      const posX = (8 + Math.random() * 10).toFixed(1);
      const posY = Math.round(130 + Math.random() * 90);
      for (let i = 0; i < 2; i++) {
        const r = document.createElement('span');
        r.className = 'eco-micro-ripple';
        if (onRight) r.style.right = `${posX}%`;
        else r.style.left = `${posX}%`;
        r.style.bottom = `${posY}px`;
        r.style.setProperty('--delay', `${(i * 0.7).toFixed(2)}s`);
        layer.appendChild(r);
        created.push(r);
      }
      cleanupMs = 5600;
    }
  } else if (key === 'medium') {
    if (!alt) {
      // Vaquita A: piccolo banco di pesciolini lontani che curva lungo il margine laterale
      const shoal = document.createElement('div');
      shoal.className = `eco-micro-shoal${onRight ? ' is-rtl' : ''}`;
      if (onRight) shoal.style.right = '2%';
      else shoal.style.left = '2%';
      shoal.style.top = `${Math.round(28 + Math.random() * 34)}%`;
      shoal.innerHTML =
        '<svg viewBox="0 0 140 54" fill="none">' +
        '<path d="M 38 24 C 46 20, 56 20, 62 24 C 56 28, 46 28, 38 24 Z M 38 24 L 31 20 L 33 24 L 31 28 Z" fill="currentColor"/>' +
        '<path d="M 66 14 C 73 10.5, 81 10.5, 86 14 C 81 17.5, 73 17.5, 66 14 Z M 66 14 L 60 10.5 L 62 14 L 60 17.5 Z" fill="currentColor" opacity="0.85"/>' +
        '<path d="M 62 35 C 68 32, 76 32, 81 35 C 76 38, 68 38, 62 35 Z M 62 35 L 56 32 L 58 35 L 56 38 Z" fill="currentColor" opacity="0.78"/>' +
        '<path d="M 94 26 C 100 23, 107 23, 112 26 C 107 29, 100 29, 94 26 Z M 94 26 L 89 23 L 91 26 L 89 29 Z" fill="currentColor" opacity="0.7"/>' +
        '<path d="M 18 15 C 23 12.5, 29 12.5, 33 15 C 29 17.5, 23 17.5, 18 15 Z M 18 15 L 14 12.5 L 15 15 L 14 17.5 Z" fill="currentColor" opacity="0.62"/>' +
        '</svg>';
      layer.appendChild(shoal);
      created.push(shoal);
      cleanupMs = 10000;
    } else {
      // Vaquita B: corrente/onda orizzontale più lunga che scorre dolcemente e svanisce
      const wave = document.createElement('div');
      wave.className = 'eco-micro-wave';
      if (onRight) wave.style.right = '1%';
      else wave.style.left = '1%';
      wave.style.top = `${Math.round(24 + Math.random() * 44)}%`;
      wave.innerHTML =
        '<svg viewBox="0 0 320 44" fill="none">' +
        '<path d="M 4 22 C 62 6, 126 38, 194 20 S 274 8, 316 22" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>' +
        '<path d="M 28 32 C 88 20, 148 42, 218 28 S 280 20, 308 30" stroke="currentColor" stroke-width="1.2" stroke-linecap="round" opacity="0.65"/>' +
        '</svg>';
      layer.appendChild(wave);
      created.push(wave);
      cleanupMs = 8800;
    }
  } else if (key === 'hard') {
    // Ibis eremita: piccolo stormo a "V" (4 uccelli minuscoli) nella fascia alta + sottile velatura nuvolosa
    const veil = document.createElement('div');
    veil.className = 'eco-micro-veil';
    if (onRight) veil.style.right = '2%';
    else veil.style.left = '2%';
    const skyTop = Math.round(9 + Math.random() * 10);
    veil.style.top = `${skyTop + 3}%`;
    veil.innerHTML =
      '<svg viewBox="0 0 240 48" fill="none">' +
      '<path d="M 14 32 H 214 C 206 23, 186 20, 168 23 C 154 11, 122 10, 102 20 C 84 16, 62 20, 54 27 C 36 26, 22 28, 14 32 Z" fill="currentColor"/>' +
      '</svg>';
    layer.appendChild(veil);
    created.push(veil);

    const flock = document.createElement('div');
    flock.className = `eco-micro-flock${onRight ? ' is-rtl' : ''}`;
    if (onRight) flock.style.right = '2%';
    else flock.style.left = '2%';
    flock.style.top = `${skyTop}%`;
    flock.innerHTML =
      '<svg viewBox="0 0 120 54" fill="none">' +
      '<path class="eco-micro-bird" d="M 78 24 Q 84 18 90 24 Q 96 18 102 24" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/>' +
      '<path class="eco-micro-bird" style="animation-delay:0.35s" d="M 56 15 Q 61 10 66 15 Q 71 10 76 15" stroke="currentColor" stroke-width="1.45" stroke-linecap="round"/>' +
      '<path class="eco-micro-bird" style="animation-delay:0.65s" d="M 54 34 Q 59 29 64 34 Q 69 29 74 34" stroke="currentColor" stroke-width="1.45" stroke-linecap="round"/>' +
      '<path class="eco-micro-bird" style="animation-delay:1s" d="M 32 10 Q 36 6 40 10 Q 44 6 48 10" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" opacity="0.82"/>' +
      '</svg>';
    layer.appendChild(flock);
    created.push(flock);
    cleanupMs = 15200;
  } else {
    // Pangolino: 2-3 foglioline che planano dondolando dall'alto + lieve soffio d'aria sulle felci
    const scene = els.desktopEcosystem.querySelector('.eco-scene');
    if (scene) {
      scene.classList.remove('is-breeze');
      void scene.offsetWidth;
      scene.classList.add('is-breeze');
      desktopEcosystemState.breezeTimerId = window.setTimeout(() => {
        scene.classList.remove('is-breeze');
      }, 4200);
    }
    const leafCount = 2 + (Math.random() > 0.45 ? 1 : 0);
    for (let i = 0; i < leafCount; i++) {
      const leaf = document.createElement('div');
      leaf.className = 'eco-micro-leaf';
      const posPct = (4 + Math.random() * 14).toFixed(1);
      if (onRight) leaf.style.right = `${posPct}%`;
      else leaf.style.left = `${posPct}%`;
      leaf.style.setProperty('--lx', `${Math.round((i % 2 === 0 ? 1 : -1) * (18 + Math.random() * 14))}px`);
      leaf.style.setProperty('--dur', `${(9.2 + i * 1.1).toFixed(2)}s`);
      leaf.style.setProperty('--delay', `${(i * 0.85).toFixed(2)}s`);
      leaf.innerHTML =
        '<svg viewBox="0 0 24 24" fill="none">' +
        '<path d="M 19 4 C 11 4, 5 9, 5 18 C 13 18, 19 13, 19 4 Z" fill="currentColor"/>' +
        '<path d="M 5 18 C 9 14, 13 10, 18 5" stroke="currentColor" stroke-width="1.1" opacity="0.6"/>' +
        '</svg>';
      layer.appendChild(leaf);
      created.push(leaf);
    }
    cleanupMs = 12800;
  }

  desktopEcosystemState.microCleanupId = window.setTimeout(() => {
    created.forEach((node) => node.remove());
    scheduleNextDesktopMicroEvent();
  }, cleanupMs);
}

function spawnDesktopWildlifeSighting() {
  if (!isDesktopEcosystemEnabled() || prefersReducedMotion()) {
    clearDesktopSightingTimers();
    return;
  }
  if (document.hidden || state.activeView === 'map') {
    scheduleNextDesktopSighting();
    return;
  }
  const layer = els.desktopEcosystem.querySelector('.eco-sighting-layer');
  if (!layer) return;

  const key = DIFFICULTY_META[state.difficulty] ? state.difficulty : 'easy';
  const svg = SPECIES_SVGS[key] || SPECIES_SVGS.easy;
  const isRtl = desktopEcosystemState.dirRtl;
  desktopEcosystemState.dirRtl = !isRtl;

  const dimsByKey = {
    easy: { w: 96, h: 57, dur: 21500 },
    medium: { w: 108, h: 64, dur: 18500 },
    hard: { w: 104, h: 62, dur: 19500 },
    hardcore: { w: 84, h: 50, dur: 22500 }
  };
  const cfg = dimsByKey[key] || dimsByKey.easy;

  layer.replaceChildren();
  const el = document.createElement('div');
  el.className = `eco-sighting eco-sighting--${key}${isRtl ? ' is-rtl' : ''}`;
  el.innerHTML = `<span class="eco-sighting__inner">${svg}</span>`;
  const svgEl = el.querySelector('svg');
  if (svgEl) {
    svgEl.setAttribute('width', String(cfg.w));
    svgEl.setAttribute('height', String(cfg.h));
  }
  layer.appendChild(el);

  desktopEcosystemState.cleanupId = window.setTimeout(() => {
    el.remove();
    scheduleNextDesktopSighting({ initial: false });
  }, cfg.dur);
}

function renderDesktopEcosystem({ force = false } = {}) {
  if (!els.desktopEcosystem) return;
  const key = DIFFICULTY_META[state.difficulty] ? state.difficulty : 'easy';
  els.desktopEcosystem.dataset.ecosystem = key;

  if (!isDesktopEcosystemEnabled()) {
    clearDesktopSightingTimers();
    if (desktopEcosystemState.renderedKey !== null) {
      els.desktopEcosystem.replaceChildren();
      desktopEcosystemState.renderedKey = null;
    }
    return;
  }

  if (force || desktopEcosystemState.renderedKey !== key) {
    clearDesktopSightingTimers();
    desktopEcosystemState.renderedKey = key;
    const sceneHtml = DESKTOP_ECOSYSTEM_SVGS[key] || DESKTOP_ECOSYSTEM_SVGS.easy;
    els.desktopEcosystem.innerHTML = `${sceneHtml}<div class="eco-micro-layer"></div><div class="eco-sighting-layer"></div>`;
    scheduleNextDesktopMicroEvent();
    scheduleNextDesktopSighting({ initial: true });
  }
}

function initDesktopEcosystemListener() {
  if (!window.matchMedia) return;
  desktopEcosystemState.mql = window.matchMedia('(min-width: 1024px)');
  const onChange = () => renderDesktopEcosystem({ force: false });
  if (typeof desktopEcosystemState.mql.addEventListener === 'function') {
    desktopEcosystemState.mql.addEventListener('change', onChange);
  } else if (typeof desktopEcosystemState.mql.addListener === 'function') {
    desktopEcosystemState.mql.addListener(onChange);
  }
  renderDesktopEcosystem({ force: true });
}

function renderFootprintSpeciesBadge(pct = 0) {
  if (!els.footprintSpeciesMeter || !els.footprintSpeciesLabel) return;
  const key = DIFFICULTY_META[state.difficulty] ? state.difficulty : 'easy';
  const meta = DIFFICULTY_META[key];
  const clamped = Math.max(0, Math.min(100, Math.round(Number(pct) || 0)));
  const svg = SPECIES_SVGS[key] || SPECIES_SVGS.easy;

  if (els.footprintSpeciesBtn) {
    els.footprintSpeciesBtn.dataset.species = key;
  }
  if (els.footprintPangolinBall && !els.footprintPangolinBall.dataset.hydrated) {
    els.footprintPangolinBall.innerHTML =
      `<span class="species-meter__base">${SVG_PANGOLIN_BALL}</span>` +
      `<span class="species-meter__fill">${SVG_PANGOLIN_BALL}</span>`;
    els.footprintPangolinBall.dataset.hydrated = '1';
  }
  if (els.footprintPangolinBall) {
    els.footprintPangolinBall.style.setProperty('--species-fill', `${clamped}%`);
    els.footprintPangolinBall.classList.toggle('is-complete', clamped >= 100);
    els.footprintPangolinBall.classList.toggle('is-empty', clamped <= 0);
  }
  if (els.footprintSpeciesMeter.dataset.speciesKey !== key) {
    els.footprintSpeciesMeter.dataset.speciesKey = key;
    els.footprintSpeciesMeter.innerHTML =
      `<span class="species-meter__base">${svg}</span>` +
      `<span class="species-meter__fill">${svg}</span>`;
    if (els.footprintSpeciesWalker) {
      els.footprintSpeciesWalker.classList.remove(
        'is-special-axolotl',
        'is-special-vaquita',
        'is-special-ibis',
        'is-special-pangolin'
      );
      window.clearTimeout(habitatTrailState.splashTimer);
      habitatTrailState.pausedUntil = 0;
      habitatTrailState.boostUntil = 0;
    }
  }
  els.footprintSpeciesMeter.style.setProperty('--species-fill', `${clamped}%`);
  els.footprintSpeciesMeter.classList.toggle('is-water', key === 'medium');
  els.footprintSpeciesMeter.classList.toggle('is-complete', clamped >= 100);
  els.footprintSpeciesMeter.classList.toggle('is-empty', clamped <= 0);
  els.footprintSpeciesLabel.textContent = `Sfida ${meta.species} · ${meta.label}`;
  ensureHabitatPatrolLoop();
}

function prefersReducedMotion() {
  return Boolean(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
}

function spawnTouchParticles(evtOrEl, kind = 'emerald', count = 7) {
  if (prefersReducedMotion() || !els.fxOverlay) return;
  let x = window.innerWidth / 2;
  let y = window.innerHeight / 2;

  if (evtOrEl && typeof evtOrEl.clientX === 'number' && (evtOrEl.clientX > 0 || evtOrEl.clientY > 0)) {
    x = evtOrEl.clientX;
    y = evtOrEl.clientY;
  } else {
    const el = evtOrEl?.currentTarget || evtOrEl;
    if (el && typeof el.getBoundingClientRect === 'function') {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 || rect.height > 0) {
        x = rect.left + rect.width / 2;
        y = rect.top + rect.height / 2;
      }
    }
  }

  const safeKind = kind === 'water' || kind === 'danger' ? kind : 'emerald';
  for (let i = 0; i < count; i++) {
    const p = document.createElement('span');
    p.className = `fx-particle fx-particle--${safeKind}`;
    const angle = (-Math.PI * 0.92) + (Math.PI * 0.84) * ((i + 0.5) / count) + (Math.random() - 0.5) * 0.28;
    const dist = 24 + Math.random() * 34;
    const dx = Math.round(Math.cos(angle) * dist);
    const dy = Math.round(Math.sin(angle) * dist) - 8;
    const rot = Math.round((Math.random() - 0.5) * 140);
    p.style.left = `${Math.round(x)}px`;
    p.style.top = `${Math.round(y)}px`;
    p.style.setProperty('--dx', `${dx}px`);
    p.style.setProperty('--dy', `${dy}px`);
    p.style.setProperty('--rot', `${rot}deg`);
    els.fxOverlay.appendChild(p);
    window.setTimeout(() => p.remove(), 650);
  }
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
  const colors = ['#2bb69a', '#5eead4', '#7dd3fc', '#f5c976'];
  const dots = angles.map((deg, i) => {
    const rad = (deg * Math.PI) / 180;
    const dist = i % 2 === 0 ? 52 : 38;
    const tx = `${Math.round(Math.cos(rad) * dist)}px`;
    const ty = `${Math.round(Math.sin(rad) * dist)}px`;
    return `<circle class="fx-dot" cx="70" cy="70" r="${i % 2 === 0 ? 5 : 3.5}" fill="${colors[i % colors.length]}" style="--tx:${tx};--ty:${ty}"/>`;
  }).join('');
  const wrap = document.createElement('div');
  wrap.className = 'fx-center-burst';
  wrap.innerHTML = `<svg class="fx-burst" viewBox="0 0 140 140">${dots}<circle cx="70" cy="70" r="18" fill="#1f927b"/><path d="M62 70l5.5 5.5L78.5 64" fill="none" stroke="#f8fafc" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
  els.fxOverlay.appendChild(wrap);
  window.setTimeout(() => wrap.remove(), 720);
}

function triggerReportRadarFx() {
  if (prefersReducedMotion() || !els.fxOverlay) return;
  const wrap = document.createElement('div');
  wrap.className = 'fx-center-burst';
  wrap.innerHTML = '<svg class="fx-burst" viewBox="0 0 100 100"><circle class="fx-radar-ring" cx="50" cy="50" r="24" fill="none" stroke="#f59ba5" stroke-width="2.5"/><circle cx="50" cy="50" r="12" fill="#b93c4d"/><circle cx="50" cy="50" r="4" fill="#f8fafc"/></svg>';
  els.fxOverlay.appendChild(wrap);
  window.setTimeout(() => wrap.remove(), 760);
}

function syncThemeUI() {
  const isLight = state.theme === 'light';
  if (els.btnThemeDark) els.btnThemeDark.setAttribute('aria-pressed', String(!isLight));
  if (els.btnThemeLight) els.btnThemeLight.setAttribute('aria-pressed', String(isLight));
}

function applyTheme(theme, { save = true } = {}) {
  const next = theme === 'light' ? 'light' : 'dark';
  state.theme = next;
  if (next === 'light') {
    document.documentElement.setAttribute('data-theme', 'light');
  } else {
    document.documentElement.removeAttribute('data-theme');
  }
  const metaEl = els.metaThemeColor || document.querySelector('meta[name="theme-color"]');
  if (metaEl) {
    metaEl.setAttribute('content', THEME_META_COLORS[next]);
  }
  if (save) {
    try {
      localStorage.setItem(STORAGE_THEME_KEY, next);
    } catch {
      // ignore
    }
  }
  syncThemeUI();
}

function loadAppPreferences() {
  try {
    const rawSound = localStorage.getItem(STORAGE_SOUNDS_KEY);
    state.uiSoundsEnabled = rawSound === null ? true : rawSound === 'true';
    const rawDiff = localStorage.getItem(STORAGE_DIFFICULTY_KEY);
    state.difficulty = DIFFICULTY_META[rawDiff] ? rawDiff : 'easy';
    const rawTheme = localStorage.getItem(STORAGE_THEME_KEY);
    state.theme = rawTheme === 'light' ? 'light' : 'dark';
  } catch {
    state.uiSoundsEnabled = true;
    state.difficulty = 'easy';
    state.theme = 'dark';
  }
  applyTheme(state.theme, { save: false });
  renderDesktopEcosystem();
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

function getCompensationTarget(level = state.difficulty) {
  const key = DIFFICULTY_META[level] ? level : 'easy';
  const meta = DIFFICULTY_META[key];
  const computed = computeAllDifficultyTargets(state.footprintProfile);
  return {
    key,
    label: meta.label,
    species: meta.species,
    shortSub: meta.shortSub,
    co2Share: meta.co2Share,
    waterShare: meta.waterShare,
    co2Kg: computed.co2Kg[key],
    waterLiters: computed.waterL[key],
    totalCo2Kg: computed.totalCo2Kg,
    totalWaterL: computed.totalWaterL,
    hasProfile: computed.hasProfile
  };
}

function syncDifficultyUI() {
  if (!els.difficultySelector) return;
  hydrateSpeciesCards();
  els.difficultySelector.querySelectorAll('.difficulty-btn').forEach((btn) => {
    btn.setAttribute('aria-pressed', String(btn.dataset.difficulty === state.difficulty));
  });
  if (els.difficultyDesc) {
    const meta = DIFFICULTY_META[state.difficulty] || DIFFICULTY_META.easy;
    els.difficultyDesc.textContent = meta.fact;
  }
}

function saveDifficultyPref(level) {
  if (!DIFFICULTY_META[level]) return;
  state.difficulty = level;
  try {
    localStorage.setItem(STORAGE_DIFFICULTY_KEY, level);
  } catch {
    // ignore
  }
  syncDifficultyUI();
  renderDesktopEcosystem({ force: true });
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
    return Array.isArray(parsed)
      ? parsed.map((item, idx) => normalizeCleanupRecord(item, idx))
      : [];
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
    return Array.isArray(parsed)
      ? parsed.map((item, idx) => normalizeReportRecord(item, idx))
      : [];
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
  const labelSpan = els.mapFilterOpen?.querySelector('span:last-child');
  if (labelSpan) {
    labelSpan.textContent = openCount > 0 ? `Segnalazioni aperte (${openCount})` : 'Segnalazioni aperte';
  }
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
  if (els.signupBetaNotice) els.signupBetaNotice.hidden = !isSignup;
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
  stopGuidedTour();
  if (els.tourIntroDialog?.open) els.tourIntroDialog.close();
  document.body.classList.remove('is-map-view');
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
    if (state.footprintProfile?.profilo) {
      const pendingStep = getOnboardingStepForUser(state.auth.nome);
      if (pendingStep && pendingStep !== 'done') {
        setOnboardingStepForUser(state.auth.nome, 'done');
      }
    }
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
    state.hasSyncedInitialData = true;
    syncNavHintBubbles();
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
    if (state.activeView !== 'impact') return false;
    if (window.scrollY > 2) return false;
    if (document.querySelector('dialog[open]')) return false;
    if (target?.closest?.('.map-view, .map-picker-container, .time-filter-bar[data-time-scope]')) {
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
   Navigation (3-tab bottom bar: Impatto | + / Rapida | Mappa) & Hint Bubbles
   ========================================================================== */

function readUserFlagMap(storage, key) {
  try {
    const raw = storage.getItem(key);
    const parsed = raw ? JSON.parse(raw) : null;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function setUserFlagMap(storage, key, nome, val) {
  const userKey = String(nome || '').trim().toLowerCase();
  if (!userKey) return;
  try {
    const map = readUserFlagMap(storage, key);
    if (val) map[userKey] = true;
    else delete map[userKey];
    storage.setItem(key, JSON.stringify(map));
  } catch {
    // Storage non disponibile
  }
}

function hasUsedQuickAddForUser(nome) {
  const userKey = String(nome || '').trim().toLowerCase();
  if (!userKey) return false;
  return Boolean(readUserFlagMap(localStorage, STORAGE_QUICK_ADD_USED_KEY)[userKey]);
}

function markQuickAddUsedForUser(nome, used = true) {
  setUserFlagMap(localStorage, STORAGE_QUICK_ADD_USED_KEY, nome, used);
}

function isSessionHintDismissed(storageKey, nome) {
  const userKey = String(nome || '').trim().toLowerCase();
  if (!userKey) return false;
  return Boolean(readUserFlagMap(sessionStorage, storageKey)[userKey]);
}

function dismissSessionHint(storageKey, nome) {
  setUserFlagMap(sessionStorage, storageKey, nome, true);
}

let navZapBurstTimer = 0;
function triggerNavZapBurst() {
  if (!els.navBtnNew || prefersReducedMotion()) return;
  window.clearTimeout(navZapBurstTimer);
  els.navBtnNew.classList.remove('is-zap-burst');
  void els.navBtnNew.offsetWidth;
  els.navBtnNew.classList.add('is-zap-burst');
  navZapBurstTimer = window.setTimeout(() => {
    navZapBurstTimer = 0;
    els.navBtnNew?.classList.remove('is-zap-burst');
  }, 420);
}

function syncNavHintBubbles() {
  if (!els.navHintFirst || !els.navHintQuick || !els.navBtnNew) return;
  const hideAll = () => {
    els.navHintFirst.hidden = true;
    els.navHintQuick.hidden = true;
    els.navBtnNew.classList.remove('is-first-nudge');
  };

  if (!state.auth || els.appShell?.hidden || state.tourActive) {
    hideAll();
    return;
  }

  // Mai mostrare durante onboarding o con qualsiasi dialog/modale o bottom-sheet mappa aperti
  const onboardingStep = getOnboardingStepForUser(state.auth.nome);
  const onboardingPending = (onboardingStep === 'welcome' || onboardingStep === 'footprint') && !state.footprintProfile?.profilo;
  const hasOpenDialog = Boolean(document.querySelector('dialog[open]'));
  const hasMapSheet = state.activeView === 'map' && Boolean(els.mapBottomSheet && !els.mapBottomSheet.hidden);
  if (onboardingPending || hasOpenDialog || hasMapSheet) {
    hideAll();
    return;
  }

  const nome = state.auth.nome;
  const isZeroActivity =
    state.hasSyncedInitialData &&
    getPersonalCleanups().length === 0 &&
    getPersonalReports().length === 0;

  const showFirst =
    (state.activeView === 'impact' || state.activeView === 'map') &&
    isZeroActivity &&
    !isSessionHintDismissed(SESSION_FIRST_HINT_DISMISSED_KEY, nome);

  const showQuick =
    !showFirst &&
    state.activeView === 'new' &&
    !hasUsedQuickAddForUser(nome) &&
    !isSessionHintDismissed(SESSION_QUICK_HINT_DISMISSED_KEY, nome);

  els.navHintFirst.hidden = !showFirst;
  els.navHintQuick.hidden = !showQuick;
  els.navBtnNew.classList.toggle('is-first-nudge', showFirst);
}

function switchView(view, moveFocus = true) {
  const validView = view === 'impact' || view === 'map' ? view : 'new';
  state.activeView = validView;

  const isImpact = validView === 'impact';
  const isNew = validView === 'new';
  const isMap = validView === 'map';

  els.viewImpact.hidden = !isImpact;
  els.viewNew.hidden = !isNew;
  els.viewMap.hidden = !isMap;

  els.navBtnImpact.setAttribute('aria-current', isImpact ? 'page' : 'false');
  els.navBtnNew.setAttribute('aria-current', isNew ? 'page' : 'false');
  els.navBtnMap.setAttribute('aria-current', isMap ? 'page' : 'false');

  const centerLabel = isNew ? 'Aggiunta rapida' : 'Nuova raccolta';
  els.navBtnNew.setAttribute('aria-label', centerLabel);
  if (els.navCenterSrLabel) {
    els.navCenterSrLabel.textContent = centerLabel;
  }

  document.body.classList.toggle('is-map-view', isMap);

  if (isMap) {
    if (els.ptrIndicator) {
      els.ptrIndicator.classList.remove('is-pulling', 'is-refreshing');
      els.ptrIndicator.style.height = '0px';
    }
    renderUnifiedMap({ fitBounds: !state.mapHasInitialFit });
    window.setTimeout(() => {
      if (unifiedMapState.map) {
        unifiedMapState.map.invalidateSize();
      }
    }, 60);
  } else {
    hideMapDetail(els.mapBottomSheet);
    if (isImpact) {
      renderImpactView();
    }
  }

  syncNavHintBubbles();

  if (moveFocus) {
    if (!isMap) {
      window.scrollTo({ top: 0, behavior: 'instant' });
    }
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
   Mixed Cleanup Entries (Sacchi + Sfusi / Foto), EXIF & AI Analysis
   ========================================================================== */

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
    els.headingNewSubtitle.textContent = 'Segnala rifiuti da rimuovere.';
  } else if (state.editingCleanupId) {
    els.headingNew.textContent = 'Modifica Raccolta';
    els.headingNewSubtitle.textContent = 'Aggiorna i campi o aggiungi voci.';
  } else {
    els.headingNew.textContent = 'Nuova Raccolta';
    els.headingNewSubtitle.textContent = 'Combina sacchi e rifiuti sfusi.';
  }
}

function getEntryEffectiveWeight(entry) {
  if (!entry) return 0;
  if (entry.kind === 'bag') {
    if (!entry.pesoUnknown) {
      const declared = parseDecimalInput(entry.peso);
      if (declared > 0) return round4(declared);
    }
    return round4(Number(entry.estPesoKg) || 0);
  }
  return round4(parseDecimalInput(entry.peso));
}

function getEntryTotalPieces(entry) {
  if (!entry) return 0;
  return IMPACT_CONFIG.CATEGORIES.reduce((sum, key) => sum + (Number(entry[key]) || 0), 0);
}

function getEntryResolvedKgByCategory(entry) {
  const cats = IMPACT_CONFIG.CATEGORIES;
  const declaredWeight = getEntryEffectiveWeight(entry);
  const rawKg = entry?.kgByCategory || {};

  // Usa sempre calculateImpact come unica fonte di verità (Regole 1, 2 e 3,
  // incluso il fallback pezzi × peso_medio per categorie prive di kg esplicito)
  const resolved = calculateImpact({
    peso_kg: declaredWeight,
    plastica: Number(entry?.plastica) || 0,
    alluminio: Number(entry?.alluminio) || 0,
    altro_metallo: Number(entry?.altro_metallo) || 0,
    vetro: Number(entry?.vetro) || 0,
    mozziconi: Number(entry?.mozziconi) || 0,
    indifferenziato: Number(entry?.indifferenziato) || 0,
    kgByCategory: rawKg
  });

  const resolvedKg = { ...resolved.kgByCategory };
  const resolvedSum = cats.reduce((s, k) => s + Math.max(0, Number(resolvedKg[k]) || 0), 0);

  // Per i sacchi, se l'utente ha inserito manualmente un peso con bilancia, scala proporzionalmente
  if (entry?.kind === 'bag' && !entry.pesoUnknown && declaredWeight > 0 && resolvedSum > 0 && Math.abs(declaredWeight - resolvedSum) > 0.0005) {
    const ratio = declaredWeight / resolvedSum;
    const scaled = {};
    for (const k of cats) {
      scaled[k] = round4(Math.max(0, Number(resolvedKg[k]) || 0) * ratio);
    }
    return scaled;
  }

  return resolvedKg;
}

function readFormMaterials() {
  const cats = IMPACT_CONFIG.CATEGORIES;
  const totals = {
    peso_kg: 0,
    plastica: 0,
    alluminio: 0,
    altro_metallo: 0,
    vetro: 0,
    mozziconi: 0,
    indifferenziato: 0,
    kgByCategory: createEmptyKgByCategory()
  };

  for (const e of state.cleanupEntries) {
    const entryKg = getEntryEffectiveWeight(e);
    const entryResolvedKg = getEntryResolvedKgByCategory(e);
    const resolvedSum = cats.reduce((s, k) => s + (entryResolvedKg[k] || 0), 0);
    totals.peso_kg += entryKg > 0 ? entryKg : resolvedSum;
    for (const k of cats) {
      totals[k] += Number(e[k]) || 0;
      totals.kgByCategory[k] = round4(totals.kgByCategory[k] + (entryResolvedKg[k] || 0));
    }
  }
  totals.peso_kg = round4(totals.peso_kg);
  return totals;
}

function getTotalCleanupAiCalls() {
  let sum = Number(state.editingBaseAiCalls) || 0;
  for (const e of state.cleanupEntries) {
    sum += Number(e.aiCalls) || 0;
  }
  return sum;
}

function syncCleanupHazardsBanner() {
  const set = new Set();
  for (const e of state.cleanupEntries) {
    if (Array.isArray(e.hazards)) {
      for (const h of e.hazards) {
        if (h) set.add(String(h).trim());
      }
    }
  }
  renderHazardBanner(els.cleanupHazardBanner, els.cleanupHazardList, [...set]);
}

function syncExifBadge() {
  const anyExif = state.cleanupEntries.some((e) => {
    if (e.kind === 'bag') return Boolean(e.photo?.exif?.hasGps || e.photo?.exif?.hasDate);
    return Array.isArray(e.photos) && e.photos.some((p) => p.exif?.hasGps || p.exif?.hasDate);
  });
  els.exifBadge.hidden = !anyExif;
}

async function applyExifFromPhotos(newlyAdded, { hadAnyPhotoBefore = false } = {}) {
  syncExifBadge();
  if (!Array.isArray(newlyAdded) || newlyAdded.length === 0) return;

  if (!state.hasExifDateApplied) {
    const withDate = newlyAdded.find((p) => p.exif?.hasDate && p.exif?.timestamp);
    if (withDate) {
      els.fieldDatetime.value = toDatetimeLocalValue(withDate.exif.timestamp);
      state.hasExifDateApplied = true;
    }
  }

  const withGps = newlyAdded.find((p) => p.exif?.hasGps);
  if (state.location.lat === null && withGps) {
    await applyCoordinates(withGps.exif.lat, withGps.exif.lng, 'exif', { autoGeocode: true });
    showToast('Coordinate e luogo estratti dai metadati EXIF.', 'success');
  } else if (!hadAnyPhotoBefore && state.location.lat === null) {
    await triggerBrowserGps({ silent: true });
  }
}

function hasAnyCleanupPhoto() {
  return state.cleanupEntries.some((e) =>
    e.kind === 'bag' ? Boolean(e.photo) : Array.isArray(e.photos) && e.photos.length > 0
  );
}

function formatEntrySummary(entry, indexInKind) {
  if (entry.kind === 'bag') {
    const parts = ['Sacco ' + indexInKind, entry.contenutoTipo || 'Misto'];
    const vol = !entry.volumeUnknown ? parseIntInput(entry.volume) : 0;
    const kg = getEntryEffectiveWeight(entry);
    if (vol > 0) parts.push('~' + vol + ' L');
    if (kg > 0) parts.push(formatKg(kg));
    if (entry.estimated) parts.push(formatInt(getEntryTotalPieces(entry)) + ' pz');
    else if (vol <= 0 && kg <= 0) parts.push('Da stimare');
    return parts.join(' · ');
  }
  const parts = ['Sfuso ' + indexInKind];
  const kg = getEntryEffectiveWeight(entry);
  const pz = getEntryTotalPieces(entry);
  if (kg > 0) parts.push(formatKg(kg));
  if (pz > 0) parts.push(formatInt(pz) + ' pz');
  if (entry.photos.length > 0) parts.push(entry.photos.length + ' foto');
  if (kg <= 0 && pz <= 0 && entry.photos.length === 0) parts.push('Vuoto');
  return parts.join(' · ');
}

function buildEntriesNoteSummary() {
  const entries = state.cleanupEntries;
  if (entries.length === 0) return '';
  let bagIdx = 0;
  let looseIdx = 0;
  const details = [];
  for (const e of entries) {
    if (e.kind === 'bag') {
      bagIdx += 1;
      const vol = !e.volumeUnknown && parseIntInput(e.volume) > 0 ? '~' + parseIntInput(e.volume) + ' L' : 'vol. n.d.';
      const kg = getEntryEffectiveWeight(e);
      const kgTxt = kg > 0 ? formatKg(kg) : 'peso n.d.';
      const desc = e.descrizione.trim() ? ': ' + e.descrizione.trim().slice(0, 50) : '';
      details.push('Sacco ' + bagIdx + ' (' + e.contenutoTipo + ', ' + vol + ', ' + kgTxt + ')' + desc);
    } else {
      looseIdx += 1;
      const kg = getEntryEffectiveWeight(e);
      const pz = getEntryTotalPieces(e);
      const desc = e.note.trim() ? ': ' + e.note.trim().slice(0, 50) : '';
      if (entries.length > 1 || e.note.trim()) {
        details.push('Sfuso ' + looseIdx + ' (' + formatKg(kg) + ', ' + pz + ' pz)' + desc);
      }
    }
  }
  if (bagIdx === 0 && details.length === 0) return '';
  const tagParts = [];
  if (bagIdx > 0) tagParts.push(bagIdx + ' ' + (bagIdx === 1 ? 'sacco' : 'sacchi'));
  if (looseIdx > 0) tagParts.push(looseIdx + ' ' + (looseIdx === 1 ? 'sfuso' : 'sfusi'));
  const header = bagIdx > 0 && looseIdx > 0 ? '[Mista: ' + tagParts.join(', ') + ']' : '[' + tagParts.join(', ') + ']';
  return details.length > 0 ? header + ' ' + details.join(' | ') : header;
}

function updateEntriesSummaryHeader() {
  const bags = state.cleanupEntries.filter((e) => e.kind === 'bag');
  const looses = state.cleanupEntries.filter((e) => e.kind === 'loose');
  const parts = [];
  if (bags.length > 0) parts.push(bags.length + ' ' + (bags.length === 1 ? 'sacco' : 'sacchi'));
  if (looses.length > 0) parts.push(looses.length + ' ' + (looses.length === 1 ? 'sfuso' : 'sfusi'));
  els.entriesSummaryBadge.textContent = parts.length > 0 ? parts.join(' · ') : '0 voci';
  els.entriesEmptyHint.hidden = state.cleanupEntries.length > 0;
  els.entriesList.hidden = state.cleanupEntries.length === 0;
  els.btnAddBagEntry.disabled = state.cleanupEntries.length >= MAX_ENTRIES;
  els.btnAddLooseEntry.disabled = state.cleanupEntries.length >= MAX_ENTRIES;

  if (bags.length >= 2) {
    els.entriesEstimateAllWrap.hidden = false;
    if (!state.isEstimatingAllBags) {
      els.btnEstimateAllBags.innerHTML = SVG_SPARKLE + '<span>Stima tutti i ' + bags.length + ' sacchi con IA</span>';
    }
  } else {
    els.entriesEstimateAllWrap.hidden = true;
    els.entriesAiFeedback.hidden = true;
  }
}

async function handleLooseEntryPhotos(entry, fileList) {
  const files = Array.from(fileList || []);
  if (files.length === 0) return;
  const remaining = MAX_PHOTOS - entry.photos.length;
  if (remaining <= 0) {
    showToast('Massimo ' + MAX_PHOTOS + ' foto per voce.', 'error');
    return;
  }
  const toProcess = files.slice(0, remaining);
  const hadBefore = hasAnyCleanupPhoto();
  const added = [];
  for (const file of toProcess) {
    try {
      const processed = await processPhotoFile(file);
      const item = { id: nextPhotoId++, ...processed };
      entry.photos.push(item);
      added.push(item);
    } catch (err) {
      console.warn('Errore elaborazione foto sfuso:', err);
    }
  }
  if (added.length > 0) {
    renderEntriesList();
    updateLiveImpactPreview();
    await applyExifFromPhotos(added, { hadAnyPhotoBefore: hadBefore });
    showToast(added.length === 1 ? 'Foto aggiunta.' : added.length + ' foto aggiunte.', 'success');
  } else {
    showToast('Impossibile elaborare le foto selezionate.', 'error');
  }
}

async function handleBagEntryPhoto(entry, fileList) {
  const file = fileList && fileList[0];
  if (!file) return;
  const hadBefore = hasAnyCleanupPhoto();
  try {
    const processed = await processPhotoFile(file);
    entry.photo = { id: nextPhotoId++, ...processed };
    renderEntriesList();
    updateLiveImpactPreview();
    await applyExifFromPhotos([entry.photo], { hadAnyPhotoBefore: hadBefore });
    showToast('Foto sacco aggiunta.', 'success');
  } catch (err) {
    console.warn('Errore foto sacco:', err);
    showToast('Impossibile elaborare la foto del sacco.', 'error');
  }
}

async function analyzeLooseEntry(entry) {
  if (!state.auth || entry.isBusy || entry.photos.length === 0) return;
  const photoCount = entry.photos.length;
  const hadManual = getEntryEffectiveWeight(entry) > 0 || getEntryTotalPieces(entry) > 0;
  entry.isBusy = true;
  entry.aiFeedback = '';
  renderEntriesList();

  try {
    const result = await analyzePhotos({
      nome: state.auth.nome,
      password: state.auth.password,
      images: entry.photos
    });
    entry.aiCalls += photoCount;
    entry.hazards = Array.isArray(result.materialiPericolosi) ? result.materialiPericolosi : [];

    if (result.contieneRifiuti === false) {
      if (!hadManual) {
        entry.peso = '0';
        for (const f of MATERIAL_FIELDS) entry[f.key] = 0;
        entry.kgByCategory = createEmptyKgByCategory();
      }
      entry.aiFeedbackType = 'warning';
      entry.aiFeedback = 'Nessun rifiuto rilevato' + (result.descrizione ? ' (' + result.descrizione + ')' : '') + '.' + (hadManual ? ' I valori manuali sono stati mantenuti.' : '');
      showToast("L'IA non ha rilevato rifiuti.", 'info');
    } else {
      for (const f of MATERIAL_FIELDS) entry[f.key] = Number(result[f.key]) || 0;
      entry.kgByCategory = createEmptyKgByCategory(result.kgByCategory);
      const aiResolvedWeight = result.peso_kg > 0 ? result.peso_kg : calculateImpact(result).peso_kg;
      entry.peso = formatWeightForInput(aiResolvedWeight);
      if (result.descrizione && !entry.note.trim()) entry.note = result.descrizione;
      entry.aiFeedbackType = 'success';
      entry.aiFeedback = 'Stima IA (' + photoCount + ' foto)' + (result.descrizione ? ': ' + result.descrizione : ' completata') + '.';
      showToast('Voce pre-compilata dall’IA.', 'success');
    }
  } catch (err) {
    const isRate = Boolean(err?.isRateLimit || err?.errorCode === 'AI_RATE_LIMIT');
    entry.aiFeedbackType = isRate ? 'ratelimit' : 'error';
    entry.aiFeedback = err.message || 'Analisi IA non riuscita. Inserisci i dati a mano.';
    showToast(isRate ? 'Servizio IA momentaneamente affollato.' : 'Analisi IA non riuscita.', 'error');
  } finally {
    entry.isBusy = false;
    syncCleanupHazardsBanner();
    renderEntriesList();
    updateLiveImpactPreview();
  }
}

async function estimateSingleBagEntry(entry, { silentToast = false } = {}) {
  if (!state.auth || entry.isBusy) return;
  const pesoKg = entry.pesoUnknown ? 0 : parseDecimalInput(entry.peso);
  const volumeLitri = entry.volumeUnknown ? 0 : parseIntInput(entry.volume);
  const descrizione = entry.descrizione.trim();

  if (pesoKg <= 0 && volumeLitri <= 0 && descrizione.length < 3 && !entry.photo?.base64) {
    entry.aiFeedbackType = 'warning';
    entry.aiFeedback = 'Inserisci una foto, il peso, il volume o una breve descrizione del sacco.';
    renderEntriesList();
    return;
  }

  const payloadBag = {
    pesoKg,
    pesoNonSo: entry.pesoUnknown || pesoKg <= 0,
    volumeLitri,
    volumeNonSo: entry.volumeUnknown || volumeLitri <= 0,
    contenutoTipo: entry.contenutoTipo || 'Misto',
    descrizione
  };
  if (entry.photo?.base64) {
    payloadBag.imageBase64 = entry.photo.base64;
    payloadBag.mimeType = entry.photo.mimeType || 'image/jpeg';
  }

  entry.isBusy = true;
  entry.aiFeedback = '';
  renderEntriesList();

  try {
    const result = await estimateBags({
      nome: state.auth.nome,
      password: state.auth.password,
      bags: [payloadBag]
    });
    entry.aiCalls += 1;
    entry.usedOfflineFallback = false;
    entry.hazards = Array.isArray(result.materialiPericolosi) ? result.materialiPericolosi : [];
    for (const f of MATERIAL_FIELDS) entry[f.key] = Number(result[f.key]) || 0;
    entry.kgByCategory = createEmptyKgByCategory(result.kgByCategory);
    if (pesoKg > 0 && !entry.pesoUnknown) {
      entry.estPesoKg = round4(pesoKg);
    } else if (result.peso_kg > 0) {
      entry.estPesoKg = round4(Number(result.peso_kg));
    }
    entry.estimated = true;
    entry.aiFeedbackType = 'success';
    entry.aiFeedback = 'Sacco stimato' + (result.descrizione ? ': ' + result.descrizione : '') + '.';
    if (!silentToast) showToast('Sacco stimato dall’IA.', 'success');
  } catch (err) {
    // Fallback locale offline basato su IMPACT_CONFIG.BAG_FALLBACK_DENSITY_KG_PER_L
    const offlineEst = estimateBagOffline(payloadBag);
    if (offlineEst.peso_kg > 0) {
      entry.usedOfflineFallback = true;
      for (const f of MATERIAL_FIELDS) entry[f.key] = Number(offlineEst.pieces[f.key]) || 0;
      entry.kgByCategory = createEmptyKgByCategory(offlineEst.kgByCategory);
      entry.estPesoKg = offlineEst.peso_kg;
      entry.estimated = true;
      entry.aiFeedbackType = 'warning';
      entry.aiFeedback = offlineEst.usedManualWeight
        ? `IA non disponibile: usato il peso da bilancia (${formatKg(offlineEst.peso_kg)}) su ${IMPACT_CONFIG.CATEGORY_LABELS[offlineEst.category]}.`
        : `IA offline: stima locale (${formatKg(offlineEst.peso_kg)}, densità ${offlineEst.densityUsed} kg/L per ${IMPACT_CONFIG.CATEGORY_LABELS[offlineEst.category]}).`;
      if (!silentToast) showToast('IA non raggiungibile: applicata stima locale offline.', 'info');
    } else {
      const isRate = Boolean(err?.isRateLimit || err?.errorCode === 'AI_RATE_LIMIT');
      entry.aiFeedbackType = isRate ? 'ratelimit' : 'error';
      entry.aiFeedback = err.message || 'Stima sacco non riuscita. Inserisci peso o volume per la stima locale.';
      if (!silentToast) showToast(isRate ? 'Servizio IA affollato.' : 'Stima sacco non riuscita.', 'error');
    }
  } finally {
    entry.isBusy = false;
    syncCleanupHazardsBanner();
    renderEntriesList();
    updateLiveImpactPreview();
  }
}

async function handleEstimateAllBags() {
  if (!state.auth || state.isEstimatingAllBags) return;
  const bags = state.cleanupEntries.filter((e) => e.kind === 'bag');
  if (bags.length === 0) return;
  const pending = bags.filter((b) => !b.estimated);
  const targets = pending.length > 0 ? pending : bags;

  state.isEstimatingAllBags = true;
  setButtonLoading(els.btnEstimateAllBags, true, 'Stima di ' + targets.length + ' sacchi...', SVG_SPARKLE + '<span>Stima tutti i sacchi con IA</span>');
  els.entriesAiFeedback.hidden = true;

  for (const bag of targets) {
    await estimateSingleBagEntry(bag, { silentToast: true });
  }

  state.isEstimatingAllBags = false;
  updateEntriesSummaryHeader();
  updateLiveImpactPreview();
  showToast('Stima completata per ' + targets.length + ' ' + (targets.length === 1 ? 'sacco' : 'sacchi') + '.', 'success');
}

function buildLooseEntryBody(entry) {
  const body = document.createElement('div');
  body.className = 'bag-card__body';

  const camId = 'entry-cam-' + entry.id;
  const galId = 'entry-gal-' + entry.id;
  const photoActions = document.createElement('div');
  photoActions.className = 'photo-actions';

  const camLabel = document.createElement('label');
  camLabel.className = 'photo-trigger';
  camLabel.htmlFor = camId;
  camLabel.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3l-2.5-3z"/><circle cx="12" cy="13" r="3"/></svg><span>Scatta foto</span>';
  const camInput = document.createElement('input');
  camInput.type = 'file';
  camInput.id = camId;
  camInput.accept = 'image/*';
  camInput.setAttribute('capture', 'environment');
  camInput.className = 'sr-only';
  camInput.addEventListener('change', async (e) => {
    await handleLooseEntryPhotos(entry, e.target.files);
    e.target.value = '';
  });

  const galLabel = document.createElement('label');
  galLabel.className = 'photo-trigger';
  galLabel.htmlFor = galId;
  galLabel.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect width="18" height="18" x="3" y="3" rx="2" ry="2"/><circle cx="9" cy="9" r="2"/><path d="m21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21"/></svg><span>Dalla galleria</span>';
  const galInput = document.createElement('input');
  galInput.type = 'file';
  galInput.id = galId;
  galInput.accept = 'image/*';
  galInput.multiple = true;
  galInput.className = 'sr-only';
  galInput.addEventListener('change', async (e) => {
    await handleLooseEntryPhotos(entry, e.target.files);
    e.target.value = '';
  });

  photoActions.append(camLabel, camInput, galLabel, galInput);
  body.append(photoActions);

  if (entry.photos.length > 0) {
    const previewBox = document.createElement('div');
    previewBox.className = 'photo-preview-box';
    const grid = document.createElement('div');
    grid.className = ('photo-grid ' + (entry.photos.length === 1 ? 'photo-grid--single' : '')).trim();

    for (const p of entry.photos) {
      const thumb = document.createElement('div');
      thumb.className = 'photo-thumb';
      const img = document.createElement('img');
      img.className = 'photo-preview-img';
      img.src = p.dataUrl;
      img.alt = 'Anteprima foto raccolta';
      const del = document.createElement('button');
      del.type = 'button';
      del.className = 'photo-thumb__remove';
      del.setAttribute('aria-label', 'Rimuovi foto');
      del.textContent = '×';
      del.addEventListener('click', () => {
        entry.photos = entry.photos.filter((x) => x.id !== p.id);
        syncExifBadge();
        renderEntriesList();
      });
      thumb.append(img, del);
      grid.append(thumb);
    }

    previewBox.append(grid);
    body.append(previewBox);

    const aiBtn = document.createElement('button');
    aiBtn.type = 'button';
    aiBtn.className = 'btn btn--ai btn--full';
    aiBtn.style.marginTop = '0.55rem';
    aiBtn.disabled = entry.isBusy;
    aiBtn.innerHTML = entry.isBusy
      ? '<span>Analisi IA in corso...</span>'
      : SVG_SPARKLE + '<span>Analizza ' + (entry.photos.length > 1 ? entry.photos.length + ' foto' : 'foto') + ' con IA</span>';
    aiBtn.addEventListener('click', () => analyzeLooseEntry(entry));
    body.append(aiBtn);
  }

  if (entry.aiFeedback) {
    const fb = document.createElement('div');
    fb.className = 'ai-feedback ai-feedback--' + (entry.aiFeedbackType || 'success');
    fb.style.marginTop = '0.5rem';
    fb.textContent = entry.aiFeedback;
    body.append(fb);
  }

  const wRow = document.createElement('div');
  wRow.className = 'entry-weight-row';
  const wLbl = document.createElement('label');
  wLbl.htmlFor = 'entry-peso-' + entry.id;
  wLbl.textContent = 'Peso (kg)';
  const wWrap = document.createElement('div');
  wWrap.className = 'entry-weight-input';
  const wInput = document.createElement('input');
  wInput.type = 'text';
  wInput.id = 'entry-peso-' + entry.id;
  wInput.className = 'input tnum';
  wInput.inputMode = 'decimal';
  wInput.value = entry.peso;
  wInput.addEventListener('input', () => {
    entry.peso = wInput.value;
    // Se l'utente modifica manualmente il peso sfuso, ricalcola kgByCategory dinamicamente
    entry.kgByCategory = createEmptyKgByCategory();
    updateEntryHeaderTitle(entry);
    updateLiveImpactPreview();
  });
  const wUnit = document.createElement('span');
  wUnit.className = 'field__hint';
  wUnit.style.margin = '0';
  wUnit.textContent = 'kg';
  wWrap.append(wInput, wUnit);
  wRow.append(wLbl, wWrap);
  body.append(wRow);

  const cList = document.createElement('div');
  cList.className = 'entry-counters-list';
  for (const f of MATERIAL_FIELDS) {
    const row = document.createElement('div');
    row.className = 'entry-counter-row';
    const lbl = document.createElement('span');
    lbl.className = 'entry-counter-label';
    lbl.textContent = f.label;
    const stepper = document.createElement('div');
    stepper.className = 'stepper';
    const minus = document.createElement('button');
    minus.type = 'button';
    minus.className = 'stepper__btn';
    minus.setAttribute('aria-label', 'Diminuisci ' + f.label);
    minus.textContent = '−';
    const inp = document.createElement('input');
    inp.type = 'text';
    inp.className = 'stepper__input';
    inp.inputMode = 'numeric';
    inp.value = String(entry[f.key] || 0);
    inp.setAttribute('aria-label', f.label);
    const plus = document.createElement('button');
    plus.type = 'button';
    plus.className = 'stepper__btn stepper__btn--plus';
    plus.setAttribute('aria-label', 'Aumenta ' + f.label);
    plus.textContent = '+';

    const syncVal = (next) => {
      entry[f.key] = Math.max(0, next);
      entry.kgByCategory = createEmptyKgByCategory();
      inp.value = String(entry[f.key]);
      updateEntryHeaderTitle(entry);
      updateLiveImpactPreview();
    };
    minus.addEventListener('click', () => syncVal((entry[f.key] || 0) - 1));
    plus.addEventListener('click', () => syncVal((entry[f.key] || 0) + 1));
    inp.addEventListener('input', () => {
      entry[f.key] = Math.max(0, parseIntInput(inp.value));
      entry.kgByCategory = createEmptyKgByCategory();
      updateEntryHeaderTitle(entry);
      updateLiveImpactPreview();
    });
    stepper.append(minus, inp, plus);
    row.append(lbl, stepper);
    cList.append(row);
  }
  body.append(cList);

  const nField = document.createElement('div');
  nField.className = 'field';
  nField.style.marginBottom = '0';
  const nInput = document.createElement('input');
  nInput.type = 'text';
  nInput.className = 'input';
  nInput.maxLength = 140;
  nInput.placeholder = 'Nota breve opzionale (es. pneumatico, lattine...)';
  nInput.value = entry.note;
  nInput.addEventListener('input', () => { entry.note = nInput.value; });
  nField.append(nInput);
  body.append(nField);

  return body;
}

function buildBagEntryBody(entry) {
  const body = document.createElement('div');
  body.className = 'bag-card__body';

  const photoRow = document.createElement('div');
  photoRow.className = 'field';
  const pLbl = document.createElement('label');
  pLbl.textContent = 'Foto del sacco (opzionale)';
  photoRow.append(pLbl);

  if (entry.photo) {
    const prev = document.createElement('div');
    prev.className = 'bag-photo-preview';
    const img = document.createElement('img');
    img.src = entry.photo.dataUrl;
    img.alt = 'Foto sacco';
    img.className = 'bag-photo-preview__img';
    const rm = document.createElement('button');
    rm.type = 'button';
    rm.className = 'btn btn--secondary btn--sm';
    rm.textContent = 'Rimuovi foto';
    rm.addEventListener('click', () => {
      entry.photo = null;
      syncExifBadge();
      renderEntriesList();
    });
    prev.append(img, rm);
    photoRow.append(prev);
  } else {
    const acts = document.createElement('div');
    acts.className = 'bag-photo-actions';
    const cId = 'bag-cam-' + entry.id;
    const gId = 'bag-gal-' + entry.id;
    const cLbl = document.createElement('label');
    cLbl.className = 'bag-photo-btn';
    cLbl.htmlFor = cId;
    cLbl.innerHTML = SVG_CAMERA + '<span>Scatta</span>';
    const cIn = document.createElement('input');
    cIn.type = 'file';
    cIn.id = cId;
    cIn.accept = 'image/*';
    cIn.setAttribute('capture', 'environment');
    cIn.className = 'sr-only';
    cIn.addEventListener('change', async (e) => {
      await handleBagEntryPhoto(entry, e.target.files);
      e.target.value = '';
    });

    const gLbl = document.createElement('label');
    gLbl.className = 'bag-photo-btn';
    gLbl.htmlFor = gId;
    gLbl.innerHTML = SVG_IMAGE + '<span>Galleria</span>';
    const gIn = document.createElement('input');
    gIn.type = 'file';
    gIn.id = gId;
    gIn.accept = 'image/*';
    gIn.className = 'sr-only';
    gIn.addEventListener('change', async (e) => {
      await handleBagEntryPhoto(entry, e.target.files);
      e.target.value = '';
    });

    acts.append(cLbl, cIn, gLbl, gIn);
    photoRow.append(acts);
  }
  body.append(photoRow);

  const wField = document.createElement('div');
  wField.className = 'field';
  const wTop = document.createElement('div');
  wTop.className = 'bag-field-top';
  const wLbl = document.createElement('label');
  wLbl.htmlFor = 'bag-peso-' + entry.id;
  wLbl.textContent = 'Peso (kg)';
  const wUnk = document.createElement('button');
  wUnk.type = 'button';
  wUnk.className = 'chip-toggle';
  wUnk.setAttribute('aria-pressed', String(entry.pesoUnknown));
  wUnk.textContent = 'Non so';
  wUnk.addEventListener('click', () => {
    entry.pesoUnknown = !entry.pesoUnknown;
    renderEntriesList();
    updateLiveImpactPreview();
  });
  wTop.append(wLbl, wUnk);
  const wIn = document.createElement('input');
  wIn.type = 'text';
  wIn.id = 'bag-peso-' + entry.id;
  wIn.className = 'input tnum';
  wIn.inputMode = 'decimal';
  wIn.placeholder = entry.pesoUnknown ? 'Stimato dall’IA' : 'Es. 1,4';
  wIn.value = entry.pesoUnknown ? '' : entry.peso;
  wIn.disabled = entry.pesoUnknown;
  wIn.addEventListener('input', () => {
    entry.peso = wIn.value;
    updateEntryHeaderTitle(entry);
    updateLiveImpactPreview();
    const eff = getEntryEffectiveWeight(entry);
    let warnEl = body.querySelector('.bag-plausibility-warn');
    if (eff > IMPACT_CONFIG.BAG_PLAUSIBILITY_WARNING_KG) {
      if (!warnEl) {
        warnEl = document.createElement('div');
        warnEl.className = 'bag-plausibility-warn';
        warnEl.setAttribute('role', 'alert');
        body.append(warnEl);
      }
      warnEl.textContent = `Attenzione: peso di ${formatKg(eff)} per un singolo sacco (sopra ${IMPACT_CONFIG.BAG_PLAUSIBILITY_WARNING_KG} kg). Verifica che il valore sia realistico prima di salvare.`;
    } else if (warnEl) {
      warnEl.remove();
    }
  });
  wField.append(wTop, wIn);
  body.append(wField);

  const vField = document.createElement('div');
  vField.className = 'field';
  const vTop = document.createElement('div');
  vTop.className = 'bag-field-top';
  const vLbl = document.createElement('label');
  vLbl.htmlFor = 'bag-vol-' + entry.id;
  vLbl.textContent = 'Volume (L)';
  const vUnk = document.createElement('button');
  vUnk.type = 'button';
  vUnk.className = 'chip-toggle';
  vUnk.setAttribute('aria-pressed', String(entry.volumeUnknown));
  vUnk.textContent = 'Non so';
  vUnk.addEventListener('click', () => {
    entry.volumeUnknown = !entry.volumeUnknown;
    renderEntriesList();
  });
  vTop.append(vLbl, vUnk);

  const presets = document.createElement('div');
  presets.className = 'chip-row';
  for (const val of BAG_VOLUME_PRESETS) {
    const pb = document.createElement('button');
    pb.type = 'button';
    pb.className = 'chip-toggle tnum';
    pb.setAttribute('aria-pressed', String(!entry.volumeUnknown && entry.volume === val));
    pb.textContent = val + ' L';
    pb.addEventListener('click', () => {
      entry.volumeUnknown = false;
      entry.volume = val;
      renderEntriesList();
    });
    presets.append(pb);
  }
  const vIn = document.createElement('input');
  vIn.type = 'text';
  vIn.id = 'bag-vol-' + entry.id;
  vIn.className = 'input tnum';
  vIn.inputMode = 'numeric';
  vIn.style.marginTop = '0.35rem';
  vIn.placeholder = entry.volumeUnknown ? 'Stimato dall’IA' : 'Altro litraggio (es. 45)';
  vIn.value = entry.volumeUnknown ? '' : entry.volume;
  vIn.disabled = entry.volumeUnknown;
  vIn.addEventListener('input', () => {
    entry.volume = vIn.value;
    updateEntryHeaderTitle(entry);
  });
  vField.append(vTop, presets, vIn);
  body.append(vField);

  const tField = document.createElement('div');
  tField.className = 'field';
  const tLbl = document.createElement('label');
  tLbl.textContent = 'Contenuto prevalente';
  const tRow = document.createElement('div');
  tRow.className = 'chip-row';
  for (const tipo of BAG_CONTENT_TYPES) {
    const tb = document.createElement('button');
    tb.type = 'button';
    tb.className = 'chip-toggle';
    tb.setAttribute('aria-pressed', String(entry.contenutoTipo === tipo));
    tb.textContent = tipo;
    tb.addEventListener('click', () => {
      entry.contenutoTipo = tipo;
      renderEntriesList();
    });
    tRow.append(tb);
  }
  tField.append(tLbl, tRow);
  body.append(tField);

  const dField = document.createElement('div');
  dField.className = 'field';
  const dLbl = document.createElement('label');
  dLbl.htmlFor = 'bag-desc-' + entry.id;
  dLbl.textContent = 'Descrizione (cosa c’è dentro)';
  const dIn = document.createElement('textarea');
  dIn.id = 'bag-desc-' + entry.id;
  dIn.className = 'textarea';
  dIn.rows = 2;
  dIn.maxLength = 260;
  dIn.placeholder = 'Es. sacco quasi pieno di bottiglie schiacciate e lattine...';
  dIn.value = entry.descrizione;
  dIn.addEventListener('input', () => { entry.descrizione = dIn.value; });
  dField.append(dLbl, dIn);
  body.append(dField);

  const estBtn = document.createElement('button');
  estBtn.type = 'button';
  estBtn.className = 'btn btn--ai btn--full';
  estBtn.disabled = entry.isBusy;
  estBtn.innerHTML = entry.isBusy
    ? '<span>Stima sacco in corso...</span>'
    : SVG_SPARKLE + '<span>' + (entry.estimated ? 'Ricalcola stima sacco' : 'Stima sacco con IA') + (entry.photo ? ' (+foto)' : '') + '</span>';
  estBtn.addEventListener('click', () => estimateSingleBagEntry(entry));
  body.append(estBtn);

  if (entry.aiFeedback) {
    const fb = document.createElement('div');
    fb.className = 'ai-feedback ai-feedback--' + (entry.aiFeedbackType || 'success');
    fb.style.marginTop = '0.5rem';
    fb.textContent = entry.aiFeedback;
    body.append(fb);
  }

  const effectiveBagKg = getEntryEffectiveWeight(entry);
  if (effectiveBagKg > IMPACT_CONFIG.BAG_PLAUSIBILITY_WARNING_KG) {
    const warn = document.createElement('div');
    warn.className = 'bag-plausibility-warn';
    warn.setAttribute('role', 'alert');
    warn.textContent = `Attenzione: peso stimato di ${formatKg(effectiveBagKg)} per un singolo sacco (sopra ${IMPACT_CONFIG.BAG_PLAUSIBILITY_WARNING_KG} kg, es. sacco grande pieno di vetro). Verifica che il valore sia realistico prima di salvare.`;
    body.append(warn);
  }

  if (entry.estimated) {
    const chips = document.createElement('div');
    chips.className = 'history-item__chips';
    chips.style.marginTop = '0.5rem';
    const wChip = document.createElement('span');
    wChip.className = 'mini-chip tnum';
    wChip.textContent = formatKg(getEntryEffectiveWeight(entry));
    chips.append(wChip);
    for (const f of MATERIAL_FIELDS) {
      if (entry[f.key] > 0) {
        const sp = document.createElement('span');
        sp.className = 'mini-chip tnum';
        sp.textContent = f.label + ' ' + entry[f.key];
        chips.append(sp);
      }
    }
    body.append(chips);
  }

  return body;
}

function updateEntryHeaderTitle(entry) {
  const card = els.entriesList.querySelector('[data-entry-id="' + entry.id + '"]');
  if (!card) return;
  const titleEl = card.querySelector('.bag-card__title');
  if (!titleEl) return;
  let idx = 0;
  for (const e of state.cleanupEntries) {
    if (e.kind === entry.kind) idx += 1;
    if (e.id === entry.id) break;
  }
  titleEl.textContent = formatEntrySummary(entry, idx);
}

function renderEntriesList() {
  updateEntriesSummaryHeader();
  if (state.cleanupEntries.length === 0) {
    els.entriesList.replaceChildren();
    return;
  }

  let bagIdx = 0;
  let looseIdx = 0;
  els.entriesList.replaceChildren(
    ...state.cleanupEntries.map((entry) => {
      const idx = entry.kind === 'bag' ? ++bagIdx : ++looseIdx;
      const isOpen = entry.id === state.activeEntryId;

      const card = document.createElement('div');
      card.className = ('bag-card ' + (entry.kind === 'bag' ? 'entry-card--bag' : 'entry-card--loose') + (isOpen ? ' bag-card--open' : '')).trim();
      card.dataset.entryId = String(entry.id);

      const header = document.createElement('div');
      header.className = 'bag-card__header';

      const toggleBtn = document.createElement('button');
      toggleBtn.type = 'button';
      toggleBtn.className = 'bag-card__toggle';
      toggleBtn.setAttribute('aria-expanded', String(isOpen));

      const kindPill = document.createElement('span');
      kindPill.className = ('entry-kind-pill ' + (entry.kind === 'loose' ? 'entry-kind-pill--loose' : '')).trim();
      kindPill.textContent = entry.kind === 'bag' ? 'Sacco' : 'Sfuso';

      const title = document.createElement('span');
      title.className = 'bag-card__title tnum';
      title.textContent = formatEntrySummary(entry, idx);

      const chev = document.createElement('span');
      chev.className = 'bag-card__chevron';
      chev.innerHTML = SVG_CHEVRON;

      toggleBtn.append(kindPill, title, chev);
      toggleBtn.addEventListener('click', () => {
        soundFx.playTick();
        state.activeEntryId = isOpen ? null : entry.id;
        renderEntriesList();
      });

      header.append(toggleBtn);

      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'icon-btn icon-btn--subtle bag-card__remove';
      delBtn.setAttribute('aria-label', 'Elimina ' + (entry.kind === 'bag' ? 'Sacco' : 'Sfuso') + ' ' + idx);
      delBtn.textContent = '×';
      delBtn.addEventListener('click', () => {
        soundFx.playError();
        state.cleanupEntries = state.cleanupEntries.filter((x) => x.id !== entry.id);
        if (state.activeEntryId === entry.id) {
          state.activeEntryId = state.cleanupEntries[0]?.id ?? null;
        }
        syncExifBadge();
        syncCleanupHazardsBanner();
        renderEntriesList();
        updateLiveImpactPreview();
      });
      header.append(delBtn);

      card.append(header);
      if (isOpen) {
        card.append(entry.kind === 'bag' ? buildBagEntryBody(entry) : buildLooseEntryBody(entry));
      }
      return card;
    })
  );
}

/* ==========================================================================
   Info Popover ("i") on Impact Cards
   ========================================================================== */

const IMPACT_INFO_CONTENT = {
  hero: {
    title: 'I tre numeri principali',
    paragraphs: [
      'Riassume tutto ciò che hai rimosso nel periodo scelto in alto (Oggi, Settimana, Mese, Anno o Sempre).',
      '<strong>Rimossi</strong> indica peso e pezzi tolti fisicamente dall’ambiente; <strong>Acqua</strong> misura l’acqua grigia protetta da mozziconi (50 L/pz) e plastica (850 L/kg); <strong>CO₂e</strong> mostra le emissioni evitate avviando a riciclo plastica, alluminio, altro metallo e vetro (nessun malus sull’indifferenziato e nessuna sottrazione del costo IA).'
    ]
  },
  footprint: {
    title: 'La mia impronta',
    paragraphs: [
      'È la tua area privata, mai visibile agli altri utenti. Rispondendo a poche domande in 1 minuto stimi la tua impronta annuale di CO₂e (inclusi +1.800 kg medi per beni, servizi e infrastrutture) e l’indice convenzionale di impronta idrica grigia.',
      'Le due tracce sono indipendenti: in alto il <strong>ramo vivo</strong> misura la <strong>CO₂e evitata</strong> e sotto il <strong>fiume</strong> misura l’<strong>acqua grigia protetta</strong> rispetto al livello scelto nelle Impostazioni (Easy, Medium, Hard o Hardcore). Tocca il ramo o il fiume per animarli.'
    ]
  },
  equiv: {
    title: 'Equivalenze grafiche',
    paragraphs: [
      'Traduce i tuoi numeri in paragoni concreti per capire subito l’ordine di grandezza.',
      '<strong>Bottiglie PET</strong> converte i soli kg di plastica raccolti in bottiglie da ~20 g; <strong>Acqua protetta</strong> esprime il volume equivalente in docce (~50 L) o vasche (~150 L); <strong>Distanza in auto</strong> traduce la CO₂e evitata in km (0,17 kg CO₂e/km) lungo un viaggio progressivo da Milano.'
    ]
  },
  'ai-balance': {
    title: 'Impronta chiamate IA',
    paragraphs: [
      'Stima orientativa prudenziale tarata su analisi con foto: circa <strong>1,5 Wh</strong> di energia, <strong>0,75 g CO₂e</strong> (confronto auto: ≈ 4,4 m percorsi a 0,17 kg CO₂e/km) e <strong>4,5 mL</strong> di acqua di raffreddamento/processo per singola chiamata.',
      'Questo riquadro è puramente informativo: il costo IA non viene mai sottratto dai tuoi totali né dalle barre di avanzamento, e l’acqua di raffreddamento è distinta dall’acqua grigia protetta.'
    ]
  },
  'community-goals': {
    title: 'Obiettivi della Community',
    paragraphs: [
      'Mostra l’avanzamento collettivo di tutta la Community sulle stesse due tracce indipendenti della tua impronta: in alto il <strong>ramo vivo</strong> per la <strong>CO₂e evitata</strong> e sotto il <strong>fiume</strong> per l’<strong>acqua grigia protetta</strong>. Toccali per animarli.',
      'L’obiettivo somma il tuo traguardo personale in modalità <strong>Medium</strong> più una quota fissa di riferimento per ogni altro membro registrato (100 kg CO₂e e 30.000 L acqua grigia per partecipante).'
    ]
  },
  'community-members': {
    title: 'Partecipanti',
    paragraphs: [
      'Classifica ordinata per peso raccolto nel periodo selezionato: mostra il podio dei primi 3 (espandibile fino ai primi 5) e, se sei fuori dalla lista visibile, mostra sempre la tua posizione reale in fondo.',
      'Per tutelare la privacy di tutti, nelle raccolte Community compare solo il <strong>Comune</strong> e mai la via esatta, mentre l’impronta annuale di ciascuno resta privata.'
    ]
  }
};

function openInfoPopover(key) {
  const item = IMPACT_INFO_CONTENT[key];
  if (!item || !els.infoPopoverDialog) return;
  els.infoPopoverTitle.textContent = item.title;
  els.infoPopoverBody.innerHTML = item.paragraphs.map((p) => `<p>${p}</p>`).join('');
  if (!els.infoPopoverDialog.open) {
    els.infoPopoverDialog.showModal();
  }
  syncScrollLock();
}

function closeInfoPopover() {
  if (els.infoPopoverDialog?.open) {
    els.infoPopoverDialog.close();
  }
  syncScrollLock();
}

/* ==========================================================================
   Centralized Scroll Lock (body.modal-open / body.tour-active — no touch hijack)
   ========================================================================== */

let tourProgrammaticScrolling = false;

function syncScrollLock() {
  const tourVisible = Boolean(
    state.tourActive && els.tourOverlay && !els.tourOverlay.hidden
  );
  const hasVisibleModal = [...document.querySelectorAll('dialog[open]')].some((d) => {
    if (d.classList.contains('modal--tour-preview')) return false;
    return true;
  });

  const lockModal = hasVisibleModal && !tourVisible;
  const lockTour = tourVisible && !tourProgrammaticScrolling;

  document.body.classList.toggle('modal-open', lockModal);
  document.body.classList.toggle('tour-active', lockTour);

  if (!lockModal && !lockTour) {
    document.documentElement.classList.remove('is-scroll-locked', 'modal-open', 'tour-active');
    document.body.classList.remove('is-scroll-locked', 'modal-open', 'tour-active');
    document.documentElement.style.overflow = '';
    document.documentElement.style.touchAction = '';
    document.body.style.overflow = '';
    document.body.style.touchAction = '';
  }

  syncNavHintBubbles();
}

function initScrollLockGuard() {
  const obs = new MutationObserver(() => syncScrollLock());
  obs.observe(document.body, { subtree: true, attributes: true, attributeFilter: ['open'] });
  document.querySelectorAll('dialog').forEach((dlg) => {
    dlg.addEventListener('close', syncScrollLock);
    dlg.addEventListener('cancel', () => window.setTimeout(syncScrollLock, 0));
  });
  syncScrollLock();
}

/* ==========================================================================
   Shared Credit on Resolved Reports ([SEG:id|DA:reporter] inside Note)
   ========================================================================== */

const REPORT_LINK_RE = /\[SEG:([^|\]]+)(?:\|DA:([^\]]+))?\]/i;

function parseCleanupReportLink(cleanup) {
  const note = String(cleanup?.note || '');
  const m = note.match(REPORT_LINK_RE);
  if (!m) return null;
  const id = (m[1] || '').trim();
  let reporter = (m[2] || '').trim();
  if (!reporter && id) {
    const rep = state.reports.find((r) => String(r.id) === id);
    if (rep?.nome) reporter = rep.nome.trim();
  }
  return id ? { id, reporter } : null;
}

function stripReportLinkTag(note) {
  return String(note || '').replace(/\s*\[SEG:[^\]]+\]\s*/gi, ' ').trim();
}

function isCleanupOwnedByMe(cleanup, meLower) {
  return Boolean(meLower) && String(cleanup?.nome || '').trim().toLowerCase() === meLower;
}

function isCleanupSharedCreditForMe(cleanup, meLower) {
  if (!meLower || isCleanupOwnedByMe(cleanup, meLower)) return false;
  const link = parseCleanupReportLink(cleanup);
  if (!link || !link.reporter) return false;
  return link.reporter.trim().toLowerCase() === meLower;
}

/* ==========================================================================
   Interactive Spotlight Guided Tour (13-step live preview + dual highlight)
   ========================================================================== */

const TOUR_STEPS = [
  // SEZIONE A — Barra in basso (panoramica)
  {
    page: 'Navigazione',
    view: 'new',
    selector: '#nav-btn-impact',
    fixed: true,
    title: 'Impatto',
    body: 'Qui controlli i tuoi risultati, la tua impronta annuale e il totale della Community.'
  },
  {
    page: 'Navigazione',
    view: 'new',
    selector: '#nav-btn-new',
    fixed: true,
    round: true,
    title: 'Tasto +',
    body: 'È il punto di partenza ogni volta che esci: da qui registri una raccolta o segnali un punto sporco.'
  },
  {
    page: 'Navigazione',
    view: 'new',
    selector: '#nav-btn-map',
    fixed: true,
    title: 'Mappa',
    body: 'Apre la mappa a schermo intero con tutte le raccolte fatte e i punti ancora da pulire.'
  },

  // SEZIONE B — Nuova Raccolta e Segnalazioni (tab "+")
  {
    page: 'Raccolta',
    view: 'new',
    entryMode: 'cleanup',
    selector: '#entries-add-bar',
    navHighlight: '#nav-btn-new',
    title: 'Aggiungi sacchi e sfusi',
    body: 'La lista parte vuota. Premi "+ Sacco" per i sacchi chiusi o "+ Sfuso" per i rifiuti sciolti: puoi combinarli nella stessa uscita.'
  },
  {
    page: 'Raccolta',
    view: 'new',
    entryMode: 'cleanup',
    demoLooseEntry: true,
    selector: '.bag-card--open .bag-card__body',
    maxHeight: 270,
    navHighlight: '#nav-btn-new',
    title: 'Analisi IA o inserimento manuale',
    body: 'Dentro ogni scheda puoi caricare o scattare una foto per farla analizzare dall’IA, oppure inserire i dati manualmente.'
  },
  {
    page: 'Raccolta',
    view: 'new',
    entryMode: 'cleanup',
    selector: '#cleanup-summary-card',
    navHighlight: '#nav-btn-new',
    title: 'Posizione e riepilogo',
    body: 'Imposta il luogo con GPS o mappa, controlla il riepilogo (sacchi e oggetti sfusi) e premi Salva.'
  },
  {
    page: 'Raccolta',
    view: 'new',
    entryMode: 'cleanup',
    selector: '#nav-btn-new',
    fixed: true,
    round: true,
    title: 'Aggiunta rapida al volo',
    body: 'Quando sei su Nuova Raccolta il tasto + si trasforma nel fulmine "Rapida": toccalo per aprire l’Aggiunta rapida, tocca più volte un rifiuto (mozziconi, bottiglia PET, lattina alluminio, cartaccia, ecc.) per contarli, premi × per azzerare una singola voce e tocca Salva.'
  },
  {
    page: 'Segnalazione',
    view: 'new',
    entryMode: 'report',
    selector: '#entry-mode-toggle',
    navHighlight: '#nav-btn-new',
    title: 'Segnala un punto sporco',
    body: 'Se trovi rifiuti che non puoi togliere subito, segnalali qui: l’avviso compare sulla mappa per gli altri volontari e, quando qualcuno li raccoglie, i risultati vanno a entrambi.'
  },

  // SEZIONE C — Mappa (tab Mappa)
  {
    page: 'Mappa',
    view: 'map',
    selector: '#map-floating-filters',
    fixed: true,
    navHighlight: '#nav-btn-map',
    title: 'Filtri e Tutti | Io',
    body: 'Usa i pulsanti in alto per mostrare o nascondere raccolte e segnalazioni. Con "Tutti | Io" passi da tutta la Community ai soli tuoi punti.'
  },
  {
    page: 'Mappa',
    view: 'map',
    selector: '#unified-map',
    fixed: true,
    spotlightMode: 'map-pin',
    navHighlight: '#nav-btn-map',
    title: 'Apri i pin',
    body: 'Tocca un pin per leggere i dettagli: puoi segnare come risolta una segnalazione aperta oppure premere Elimina su quelle create da te.'
  },

  // SEZIONE D — Impatto e Impronta (tab Impatto)
  {
    page: 'Impatto',
    view: 'impact',
    scope: 'me',
    selector: '#impact-scope-toggle',
    navHighlight: '#nav-btn-impact',
    title: 'Io o Community',
    body: 'Passa in un tocco dai tuoi risultati personali a quelli della Community, con le stesse barre animate su ramo CO₂e e fiume acqua grigia.'
  },
  {
    page: 'Impatto',
    view: 'impact',
    scope: 'me',
    demoYearPicker: true,
    selector: '#impact-period-controls',
    navHighlight: '#nav-btn-impact',
    title: 'Filtri periodo e cronologia',
    body: () => {
      const yr = getCurrentCalendarYear();
      return `Filtra i dati tra Oggi, Settimana, Mese, Anno o Sempre. Selezionando Anno compare il selettore < ${yr} > per consultare i risultati e le pulizie degli anni precedenti.`;
    }
  },
  {
    page: 'Impatto',
    view: 'impact',
    scope: 'me',
    selector: '#personal-footprint-card',
    fullCard: true,
    navHighlight: '#nav-btn-impact',
    title: 'La tua impronta: Ramo e Fiume',
    body: () => {
      const hasProfile = Boolean(state.footprintProfile?.profilo);
      const btnLabel = hasProfile ? 'Aggiorna impronta' : 'Calcola la mia impronta';
      return `Qui segui due obiettivi indipendenti, presenti anche in Community: il ramo vivo in alto per la CO₂e evitata e il fiume sotto per l’acqua grigia protetta. Toccali per animarli (impulso di linfa e mozzicone verso il cestino) e premi "${btnLabel}" quando vuoi aggiornare il tuo profilo.`;
    }
  },
  {
    page: 'Impatto',
    view: 'impact',
    scope: 'me',
    selector: '#footprint-info-btn',
    round: true,
    navHighlight: '#nav-btn-impact',
    title: 'Tasti info (i)',
    body: 'Su ogni scheda trovi questa "i": toccala quando vuoi una spiegazione veloce di cosa rappresenta quel numero.'
  },

  // SEZIONE E — Impostazioni (apre davvero la modale Impostazioni)
  {
    page: 'Impostazioni',
    view: 'impact',
    scope: 'me',
    openAccountPreview: true,
    selector: '#account-difficulty-section',
    fixed: true,
    navHighlight: '#btn-account-settings',
    title: 'Sfida e Impostazioni',
    body: 'Da qui scegli la tua sfida e il tuo animale (Axolotl, Vaquita, Ibis eremita o Pangolino), cambi Tema (Scuro / Chiaro), gestisci suoni, GPS e il tuo account (compreso Logout ed eliminazione). Dal tasto "?" in alto riapri questa guida quando vuoi.'
  }
];

let tourTimers = [];

function clearTourTimers() {
  for (const id of tourTimers) window.clearTimeout(id);
  tourTimers = [];
}

function ensureTourDemoEntry() {
  if (state.tourDemoBackup) return;
  state.tourDemoBackup = {
    entries: state.cleanupEntries.slice(),
    activeEntryId: state.activeEntryId
  };
  const demoEntry = createEmptyLooseEntry();
  state.cleanupEntries = [demoEntry];
  state.activeEntryId = demoEntry.id;
  renderEntriesList();
  updateLiveImpactPreview();
}

function restoreTourDemoEntry() {
  if (!state.tourDemoBackup) return;
  state.cleanupEntries = state.tourDemoBackup.entries;
  state.activeEntryId = state.tourDemoBackup.activeEntryId;
  state.tourDemoBackup = null;
  renderEntriesList();
  updateLiveImpactPreview();
}

function ensureTourDemoYearPicker() {
  if (!state.tourYearBackup) {
    state.tourYearBackup = {
      filter: state.impactTimeFilter,
      year: state.impactSelectedYear
    };
  }
  state.impactTimeFilter = 'year';
  state.impactSelectedYear = getCurrentCalendarYear();
  renderImpactView();
}

function restoreTourDemoYearPicker() {
  if (!state.tourYearBackup) return;
  state.impactTimeFilter = state.tourYearBackup.filter;
  state.impactSelectedYear = state.tourYearBackup.year;
  state.tourYearBackup = null;
  if (state.activeView === 'impact') {
    renderImpactView();
  }
}

function openTourAccountPreview() {
  if (!els.accountDialog || !state.auth) return;
  els.accountUsername.value = state.auth.nome;
  els.accountCurrentPinDisplay.value = state.auth.password;
  els.accountCurrentPinDisplay.type = 'password';
  els.changePinFeedback.hidden = true;
  if (els.toggleUiSounds) {
    els.toggleUiSounds.setAttribute('aria-checked', String(state.uiSoundsEnabled));
  }
  syncThemeUI();
  syncDifficultyUI();
  if (els.accountDialog.open) {
    els.accountDialog.close();
  }
  els.accountDialog.classList.add('modal--tour-preview');
  els.accountDialog.show();
  els.accountDialog.scrollTop = 0;
  state.tourPreviewedAccount = true;
}

function closeTourAccountPreview() {
  if (!state.tourPreviewedAccount) return;
  state.tourPreviewedAccount = false;
  if (els.accountDialog) {
    els.accountDialog.classList.remove('modal--tour-preview');
    if (els.accountDialog.open) {
      els.accountDialog.close();
    }
  }
}

function positionTourNavSpotlight(step) {
  if (!els.tourNavSpotlight) return;
  if (!step?.navHighlight) {
    els.tourNavSpotlight.hidden = true;
    return;
  }
  const navEl = document.querySelector(step.navHighlight);
  if (!navEl) {
    els.tourNavSpotlight.hidden = true;
    return;
  }
  const r = navEl.getBoundingClientRect();
  if (r.width === 0 || r.height === 0) {
    els.tourNavSpotlight.hidden = true;
    return;
  }
  const isPillNav = step.navHighlight === '#nav-btn-new' || step.navHighlight === '#btn-account-settings';
  const pad = isPillNav ? 5 : 4;
  els.tourNavSpotlight.hidden = false;
  els.tourNavSpotlight.style.top = `${Math.round(r.top - pad)}px`;
  els.tourNavSpotlight.style.left = `${Math.round(r.left - pad)}px`;
  els.tourNavSpotlight.style.width = `${Math.round(r.width + pad * 2)}px`;
  els.tourNavSpotlight.style.height = `${Math.round(r.height + pad * 2)}px`;
  els.tourNavSpotlight.style.borderRadius = isPillNav ? '999px' : '14px';
}

function positionTourSpotlight(step) {
  if (!state.tourActive || !step) return;
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  let top;
  let left;
  let width;
  let height;
  let radius = step.round ? '28px' : '16px';

  if (step.spotlightMode === 'map-pin') {
    // Cerca un pin reale visibile dentro la mappa; altrimenti evidenzia l'area centrale
    const pins = [...document.querySelectorAll('#unified-map .cleanup-pin')];
    const visiblePin = pins.find((el) => {
      const r = el.getBoundingClientRect();
      return r.width > 0 && r.top >= 118 && r.bottom <= vh - 120 && r.left >= 24 && r.right <= vw - 24;
    });
    if (visiblePin) {
      const r = visiblePin.getBoundingClientRect();
      const size = 60;
      width = size;
      height = size;
      left = Math.max(8, Math.min(vw - size - 8, r.left + r.width / 2 - size / 2));
      top = Math.max(110, Math.min(vh - size - 96, r.top + r.height / 2 - size / 2));
      radius = '999px';
    } else {
      const safeTop = 136;
      width = Math.min(240, vw - 72);
      height = Math.min(180, Math.max(140, vh * 0.22));
      left = (vw - width) / 2;
      top = safeTop;
      radius = '22px';
    }
  } else {
    const target = document.querySelector(step.selector);
    if (!target) return;
    const rect = target.getBoundingClientRect();
    const pad = step.round ? 8 : 6;
    const padBottom = step.fullCard ? 10 : pad;
    top = step.fixed ? Math.max(6, rect.top - pad) : Math.max(60, rect.top - pad);
    left = Math.max(6, rect.left - pad);
    width = Math.min(vw - 12, rect.width + pad * 2);
    const maxSpotH = step.maxHeight
      ? step.maxHeight
      : step.fullCard
        ? Math.min(vh - 150, rect.height + pad + padBottom)
        : (step.fixed ? vh - 20 : Math.min(vh - 280, 380));
    height = Math.min(maxSpotH, rect.height + pad + padBottom);
    if (!step.fixed && !step.fullCard && top + height > vh - 78) {
      top = Math.max(62, vh - 78 - height);
    }
  }

  els.tourSpotlight.style.top = Math.round(top) + 'px';
  els.tourSpotlight.style.left = Math.round(left) + 'px';
  els.tourSpotlight.style.width = Math.round(width) + 'px';
  els.tourSpotlight.style.height = Math.round(height) + 'px';
  els.tourSpotlight.style.borderRadius = radius;

  positionTourNavSpotlight(step);

  const tipRect = els.tourTooltip.getBoundingClientRect();
  const tipH = tipRect.height || 168;
  const tipW = tipRect.width || Math.min(340, vw - 24);
  const gap = 12;
  const isBottomNav = step.selector.startsWith('#nav-btn-');
  const isMapFilters = step.selector === '#map-floating-filters';
  const bottomLimit = isBottomNav ? top - gap : vh - 86;
  const topLimit = 62;

  let tipTop;
  if (isBottomNav) {
    tipTop = Math.max(16, top - tipH - gap);
  } else if (isMapFilters) {
    tipTop = Math.min(vh - tipH - 92, top + height + gap);
  } else {
    const spaceBelow = bottomLimit - (top + height);
    const spaceAbove = top - topLimit;
    if (spaceBelow >= tipH + gap) {
      tipTop = top + height + gap;
    } else if (spaceAbove >= tipH + gap) {
      tipTop = top - tipH - gap;
    } else if (spaceBelow >= spaceAbove) {
      tipTop = Math.min(vh - tipH - 86, top + height + gap);
    } else {
      tipTop = Math.max(62, top - tipH - gap);
    }
  }

  const tipLeft = Math.max(12, Math.min(vw - tipW - 12, left + width / 2 - tipW / 2));
  els.tourTooltip.style.top = Math.round(tipTop) + 'px';
  els.tourTooltip.style.left = Math.round(tipLeft) + 'px';
}

function handleTourResize() {
  if (!state.tourActive) return;
  positionTourSpotlight(TOUR_STEPS[state.tourIndex]);
}

function goToTourStep(index) {
  const clamped = Math.max(0, Math.min(TOUR_STEPS.length - 1, index));
  state.tourIndex = clamped;
  const step = TOUR_STEPS[clamped];

  // Ripulisci stato temporaneo dai passi precedenti
  if (!step.demoLooseEntry) {
    restoreTourDemoEntry();
  }
  if (!step.demoYearPicker) {
    restoreTourDemoYearPicker();
  }
  if (!step.openAccountPreview) {
    closeTourAccountPreview();
  }

  if (step.view === 'impact' && step.scope) {
    state.impactScope = step.scope;
  }
  if (step.view === 'new') {
    setNewEntryMode(step.entryMode || 'cleanup');
  }
  const viewChanged = state.activeView !== step.view;
  switchView(step.view, false);

  if (step.demoLooseEntry) {
    ensureTourDemoEntry();
  }
  if (step.demoYearPicker) {
    ensureTourDemoYearPicker();
  }
  if (step.openAccountPreview) {
    openTourAccountPreview();
  }

  const bodyText = typeof step.body === 'function' ? step.body() : step.body;
  els.tourStepCounter.textContent = step.page + ' · ' + (clamped + 1) + '/' + TOUR_STEPS.length;
  els.tourTitle.textContent = step.title;
  els.tourBody.textContent = bodyText;
  els.btnTourPrev.hidden = clamped === 0;
  els.btnTourNext.textContent = clamped === TOUR_STEPS.length - 1 ? 'Fine' : 'Avanti';

  const revealIfReady = () => {
    if (!state.tourActive) return;
    positionTourSpotlight(step);
    window.requestAnimationFrame(() => {
      if (!state.tourActive) return;
      positionTourSpotlight(step);
      els.tourSpotlight.classList.add('is-ready');
      els.tourTooltip.classList.add('is-ready');
    });
  };

  clearTourTimers();
  tourProgrammaticScrolling = true;
  syncScrollLock();

  if (viewChanged && step.view !== 'map') {
    window.scrollTo({ top: 0, behavior: 'instant' });
  }

  // Per il passo 1 (o passi fissi), posiziona subito dentro requestAnimationFrame senza flash
  if (step.fixed) {
    window.requestAnimationFrame(() => {
      revealIfReady();
      tourTimers.push(window.setTimeout(() => {
        tourProgrammaticScrolling = false;
        syncScrollLock();
        positionTourSpotlight(step);
      }, 220));
    });
    return;
  }

  tourTimers.push(window.setTimeout(() => {
    if (!state.tourActive) return;
    const target = document.querySelector(step.selector);
    if (target) {
      target.scrollIntoView({ behavior: 'smooth', block: step.demoLooseEntry || step.fullCard ? 'start' : 'center' });
    }
    revealIfReady();
    tourTimers.push(window.setTimeout(() => positionTourSpotlight(step), 260));
    tourTimers.push(window.setTimeout(() => {
      tourProgrammaticScrolling = false;
      syncScrollLock();
      positionTourSpotlight(step);
    }, 520));
  }, 60));
}

function openTourIntro() {
  if (!state.auth || state.tourActive || !els.tourIntroDialog) return;
  if (!els.tourIntroDialog.open) {
    els.tourIntroDialog.showModal();
  }
  syncScrollLock();
}

function closeTourIntro() {
  if (els.tourIntroDialog?.open) {
    els.tourIntroDialog.close();
  }
  syncScrollLock();
}

function startGuidedTour() {
  if (!state.auth || state.tourActive) return;
  state.tourActive = true;
  els.tourSpotlight.classList.remove('is-ready');
  els.tourTooltip.classList.remove('is-ready');
  els.tourOverlay.hidden = false;
  syncScrollLock();
  window.addEventListener('resize', handleTourResize);
  window.addEventListener('scroll', handleTourResize, { passive: true });
  goToTourStep(0);
}

function stopGuidedTour() {
  if (!state.tourActive) return;
  state.tourActive = false;
  tourProgrammaticScrolling = false;
  clearTourTimers();
  restoreTourDemoEntry();
  restoreTourDemoYearPicker();
  closeTourAccountPreview();
  window.removeEventListener('resize', handleTourResize);
  window.removeEventListener('scroll', handleTourResize);
  if (els.tourOverlay) els.tourOverlay.hidden = true;
  if (els.tourNavSpotlight) els.tourNavSpotlight.hidden = true;
  if (els.tourSpotlight) {
    els.tourSpotlight.classList.remove('is-ready');
    els.tourSpotlight.style.top = '';
    els.tourSpotlight.style.left = '';
    els.tourSpotlight.style.width = '';
    els.tourSpotlight.style.height = '';
    els.tourSpotlight.style.borderRadius = '';
  }
  if (els.tourTooltip) {
    els.tourTooltip.classList.remove('is-ready');
    els.tourTooltip.style.top = '';
    els.tourTooltip.style.left = '';
  }
  syncScrollLock();
}

function renderAiInfoPanel({
  aiCalls,
  waterEl,
  aiLabelEl,
  aiCostEl,
  carEl,
  badgeEl = null
}) {
  const ai = calculateAiFootprint(aiCalls);
  const calls = ai.aiCalls;
  const callWord = calls === 1 ? 'chiamata' : 'chiamate';

  if (badgeEl) {
    badgeEl.textContent = `${formatInt(calls)} ${callWord}`;
  }

  const whStr = new Intl.NumberFormat('it-IT', { minimumFractionDigits: 0, maximumFractionDigits: 1 }).format(ai.energyWh);
  const metersStr = new Intl.NumberFormat('it-IT', { minimumFractionDigits: 0, maximumFractionDigits: ai.carMeters < 10 ? 1 : 0 }).format(ai.carMeters);

  if (aiLabelEl) {
    aiLabelEl.textContent = badgeEl
      ? 'Energia & CO₂e'
      : `Energia & CO₂e (${formatInt(calls)} ${callWord})`;
  }
  if (aiCostEl) {
    aiCostEl.textContent = calls === 0
      ? '0 Wh · 0 g CO₂e'
      : `${whStr} Wh · ${formatCo2Grams(ai.co2Grams)}`;
  }
  if (waterEl) {
    waterEl.textContent = calls === 0 ? '0 mL' : formatWaterMl(ai.waterMl);
  }
  if (carEl) {
    carEl.textContent = calls === 0
      ? '0 g CO₂e ≈ 0 m in auto'
      : `${formatCo2Grams(ai.co2Grams)} ≈ ${metersStr} m in auto`;
  }
}

function updateLiveImpactPreview() {
  const vals = readFormMaterials();
  const totalAiCalls = getTotalCleanupAiCalls();
  const impact = calculateImpact(vals);
  const eq = calculateEquivalences({
    kgPlastica: impact.kgByCategory.plastica,
    co2Kg: impact.co2_kg,
    waterLiters: impact.acqua_litri
  });

  const bagCount = state.cleanupEntries.filter((e) => e.kind === 'bag').length;
  const looseEntries = state.cleanupEntries.filter((e) => e.kind === 'loose');
  const looseObjectsCount = looseEntries.reduce((sum, e) => sum + getEntryTotalPieces(e), 0);
  const hasBags = bagCount > 0;
  const hasLoose = looseEntries.length > 0;
  const modeLabel = !hasBags && !hasLoose ? 'Vuota' : hasBags && hasLoose ? 'Mista' : hasBags ? 'Sacchi' : 'Sfusi';

  els.totalPiecesBadge.textContent = `${formatInt(impact.totalPieces)} ${impact.totalPieces === 1 ? 'pezzo' : 'pezzi'}`;
  els.summaryTotalWeight.textContent = formatKg(vals.peso_kg);
  els.summaryModeLabel.textContent = modeLabel;
  if (els.summaryBreakdownLine) {
    const bagTxt = `${formatInt(bagCount)} ${bagCount === 1 ? 'sacco' : 'sacchi'}`;
    const looseTxt = `${formatInt(looseObjectsCount)} ${looseObjectsCount === 1 ? 'oggetto sfuso' : 'oggetti sfusi'}`;
    els.summaryBreakdownLine.textContent = `${bagTxt} · ${looseTxt}`;
  }

  const chipParts = MATERIAL_FIELDS
    .filter((f) => vals[f.key] > 0 || (vals.kgByCategory[f.key] || 0) > 0)
    .map((f) => {
      const sp = document.createElement('span');
      sp.className = 'mini-chip tnum';
      const pz = vals[f.key] || 0;
      const kg = vals.kgByCategory[f.key] || 0;
      sp.textContent = pz > 0 ? `${f.label} ${formatInt(pz)}` : `${f.label} ${formatKg(kg)}`;
      return sp;
    });
  els.summaryMaterialsChips.replaceChildren(...chipParts);
  els.summaryMaterialsChips.hidden = chipParts.length === 0;

  if (els.previewCo2Label) {
    els.previewCo2Label.textContent = 'CO₂e evitata';
  }
  els.previewCo2.textContent = formatCo2Delta(impact.co2_kg);
  els.previewCo2.classList.remove('is-negative');
  els.previewCo2Eq.textContent = `≈ ${formatInt(eq.carKmAvoided)} km auto evitati`;
  els.previewWater.textContent = `~${formatLiters(impact.acqua_litri)}`;
  const previewWaterWord = eq.waterUnitCount === 1 ? eq.waterUnitSingular : eq.waterUnitLabel;
  els.previewWaterEq.textContent = `≈ ${formatInt(eq.waterUnitCount)} ${previewWaterWord} (vol. eq.)`;

  // Totali sempre visibili sotto la lista accordion mista (sacchi + sfusi)
  els.entriesLiveWeight.textContent = formatKg(vals.peso_kg);
  els.entriesLivePieces.textContent = `${formatInt(impact.totalPieces)} pz`;
  els.entriesLiveImpact.textContent = `${formatCo2Delta(impact.co2_kg)} · ~${formatLiters(impact.acqua_litri)}`;
  els.entriesLiveAi.textContent = `${formatInt(totalAiCalls)} IA`;

  renderAiInfoPanel({
    aiCalls: totalAiCalls,
    waterEl: els.previewBalAvoided,
    aiLabelEl: els.previewBalAiLabel,
    aiCostEl: els.previewBalAiCost,
    carEl: els.previewBalNet
  });
}

function resetCleanupForm() {
  els.cleanupForm.reset();
  state.cleanupEntries = [];
  state.activeEntryId = null;
  state.hasExifDateApplied = false;
  state.editingCleanupId = null;
  state.editingBaseAiCalls = 0;
  state.linkedReport = null;
  state.location = { lat: null, lng: null, source: null };
  els.exifBadge.hidden = true;
  els.entriesAiFeedback.hidden = true;
  renderHazardBanner(els.cleanupHazardBanner, els.cleanupHazardList, []);
  cleanupPlaceAutocomplete?.cancelPending();
  updateLocationUI();
  els.gpsDeniedBox.hidden = true;
  els.editCleanupBanner.hidden = true;
  els.btnSaveCleanup.innerHTML = '<span>Salva Raccolta</span>';
  els.fieldLuogo.value = '';
  els.fieldNote.value = '';
  els.fieldDatetime.value = toDatetimeLocalValue(new Date());
  els.saveErrorBox.hidden = true;
  if (state.newEntryMode === 'cleanup') {
    els.headingNew.textContent = 'Nuova Raccolta';
    els.headingNewSubtitle.textContent = 'Combina sacchi e rifiuti sfusi.';
  }
  renderEntriesList();
  updateLiveImpactPreview();
}

function startEditCleanup(cleanup) {
  if (!cleanup || !cleanup.id) return;
  resetCleanupForm();
  state.editingCleanupId = cleanup.id;
  state.editingBaseAiCalls = Number(cleanup.aiCalls) || 0;
  state.linkedReport = parseCleanupReportLink(cleanup);
  setNewEntryMode('cleanup');

  const editedEntry = createEmptyLooseEntry({
    peso: formatWeightForInput(cleanup.peso_kg),
    plastica: cleanup.plastica || 0,
    alluminio: cleanup.alluminio || 0,
    altro_metallo: cleanup.altro_metallo || 0,
    vetro: cleanup.vetro || 0,
    mozziconi: cleanup.mozziconi || 0,
    indifferenziato: cleanup.indifferenziato || 0,
    kgByCategory: cleanup.kgByCategory
  });
  state.cleanupEntries = [editedEntry];
  state.activeEntryId = editedEntry.id;

  els.editCleanupBannerText.textContent = `${cleanup.luogo} · ${formatDateTime(cleanup.timestamp)}`;
  els.editCleanupBanner.hidden = false;
  els.headingNew.textContent = 'Modifica Raccolta';
  els.headingNewSubtitle.textContent = 'Aggiorna i campi o aggiungi voci.';
  els.btnSaveCleanup.innerHTML = '<span>Salva modifiche</span>';

  els.fieldLuogo.value = cleanup.luogo || '';
  if (cleanup.lat !== null && cleanup.lng !== null) {
    state.location = { lat: cleanup.lat, lng: cleanup.lng, source: 'manual' };
  } else {
    state.location = { lat: null, lng: null, source: null };
  }
  updateLocationUI();

  els.fieldDatetime.value = toDatetimeLocalValue(cleanup.timestamp || new Date());
  els.fieldNote.value = stripReportLinkTag(cleanup.note || '');

  renderEntriesList();
  updateLiveImpactPreview();
  switchView('new', true);
  showToast('Raccolta caricata in modalità modifica.', 'info');
}

function cancelEditCleanup() {
  resetCleanupForm();
  showToast('Modifica annullata.', 'info');
}

function openDeleteReportDialog(report) {
  if (!report || !report.id || !els.deleteReportDialog) return;
  const meKey = (state.auth?.nome || '').trim().toLowerCase();
  if (!meKey || String(report.nome || '').trim().toLowerCase() !== meKey) return;

  state.pendingDeleteReportId = report.id;
  if (els.deleteReportSummary) {
    els.deleteReportSummary.textContent =
      `Eliminare la segnalazione a "${report.luogo}" (${formatDateTime(report.timestamp)})? Verrà rimossa dalla mappa per tutti. L'azione non può essere annullata.`;
  }
  if (els.deleteReportError) {
    els.deleteReportError.textContent = '';
    els.deleteReportError.hidden = true;
  }
  if (els.btnCancelDeleteReport) els.btnCancelDeleteReport.disabled = false;
  els.deleteReportDialog.showModal();
  syncScrollLock();
}

function closeDeleteReportDialog() {
  state.pendingDeleteReportId = null;
  if (els.deleteReportDialog?.open) {
    els.deleteReportDialog.close();
  }
  syncScrollLock();
}

async function confirmDeleteReport() {
  const targetId = state.pendingDeleteReportId;
  if (!targetId || !state.auth) return;

  const idleHtml = 'Elimina';
  setButtonLoading(els.btnConfirmDeleteReport, true, 'Elimino...', idleHtml);
  if (els.btnCancelDeleteReport) els.btnCancelDeleteReport.disabled = true;
  if (els.deleteReportError) els.deleteReportError.hidden = true;

  try {
    await deleteReport({
      nome: state.auth.nome,
      password: state.auth.password,
      id: targetId
    });

    state.reports = state.reports.filter((r) => String(r.id) !== String(targetId));
    saveCachedReports(state.reports);
    updateOpenReportsBadge();

    if (state.mapSelectedItem?.kind === 'report' && String(state.mapSelectedItem.id) === String(targetId)) {
      hideMapDetail(els.mapBottomSheet);
    }

    closeDeleteReportDialog();
    renderImpactView();
    if (unifiedMapState.map || state.activeView === 'map') {
      renderUnifiedMap({ fitBounds: false });
    }
    showToast('Segnalazione eliminata.', 'success');
  } catch (err) {
    if (els.deleteReportError) {
      els.deleteReportError.textContent =
        err?.message || 'Errore di rete: impossibile eliminare la segnalazione. Riprova tra poco.';
      els.deleteReportError.hidden = false;
    }
    showToast(err?.message || 'Impossibile eliminare la segnalazione.', 'error');
  } finally {
    setButtonLoading(els.btnConfirmDeleteReport, false, '', idleHtml);
    if (els.btnCancelDeleteReport) els.btnCancelDeleteReport.disabled = false;
  }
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
      'Inserisci peso o materiali su almeno una voce (o stima un sacco con l’IA) prima di salvare.';
    els.saveErrorBox.hidden = false;
    els.entriesAddBar.scrollIntoView({ behavior: 'smooth', block: 'center' });
    return;
  }

  // Avviso di plausibilità se un singolo sacco supera 25 kg
  const heavyBag = state.cleanupEntries.find(
    (e) => e.kind === 'bag' && getEntryEffectiveWeight(e) > IMPACT_CONFIG.BAG_PLAUSIBILITY_WARNING_KG
  );
  if (heavyBag) {
    const heavyKg = getEntryEffectiveWeight(heavyBag);
    const proceed = window.confirm(
      `Uno dei sacchi supera ${IMPACT_CONFIG.BAG_PLAUSIBILITY_WARNING_KG} kg (${formatKg(heavyKg)}). Confermi che il peso stimato è realistico e vuoi salvare comunque?`
    );
    if (!proceed) return;
  }

  const dtVal = els.fieldDatetime.value;
  const parsedDate = dtVal ? new Date(dtVal) : new Date();
  const dataOra = Number.isNaN(parsedDate.getTime())
    ? new Date().toISOString()
    : parsedDate.toISOString();

  const luogo =
    els.fieldLuogo.value.trim() ||
    (state.location.lat !== null && state.location.lng !== null
      ? `${state.location.lat.toFixed(4)}, ${state.location.lng.toFixed(4)}`
      : 'Raccolta sul territorio');

  const isEditing = Boolean(state.editingCleanupId);
  const editId = state.editingCleanupId;

  const hasBags = state.cleanupEntries.some((e) => e.kind === 'bag');
  const hasLoose = state.cleanupEntries.some((e) => e.kind === 'loose');
  const modalita = hasBags && hasLoose ? 'Mista' : hasBags ? 'Sacchi' : 'Foto/Manuale';

  let finalNote = stripReportLinkTag(els.fieldNote.value.trim());
  if (!isEditing) {
    const entriesSummary = buildEntriesNoteSummary();
    if (entriesSummary && !finalNote.includes('[') && finalNote.length < 300) {
      finalNote = finalNote ? `${finalNote} — ${entriesSummary}` : entriesSummary;
    }
  }
  if (state.linkedReport?.id) {
    const tag = `[SEG:${state.linkedReport.id}|DA:${state.linkedReport.reporter || ''}]`;
    finalNote = finalNote ? `${finalNote} ${tag}` : tag;
  }

  const data = {
    dataOra,
    latitudine: state.location.lat,
    longitudine: state.location.lng,
    luogo,
    pesoKg: round4(vals.peso_kg),
    plasticaPz: vals.plastica,
    alluminioPz: vals.alluminio,
    altroMetalloPz: vals.altro_metallo,
    vetroPz: vals.vetro,
    mozziconiPz: vals.mozziconi,
    indifferenziatoPz: vals.indifferenziato,
    plasticaKg: impact.kgByCategory.plastica,
    alluminioKg: impact.kgByCategory.alluminio,
    altroMetalloKg: impact.kgByCategory.altro_metallo,
    vetroKg: impact.kgByCategory.vetro,
    mozziconiKg: impact.kgByCategory.mozziconi,
    indifferenziatoKg: impact.kgByCategory.indifferenziato,
    co2RisparmiataKg: impact.co2_kg,
    acquaSalvataLitri: impact.acqua_litri,
    chiamateIA: getTotalCleanupAiCalls(),
    modalita,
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
      state.impactScope = 'me';
      switchView('impact', true);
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
      spawnTouchParticles(els.btnSaveCleanup, 'emerald', 10);
      showToast('Raccolta salvata!', 'success');
      state.impactScope = 'me';
      switchView('impact', true);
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
  // Corrispondenze mirate per sinonimi delle 6 voci predefinite
  if (norm.includes('guant')) return 'Guanti';
  if (norm.includes('sacch') || norm.includes('sacco')) return 'Sacchi';
  if (norm.includes('scarp') || norm.includes('trekking') || norm.includes('stival') || norm.includes('scarpon')) return 'Scarpe robuste';
  if (norm.includes('zain') || norm.includes('bors')) return 'Zaino / Borse';
  if (/\b(?:auto|macchina|furgone|vettura)\b/.test(norm)) return 'Auto';
  if (/(?:2|due|pi[uù])\s*persone|aiuto|coppia|in\s+due/.test(norm)) return '2 persone';
  return null;
}

function renderReportEquipmentUI() {
  const predefinedNodes = PREDEFINED_REPORT_EQUIPMENT.map((label) => {
    const selected = state.reportSelectedPredefined.has(label);
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'equip-pill';
    btn.setAttribute('aria-pressed', String(selected));
    btn.textContent = selected ? `✓ ${label}` : label;
    btn.addEventListener('click', (e) => {
      if (state.reportSelectedPredefined.has(label)) {
        state.reportSelectedPredefined.delete(label);
      } else {
        state.reportSelectedPredefined.add(label);
        spawnTouchParticles(e, 'emerald', 5);
      }
      soundFx.playTick();
      renderReportEquipmentUI();
    });
    return btn;
  });

  const customNodes = state.reportCustomEquipment.map((label) => {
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
  });

  const children = [...predefinedNodes, ...customNodes];
  if (els.btnOpenCustomEquip) {
    children.push(els.btnOpenCustomEquip);
  }
  els.reportEquipmentPredefined.replaceChildren(...children);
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
    soundFx.playSaveReport();
    triggerReportRadarFx();
    spawnTouchParticles(els.btnSaveReport, 'danger', 9);
    showToast('Segnalazione inviata!', 'success');
    if (optimisticReport.lat !== null && optimisticReport.lng !== null) {
      focusItemOnMap({ kind: 'report', record: optimisticReport });
    } else {
      state.impactScope = 'me';
      switchView('impact', true);
    }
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

function getCurrentCalendarYear() {
  return new Date().getFullYear();
}

function getPeriodBounds(period, selectedYear = null, now = new Date()) {
  if (!period || period === 'all') return null;
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);

  if (period === 'today') {
    return { startMs: start.getTime(), endMs: null };
  }
  if (period === 'week') {
    // Settimana europea: da Lunedì 00:00
    const daysSinceMonday = (start.getDay() + 6) % 7;
    start.setDate(start.getDate() - daysSinceMonday);
    return { startMs: start.getTime(), endMs: null };
  }
  if (period === 'month') {
    return { startMs: new Date(now.getFullYear(), now.getMonth(), 1, 0, 0, 0, 0).getTime(), endMs: null };
  }
  if (period === 'year') {
    const yr = Number.isInteger(selectedYear) ? selectedYear : now.getFullYear();
    return {
      startMs: new Date(yr, 0, 1, 0, 0, 0, 0).getTime(),
      endMs: new Date(yr + 1, 0, 1, 0, 0, 0, 0).getTime()
    };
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

function filterRecordsByPeriod(records, period, selectedYear = null) {
  const bounds = getPeriodBounds(period, selectedYear);
  if (!bounds) return sortByNewestFirst(records);
  return sortByNewestFirst(
    records.filter((r) => {
      const ts = Date.parse(r.timestamp);
      if (!Number.isFinite(ts)) return false;
      if (ts < bounds.startMs) return false;
      if (bounds.endMs !== null && ts >= bounds.endMs) return false;
      return true;
    })
  );
}

function getAvailableImpactYears() {
  const currentYear = getCurrentCalendarYear();
  const years = new Set([currentYear]);
  const isCommunity = state.impactScope === 'community';
  const cleanupsSrc = isCommunity ? state.cleanups : getPersonalCleanups();
  const reportsSrc = isCommunity ? state.reports : getPersonalReports();
  for (const list of [cleanupsSrc, reportsSrc]) {
    for (const item of list) {
      const ts = Date.parse(item?.timestamp);
      if (!Number.isFinite(ts)) continue;
      const yr = new Date(ts).getFullYear();
      if (yr >= 2000 && yr <= currentYear) {
        years.add(yr);
      }
    }
  }
  return [...years].sort((a, b) => a - b);
}

function syncImpactYearPicker() {
  const currentYear = getCurrentCalendarYear();
  const availableYears = getAvailableImpactYears();
  if (!availableYears.includes(state.impactSelectedYear)) {
    // Se l'anno salvato non esiste nello scope attuale, torna all'anno disponibile più vicino (o corrente)
    const fallback = availableYears.find((y) => y >= state.impactSelectedYear) ?? currentYear;
    state.impactSelectedYear = Math.min(currentYear, fallback);
  }
  const idx = availableYears.indexOf(state.impactSelectedYear);
  const isYearMode = state.impactTimeFilter === 'year';

  if (els.impactYearPickerWrap) {
    els.impactYearPickerWrap.classList.toggle('is-open', isYearMode);
    els.impactYearPickerWrap.setAttribute('aria-hidden', String(!isYearMode));
  }
  if (els.impactYearLabel) {
    els.impactYearLabel.textContent = String(state.impactSelectedYear);
  }
  if (els.btnYearPrev) {
    els.btnYearPrev.disabled = !isYearMode || idx <= 0;
  }
  if (els.btnYearNext) {
    els.btnYearNext.disabled = !isYearMode || idx >= availableYears.length - 1 || state.impactSelectedYear >= currentYear;
  }
  return availableYears;
}

function stepImpactYear(delta) {
  if (state.impactTimeFilter !== 'year') return;
  const availableYears = getAvailableImpactYears();
  const idx = availableYears.indexOf(state.impactSelectedYear);
  if (idx < 0) return;
  const nextIdx = idx + delta;
  if (nextIdx < 0 || nextIdx >= availableYears.length) return;
  state.impactSelectedYear = availableYears[nextIdx];
  state.personalHistoryExpanded = false;
  state.personalReportsExpanded = false;
  state.communityContributorsExpanded = false;
  renderImpactView();
}

function getPersonalCleanups() {
  const me = (state.auth?.nome || '').trim().toLowerCase();
  if (!me) return [];
  return state.cleanups.filter(
    (c) => isCleanupOwnedByMe(c, me) || isCleanupSharedCreditForMe(c, me)
  );
}

function getFilteredPersonalCleanups() {
  return filterRecordsByPeriod(getPersonalCleanups(), state.impactTimeFilter, state.impactSelectedYear);
}

function getPersonalReports() {
  const me = (state.auth?.nome || '').trim().toLowerCase();
  return state.reports.filter((r) => r.nome.trim().toLowerCase() === me);
}

function getFilteredPersonalReports() {
  return filterRecordsByPeriod(getPersonalReports(), state.impactTimeFilter, state.impactSelectedYear);
}

function getFilteredCommunityCleanups() {
  return filterRecordsByPeriod(state.cleanups, state.impactTimeFilter, state.impactSelectedYear);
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
  let totalPlasticKg = 0;
  let totalMozziconi = 0;
  let totalAiCalls = 0;
  const participants = new Set();

  for (const c of cleanups) {
    totalKg += Number(c.peso_kg) || 0;
    totalCo2 += Number(c.co2_kg) || 0;
    totalWater += Number(c.acqua_litri) || 0;
    totalPlastica += Number(c.plastica) || 0;
    totalPlasticKg += Number(c.kgByCategory?.plastica) || 0;
    totalMozziconi += Number(c.mozziconi) || 0;
    totalAiCalls += Number(c.aiCalls) || 0;
    totalPieces +=
      (Number(c.plastica) || 0) +
      (Number(c.alluminio) || 0) +
      (Number(c.altro_metallo) || 0) +
      (Number(c.vetro) || 0) +
      (Number(c.mozziconi) || 0) +
      (Number(c.indifferenziato) || 0);
    if (c.nome) participants.add(c.nome.trim().toLowerCase());
  }

  totalKg = round4(totalKg);
  totalCo2 = round4(totalCo2);
  totalWater = round2(totalWater);
  totalPlasticKg = round4(totalPlasticKg);

  const eq = calculateEquivalences({
    kgPlastica: totalPlasticKg,
    co2Kg: totalCo2,
    waterLiters: totalWater
  });

  return {
    totalKg,
    totalCo2,
    totalWater,
    totalPieces,
    totalPlastica,
    totalPlasticKg,
    totalMozziconi,
    totalAiCalls,
    participantCount: participants.size,
    eq
  };
}

function renderActiveDataView() {
  if (state.activeView === 'impact') {
    renderImpactView();
  } else if (state.activeView === 'map') {
    renderUnifiedMap({ fitBounds: false });
  }
}

function updateHeroTrio({
  waterFillEl,
  co2CardEl,
  co2LabelEl,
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
  // Nessuna sottrazione del costo IA dai totali e nessun malus indifferenziato
  const avoidedCo2 = Math.max(0, Number(stats.totalCo2) || 0);
  const protectedWater = Math.max(0, Number(stats.totalWater) || 0);

  // Centro statico: peso e pezzi
  kgEl.textContent = formatKg(stats.totalKg);
  const runWord = recordCount === 1 ? 'uscita' : 'uscite';
  countEl.textContent = `${formatInt(stats.totalPieces)} pz · ${recordCount} ${runWord}`;

  // Sinistra: Acqua grigia protetta — reale 0% a 0 L, crescita lineare continua fino a 84%
  const target = getCompensationTarget();
  const communityGoals = isCommunity ? getCommunityMediumGoals() : null;
  const goal = isCommunity ? communityGoals.waterLiters : target.waterLiters;
  const waterRatio = Math.max(0, Math.min(1, protectedWater / Math.max(1, goal)));
  const waterPct = protectedWater > 0 ? Number((waterRatio * 84).toFixed(2)) : 0;
  if (waterFillEl) {
    waterFillEl.style.setProperty('--water-pct', `${waterPct}%`);
    waterFillEl.classList.toggle('is-empty', protectedWater <= 0);
  }
  waterEl.textContent = `~${formatLiters(protectedWater)}`;
  const heroWaterWord = stats.eq.waterUnitCount === 1 ? stats.eq.waterUnitSingular : stats.eq.waterUnitLabel;
  waterSubEl.textContent = `${formatInt(stats.eq.waterUnitCount)} ${heroWaterWord}`;

  // Destra: Evoluzione continua da germoglio (0%) -> piantina (0-25%) -> alberello (25-60%) -> albero rigoglioso (60-100%)
  const treeGoal = isCommunity ? communityGoals.co2Kg : target.co2Kg;
  const treeRatio = Math.max(0, Math.min(1, avoidedCo2 / Math.max(1, treeGoal)));
  const clamp01 = (v) => Math.max(0, Math.min(1, v));
  const ramp = (v, a, b) => clamp01((v - a) / Math.max(0.0001, b - a));
  const sproutStage = 1 - ramp(treeRatio, 0.25, 0.52) * 0.88;
  const seedlingStage = treeRatio <= 0 ? 0 : ramp(treeRatio, 0, 0.25) * (1 - ramp(treeRatio, 0.45, 0.72) * 0.85);
  const saplingStage = ramp(treeRatio, 0.22, 0.60) * (1 - ramp(treeRatio, 0.78, 1.0) * 0.55);
  const canopyStage = ramp(treeRatio, 0.56, 1.0);
  const treeStageName = treeRatio <= 0
    ? 'sprout'
    : (treeRatio < 0.25 ? 'seedling' : (treeRatio < 0.60 ? 'sapling' : 'canopy'));
  if (co2CardEl) {
    co2CardEl.dataset.co2State = 'positive';
    co2CardEl.dataset.treeStage = treeStageName;
    co2CardEl.style.setProperty('--tree-ratio', treeRatio.toFixed(4));
    co2CardEl.style.setProperty('--stage-sprout', sproutStage.toFixed(3));
    co2CardEl.style.setProperty('--stage-seedling', seedlingStage.toFixed(3));
    co2CardEl.style.setProperty('--stage-sapling', saplingStage.toFixed(3));
    co2CardEl.style.setProperty('--stage-canopy', canopyStage.toFixed(3));
  }
  if (co2LabelEl) {
    co2LabelEl.textContent = 'CO₂e evitata';
  }
  co2El.textContent = formatCo2Delta(avoidedCo2, { unit: 'kg' });
  co2SubEl.textContent = `${formatInt(stats.eq.carKmAvoided)} km auto`;
}

function getCommunityRegisteredCount() {
  return computeCommunityMemberCount({
    cleanups: state.cleanups,
    reports: state.reports,
    currentUserName: state.auth?.nome || ''
  });
}

function getCommunityMediumGoals() {
  return computeCommunityGoals({
    myFootprintProfile: state.footprintProfile,
    cleanups: state.cleanups,
    reports: state.reports,
    currentUserName: state.auth?.nome || ''
  });
}

/* ==========================================================================
   Interactive Visual Equivalences (Bottiglie PET / Acqua / Distanza in auto)
   ========================================================================== */

const SVG_BOTTLE_ICON = '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M9.5 2h5v2.2l1.8 2.4c.4.6.7 1.3.7 2v11.1c0 1.3-1 2.3-2.3 2.3H9.3C8 22 7 21 7 19.7V8.6c0-.7.3-1.4.7-2l1.8-2.4V2Z"/></svg>';
const SVG_DROP_ICON = '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 2.2C9.4 6 5.2 10.7 5.2 15a6.8 6.8 0 0 0 13.6 0c0-4.3-4.2-9-6.8-12.8Z"/></svg>';
const SVG_CAR_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 17h14v-5l-2-5H7l-2 5v5Z"/><circle cx="7.5" cy="17.5" r="1.5"/><circle cx="16.5" cy="17.5" r="1.5"/></svg>';

function pickNiceScale(raw) {
  const steps = [1, 2, 5, 10, 20, 25, 50, 100, 200, 250, 500, 1000, 2500, 5000, 10000];
  for (const s of steps) {
    if (s >= raw) return s;
  }
  return Math.ceil(raw / 10000) * 10000;
}

const JOURNEY_STOPS = [
  { name: 'Milano',    km: 0 },
  { name: 'Roma',      km: 570 },
  { name: 'Palermo',   km: 1000 },
  { name: 'Atene',     km: 1600 },
  { name: 'Reykjavik', km: 2800 },
  { name: 'New York',  km: 6900 }
];

const JOURNEY_LAYOUTS = {
  // 2 tappe: Milano -> Roma (Dorsale A1)
  2: {
    path: 'M 48 30 C 114 20, 174 28, 212 54 C 236 70, 250 86, 272 96',
    ratios: [0, 1],
    labelSides: [1, -1]
  },
  // 3 tappe: Milano -> Roma -> Palermo (dorsale italiana)
  3: {
    path: 'M 38 30 C 98 20, 148 32, 184 58 C 222 84, 248 96, 282 92',
    ratios: [0, 0.52, 1],
    labelSides: [1, -1, 1]
  },
  // 4 tappe: Milano -> Roma -> Palermo -> Atene
  4: {
    path: 'M 32 34 C 86 18, 118 88, 172 82 C 224 76, 244 26, 288 42',
    ratios: [0, 0.34, 0.67, 1],
    labelSides: [1, -1, 1, -1]
  },
  // 5 tappe: Milano -> ... -> Reykjavik
  5: {
    path: 'M 30 76 C 68 24, 112 24, 148 68 C 184 108, 228 96, 290 38',
    ratios: [0, 0.25, 0.50, 0.75, 1],
    labelSides: [1, -1, 1, 1, -1]
  },
  // 6 tappe: Milano -> ... -> New York
  6: {
    path: 'M 28 78 C 58 24, 94 24, 126 72 C 158 110, 194 100, 226 54 C 250 24, 272 28, 292 64',
    ratios: [0, 0.20, 0.40, 0.60, 0.80, 1],
    labelSides: [1, -1, 1, 1, -1, 1]
  }
};

function getProgressiveJourney(km) {
  const safeKm = Math.max(0, Number(km) || 0);
  let nextIdx = JOURNEY_STOPS.findIndex((s) => s.km > safeKm);
  if (nextIdx === -1) nextIdx = JOURNEY_STOPS.length - 1;
  if (nextIdx < 1) nextIdx = 1;

  const stops = JOURNEY_STOPS.slice(0, nextIdx + 1);
  const layout = JOURNEY_LAYOUTS[stops.length];
  const ratios = layout.ratios;

  // Interpola la posizione dell'auto nel segmento corrente lungo la curva
  let progressRatio = 1;
  if (safeKm < stops[stops.length - 1].km) {
    for (let i = 0; i < stops.length - 1; i++) {
      const a = stops[i];
      const b = stops[i + 1];
      if (safeKm >= a.km && safeKm <= b.km) {
        const span = Math.max(1, b.km - a.km);
        const t = (safeKm - a.km) / span;
        progressRatio = ratios[i] + t * (ratios[i + 1] - ratios[i]);
        break;
      }
    }
  }

  return {
    path: layout.path,
    ratios,
    labelSides: layout.labelSides,
    progressRatio: Math.max(0, Math.min(1, progressRatio)),
    stops: stops.map((s, idx) => ({
      ...s,
      ratio: ratios[idx],
      reached: safeKm >= s.km,
      isFirst: idx === 0,
      isLast: idx === stops.length - 1
    }))
  };
}

function renderVisualEquivalences(stats) {
  if (!els.equivStage || !els.equivPills) return;
  const tab = state.equivTab || 'bottles';
  els.equivPills.querySelectorAll('.trend-pill').forEach((btn) => {
    btn.setAttribute('aria-pressed', String(btn.dataset.equiv === tab));
  });

  const stage = els.equivStage;
  // Riavvia la transizione morbida
  stage.style.animation = 'none';
  void stage.offsetWidth;
  stage.style.animation = '';

  if (tab === 'bottles') {
    const count = Math.max(0, Math.round(stats.eq.bottlesEquivalent || 0));
    els.equivHeadlineStat.textContent = `${formatInt(count)} ${count === 1 ? 'bottiglia' : 'bottiglie'}`;
    const slots = 24;
    const scale = count > slots ? pickNiceScale(count / slots) : 1;
    const filled = count === 0 ? 0 : Math.min(slots, Math.max(1, Math.round(count / scale)));
    const cells = Array.from({ length: slots }, (_, i) => {
      const cls = i < filled ? 'equiv-cell equiv-cell--filled-bottle' : 'equiv-cell';
      const delay = i < filled ? ` style="--eq-delay:${i * 22}ms"` : '';
      return `<span class="${cls}"${delay}>${SVG_BOTTLE_ICON}</span>`;
    }).join('');
    const scaleNote = scale > 1
      ? `Scala: 1 icona = ${formatInt(scale)} bottiglie PET (~20 g · solo da kg plastica)`
      : 'Ogni icona vale 1 bottiglia PET da ~20 g (calcolata solo sui kg di plastica)';
    stage.innerHTML = `
      <p class="equiv-headline"><strong class="tnum nowrap">${formatInt(count)}</strong> equivalenti in bottiglie PET da <span class="nowrap">~20 g</span> (${formatKg(stats.totalPlasticKg || 0)} di plastica).</p>
      <div class="equiv-icon-grid" aria-hidden="true">${cells}</div>
      <p class="equiv-scale-note tnum">${scaleNote}</p>
    `;
    return;
  }

  if (tab === 'water') {
    const liters = Math.max(0, Number(stats.totalWater) || 0);
    const unitCount = Math.max(0, Math.round(stats.eq.waterUnitCount || 0));
    const unitLabel = stats.eq.waterUnitLabel || 'docce';
    const unitSingular = stats.eq.waterUnitSingular || 'doccia';
    const unitWord = unitCount === 1 ? unitSingular : unitLabel;
    els.equivHeadlineStat.textContent = `~${formatWaterDisplay(liters)}`;
    const slots = 12;
    const scale = unitCount > slots ? pickNiceScale(unitCount / slots) : 1;
    const filled = liters === 0 ? 0 : Math.min(slots, Math.max(1, Math.round(unitCount / scale)));
    const cells = Array.from({ length: slots }, (_, i) => {
      const cls = i < filled ? 'equiv-cell equiv-cell--filled-drop' : 'equiv-cell';
      const delay = i < filled ? ` style="--eq-delay:${i * 32}ms"` : '';
      return `<span class="${cls}"${delay}>${SVG_DROP_ICON}</span>`;
    }).join('');
    const scaleNote = scale > 1
      ? `Scala: 1 goccia = ${formatInt(scale)} ${unitLabel} (volume equivalente)`
      : `Ogni goccia rappresenta circa 1 ${unitSingular} (volume equivalente)`;
    stage.innerHTML = `
      <p class="equiv-headline"><strong class="tnum nowrap">~${formatWaterDisplay(liters)}</strong> di acqua grigia protetta · volume equivalente a <span class="tnum nowrap">≈ ${formatInt(unitCount)} ${unitWord}</span>.</p>
      <div class="equiv-icon-grid equiv-icon-grid--drops" aria-hidden="true">${cells}</div>
      <p class="equiv-scale-note tnum">${scaleNote}</p>
    `;
    return;
  }

  // tab === 'car' — unico viaggio progressivo a tappe cumulative da Milano (calcolato su stats.totalCo2 / 0.17)
  const avoidedCo2 = Math.max(0, Number(stats.totalCo2) || 0);
  const km = Math.max(0, Math.round(stats.eq.carKmAvoided || 0));
  els.equivHeadlineStat.textContent = `${formatInt(km)} km`;
  const journey = getProgressiveJourney(km);
  const ratio = journey.progressRatio;
  const compactCls = journey.stops.length >= 5 ? ' equiv-route-city--compact' : '';
  const ariaStops = journey.stops.map((s) => s.name).join(' – ');

  const stopsMarkup = journey.stops.map((s, idx) => {
    const pinCls = s.reached ? 'equiv-route-pin equiv-route-pin--active' : 'equiv-route-pin';
    const r = s.reached ? 4.8 : 4.2;
    const lblCls = `equiv-route-city${compactCls} ${s.reached ? 'equiv-route-city--done' : 'equiv-route-city--todo'}`;
    const anchor = s.isFirst ? 'start' : (s.isLast ? 'end' : 'middle');
    return `
      <circle class="${pinCls}" data-stop-pin="${idx}" cx="0" cy="0" r="${r}"/>
      <text class="${lblCls}" data-stop-lbl="${idx}" x="0" y="0" text-anchor="${anchor}">${s.name}</text>
    `;
  }).join('');

  stage.innerHTML = `
    <p class="equiv-headline">Come evitare <strong class="tnum nowrap">${formatInt(km)} km</strong> in auto (<span class="tnum nowrap">${formatCo2Delta(avoidedCo2)}</span> · 0,17 kg/km).</p>
    <div class="equiv-route">
      <svg class="equiv-route-svg" viewBox="0 0 320 124" preserveAspectRatio="xMidYMid meet" role="img" aria-label="Viaggio progressivo: ${ariaStops}">
        <defs>
          <linearGradient id="equivRouteGrad" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stop-color="#1f927b"/>
            <stop offset="55%" stop-color="#2bb69a"/>
            <stop offset="100%" stop-color="#5eead4"/>
          </linearGradient>
        </defs>
        <path class="equiv-route-bed" d="${journey.path}"/>
        <path class="equiv-route-bg-line" d="${journey.path}"/>
        <path class="equiv-route-fill" d="${journey.path}"/>
        ${stopsMarkup}
        <g class="equiv-route-car-g" data-route-car>
          <circle cx="0" cy="0" r="10" fill="#5eead4" stroke="#081e22" stroke-width="2"/>
          <g class="equiv-route-car-icon" transform="translate(-6.5 -6.5) scale(0.54)" fill="none" stroke="#051c1d" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round">
            <path d="M5 17h14v-5l-2-5H7l-2 5v5Z"/>
            <circle cx="7.5" cy="17.5" r="1.6"/>
            <circle cx="16.5" cy="17.5" r="1.6"/>
          </g>
        </g>
      </svg>
    </div>
  `;

  const fillPath = stage.querySelector('.equiv-route-fill');
  const carG = stage.querySelector('[data-route-car]');
  if (fillPath && typeof fillPath.getTotalLength === 'function') {
    const len = fillPath.getTotalLength();
    if (len > 0) {
      journey.stops.forEach((s, idx) => {
        const pt = fillPath.getPointAtLength(len * s.ratio);
        const pin = stage.querySelector(`[data-stop-pin="${idx}"]`);
        const lbl = stage.querySelector(`[data-stop-lbl="${idx}"]`);
        if (pin) {
          pin.setAttribute('cx', pt.x.toFixed(1));
          pin.setAttribute('cy', pt.y.toFixed(1));
        }
        if (lbl) {
          const side = journey.labelSides[idx] || 1;
          const lx = s.isFirst ? Math.max(8, pt.x - 4) : (s.isLast ? Math.min(312, pt.x + 4) : pt.x);
          const rawLy = side > 0 ? pt.y + 18 : pt.y - 12;
          const ly = Math.max(13, Math.min(116, rawLy));
          lbl.setAttribute('x', lx.toFixed(1));
          lbl.setAttribute('y', ly.toFixed(1));
        }
      });

      const placeAt = (r) => {
        const dist = len * r;
        fillPath.setAttribute('stroke-dasharray', len.toFixed(2));
        fillPath.setAttribute('stroke-dashoffset', (len * (1 - r)).toFixed(2));
        if (!carG) return;
        const p = fillPath.getPointAtLength(dist);
        const d1 = Math.max(0, Math.min(len - 1.5, dist));
        const p1 = fillPath.getPointAtLength(d1);
        const p2 = fillPath.getPointAtLength(Math.min(len, d1 + 1.5));
        let angle = Math.atan2(p2.y - p1.y, p2.x - p1.x) * (180 / Math.PI);
        const flipX = angle > 90 || angle < -90;
        if (flipX) angle += 180;
        const iconG = carG.querySelector('.equiv-route-car-icon');
        if (iconG) {
          iconG.setAttribute('transform', flipX ? 'scale(-1 1) translate(-6.5 -6.5) scale(0.54)' : 'translate(-6.5 -6.5) scale(0.54)');
        }
        carG.setAttribute('transform', `translate(${p.x.toFixed(1)} ${p.y.toFixed(1)}) rotate(${angle.toFixed(1)})`);
      };

      if (prefersReducedMotion() || ratio === 0) {
        placeAt(ratio);
      } else {
        const animMs = 760;
        const t0 = performance.now();
        const step = (now) => {
          if (!fillPath.isConnected) return;
          const u = Math.min(1, (now - t0) / animMs);
          const ease = 1 - Math.pow(1 - u, 3);
          placeAt(ratio * ease);
          if (u < 1) window.requestAnimationFrame(step);
        };
        placeAt(0);
        window.requestAnimationFrame(step);
      }
    }
  }
}

/* ==========================================================================
   Organic Irregular Winding River + Cigarette Butt to Trash Bin Easter Egg
   ========================================================================== */

// Corso d'acqua naturale asimmetrico: tratto iniziale teso -> doppia ansa stretta -> meandro ampio lento -> curva finale verso la foce
const RIVER_PATH_D = 'M 14 28 C 38 26, 56 29, 76 26 C 92 23, 98 46, 114 48 C 129 50, 132 22, 150 20 C 178 17, 186 64, 224 62 C 250 61, 260 36, 282 32 C 292 30, 299 34, 306 38';
const RIVER_MILESTONES = [25, 50, 75, 100];

// Mozzicone di sigaretta stilizzato: filtro ocra/arancione + cilindretto carta chiaro leggermente stropicciato + piccola punta scura di cenere
const SVG_RIVER_CIGARETTE_BUTT =
  '<rect x="-10" y="-2.5" width="7.2" height="5" rx="1.2" fill="#de8a38" stroke="#2c1a0e" stroke-width="0.85"/>' +
  '<circle cx="-8.2" cy="-0.8" r="0.5" fill="#9c4c14" opacity="0.72"/>' +
  '<circle cx="-6.3" cy="1" r="0.55" fill="#9c4c14" opacity="0.68"/>' +
  '<circle cx="-4.8" cy="-0.9" r="0.45" fill="#9c4c14" opacity="0.7"/>' +
  '<line x1="-2.9" y1="-2.4" x2="-2.9" y2="2.4" stroke="#f5c97a" stroke-width="0.75"/>' +
  '<path d="M -2.8 -2.4 L 6.4 -2.2 L 7.1 0 L 6.3 2.3 L -2.8 2.4 Z" fill="#f2ede1" stroke="#2c2a26" stroke-width="0.82" stroke-linejoin="round"/>' +
  '<path d="M 0.2 -2.2 L 1.2 0.2 L 0.5 2.2 M 3.5 -2.1 L 4.3 0.7" stroke="#c8beab" stroke-width="0.7" stroke-linecap="round" fill="none"/>' +
  '<path d="M 6.1 -2.2 L 8.9 -1.9 L 9.8 -0.5 L 9.1 1.4 L 6.1 2.2 L 6.8 0.1 Z" fill="#3a3d42" stroke="#1e2024" stroke-width="0.78" stroke-linejoin="round"/>' +
  '<circle cx="8" cy="-0.4" r="0.55" fill="#7c828c"/>' +
  '<circle cx="7.4" cy="0.9" r="0.45" fill="#646a73"/>';

function spawnRiverCelebration(containerEl, svgEndPt) {
  if (prefersReducedMotion() || !els.fxOverlay || !containerEl) return;
  const svg = containerEl.querySelector('.river-svg');
  if (!svg) return;
  const rect = svg.getBoundingClientRect();
  if (rect.width === 0 || rect.height === 0) return;
  const originX = Math.min(window.innerWidth - 26, Math.max(26, rect.left + (svgEndPt.x / 320) * rect.width));
  const originY = Math.min(window.innerHeight - 26, Math.max(26, rect.top + (svgEndPt.y / 84) * rect.height));

  // Foglioline a ventaglio
  const leafTints = ['', 'fx-leaf--mint', 'fx-leaf--teal', 'fx-leaf--gold'];
  for (let i = 0; i < 6; i++) {
    const leaf = document.createElement('span');
    leaf.className = `fx-leaf ${leafTints[i % leafTints.length]}`.trim();
    leaf.innerHTML = SVG_LEAF_HTML;
    const spread = (i - 2.5) / 2.5;
    leaf.style.left = `${Math.round(originX)}px`;
    leaf.style.top = `${Math.round(originY)}px`;
    leaf.style.setProperty('--mx', `${Math.round(spread * 28 - 10)}px`);
    leaf.style.setProperty('--my', `${Math.round(-36 - Math.random() * 24)}px`);
    leaf.style.setProperty('--dx', `${Math.round(spread * 54 - 16)}px`);
    leaf.style.setProperty('--dy', `${Math.round(-82 - Math.random() * 38)}px`);
    leaf.style.setProperty('--r0', '0deg');
    leaf.style.setProperty('--r1', `${Math.round(spread * 110)}deg`);
    leaf.style.setProperty('--r2', `${Math.round(spread * 220)}deg`);
    leaf.style.setProperty('--dur', '1.85s');
    els.fxOverlay.appendChild(leaf);
    window.setTimeout(() => leaf.remove(), 1950);
  }

  // Petali chiari e piccole lucciole calde
  const petalColors = ['#f8fafc', '#e0f2fe', '#ccfbf1', '#fef3c7'];
  for (let i = 0; i < 8; i++) {
    const isFirefly = i % 2 === 1;
    const el = document.createElement('span');
    el.className = isFirefly ? 'fx-firefly' : 'fx-petal';
    if (!isFirefly) {
      el.style.setProperty('--pt-c', petalColors[i % petalColors.length]);
      el.style.setProperty('--pt-s', `${8 + Math.round(Math.random() * 5)}px`);
    }
    const spread = (i - 3.5) / 3.5;
    el.style.left = `${Math.round(originX + spread * 4)}px`;
    el.style.top = `${Math.round(originY)}px`;
    el.style.setProperty('--mx', `${Math.round(spread * 34 - 12)}px`);
    el.style.setProperty('--my', `${Math.round(-44 - Math.random() * 30)}px`);
    el.style.setProperty('--dx', `${Math.round(spread * 64 - 18)}px`);
    el.style.setProperty('--dy', `${Math.round(-98 - Math.random() * 44)}px`);
    el.style.setProperty('--dur', `${(1.55 + Math.random() * 0.55).toFixed(2)}s`);
    els.fxOverlay.appendChild(el);
    window.setTimeout(() => el.remove(), 2200);
  }
}

function launchRiverBottle(containerEl) {
  soundFx.playWaterRustle();
  if (prefersReducedMotion() || !containerEl) return;
  const svg = containerEl.querySelector('.river-svg');
  const maskPath = containerEl.querySelector('.river-mask-path');
  if (!svg || !maskPath || typeof maskPath.getTotalLength !== 'function') return;

  const prevBottle = svg.querySelector('.river-bottle');
  if (prevBottle) prevBottle.remove();

  const len = maskPath.getTotalLength();
  if (len <= 0) return;
  const pct = Number(containerEl.dataset.riverPct) || 0;
  const visualRatio = Math.max(0, Math.min(1, pct / 100));
  const isComplete = pct >= 100;
  const targetDist = len * (isComplete ? 1 : visualRatio);

  const ns = 'http://www.w3.org/2000/svg';
  const bottle = document.createElementNS(ns, 'g');
  bottle.setAttribute('class', 'river-bottle');
  bottle.innerHTML = SVG_RIVER_CIGARETTE_BUTT;
  svg.appendChild(bottle);

  const sailMs = Math.max(700, Math.round(targetDist * 6.8));
  const startTime = performance.now();
  let lastAngle = 22;
  let lastBobY = 0;

  const tickSail = (now) => {
    if (!bottle.isConnected) return;
    const elapsed = now - startTime;
    const t = Math.min(1, elapsed / sailMs);
    const ease = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
    const dist = targetDist * ease;
    const p = maskPath.getPointAtLength(dist);

    // Galleggiamento organico leggermente storto (oscilla morbido tra ~-18° e +25° + su-e-giù di ~2.5-3px, slegato dalla tangente)
    const floatAngle = 4 + Math.sin(elapsed * 0.0054 + 0.9) * 20.5 + Math.cos(elapsed * 0.0091) * 2.5;
    const bobY = Math.sin(elapsed * 0.0085) * 2.5 + Math.cos(elapsed * 0.014) * 0.55;
    const driftX = Math.cos(elapsed * 0.0062) * 0.85;
    lastAngle = floatAngle;
    lastBobY = bobY;
    bottle.setAttribute('transform', `translate(${(p.x + driftX).toFixed(1)} ${(p.y - 2.5 + bobY).toFixed(1)}) rotate(${floatAngle.toFixed(1)})`);

    if (t < 1) {
      window.requestAnimationFrame(tickSail);
      return;
    }

    if (isComplete) {
      // Al 100% la bottiglia entra nel cestino alla foce e avvia il festeggiamento silenzioso
      const binEl = svg.querySelector('.river-bin');
      const dropStart = performance.now();
      let celebrated = false;
      const tickBinDrop = (tn) => {
        if (!bottle.isConnected) return;
        const dt = Math.min(1, (tn - dropStart) / 340);
        const dropY = p.y - 5 + lastBobY * (1 - dt) + dt * 8.5;
        const sc = 1 - dt * 0.68;
        bottle.setAttribute('transform', `translate(${p.x.toFixed(1)} ${dropY.toFixed(1)}) rotate(${(lastAngle + dt * 52).toFixed(1)}) scale(${sc.toFixed(2)})`);
        bottle.style.opacity = String((1 - dt).toFixed(2));
        if (!celebrated && dt >= 0.55) {
          celebrated = true;
          if (binEl) {
            binEl.classList.remove('is-catch');
            void binEl.getBoundingClientRect();
            binEl.classList.add('is-catch');
            window.setTimeout(() => binEl.classList.remove('is-catch'), 520);
          }
          spawnRiverCelebration(containerEl, p);
        }
        if (dt < 1) window.requestAnimationFrame(tickBinDrop);
        else bottle.remove();
      };
      window.requestAnimationFrame(tickBinDrop);
    } else {
      // Sotto il 100%: si ferma al punto attuale, dondola lievemente e svanisce dolcemente
      const wobbleStart = performance.now();
      const tickWobble = (tn) => {
        if (!bottle.isConnected) return;
        const wElapsed = tn - wobbleStart;
        if (wElapsed < 480) {
          const rock = lastAngle + Math.sin(wElapsed * 0.017) * 9;
          const bob = lastBobY * (1 - wElapsed / 480) + Math.sin(wElapsed * 0.013) * 1.4;
          bottle.setAttribute('transform', `translate(${p.x.toFixed(1)} ${(p.y - 2.5 + bob).toFixed(1)}) rotate(${rock.toFixed(1)})`);
          window.requestAnimationFrame(tickWobble);
        } else {
          const ft = Math.min(1, (wElapsed - 480) / 520);
          bottle.style.opacity = String((1 - ft).toFixed(2));
          bottle.setAttribute('transform', `translate(${p.x.toFixed(1)} ${(p.y - 2.5 + ft * 2.8).toFixed(1)}) rotate(${lastAngle.toFixed(1)}) scale(${(1 - ft * 0.2).toFixed(2)})`);
          if (ft < 1) window.requestAnimationFrame(tickWobble);
          else bottle.remove();
        }
      };
      window.requestAnimationFrame(tickWobble);
    }
  };
  window.requestAnimationFrame(tickSail);
}

function renderRiverProgress(containerEl, rawPct, { idPrefix = 'fp', tone = 'teal' } = {}) {
  if (!containerEl) return;
  const pct = Number.isFinite(Number(rawPct)) ? Math.max(0, Number(rawPct)) : 0;
  const clamped = Math.min(100, Math.round(pct));
  const visualRatio = Math.max(0, Math.min(1, pct / 100));
  const hasWater = pct > 0;
  containerEl.setAttribute('aria-valuenow', String(clamped));
  containerEl.dataset.riverPct = String(pct);
  containerEl.tabIndex = 0;

  if (!containerEl.dataset.boatBound) {
    containerEl.dataset.boatBound = '1';
    containerEl.addEventListener('click', () => launchRiverBottle(containerEl));
    containerEl.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        launchRiverBottle(containerEl);
      }
    });
  }

  const gradId = `riverGrad-${idPrefix}`;
  const shimmerId = `riverShimmer-${idPrefix}`;
  const maskId = `riverMask-${idPrefix}`;
  const channelMaskId = `riverChan-${idPrefix}`;
  const stops = tone === 'water'
    ? '<stop offset="0%" stop-color="#2b82a3"/><stop offset="55%" stop-color="#5cc8e6"/><stop offset="100%" stop-color="#bae6fd"/>'
    : '<stop offset="0%" stop-color="#177867"/><stop offset="48%" stop-color="#28ad95"/><stop offset="100%" stop-color="#5eead4"/>';
  const doneCls = tone === 'water' ? 'river-node--done-water' : 'river-node--done';
  const shimmerAnim = prefersReducedMotion()
    ? ''
    : '<animateTransform attributeName="gradientTransform" type="translate" from="-320 0" to="320 0" dur="3.4s" repeatCount="indefinite"/>';

  const approxLen = 335.7;
  const dashOffset = (approxLen * (1 - visualRatio)).toFixed(2);
  const fallbackX = (14 + 292 * visualRatio).toFixed(1);
  const isComplete = pct >= 100;

  const nodesMarkup = RIVER_MILESTONES.map((mPct) => {
    const done = pct >= mPct;
    const isFinal = mPct === 100;
    const fx = Math.round(14 + 292 * (mPct / 100));
    if (isFinal) {
      return `
        <g class="river-bin ${done ? 'river-bin--done' : 'river-bin--todo'}" data-milestone-bin="100" transform="translate(${fx} 38)">
          <path class="river-bin__lid" d="M -7 -7.2 L 7 -7.2 M -2.8 -7.2 L -2 -9.6 L 2 -9.6 L 2.8 -7.2" fill="none" stroke-width="1.55" stroke-linecap="round" stroke-linejoin="round"/>
          <path class="river-bin__body" d="M -5.6 -5.5 L 5.6 -5.5 L 4.5 7 C 4.4 7.8 3.7 8.4 2.9 8.4 L -2.9 8.4 C -3.7 8.4 -4.4 7.8 -4.5 7 Z" stroke-width="1.35" stroke-linejoin="round"/>
          <path class="river-bin__ribs" d="M -2 -2.6 L -1.6 5.2 M 2 -2.6 L 1.6 5.2" fill="none" stroke-width="1.15" stroke-linecap="round"/>
        </g>
        <text class="river-label ${done ? 'river-label--done' : ''}" data-milestone-label="100" x="${Math.min(314, fx + 4)}" y="66" text-anchor="end">100%</text>
      `;
    }
    const cls = done ? doneCls : 'river-node--todo';
    return `
      <circle class="${cls}" data-milestone="${mPct}" cx="${fx}" cy="38" r="4.2"/>
      <text class="river-label ${done ? 'river-label--done' : ''}" data-milestone-label="${mPct}" x="${fx}" y="74" text-anchor="middle">${mPct}%</text>
    `;
  }).join('');

  const tipMarkup = !hasWater || isComplete
    ? ''
    : `<circle class="river-tip-halo" cx="${fallbackX}" cy="38" r="7.5"/><circle class="river-tip" cx="${fallbackX}" cy="38" r="3.4"/>`;

  containerEl.innerHTML = `
    <svg class="river-svg" viewBox="0 0 320 84" preserveAspectRatio="xMidYMid meet" aria-hidden="true">
      <defs>
        <linearGradient id="${gradId}" x1="0%" y1="0%" x2="100%" y2="0%">
          ${stops}
        </linearGradient>
        <linearGradient id="${shimmerId}" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="320" y2="0">
          <stop offset="0%" stop-color="#ffffff" stop-opacity="0"/>
          <stop offset="35%" stop-color="#bae6fd" stop-opacity="0.34"/>
          <stop offset="50%" stop-color="#ffffff" stop-opacity="0.54"/>
          <stop offset="65%" stop-color="#99f6e4" stop-opacity="0.3"/>
          <stop offset="100%" stop-color="#ffffff" stop-opacity="0"/>
          ${shimmerAnim}
        </linearGradient>
        <mask id="${maskId}" maskUnits="userSpaceOnUse" x="0" y="0" width="320" height="84">
          <path class="river-mask-path" d="${RIVER_PATH_D}" stroke-dasharray="${approxLen}" stroke-dashoffset="${dashOffset}"/>
        </mask>
        <mask id="${channelMaskId}" maskUnits="userSpaceOnUse" x="0" y="0" width="320" height="84">
          <path class="river-channel-mask-path" d="${RIVER_PATH_D}"/>
        </mask>
      </defs>
      <path class="river-bed-rim" d="${RIVER_PATH_D}"/>
      <path class="river-bed" d="${RIVER_PATH_D}"/>
      <g class="river-water-group" mask="url(#${maskId})"${hasWater ? '' : ' style="display:none"'}>
        <path class="river-fill" d="${RIVER_PATH_D}" stroke="url(#${gradId})"/>
        <path class="river-shimmer" d="${RIVER_PATH_D}" stroke="url(#${shimmerId})"/>
        <g mask="url(#${channelMaskId})">
          <path class="river-glint river-glint--a" d="${RIVER_PATH_D}" transform="translate(0 -2.4)"/>
          <path class="river-glint river-glint--b" d="${RIVER_PATH_D}" transform="translate(0 0.6)"/>
          <path class="river-glint river-glint--c" d="${RIVER_PATH_D}" transform="translate(0 2.6)"/>
        </g>
      </g>
      ${nodesMarkup}
      ${tipMarkup}
    </svg>
  `;

  const maskPath = containerEl.querySelector('.river-mask-path');
  const tip = containerEl.querySelector('.river-tip');
  const halo = containerEl.querySelector('.river-tip-halo');
  if (maskPath && typeof maskPath.getTotalLength === 'function') {
    const len = maskPath.getTotalLength();
    if (len > 0) {
      maskPath.setAttribute('stroke-dasharray', len.toFixed(2));
      maskPath.setAttribute('stroke-dashoffset', (len * (1 - visualRatio)).toFixed(2));
      const pt = maskPath.getPointAtLength(len * visualRatio);
      if (tip) { tip.setAttribute('cx', pt.x.toFixed(2)); tip.setAttribute('cy', pt.y.toFixed(2)); }
      if (halo) { halo.setAttribute('cx', pt.x.toFixed(2)); halo.setAttribute('cy', pt.y.toFixed(2)); }
      containerEl.querySelectorAll('[data-milestone]').forEach((nodeEl) => {
        const mPct = Number(nodeEl.dataset.milestone) || 0;
        const mPt = maskPath.getPointAtLength(len * (mPct / 100));
        nodeEl.setAttribute('cx', mPt.x.toFixed(2));
        nodeEl.setAttribute('cy', mPt.y.toFixed(2));
        const lbl = containerEl.querySelector(`[data-milestone-label="${mPct}"]`);
        if (lbl) {
          lbl.setAttribute('x', mPt.x.toFixed(1));
          const ly = mPt.y > 42 ? mPt.y - 12 : mPt.y + 17;
          lbl.setAttribute('y', Math.max(11, Math.min(79, ly)).toFixed(1));
        }
      });
      const binEl = containerEl.querySelector('[data-milestone-bin="100"]');
      if (binEl) {
        const endPt = maskPath.getPointAtLength(len);
        binEl.setAttribute('transform', `translate(${endPt.x.toFixed(2)} ${endPt.y.toFixed(2)})`);
        const lbl100 = containerEl.querySelector('[data-milestone-label="100"]');
        if (lbl100) {
          lbl100.setAttribute('x', Math.min(315, endPt.x + 6).toFixed(1));
          lbl100.setAttribute('y', Math.min(79, endPt.y + 20).toFixed(1));
        }
      }
    }
  }
}

/* ==========================================================================
   Living / Withered Organic Branch SVG for "CO₂e evitata"
   ========================================================================== */

// Ramo principale organico e irregolare (monotono in X da 14 a 304, mai dritto né sinusoide)
const BRANCH_PATH_D = 'M 14 54 C 42 56, 60 44, 88 46 C 118 48, 134 60, 166 54 C 198 48, 218 38, 250 43 C 274 47, 288 44, 304 40';
const BRANCH_MILESTONES = [25, 50, 75, 100];

// 4 rametti secondari sporgenti in posizioni asimmetriche (ancorati sul ramo principale)
const BRANCH_TWIGS = [
  { id: 't0', startPct: 16, endPct: 26, dx1: 11, dy1: -8, dx2: 24, dy2: -21, strokeW: 2.5 },
  { id: 't1', startPct: 41, endPct: 51, dx1: 10, dy1: 8,  dx2: 23, dy2: 18,  strokeW: 2.3 },
  { id: 't2', startPct: 64, endPct: 74, dx1: 10, dy1: -9, dx2: 21, dy2: -19, strokeW: 2.0 },
  { id: 't3', startPct: 83, endPct: 91, dx1: 8,  dy1: 7,  dx2: 17, dy2: 14,  strokeW: 1.65 }
];

// 3 sagome foglia organiche (base al punto 0,0 -> crescita verso destra)
const BRANCH_LEAF_SHAPES = [
  {
    blade: 'M 0 0 C 3 -4.6, 10.5 -4.4, 15 0 C 10.5 4.4, 3 4.6, 0 0 Z',
    vein: 'M 1.4 0 Q 7.5 -0.4 13.4 0'
  },
  {
    blade: 'M 0 0 C 2.5 -5.4, 9.2 -5.8, 13.8 -0.8 C 10 4.6, 3.2 4.8, 0 0 Z',
    vein: 'M 1.2 0 Q 6.8 -0.8 12.2 -0.6'
  },
  {
    blade: 'M 0 0 C 4 -3.6, 11.4 -3.2, 16.2 0.4 C 11.2 3.8, 4 4, 0 0 Z',
    vein: 'M 1.4 0 Q 8 0.3 14.5 0.4'
  }
];

// 16 foglie/germogli distribuiti in modo organico e irregolare su ramo principale e rametti secondari
const BRANCH_LEAVES = [
  { pct: 6,  host: 'main', angle: -52, scale: 0.88, shape: 0, tint: 0, sway: 4.5, dur: 4.1 },
  { pct: 12, host: 'main', angle: 46,  scale: 0.94, shape: 1, tint: 1, sway: -4.2, dur: 4.6 },
  { pct: 19, host: 't0', u: 0.52, angle: -82, scale: 0.84, shape: 2, tint: 2, sway: 5.2, dur: 3.8 },
  { pct: 24, host: 't0', u: 0.96, angle: -34, scale: 1.06, shape: 0, tint: 3, sway: 4.0, dur: 4.4 },
  { pct: 29, host: 'main', angle: 54,  scale: 1.02, shape: 1, tint: 0, sway: -4.8, dur: 3.9 },
  { pct: 34, host: 'main', angle: -42, scale: 1.12, shape: 2, tint: 1, sway: 3.8, dur: 4.8 },
  { pct: 40, host: 'main', angle: -58, scale: 0.86, shape: 0, tint: 2, sway: 4.6, dur: 4.2 },
  { pct: 46, host: 't1', u: 0.54, angle: 74,  scale: 0.90, shape: 1, tint: 3, sway: -5.0, dur: 3.7 },
  { pct: 51, host: 't1', u: 0.96, angle: 28,  scale: 1.04, shape: 2, tint: 0, sway: -3.9, dur: 4.5 },
  { pct: 56, host: 'main', angle: -46, scale: 1.10, shape: 0, tint: 1, sway: 4.3, dur: 4.0 },
  { pct: 62, host: 'main', angle: 48,  scale: 0.92, shape: 1, tint: 2, sway: -4.4, dur: 4.7 },
  { pct: 68, host: 't2', u: 0.52, angle: -76, scale: 0.86, shape: 2, tint: 0, sway: 5.1, dur: 3.6 },
  { pct: 73, host: 't2', u: 0.96, angle: -24, scale: 1.04, shape: 0, tint: 3, sway: 3.9, dur: 4.3 },
  { pct: 79, host: 'main', angle: -40, scale: 0.98, shape: 1, tint: 1, sway: 4.7, dur: 4.4 },
  { pct: 87, host: 't3', u: 0.92, angle: 34,  scale: 0.92, shape: 2, tint: 2, sway: -4.6, dur: 3.9 },
  { pct: 95, host: 'main', angle: -18, scale: 1.08, shape: 0, tint: 3, sway: 4.2, dur: 4.2 }
];

const branchParticleTimers = new WeakMap();

function ratioForBranchPct(pct) {
  const clamped = Math.min(100, Math.max(0, Number(pct) || 0));
  return clamped / 100;
}

function buildTaperedBarkFromPath(pathEl, len) {
  const steps = 42;
  const upper = [];
  const lower = [];
  const cracks = [];

  for (let i = 0; i <= steps; i++) {
    const u = i / steps;
    const d = len * u;
    const p = pathEl.getPointAtLength(d);
    const pPrev = pathEl.getPointAtLength(Math.max(0, d - 1.2));
    const pNext = pathEl.getPointAtLength(Math.min(len, d + 1.2));
    const tx = pNext.x - pPrev.x;
    const ty = pNext.y - pPrev.y;
    const mag = Math.hypot(tx, ty) || 1;
    const nx = -ty / mag;
    const ny = tx / mag;

    // Assottigliamento naturale dalla base sinistra (5.4px) verso la punta destra (1.2px) con leggere irregolarità organiche
    const knot = Math.sin(u * 23.5) * 0.35 + Math.cos(u * 13.2) * 0.25;
    const halfW = Math.max(1.15, (5.4 * (1 - u * 0.77)) + knot * (1 - u * 0.6));
    upper.push(`${(p.x + nx * halfW).toFixed(1)} ${(p.y + ny * halfW).toFixed(1)}`);
    lower.unshift(`${(p.x - nx * halfW).toFixed(1)} ${(p.y - ny * halfW).toFixed(1)}`);

    // Screpolature discrete nella corteccia secca
    if (i > 2 && i < steps - 3 && i % 4 === 0) {
      const side = (i % 8 === 0) ? 0.38 : -0.36;
      const sx = p.x + nx * (halfW * side);
      const sy = p.y + ny * (halfW * side);
      const ex = sx + (tx / mag) * (7.5 - u * 3.5) + nx * (side * 1.1);
      const ey = sy + (ty / mag) * (7.5 - u * 3.5) + ny * (side * 1.1);
      cracks.push(`M ${sx.toFixed(1)} ${sy.toFixed(1)} L ${ex.toFixed(1)} ${ey.toFixed(1)}`);
    }
  }

  return {
    barkD: `M ${upper[0]} L ${upper.slice(1).join(' L ')} L ${lower.join(' L ')} Z`,
    cracksD: cracks.join(' ')
  };
}

function evalQuadPoint(p0, pc, p1, u) {
  const inv = 1 - u;
  return {
    x: inv * inv * p0.x + 2 * inv * u * pc.x + u * u * p1.x,
    y: inv * inv * p0.y + 2 * inv * u * pc.y + u * u * p1.y
  };
}

function spawnBranchParticle(containerEl, { burst = false } = {}) {
  if (prefersReducedMotion() || !containerEl || !containerEl.isConnected) return;
  const pct = Number(containerEl.dataset.branchPct) || 0;
  // Regola fondamentale: a 0% nessuna particella; particelle SOLO lungo la porzione viva [0%, pct%]
  if (pct <= 0) return;
  const svg = containerEl.querySelector('.branch-svg');
  const mainPath = containerEl.querySelector('.branch-centerline');
  const layer = containerEl.querySelector('.branch-particles-layer');
  if (!svg || !mainPath || !layer || typeof mainPath.getTotalLength !== 'function') return;
  if (!burst && layer.childElementCount >= 7) return;

  const len = mainPath.getTotalLength();
  if (len <= 0) return;
  const liveRatio = ratioForBranchPct(pct);
  const spawnU = Math.random() * liveRatio;
  const pt = mainPath.getPointAtLength(len * spawnU);

  const ns = 'http://www.w3.org/2000/svg';
  const dot = document.createElementNS(ns, 'circle');
  const r = (0.85 + Math.random() * 0.72).toFixed(2);
  const tintCls = Math.random() < 0.65 ? 'branch-particle--a' : 'branch-particle--b';
  const durMs = burst ? (1400 + Math.round(Math.random() * 700)) : (2100 + Math.round(Math.random() * 1100));
  const dx = ((Math.random() - 0.45) * (burst ? 16 : 11)).toFixed(1);
  const dy = (-(burst ? 18 : 13) - Math.random() * (burst ? 14 : 11)).toFixed(1);

  dot.setAttribute('class', `branch-particle ${tintCls}`);
  dot.setAttribute('cx', pt.x.toFixed(1));
  dot.setAttribute('cy', (pt.y - 1.5 + (Math.random() - 0.5) * 4).toFixed(1));
  dot.setAttribute('r', r);
  dot.style.setProperty('--bp-dx', `${dx}px`);
  dot.style.setProperty('--bp-dy', `${dy}px`);
  dot.style.setProperty('--bp-dur', `${(durMs / 1000).toFixed(2)}s`);
  layer.appendChild(dot);
  window.setTimeout(() => dot.remove(), durMs + 120);
}

function syncBranchParticleLoop(containerEl, pct) {
  const prevTimer = branchParticleTimers.get(containerEl);
  if (prevTimer) {
    window.clearInterval(prevTimer);
    branchParticleTimers.delete(containerEl);
  }
  if (prefersReducedMotion() || pct <= 0) return;

  // Piccolo avvio iniziale morbido + flusso continuo leggero solo sulla parte viva
  window.setTimeout(() => spawnBranchParticle(containerEl), 350);
  const timerId = window.setInterval(() => {
    if (!containerEl.isConnected) {
      window.clearInterval(timerId);
      branchParticleTimers.delete(containerEl);
      return;
    }
    if (containerEl.closest('[hidden]')) return;
    spawnBranchParticle(containerEl);
  }, 620);
  branchParticleTimers.set(containerEl, timerId);
}

function triggerBranchSapPulse(containerEl) {
  if (!containerEl) return;
  soundFx.playTick();
  const pct = Number(containerEl.dataset.branchPct) || 0;
  const svg = containerEl.querySelector('.branch-svg');
  if (!svg) return;

  if (prefersReducedMotion()) return;

  // A 0%: solo un piccolo battito luminoso sul nodo base, nessuna particella sulla zona secca
  if (pct <= 0) {
    const seed = svg.querySelector('.branch-seed-node');
    if (seed) {
      seed.classList.remove('is-node-pulse');
      void seed.getBoundingClientRect();
      seed.classList.add('is-node-pulse');
      window.setTimeout(() => seed.classList.remove('is-node-pulse'), 720);
    }
    return;
  }

  const mainPath = svg.querySelector('.branch-centerline');
  if (!mainPath || typeof mainPath.getTotalLength !== 'function') return;
  const len = mainPath.getTotalLength();
  if (len <= 0) return;

  const liveRatio = ratioForBranchPct(pct);
  const targetDist = len * liveRatio;

  // Impulso di linfa luminoso dalla base (0%) fino alla punta raggiunta (pct%)
  const prevOrb = svg.querySelector('.branch-pulse-orb');
  if (prevOrb) prevOrb.remove();
  const ns = 'http://www.w3.org/2000/svg';
  const orb = document.createElementNS(ns, 'circle');
  orb.setAttribute('class', 'branch-pulse-orb');
  orb.setAttribute('r', '3.4');
  svg.appendChild(orb);

  const pulseMs = Math.max(420, Math.round(targetDist * 2.6));
  const startTs = performance.now();
  const tickPulse = (now) => {
    if (!orb.isConnected) return;
    const t = Math.min(1, (now - startTs) / pulseMs);
    const ease = 1 - Math.pow(1 - t, 2.2);
    const p = mainPath.getPointAtLength(targetDist * ease);
    orb.setAttribute('cx', p.x.toFixed(1));
    orb.setAttribute('cy', p.y.toFixed(1));
    orb.style.opacity = String((t < 0.8 ? 0.95 : (1 - t) / 0.2).toFixed(2));
    if (t < 1) window.requestAnimationFrame(tickPulse);
    else orb.remove();
  };
  window.requestAnimationFrame(tickPulse);

  // Piccola folata di particelle naturali esclusivamente lungo la porzione viva
  for (let i = 0; i < 6; i++) {
    window.setTimeout(() => spawnBranchParticle(containerEl, { burst: true }), i * 70);
  }

  // Lieve movimento/ondeggiamento delle foglie già sbocciate in sequenza con il passaggio della linfa
  const aliveLeaves = svg.querySelectorAll('.branch-leaf--alive');
  aliveLeaves.forEach((leafEl, idx) => {
    leafEl.classList.remove('is-rustle');
    void leafEl.getBoundingClientRect();
    leafEl.style.setProperty('--rustle-delay', `${Math.min(480, idx * 34)}ms`);
    leafEl.classList.add('is-rustle');
    window.setTimeout(() => leafEl.classList.remove('is-rustle'), 1150);
  });
}

function renderBranchProgress(containerEl, rawPct, { idPrefix = 'fp-co2' } = {}) {
  if (!containerEl) return;
  const pct = Number.isFinite(Number(rawPct)) ? Math.max(0, Number(rawPct)) : 0;
  const clamped = Math.min(100, Math.round(pct));
  const liveRatio = ratioForBranchPct(pct);

  containerEl.setAttribute('aria-valuenow', String(clamped));
  containerEl.dataset.branchPct = String(pct);
  containerEl.tabIndex = 0;
  if (!containerEl.getAttribute('aria-description')) {
    containerEl.setAttribute('aria-description', 'Tocca per far scorrere un impulso di linfa nel ramo');
  }

  if (!containerEl.dataset.branchBound) {
    containerEl.dataset.branchBound = '1';
    containerEl.addEventListener('click', () => triggerBranchSapPulse(containerEl));
    containerEl.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        triggerBranchSapPulse(containerEl);
      }
    });
  }

  const clipId = `branchLiveClip-${idPrefix}`;
  const sapGradId = `branchSapGrad-${idPrefix}`;
  const hasLife = pct > 0;

  // Fase 1: monta lo scheletro SVG con la centerline per calcolare coordinate esatte via getPointAtLength
  containerEl.innerHTML = `
    <svg class="branch-svg" viewBox="0 0 320 92" preserveAspectRatio="xMidYMid meet" aria-hidden="true">
      <defs>
        <linearGradient id="${sapGradId}" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stop-color="var(--branch-sap-a)"/>
          <stop offset="55%" stop-color="var(--branch-sap-b)"/>
          <stop offset="100%" stop-color="var(--branch-sap-c)"/>
        </linearGradient>
        <clipPath id="${clipId}">
          <rect class="branch-live-clip-rect" x="14" y="0" width="0" height="92"/>
        </clipPath>
      </defs>
      <path class="branch-centerline" d="${BRANCH_PATH_D}" fill="none" stroke="none"/>
      <g class="branch-dead-layer"></g>
      <g class="branch-live-layer" clip-path="url(#${clipId})"${hasLife ? '' : ' style="display:none"'}></g>
      <g class="branch-live-twigs-layer"></g>
      <g class="branch-sap-vein-layer" clip-path="url(#${clipId})"${hasLife ? '' : ' style="display:none"'}>
        <path class="branch-sap-vein" d="${BRANCH_PATH_D}" stroke="url(#${sapGradId})"/>
      </g>
      <path class="branch-sap-shimmer-clip-path" d="${BRANCH_PATH_D}" fill="none" stroke="none"/>
      <g class="branch-sap-shimmer-layer" clip-path="url(#${clipId})"${hasLife ? '' : ' style="display:none"'}>
        <path class="branch-sap-shimmer" d="${BRANCH_PATH_D}"/>
      </g>
      <g class="branch-leaves-layer"></g>
      <g class="branch-milestones-layer"></g>
      <g class="branch-nodes-layer"></g>
      <g class="branch-particles-layer"></g>
    </svg>
  `;

  const svg = containerEl.querySelector('.branch-svg');
  const mainPath = svg?.querySelector('.branch-centerline');
  if (!svg || !mainPath || typeof mainPath.getTotalLength !== 'function') return;

  const len = mainPath.getTotalLength();
  if (len <= 0) return;

  const startPt = mainPath.getPointAtLength(0);
  const tipPt = mainPath.getPointAtLength(len * liveRatio);

  // Aggiorna clip-rect della parte viva: esattamente 0 a 0%, da startPt.x (14) fino a tipPt.x per pct > 0
  const clipRect = svg.querySelector('.branch-live-clip-rect');
  if (clipRect) {
    clipRect.setAttribute('x', startPt.x.toFixed(2));
    const clipWidth = !hasLife
      ? 0
      : (pct >= 100 ? (320 - startPt.x) : Math.max(0, tipPt.x - startPt.x));
    clipRect.setAttribute('width', clipWidth.toFixed(2));
  }

  // Costruisce corteccia rastremata + screpolature
  const { barkD, cracksD } = buildTaperedBarkFromPath(mainPath, len);

  // Calcola geometria dei 4 rametti secondari ancorati sul ramo principale
  const twigGeoms = {};
  const deadTwigMarkup = [];
  const liveTwigMarkup = [];

  for (const tw of BRANCH_TWIGS) {
    const anchor = mainPath.getPointAtLength(len * ratioForBranchPct(tw.startPct));
    const ctrl = { x: anchor.x + tw.dx1, y: anchor.y + tw.dy1 };
    const end = { x: anchor.x + tw.dx2, y: anchor.y + tw.dy2 };
    const d = `M ${anchor.x.toFixed(1)} ${anchor.y.toFixed(1)} Q ${ctrl.x.toFixed(1)} ${ctrl.y.toFixed(1)} ${end.x.toFixed(1)} ${end.y.toFixed(1)}`;
    twigGeoms[tw.id] = { anchor, ctrl, end, d, ...tw };

    deadTwigMarkup.push(
      `<path class="branch-dead-twig" d="${d}" stroke-width="${tw.strokeW}"/>`
    );

    const twigProgress = pct <= tw.startPct
      ? 0
      : Math.min(1, (pct - tw.startPct) / Math.max(1, tw.endPct - tw.startPct));

    if (twigProgress > 0) {
      const approxTwigLen = Math.hypot(tw.dx2, tw.dy2) * 1.12;
      const offset = (approxTwigLen * (1 - twigProgress)).toFixed(2);
      liveTwigMarkup.push(
        `<path class="branch-live-twig" d="${d}" stroke-width="${(tw.strokeW + 0.15).toFixed(2)}" stroke-dasharray="${approxTwigLen.toFixed(2)}" stroke-dashoffset="${offset}"/>` +
        `<path class="branch-live-twig-sap" d="${d}" stroke-width="${Math.max(0.85, tw.strokeW * 0.42).toFixed(2)}" stroke-dasharray="${approxTwigLen.toFixed(2)}" stroke-dashoffset="${offset}"/>`
      );
    }
  }

  const deadLayer = svg.querySelector('.branch-dead-layer');
  deadLayer.innerHTML =
    `${deadTwigMarkup.join('')}` +
    `<path class="branch-dead-bark" d="${barkD}"/>` +
    `<path class="branch-dead-crack" d="${cracksD}"/>`;

  const liveLayer = svg.querySelector('.branch-live-layer');
  liveLayer.innerHTML = `<path class="branch-live-bark" d="${barkD}"/>`;

  const liveTwigsLayer = svg.querySelector('.branch-live-twigs-layer');
  liveTwigsLayer.innerHTML = liveTwigMarkup.join('');

  // Vena centrale di linfa continua (stroke-dasharray/dashoffset preciso lungo BRANCH_PATH_D)
  const sapVein = svg.querySelector('.branch-sap-vein');
  if (sapVein) {
    sapVein.setAttribute('stroke-dasharray', len.toFixed(2));
    sapVein.setAttribute('stroke-dashoffset', (len * (1 - liveRatio)).toFixed(2));
  }

  const shimmerLayer = svg.querySelector('.branch-sap-shimmer-layer');
  if (shimmerLayer) {
    shimmerLayer.style.display = pct > 0 ? '' : 'none';
  }

  // 16 foglie / gemme irregolari
  const leavesLayer = svg.querySelector('.branch-leaves-layer');
  const leafMarkup = BRANCH_LEAVES.map((lf, idx) => {
    let pt;
    if (lf.host === 'main') {
      pt = mainPath.getPointAtLength(len * ratioForBranchPct(lf.pct));
    } else {
      const tg = twigGeoms[lf.host];
      pt = evalQuadPoint(tg.anchor, tg.ctrl, tg.end, lf.u || 0.9);
    }
    const isAlive = pct >= lf.pct;
    const shape = BRANCH_LEAF_SHAPES[lf.shape % BRANCH_LEAF_SHAPES.length];
    const cls = `branch-leaf-anchor ${isAlive ? `branch-leaf--alive branch-leaf--t${lf.tint}` : 'branch-leaf--dead'}`;
    const bloomDelay = `${Math.min(480, idx * 28)}ms`;
    const swayDelay = `${(-(idx * 0.43)).toFixed(2)}s`;

    return `
      <g class="${cls}" data-leaf-pct="${lf.pct}" transform="translate(${pt.x.toFixed(1)} ${pt.y.toFixed(1)}) rotate(${lf.angle}) scale(${lf.scale})" style="--bloom-delay:${bloomDelay};--sway-dur:${lf.dur}s;--sway-delay:${swayDelay};--sway-deg:${lf.sway}deg">
        <g class="branch-leaf-bloom">
          <g class="branch-leaf-sway">
            <path class="branch-leaf-shape" d="${shape.blade}"/>
            <path class="branch-leaf-vein" d="${shape.vein}"/>
          </g>
        </g>
      </g>
    `;
  }).join('');
  leavesLayer.innerHTML = leafMarkup;

  // Tacche / etichette discrete (25%, 50%, 75%, 100%) coordinate allo stile del fiume
  const milestonesLayer = svg.querySelector('.branch-milestones-layer');
  const msMarkup = BRANCH_MILESTONES.map((mPct) => {
    const mPt = mainPath.getPointAtLength(len * ratioForBranchPct(mPct));
    const done = pct >= mPct;
    const isEnd = mPct === 100;
    const tx = isEnd ? Math.min(314, mPt.x + 4) : mPt.x;
    const anchor = isEnd ? 'end' : 'middle';
    const tickY1 = Math.min(73, mPt.y + 8);
    const tickY2 = Math.min(77, tickY1 + 4.5);
    return `
      <line class="branch-tick-line ${done ? 'branch-tick-line--done' : ''}" x1="${mPt.x.toFixed(1)}" y1="${tickY1.toFixed(1)}" x2="${mPt.x.toFixed(1)}" y2="${tickY2.toFixed(1)}"/>
      <text class="branch-label ${done ? 'branch-label--done' : ''}" x="${tx.toFixed(1)}" y="88" text-anchor="${anchor}">${mPct}%</text>
    `;
  }).join('');
  milestonesLayer.innerHTML = msMarkup;

  // A 0% nessun nodo verde né bagliore: solo legno secco. Per pct > 0 mostra nodo base e punta di crescita.
  const nodesLayer = svg.querySelector('.branch-nodes-layer');
  let nodesHtml = '';
  if (hasLife) {
    nodesHtml += `<circle class="branch-seed-node" cx="${startPt.x.toFixed(1)}" cy="${startPt.y.toFixed(1)}" r="3.1"/>`;
    if (pct < 100) {
      nodesHtml +=
        `<circle class="branch-tip-halo" cx="${tipPt.x.toFixed(1)}" cy="${tipPt.y.toFixed(1)}" r="6.8"/>` +
        `<circle class="branch-tip" cx="${tipPt.x.toFixed(1)}" cy="${tipPt.y.toFixed(1)}" r="2.7"/>`;
    } else {
      nodesHtml +=
        `<circle class="branch-tip-halo" cx="${tipPt.x.toFixed(1)}" cy="${tipPt.y.toFixed(1)}" r="6.2"/>` +
        `<circle class="branch-tip" cx="${tipPt.x.toFixed(1)}" cy="${tipPt.y.toFixed(1)}" r="2.5"/>`;
    }
  }
  nodesLayer.innerHTML = nodesHtml;

  // Avvia/ferma il flusso continuo di particelle naturali esclusivamente lungo la parte viva
  syncBranchParticleLoop(containerEl, pct);
}

function renderCommunityGoalsCard(stats) {
  const { memberCount, co2Kg: groupCo2Goal, waterLiters: groupWaterGoal } = getCommunityMediumGoals();
  const avoidedCo2 = Math.max(0, Number(stats.totalCo2) || 0);
  const protectedWater = Math.max(0, Number(stats.totalWater) || 0);

  const co2RawPct = (avoidedCo2 / Math.max(1, groupCo2Goal)) * 100;
  const co2LabelPct = Math.max(0, Math.round(co2RawPct));

  const waterRawPct = (protectedWater / Math.max(1, groupWaterGoal)) * 100;
  const waterLabelPct = Math.max(0, Math.round(waterRawPct));

  const displayYear = state.impactTimeFilter === 'year'
    ? state.impactSelectedYear
    : getCurrentCalendarYear();

  const membersWord = memberCount === 1 ? 'iscritto' : 'iscritti';
  els.communityGoalsScaleBadge.textContent = `${memberCount} ${membersWord}`;

  // 1) CO₂e evitata (in alto — Ramo vivo/rinsecchito speculare a "La mia impronta")
  if (els.communityGoalKgLabel) {
    els.communityGoalKgLabel.textContent = `CO₂e evitata · Community (${displayYear})`;
  }
  els.communityGoalKgPct.textContent = `${co2LabelPct}%`;
  els.communityGoalKgSub.textContent = `${formatCo2Smart(avoidedCo2)} su ${formatTonnesOrKgCo2(groupCo2Goal)}`;
  renderBranchProgress(els.communityGoalKgBar, co2RawPct, { idPrefix: 'community-co2' });

  // 2) Acqua grigia (sotto — Fiume sinuoso speculare a "La mia impronta")
  if (els.communityGoalWaterLabel) {
    els.communityGoalWaterLabel.textContent = `Acqua grigia · Community (${displayYear})`;
  }
  els.communityGoalWaterPct.textContent = `${waterLabelPct}%`;
  els.communityGoalWaterSub.textContent = `~${formatWaterDisplay(protectedWater)} su ~${formatWaterDisplay(groupWaterGoal)}`;
  renderRiverProgress(els.communityGoalWaterBar, waterRawPct, { idPrefix: 'community-water', tone: 'water' });

  const goalPeriodKey = state.impactTimeFilter === 'year'
    ? `year-${state.impactSelectedYear}`
    : state.impactTimeFilter;
  if (co2RawPct >= 100) {
    triggerGoalCelebrationOnce(`community-co2-${goalPeriodKey}`, els.communityGoalsCard);
  }
  if (waterRawPct >= 100) {
    triggerGoalCelebrationOnce(`community-water-${goalPeriodKey}`, els.communityGoalsCard);
  }
}

function setImpactScope(scope) {
  state.impactScope = scope === 'community' ? 'community' : 'me';
  renderImpactView();
}

function renderImpactView() {
  const isCommunity = state.impactScope === 'community';
  if (els.viewImpact) {
    els.viewImpact.dataset.impactScope = isCommunity ? 'community' : 'me';
  }
  els.tabImpactMe.setAttribute('aria-pressed', String(!isCommunity));
  els.tabImpactCommunity.setAttribute('aria-pressed', String(isCommunity));
  syncTimeFilterChips('impact', state.impactTimeFilter);
  syncImpactYearPicker();

  const records = isCommunity ? getFilteredCommunityCleanups() : getFilteredPersonalCleanups();
  const stats = computeSummaryStats(records);

  updateHeroTrio({
    waterFillEl: els.impactWaterFill,
    co2CardEl: els.impactCo2Card,
    co2LabelEl: els.impactCo2Label,
    kgEl: els.impactKpiKg,
    countEl: els.impactKpiCountSummary,
    waterEl: els.impactKpiWater,
    waterSubEl: els.impactKpiWaterSub,
    co2El: els.impactKpiCo2,
    co2SubEl: els.impactKpiCo2Sub,
    stats,
    recordCount: records.length,
    isCommunity
  });

  if (els.personalDirectCreditNote) {
    if (isCommunity || records.length === 0) {
      els.personalDirectCreditNote.hidden = true;
    } else {
      const me = (state.auth?.nome || '').trim().toLowerCase();
      let directKg = 0;
      let sharedKg = 0;
      for (const r of records) {
        if (isCleanupOwnedByMe(r, me)) directKg += r.peso_kg;
        else if (isCleanupSharedCreditForMe(r, me)) sharedKg += r.peso_kg;
      }
      els.personalDirectCreditNote.textContent =
        sharedKg > 0
          ? `Di cui ${formatKg(directKg)} raccolti direttamente da te · ${formatKg(sharedKg)} da tue segnalazioni risolte`
          : `Di cui ${formatKg(directKg)} raccolti direttamente da te`;
      els.personalDirectCreditNote.hidden = false;
    }
  }

  renderVisualEquivalences(stats);

  renderAiInfoPanel({
    aiCalls: stats.totalAiCalls,
    waterEl: els.impactBalAvoided,
    aiLabelEl: els.impactBalAiLabel,
    aiCostEl: els.impactBalAiCost,
    badgeEl: els.impactAiCallsBadge
  });


  if (els.personalFootprintCard) {
    els.personalFootprintCard.hidden = isCommunity;
  }
  els.impactMeSlot.hidden = isCommunity;
  els.impactCommunitySlot.hidden = !isCommunity;

  if (isCommunity) {
    renderCommunityGoalsCard(stats);
    renderContributorsList(records, stats.totalKg);
    renderHistoryInto({
      listEl: els.communityHistoryList,
      countBadgeEl: els.communityHistoryCountBadge,
      emptyEl: els.communityHistoryEmpty,
      cleanups: records,
      privacyMode: true,
      communityMode: true,
      allowActions: false,
      limit: COMMUNITY_LIST_LIMIT,
      limitNoteEl: els.communityHistoryLimitNote
    });
  } else {
    renderPersonalFootprintCard();
    if (records.length <= PERSONAL_LIST_LIMIT) {
      state.personalHistoryExpanded = false;
    }
    renderHistoryInto({
      listEl: els.personalHistoryList,
      countBadgeEl: els.personalHistoryCountBadge,
      emptyEl: els.personalHistoryEmpty,
      cleanups: records,
      privacyMode: false,
      allowActions: true,
      limit: PERSONAL_LIST_LIMIT,
      expanded: state.personalHistoryExpanded,
      footerEl: els.personalHistoryFooter,
      toggleBtnEl: els.btnTogglePersonalHistory
    });
    renderPersonalReportsSection();
  }
}

/* ==========================================================================
   Unified Fullscreen Map & Bottom-Sheet Pin Detail Cards
   ========================================================================== */

function hideMapDetail(detailEl) {
  if (!detailEl) return;
  detailEl.hidden = true;
  detailEl.replaceChildren();
  state.mapSelectedItem = null;
  syncNavHintBubbles();
}

function showCleanupMapDetail(detailEl, c, { privacyMode = false } = {}) {
  if (!detailEl || !c) return;
  state.mapSelectedItem = { kind: 'cleanup', id: c.id };
  const meKey = (state.auth?.nome || '').trim().toLowerCase();
  const isMine = c.nome.trim().toLowerCase() === meKey;
  const displayPlace = privacyMode && !isMine ? extractComuneForCommunity(c.luogo) : c.luogo;

  const head = document.createElement('div');
  head.className = 'map-detail-card__head';

  const info = document.createElement('div');
  const title = document.createElement('h3');
  title.className = 'map-detail-card__title';
  title.textContent = displayPlace;

  const meta = document.createElement('p');
  meta.className = 'map-detail-card__meta';
  const modeSuffix = c.modalita === 'Sacchi' || c.modalita === 'Mista' ? ` · ${c.modalita}` : '';
  meta.textContent = `${c.nome}${modeSuffix} · ${formatDateTime(c.timestamp)}`;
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
  addChip(formatCo2Delta(c.co2_kg), 'mini-chip--co2');
  if (c.plastica) addChip(`Plastica ${c.plastica}`);
  if (c.alluminio) addChip(`Alluminio ${c.alluminio}`);
  if (c.altro_metallo) addChip(`Altro metallo ${c.altro_metallo}`);
  if (c.vetro) addChip(`Vetro ${c.vetro}`);
  if (c.mozziconi) addChip(`Mozziconi ${c.mozziconi}`);
  if (c.indifferenziato) addChip(`Indiff. ${c.indifferenziato}`);

  const frag = document.createDocumentFragment();
  frag.append(head, chips);

  const visibleNote = stripReportLinkTag(c.note);
  if (visibleNote) {
    const desc = document.createElement('p');
    desc.className = 'map-detail-card__desc';
    desc.textContent = visibleNote;
    frag.append(desc);
  }

  if (isMine) {
    const actions = document.createElement('div');
    actions.className = 'map-detail-card__actions';
    const editBtn = document.createElement('button');
    editBtn.type = 'button';
    editBtn.className = 'btn btn--secondary btn--sm';
    editBtn.textContent = 'Modifica';
    editBtn.addEventListener('click', () => {
      hideMapDetail(detailEl);
      startEditCleanup(c);
    });
    actions.append(editBtn);
    frag.append(actions);
  }

  detailEl.replaceChildren(frag);
  detailEl.hidden = false;
  detailEl.scrollTop = 0;
  syncNavHintBubbles();
}

function showReportMapDetail(detailEl, r) {
  if (!detailEl || !r) return;
  state.mapSelectedItem = { kind: 'report', id: r.id };
  const isResolved = r.stato === 'Risolta';
  const meKey = (state.auth?.nome || '').trim().toLowerCase();
  const isMine = Boolean(meKey) && String(r.nome || '').trim().toLowerCase() === meKey;
  const displayPlace = isMine ? r.luogo : extractComuneForCommunity(r.luogo);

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
  statusPill.textContent = isResolved ? 'Risolta' : 'Aperta';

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
      sp.textContent = h;
      chips.append(sp);
    }
    for (const eq of r.attrezzaturaConsigliata) {
      const sp = document.createElement('span');
      sp.className = 'mini-chip mini-chip--equip';
      sp.textContent = eq;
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

  if (!isResolved || isMine) {
    const actions = document.createElement('div');
    actions.className = 'map-detail-card__actions';
    if (!isResolved) {
      const resolveBtn = document.createElement('button');
      resolveBtn.type = 'button';
      resolveBtn.className = 'btn btn--primary btn--sm';
      resolveBtn.textContent = 'Segna risolta';
      resolveBtn.addEventListener('click', (e) => {
        spawnTouchParticles(e, 'emerald', 8);
        handleResolveReport(r, resolveBtn);
      });
      actions.append(resolveBtn);
    }
    if (isMine) {
      const deleteBtn = document.createElement('button');
      deleteBtn.type = 'button';
      deleteBtn.className = 'btn btn--danger-subtle btn--sm';
      deleteBtn.innerHTML = `${SVG_TRASH}<span>Elimina</span>`;
      deleteBtn.addEventListener('click', () => openDeleteReportDialog(r));
      actions.append(deleteBtn);
    }
    frag.append(actions);
  }

  detailEl.replaceChildren(frag);
  detailEl.hidden = false;
  detailEl.scrollTop = 0;
  syncNavHintBubbles();
}

function buildReportPinIcon(isResolved) {
  return window.L.divIcon({
    className: '',
    html: `<div class="cleanup-pin ${isResolved ? 'cleanup-pin--report-resolved' : 'cleanup-pin--report-open'}"><span class="cleanup-pin__dot"></span></div>`,
    iconSize: [26, 26],
    iconAnchor: [13, 26],
    popupAnchor: [0, -24]
  });
}

function syncMapFilterPillsUI() {
  const f = state.mapFilters;
  els.mapFilterCleanups.setAttribute('aria-pressed', String(f.cleanups));
  els.mapFilterOpen.setAttribute('aria-pressed', String(f.openReports));
  els.mapFilterResolved.setAttribute('aria-pressed', String(f.resolvedReports));
  if (els.mapScopeAll) els.mapScopeAll.setAttribute('aria-pressed', String(!f.onlyMine));
  if (els.mapScopeMe) els.mapScopeMe.setAttribute('aria-pressed', String(f.onlyMine));
}

function renderUnifiedMap({ fitBounds = false } = {}) {
  syncMapFilterPillsUI();
  updateOpenReportsBadge();

  if (!window.L) {
    els.mapCountPill.textContent = 'Mappa offline';
    return;
  }

  if (!unifiedMapState.map) {
    unifiedMapState.map = window.L.map(els.unifiedMapEl, { zoomControl: false }).setView([42.5, 12.5], 5);
    window.L.control.zoom({ position: 'bottomright' }).addTo(unifiedMapState.map);
    window.L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 19
    }).addTo(unifiedMapState.map);
    unifiedMapState.layer = window.L.layerGroup().addTo(unifiedMapState.map);
    unifiedMapState.map.on('click', () => {
      if (!els.mapBottomSheet.hidden) {
        hideMapDetail(els.mapBottomSheet);
      }
    });
  }

  unifiedMapState.layer.clearLayers();
  unifiedMapState.markersByKey.clear();

  const f = state.mapFilters;
  const meKey = (state.auth?.nome || '').trim().toLowerCase();
  const bounds = [];

  if (f.cleanups) {
    for (const c of state.cleanups) {
      if (c.lat === null || c.lng === null) continue;
      const isMine = c.nome.trim().toLowerCase() === meKey;
      if (f.onlyMine && !isMine) continue;
      const displayPlace = isMine ? c.luogo : extractComuneForCommunity(c.luogo);
      const marker = window.L.marker([c.lat, c.lng], {
        icon: buildPinIcon(isMine),
        title: `${displayPlace} (${formatKg(c.peso_kg)})`
      });
      marker.on('click', () => {
        soundFx.playTick();
        unifiedMapState.map.panTo([c.lat, c.lng], { animate: true });
        showCleanupMapDetail(els.mapBottomSheet, c, { privacyMode: true });
      });
      marker.addTo(unifiedMapState.layer);
      unifiedMapState.markersByKey.set(`cleanup:${c.id}`, { marker, record: c });
      bounds.push([c.lat, c.lng]);
    }
  }

  for (const r of state.reports) {
    if (r.lat === null || r.lng === null) continue;
    const isResolved = r.stato === 'Risolta';
    if (isResolved && !f.resolvedReports) continue;
    if (!isResolved && !f.openReports) continue;
    const isMine = r.nome.trim().toLowerCase() === meKey;
    if (f.onlyMine && !isMine) continue;
    const displayPlace = isMine ? r.luogo : extractComuneForCommunity(r.luogo);
    const marker = window.L.marker([r.lat, r.lng], {
      icon: buildReportPinIcon(isResolved),
      title: `${displayPlace} (${r.stato})`
    });
    marker.on('click', () => {
      soundFx.playTick();
      unifiedMapState.map.panTo([r.lat, r.lng], { animate: true });
      showReportMapDetail(els.mapBottomSheet, r);
    });
    marker.addTo(unifiedMapState.layer);
    unifiedMapState.markersByKey.set(`report:${r.id}`, { marker, record: r });
    bounds.push([r.lat, r.lng]);
  }

  els.mapCountPill.textContent = `${formatInt(bounds.length)} pin`;

  if (fitBounds) {
    state.mapHasInitialFit = true;
    if (bounds.length === 1) {
      unifiedMapState.map.setView(bounds[0], 13);
    } else if (bounds.length > 1) {
      unifiedMapState.map.fitBounds(bounds, { paddingTopLeft: [28, 64], paddingBottomRight: [28, 40], maxZoom: 14 });
    } else {
      unifiedMapState.map.setView([42.5, 12.5], 5);
    }
  }
}

function focusItemOnMap({ kind, record }) {
  if (!record || record.lat === null || record.lng === null) return;
  const meKey = (state.auth?.nome || '').trim().toLowerCase();
  const isMine = (record.nome || '').trim().toLowerCase() === meKey;
  if (state.mapFilters.onlyMine && !isMine) {
    state.mapFilters.onlyMine = false;
  }
  if (kind === 'cleanup') {
    state.mapFilters.cleanups = true;
  } else if (record.stato === 'Risolta') {
    state.mapFilters.resolvedReports = true;
  } else {
    state.mapFilters.openReports = true;
  }

  state.mapHasInitialFit = true;
  switchView('map', true);
  renderUnifiedMap({ fitBounds: false });

  window.setTimeout(() => {
    if (unifiedMapState.map) {
      unifiedMapState.map.invalidateSize();
      unifiedMapState.map.setView([record.lat, record.lng], 14, { animate: true });
    }
    if (kind === 'cleanup') {
      showCleanupMapDetail(els.mapBottomSheet, record, { privacyMode: true });
    } else {
      showReportMapDetail(els.mapBottomSheet, record);
    }
  }, 80);
}

function startCleanupFromResolvedReport(report) {
  if (!report) return;
  hideMapDetail(els.mapBottomSheet);
  resetCleanupForm();
  setNewEntryMode('cleanup');

  state.linkedReport = {
    id: report.id,
    reporter: String(report.nome || '').trim()
  };

  if (report.lat !== null && report.lng !== null) {
    state.location = { lat: report.lat, lng: report.lng, source: 'manual' };
    updateLocationUI();
  }
  els.fieldLuogo.value = report.luogo || '';
  els.fieldDatetime.value = toDatetimeLocalValue(new Date());
  const shortDesc = report.descrizione ? report.descrizione.slice(0, 140) : '';
  els.fieldNote.value = shortDesc ? `Pulizia da segnalazione: ${shortDesc}` : 'Pulizia da segnalazione risolta';

  switchView('new', true);
  const repName = state.linkedReport.reporter;
  const meLower = (state.auth?.nome || '').trim().toLowerCase();
  const isOtherReporter = repName && repName.toLowerCase() !== meLower;
  showToast(
    isOtherReporter
      ? `Registra i rifiuti raccolti: i benefici andranno sia a te sia a ${repName}.`
      : `Registra i rifiuti raccolti: l'impatto verrà accreditato a ${state.auth?.nome || 'te'}.`,
    'info'
  );
}

async function handleResolveReport(report, btnEl) {
  if (!state.auth || !report?.id) return;
  const idleHtml = 'Segna risolta';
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
    if (state.activeView === 'map') {
      showReportMapDetail(els.mapBottomSheet, updatedReport);
    }
    soundFx.playSaveCleanup();
    showToast('Segnalazione risolta!', 'success');
    refreshCleanups({ silent: true });

    // Offri a chi ha raccolto di registrare subito la raccolta a proprio nome (attribuzione merito corretta)
    state.lastResolvedReport = updatedReport;
    const repName = String(report.nome || '').trim();
    const isOther = repName && repName.toLowerCase() !== state.auth.nome.trim().toLowerCase();
    els.resolveReportCollectorText.textContent = isOther
      ? `Hai raccolto tu questi rifiuti? Registrando ora la raccolta, i benefici (kg, CO₂e e acqua) saranno accreditati sia a te (${state.auth.nome}) sia a ${repName} (contati una sola volta in Community).`
      : `Hai raccolto tu questi rifiuti? Registrando ora la raccolta, l'impatto (kg, CO₂e e acqua) verrà accreditato al tuo profilo (${state.auth.nome}).`;
    els.resolveReportDialog.showModal();
    syncScrollLock();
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
      focusItemOnMap({ kind: 'report', record: r });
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

  const meKey = (state.auth?.nome || '').trim().toLowerCase();
  const isMine = Boolean(meKey) && String(r.nome || '').trim().toLowerCase() === meKey;
  if (isMine) {
    const deleteBtn = document.createElement('button');
    deleteBtn.type = 'button';
    deleteBtn.className = 'btn btn--danger-subtle btn--sm';
    deleteBtn.innerHTML = `${SVG_TRASH}<span>Elimina</span>`;
    deleteBtn.addEventListener('click', () => openDeleteReportDialog(r));
    footer.append(deleteBtn);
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
    ...visible.map((r) => renderReportListItem(r, { privacyMode: false, allowMapFocus: true }))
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

const SVG_PODIUM_MEDAL = '<svg class="leader-rank__svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 2h8l-1.5 6h-5L8 2Z"/><circle cx="12" cy="15" r="5.5"/></svg>';

const MATERIAL_CATEGORY_SVGS = {
  plastica: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 2h6v2H9z"/><path d="M10 4v2.1L7.6 8.9A2 2 0 0 0 7 10.3V20a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2v-9.7a2 2 0 0 0-.6-1.4L14 6.1V4"/><path d="M7.5 13h9"/><path d="M7.5 16.8h9"/></svg>',
  alluminio: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 6.5C7 5.1 9.2 4 12 4s5 1.1 5 2.5v11c0 1.4-2.2 2.5-5 2.5s-5-1.1-5-2.5v-11Z"/><path d="M7 6.5C7 7.9 9.2 9 12 9s5-1.1 5-2.5"/><path d="M10.2 6.4h3.6"/></svg>',
  altro_metallo: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3l7.5 4.3v9.4L12 21l-7.5-4.3V7.3L12 3Z"/><circle cx="12" cy="12" r="3.4"/></svg>',
  vetro: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10 2h4"/><path d="M10.5 2v5.1c0 .9-.4 1.7-1.1 2.2l-1.2.9A2.6 2.6 0 0 0 7 12.4V20a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2v-7.6a2.6 2.6 0 0 0-1.2-2.2l-1.2-.9c-.7-.5-1.1-1.3-1.1-2.2V2"/></svg>',
  mozziconi: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 16.5L15.4 10l2.1 3.8L5.1 20.3L3 16.5Z"/><path d="M8.1 13.8l2.1 3.8"/><path d="M17.4 10.6c1-.8 1-2.2 0-3"/><path d="M20.2 9.4c.9-.7.9-1.9 0-2.6"/></svg>',
  indifferenziato: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 5l1.5 2.5h3L15 5l-1.8-2h-2.4L9 5Z"/><path d="M10.5 7.5C7 9 5.5 12.2 5.5 15.5A5.5 5.5 0 0 0 11 21h2a5.5 5.5 0 0 0 5.5-5.5c0-3.3-1.5-6.5-5-8"/></svg>'
};

/**
 * Formatta un timestamp in tempo relativo in italiano basato sui giorni di calendario locali
 * (es. ieri alle 23:00 rispetto a oggi alle 09:00 -> "Ieri").
 */
function formatRelativeTimeIt(timestamp, nowDate = new Date()) {
  const d = new Date(timestamp);
  if (Number.isNaN(d.getTime())) return formatDateTime(timestamp);

  const startOfNow = new Date(nowDate.getFullYear(), nowDate.getMonth(), nowDate.getDate());
  const startOfDate = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const calendarDays = Math.round((startOfNow.getTime() - startOfDate.getTime()) / 86400000);
  const diffMs = nowDate.getTime() - d.getTime();

  if (calendarDays < 0 || diffMs < 60000) {
    return 'Adesso';
  }
  if (calendarDays === 0) {
    const diffMin = Math.floor(diffMs / 60000);
    if (diffMin < 60) {
      return `${diffMin} min fa`;
    }
    const diffHours = Math.floor(diffMs / 3600000);
    return diffHours === 1 ? '1 ora fa' : `${diffHours} ore fa`;
  }
  if (calendarDays === 1) {
    return 'Ieri';
  }
  if (calendarDays <= 6) {
    return `${calendarDays} giorni fa`;
  }
  if (calendarDays <= 29) {
    const weeks = Math.floor(calendarDays / 7);
    return weeks === 1 ? '1 settimana fa' : `${weeks} settimane fa`;
  }
  if (calendarDays <= 364) {
    const months = Math.max(1, Math.floor(calendarDays / 30));
    return months === 1 ? '1 mese fa' : `${months} mesi fa`;
  }
  const years = Math.max(1, Math.floor(calendarDays / 365));
  return years === 1 ? '1 anno fa' : `${years} anni fa`;
}

/**
 * Estrae fino alle prime `maxCount` categorie realmente presenti in una raccolta,
 * ordinate in modo decrescente per peso categoria (fallback su numero pezzi).
 */
function getTopCleanupMaterials(cleanup, maxCount = 3) {
  const kgMap = cleanup?.kgByCategory && typeof cleanup.kgByCategory === 'object' ? cleanup.kgByCategory : {};
  const items = [];
  for (const key of IMPACT_CONFIG.CATEGORIES) {
    const kg = Math.max(0, Number(kgMap[key]) || 0);
    const pieces = Math.max(0, Number(cleanup?.[key]) || 0);
    if (kg > 0 || pieces > 0) {
      items.push({
        key,
        label: IMPACT_CONFIG.CATEGORY_LABELS[key] || key,
        kg,
        pieces
      });
    }
  }
  items.sort((a, b) => b.kg - a.kg || b.pieces - a.pieces);
  return items.slice(0, maxCount);
}

function buildMaterialClusterEl(cleanup) {
  const top = getTopCleanupMaterials(cleanup, 3);
  const effective = top.length > 0
    ? top
    : [{ key: 'indifferenziato', label: 'Rifiuti raccolti', kg: Number(cleanup?.peso_kg) || 0, pieces: 0 }];

  const cluster = document.createElement('div');
  cluster.className = 'mat-cluster';

  const makeIconSpan = (item, rank) => {
    const sp = document.createElement('span');
    sp.className = `mat-cluster__icon mat-cluster__icon--rank-${rank} mat-tone--${item.key}`;
    sp.setAttribute('role', 'img');
    sp.setAttribute('title', item.label);
    sp.setAttribute('aria-label', item.label);
    sp.innerHTML = MATERIAL_CATEGORY_SVGS[item.key] || MATERIAL_CATEGORY_SVGS.indifferenziato;
    return sp;
  };

  cluster.append(makeIconSpan(effective[0], 1));

  if (effective.length > 1) {
    const sec = document.createElement('div');
    sec.className = 'mat-cluster__secondary';
    sec.append(makeIconSpan(effective[1], 2));
    if (effective.length > 2) {
      sec.append(makeIconSpan(effective[2], 3));
    }
    cluster.append(sec);
  }

  return cluster;
}

function renderContributorsList(allCleanups, communityTotalKg) {
  const map = new Map();
  for (const c of allCleanups) {
    const key = c.nome.trim().toLowerCase();
    const prev = map.get(key) || {
      nome: c.nome,
      kg: 0,
      co2: 0,
      count: 0,
      water: 0
    };
    prev.kg += c.peso_kg;
    prev.co2 += Math.max(0, Number(c.co2_kg) || 0);
    prev.count += 1;
    prev.water += c.acqua_litri;
    map.set(key, prev);
  }

  const contributors = [...map.values()].sort(
    (a, b) => b.kg - a.kg || b.co2 - a.co2 || b.count - a.count || a.nome.localeCompare(b.nome, 'it')
  );
  const maxKg = contributors[0]?.kg || 1;
  const meKey = (state.auth?.nome || '').trim().toLowerCase();

  els.communityMembersCount.textContent =
    `${contributors.length} ${contributors.length === 1 ? 'partecipante' : 'partecipanti'}`;

  if (contributors.length === 0) {
    state.communityContributorsExpanded = false;
    if (els.communityContributorsFooter) els.communityContributorsFooter.hidden = true;
    const li = document.createElement('li');
    li.className = 'empty-state';
    li.textContent =
      state.impactTimeFilter === 'all'
        ? 'Nessuna raccolta ancora registrata nella community.'
        : 'Nessuna raccolta registrata in questo periodo.';
    els.communityContributorsList.replaceChildren(li);
    return;
  }

  if (contributors.length < 4) {
    state.communityContributorsExpanded = false;
  }
  const visibleLimit = state.communityContributorsExpanded ? 5 : 3;

  const buildLeaderRow = (entry, rank, { isPinnedMe = false } = {}) => {
    const isMe = Boolean(meKey) && entry.nome.trim().toLowerCase() === meKey;
    const li = document.createElement('li');
    const rankCls = rank <= 3 ? `leader-row--rank-${rank}` : '';
    const meCls = isMe ? 'leader-row--me' : '';
    const pinCls = isPinnedMe ? 'leader-row--pinned-me' : '';
    li.className = `leader-row ${rankCls} ${meCls} ${pinCls}`.replace(/\s+/g, ' ').trim();
    li.dataset.rank = String(rank);

    const top = document.createElement('div');
    top.className = 'leader-row__top';

    const who = document.createElement('div');
    who.className = 'leader-row__who';

    const rankEl = document.createElement('span');
    rankEl.className = rank <= 3
      ? `leader-rank leader-rank--${rank} leader-rank--medal`
      : 'leader-rank tnum';
    rankEl.setAttribute('aria-label', `${rank}° posto`);
    if (rank <= 3) {
      rankEl.innerHTML = `${SVG_PODIUM_MEDAL}<span class="leader-rank__num tnum">${rank}°</span>`;
    } else {
      rankEl.textContent = `${rank}°`;
    }

    const identity = document.createElement('div');
    identity.className = 'leader-row__identity';

    const nameLine = document.createElement('div');
    nameLine.className = 'leader-row__name-line';

    const nameEl = document.createElement('span');
    nameEl.className = 'leader-row__name';
    nameEl.textContent = entry.nome;
    nameEl.title = entry.nome;
    nameLine.append(nameEl);

    if (isMe) {
      const meTag = document.createElement('span');
      meTag.className = 'leader-row__me-tag';
      meTag.textContent = 'Tu';
      nameLine.append(meTag);
    }

    const subParts = [`${entry.count} ${entry.count === 1 ? 'uscita' : 'uscite'}`];
    if (entry.co2 > 0) subParts.push(formatCo2Delta(entry.co2, { smart: true }));
    if (entry.water > 0) subParts.push(`~${formatWaterDisplay(entry.water)}`);

    const subEl = document.createElement('div');
    subEl.className = 'leader-row__sub tnum';
    subEl.textContent = subParts.join(' · ');

    identity.append(nameLine, subEl);
    who.append(rankEl, identity);

    const right = document.createElement('div');
    right.className = 'leader-row__right';

    const sharePct = communityTotalKg > 0 ? Math.round((entry.kg / communityTotalKg) * 100) : 0;

    const kgEl = document.createElement('div');
    kgEl.className = 'leader-row__metrics tnum';
    kgEl.textContent = formatKg(entry.kg);
    right.append(kgEl);

    if (sharePct > 0) {
      const shareEl = document.createElement('div');
      shareEl.className = 'leader-row__share tnum';
      shareEl.textContent = `${sharePct}%`;
      right.append(shareEl);
    }

    top.append(who, right);

    const bar = document.createElement('div');
    bar.className = 'leader-bar';
    const fill = document.createElement('div');
    fill.className = 'leader-bar__fill';
    const pct = maxKg > 0 && entry.kg > 0
      ? Math.min(100, Number(((entry.kg / maxKg) * 100).toFixed(1)))
      : 0;
    fill.style.width = `${pct}%`;
    bar.append(fill);

    li.append(top, bar);
    return li;
  };

  const rows = contributors.slice(0, visibleLimit).map((entry, idx) => buildLeaderRow(entry, idx + 1));

  // Se l'utente loggato è fuori dalla fascia visibile (es. 4°/5° quando compressa a 3, oppure ≥ 6°),
  // mostra separatore discreto a puntini e riga evidenziata con posizione reale in fondo.
  const meIndex = meKey
    ? contributors.findIndex((entry) => entry.nome.trim().toLowerCase() === meKey)
    : -1;
  if (meIndex >= visibleLimit) {
    const sep = document.createElement('li');
    sep.className = 'leader-ellipsis-row';
    sep.setAttribute('aria-hidden', 'true');
    sep.innerHTML = '<span class="leader-ellipsis-dots">• • •</span>';
    rows.push(sep, buildLeaderRow(contributors[meIndex], meIndex + 1, { isPinnedMe: true }));
  }

  els.communityContributorsList.replaceChildren(...rows);

  if (els.communityContributorsFooter && els.btnToggleCommunityContributors) {
    if (contributors.length >= 4) {
      els.communityContributorsFooter.hidden = false;
      els.btnToggleCommunityContributors.textContent = state.communityContributorsExpanded
        ? 'Mostra meno'
        : 'Mostra top 5';
      els.btnToggleCommunityContributors.setAttribute(
        'aria-expanded',
        String(state.communityContributorsExpanded)
      );
    } else {
      els.communityContributorsFooter.hidden = true;
    }
  }
}

function buildPinIcon(isMine) {
  return window.L.divIcon({
    className: '',
    html: `<div class="cleanup-pin ${isMine ? 'cleanup-pin--mine' : 'cleanup-pin--group'}"><span class="cleanup-pin__dot"></span></div>`,
    iconSize: [26, 26],
    iconAnchor: [13, 26],
    popupAnchor: [0, -24]
  });
}

function renderHistoryInto({
  listEl,
  countBadgeEl,
  emptyEl,
  cleanups,
  privacyMode = false,
  communityMode = false,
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

  const nowRef = new Date();

  listEl.replaceChildren(
    ...recent.map((c) => {
      const li = document.createElement('li');
      li.className = communityMode ? 'history-item history-item--community' : 'history-item';

      const summaryBtn = document.createElement('button');
      summaryBtn.type = 'button';
      summaryBtn.className = 'history-item__summary-btn';
      summaryBtn.setAttribute('aria-expanded', 'false');

      const exactDateText = formatDateTime(c.timestamp);

      if (communityMode) {
        const row = document.createElement('div');
        row.className = 'comm-rec__row';

        const cluster = buildMaterialClusterEl(c);

        const main = document.createElement('div');
        main.className = 'comm-rec__main';

        const head = document.createElement('div');
        head.className = 'comm-rec__head';

        const userEl = document.createElement('span');
        userEl.className = 'comm-rec__user';
        userEl.textContent = c.nome;
        userEl.title = c.nome;

        const relLabel = formatRelativeTimeIt(c.timestamp, nowRef);
        const timeEl = document.createElement('time');
        timeEl.className = 'comm-rec__time';
        if (c.timestamp) timeEl.dateTime = c.timestamp;
        timeEl.textContent = relLabel;
        timeEl.title = exactDateText;
        timeEl.setAttribute('aria-label', `${relLabel}, ${exactDateText}`);

        head.append(userEl, timeEl);

        const sub = document.createElement('div');
        sub.className = 'comm-rec__sub';

        const placeEl = document.createElement('span');
        placeEl.className = 'comm-rec__place';
        placeEl.textContent = extractComuneForCommunity(c.luogo);

        const chev = document.createElement('span');
        chev.className = 'history-item__chevron';
        chev.setAttribute('aria-hidden', 'true');
        chev.innerHTML = SVG_CHEVRON;

        sub.append(placeEl, chev);
        main.append(head, sub);

        const metrics = document.createElement('div');
        metrics.className = 'comm-rec__metrics';

        const weight = document.createElement('span');
        weight.className = 'history-item__weight tnum';
        weight.textContent = formatKg(c.peso_kg);
        metrics.append(weight);

        if (c.co2_kg > 0) {
          const co2Span = document.createElement('span');
          co2Span.className = 'history-item__co2 tnum';
          co2Span.textContent = formatCo2Delta(c.co2_kg, { smart: true });
          metrics.append(co2Span);
        }
        if (c.acqua_litri > 0) {
          const waterSpan = document.createElement('span');
          waterSpan.className = 'comm-rec__water tnum';
          waterSpan.textContent = `~${formatWaterDisplay(c.acqua_litri)}`;
          metrics.append(waterSpan);
        }

        row.append(cluster, main, metrics);
        summaryBtn.append(row);
      } else {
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
        co2Span.textContent = formatCo2Delta(c.co2_kg);

        right.append(weight, co2Span);
        top.append(place, right);

        const metaRow = document.createElement('div');
        metaRow.className = 'history-item__meta-row';

        const meta = document.createElement('p');
        meta.className = 'history-item__meta';
        meta.textContent = privacyMode
          ? `${c.nome} · ${exactDateText}`
          : exactDateText;

        const chev = document.createElement('span');
        chev.className = 'history-item__chevron';
        chev.innerHTML = `<span>Dettagli</span>${SVG_CHEVRON}`;

        metaRow.append(meta, chev);
        summaryBtn.append(top, metaRow);
      }
      li.append(summaryBtn);

      // Dettagli completi a comparsa (Progressive Disclosure)
      const details = document.createElement('div');
      details.className = 'history-item__details';
      details.hidden = true;

      if (communityMode) {
        const exactP = document.createElement('p');
        exactP.className = 'history-item__exact-date';
        exactP.textContent = `Registrata il ${exactDateText}`;
        details.append(exactP);
      }

      const chips = document.createElement('div');
      chips.className = 'history-item__chips';

      const addChip = (text, extraClass = '') => {
        const span = document.createElement('span');
        span.className = `mini-chip tnum ${extraClass}`.trim();
        span.textContent = text;
        chips.append(span);
      };

      const meLowerItem = (state.auth?.nome || '').trim().toLowerCase();
      const isSharedItem = !privacyMode && isCleanupSharedCreditForMe(c, meLowerItem);
      const canModifyItem = allowActions && isCleanupOwnedByMe(c, meLowerItem);
      if (isSharedItem) {
        addChip(`Da tua segnalazione · raccolto da ${c.nome}`, 'mini-chip--shared');
      }
      if (c.modalita === 'Sacchi' || c.modalita === 'Mista') addChip(c.modalita);
      addChip(`~${formatLiters(c.acqua_litri)} acqua`, 'mini-chip--water');
      if (c.plastica) addChip(`Plastica ${c.plastica}`);
      if (c.alluminio) addChip(`Alluminio ${c.alluminio}`);
      if (c.altro_metallo) addChip(`Altro metallo ${c.altro_metallo}`);
      if (c.vetro) addChip(`Vetro ${c.vetro}`);
      if (c.mozziconi) addChip(`Mozziconi ${c.mozziconi}`);
      if (c.indifferenziato) addChip(`Indiff. ${c.indifferenziato}`);

      details.append(chips);

      const cleanNote = stripReportLinkTag(c.note);
      if (cleanNote) {
        const noteP = document.createElement('p');
        noteP.className = 'history-item__note';
        noteP.textContent = cleanNote;
        details.append(noteP);
      }

      const hasMapBtn = c.lat !== null && c.lng !== null && window.L;
      if (hasMapBtn || canModifyItem) {
        const footer = document.createElement('div');
        footer.className = 'history-item__footer';

        if (hasMapBtn) {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'btn btn--secondary btn--sm';
          btn.textContent = 'Su mappa';
          btn.addEventListener('click', () => {
            focusItemOnMap({ kind: 'cleanup', record: c });
          });
          footer.append(btn);
        }

        if (canModifyItem) {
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

function getPersonalYearTotals(year = getCurrentCalendarYear()) {
  const targetYear = Number.isInteger(year) ? year : getCurrentCalendarYear();
  const yearMine = filterRecordsByPeriod(getPersonalCleanups(), 'year', targetYear);
  const stats = computeSummaryStats(yearMine);
  return {
    yearCount: yearMine.length,
    avoidedCo2Kg: Math.max(0, stats.totalCo2),
    protectedWaterL: Math.max(0, stats.totalWater)
  };
}

function renderFootprintBreakdown(profileObj) {
  const rawBase = Array.isArray(profileObj?.vociBase) ? [...profileObj.vociBase] : [];
  if (rawBase.length > 0 && !rawBase.some((v) => /beni,\s*servizi|infrastrutture/i.test(String(v?.nome || '')))) {
    rawBase.push({
      nome: 'Beni, servizi e infrastrutture',
      co2KgAnno: IMPACT_CONFIG.ANNUAL_FOOTPRINT.fixedGoodsServicesKgCo2Year,
      notaBreve: 'Stima media annua di consumi, beni e servizi pubblici'
    });
  }
  const extraItems = [
    ...(profileObj?.vociGeneraliExtra || []),
    ...(profileObj?.vociCompensabili || [])
  ];
  const groups = [
    { title: 'Fondamentali annuali (incl. beni e servizi)', items: rawBase },
    { title: 'Altre voci e abitudini extra', items: extraItems }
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
  const resolved = resolveAnnualFootprints(fp);
  const hasProfile = resolved.hasProfile && Boolean(fp?.profilo);

  els.footprintEmptyState.hidden = hasProfile;
  els.footprintFilledState.hidden = !hasProfile;
  if (els.footprintDetailsWrap) {
    els.footprintDetailsWrap.hidden = !hasProfile;
  }

  const currentYear = getCurrentCalendarYear();
  const displayYear = state.impactTimeFilter === 'year' ? state.impactSelectedYear : currentYear;
  const yearStats = getPersonalYearTotals(displayYear);

  const target = getCompensationTarget();
  const targetWaterL = Math.max(1, target.waterLiters);
  const targetCo2Kg = Math.max(1, target.co2Kg);

  // Due tracce indipendenti:
  // 1) Fiume -> Acqua grigia protetta
  const waterRawPct = (yearStats.protectedWaterL / targetWaterL) * 100;
  const waterLabelPct = Math.max(0, Math.round(waterRawPct));

  // 2) Indicatore separato -> CO2e evitata
  const co2RawPct = (yearStats.avoidedCo2Kg / targetCo2Kg) * 100;
  const co2LabelPct = Math.max(0, Math.round(co2RawPct));

  renderFootprintSpeciesBadge(Math.min(100, Math.max(waterLabelPct, co2LabelPct)));

  // Due tracce indipendenti:
  // 1) In alto -> Ramo vivo/rinsecchito per CO₂e evitata
  if (els.footprintCo2ProgressLabel) {
    els.footprintCo2ProgressLabel.textContent = `CO₂e evitata · ${target.label} (${displayYear})`;
  }
  if (els.footprintCo2ProgressPct) {
    els.footprintCo2ProgressPct.textContent = `${co2LabelPct}%`;
  }
  if (els.footprintCo2TargetSub) {
    els.footprintCo2TargetSub.textContent = `${formatCo2Smart(yearStats.avoidedCo2Kg)} su ${formatTonnesOrKgCo2(targetCo2Kg)}`;
  }
  renderBranchProgress(els.footprintCo2ProgressBar, co2RawPct, { idPrefix: 'personal-co2' });

  // 2) Sotto -> Fiume sinuoso per Acqua grigia protetta
  els.footprintProgressLabel.textContent = `Acqua grigia · ${target.label} (${displayYear})`;
  els.footprintProgressPct.textContent = `${waterLabelPct}%`;
  if (els.footprintWaterTargetSub) {
    els.footprintWaterTargetSub.textContent = `~${formatWaterDisplay(yearStats.protectedWaterL)} su ~${formatWaterDisplay(targetWaterL)}`;
  }
  renderRiverProgress(els.footprintProgressBar, waterRawPct, { idPrefix: 'personal-water', tone: 'water' });

  if (waterRawPct >= 100) {
    triggerGoalCelebrationOnce(`personal-water-${target.key}-${displayYear}`, els.personalFootprintCard);
  }
  if (co2RawPct >= 100) {
    triggerGoalCelebrationOnce(`personal-co2-${target.key}-${displayYear}`, els.personalFootprintCard);
  }

  if (!hasProfile) return;

  els.footprintTotalVal.textContent = `~${formatTonnesOrKgCo2(resolved.totalCo2Kg)} / anno`;
  if (els.footprintTotalSub) {
    els.footprintTotalSub.textContent = `Include +${formatInt(IMPACT_CONFIG.ANNUAL_FOOTPRINT.fixedGoodsServicesKgCo2Year)} kg beni e servizi`;
  }
  if (els.footprintCompLabel) {
    els.footprintCompLabel.textContent = 'Impronta idrica grigia';
  }
  els.footprintCompVal.textContent = `~${formatLiters(resolved.totalWaterL)} / anno`;
  if (els.footprintCompSub) {
    els.footprintCompSub.textContent = 'Indice convenzionale';
  }

  const aiFootprint = calculateAiFootprint(fp.chiamateIA || 0);
  const metaParts = [];
  if (fp.dataAggiornamento) {
    metaParts.push(`Aggiornata il ${formatDateTime(fp.dataAggiornamento)}`);
  }
  if (fp.chiamateIA > 0) {
    metaParts.push(`IA impronta (informativa): ${fp.chiamateIA} ${fp.chiamateIA === 1 ? 'chiamata' : 'chiamate'} (${formatCo2Grams(aiFootprint.co2Grams)} · ${formatWaterMl(aiFootprint.waterMl)})`);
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
    `Fondamentali: ~${formatTonnesOrKgCo2(base.totaleBaseKgAnno)}/anno (incl. +${formatInt(IMPACT_CONFIG.ANNUAL_FOOTPRINT.fixedGoodsServicesKgCo2Year)} kg beni/servizi) · ~${formatLiters(base.totaleAcquaGrigiaLAnno)}/anno acqua grigia`;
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
    const resolved = resolveAnnualFootprints(state.footprintProfile);
    els.footprintNoteRecap.textContent =
      `Profilo attuale: ~${formatTonnesOrKgCo2(resolved.totalCo2Kg)} / anno · Impronta idrica grigia: ~${formatLiters(resolved.totalWaterL)} / anno`;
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

/* ==========================================================================
   Onboarding Post-Registrazione (Step A: Benvenuto -> Step B: Impronta -> Step C: Tour)
   ========================================================================== */

function readOnboardingMap() {
  try {
    const raw = localStorage.getItem(STORAGE_ONBOARDING_KEY);
    const parsed = raw ? JSON.parse(raw) : null;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function getOnboardingStepForUser(nome) {
  const key = String(nome || '').trim().toLowerCase();
  if (!key) return null;
  const map = readOnboardingMap();
  return map[key] || null;
}

function setOnboardingStepForUser(nome, step) {
  const key = String(nome || '').trim().toLowerCase();
  if (!key) return;
  try {
    const map = readOnboardingMap();
    if (!step) {
      delete map[key];
    } else {
      map[key] = step;
    }
    localStorage.setItem(STORAGE_ONBOARDING_KEY, JSON.stringify(map));
  } catch {
    // Storage non disponibile
  }
}

function openOnboardingWelcome() {
  if (!state.auth || !els.onboardingWelcomeDialog) return;
  const userName = String(state.auth.nome || '').trim();
  if (els.onboardingWelcomeTitle) {
    els.onboardingWelcomeTitle.textContent = userName
      ? `Benvenuto in Natura Pulita, ${userName}!`
      : 'Benvenuto in Natura Pulita!';
  }
  if (!els.onboardingWelcomeDialog.open) {
    els.onboardingWelcomeDialog.showModal();
  }
  syncScrollLock();
}

function resumeOnboardingIfPending() {
  if (!state.auth || state.tourActive) return;
  const step = getOnboardingStepForUser(state.auth.nome);
  if (step !== 'welcome' && step !== 'footprint') return;
  // Se l'impronta è già stata salvata (es. su un altro dispositivo), non bloccare mai l'utente
  if (state.footprintProfile?.profilo) {
    setOnboardingStepForUser(state.auth.nome, 'done');
    return;
  }
  if (els.onboardingWelcomeDialog?.open || els.footprintDialog?.open) return;
  if (step === 'welcome') {
    openOnboardingWelcome();
  } else if (step === 'footprint') {
    openFootprintDialog({ mandatory: true });
  }
}

function openFootprintDialog({ mandatory = false } = {}) {
  if (!state.auth) return;
  const isMandatory = mandatory === true;
  const hasProfile = Boolean(state.footprintProfile?.profilo);
  state.footprintPendingAiCalls = 0;
  state.footprintMandatoryOnboarding = isMandatory;

  hideFootprintClarifyBoxes();
  els.footprintFullFeedback.hidden = true;
  els.footprintNoteFeedback.hidden = true;
  els.fieldFootprintNote.value = '';
  populateFootprintFullFormFromProfile(state.footprintProfile);

  if (els.btnCloseFootprint) {
    els.btnCloseFootprint.hidden = isMandatory;
  }
  if (els.footprintOnboardingNotice) {
    els.footprintOnboardingNotice.hidden = !isMandatory;
  }
  els.footprintDialog.classList.toggle('modal--mandatory-onboarding', isMandatory);

  els.footprintDialogTitle.textContent = isMandatory
    ? 'Imposta la tua impronta'
    : (hasProfile ? 'Aggiorna la tua impronta' : 'Calcola la tua impronta');

  setFootprintDialogTab(!isMandatory && hasProfile ? 'note' : 'full');

  if (!els.footprintDialog.open) {
    els.footprintDialog.showModal();
  }
  syncScrollLock();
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
    const wasMandatoryOnboarding = state.footprintMandatoryOnboarding;
    if (res.profilo) {
      state.footprintProfile = res.profilo;
      saveCachedFootprint(res.profilo);
    }
    if (wasMandatoryOnboarding) {
      state.footprintMandatoryOnboarding = false;
      setOnboardingStepForUser(state.auth.nome, 'done');
      if (els.btnCloseFootprint) els.btnCloseFootprint.hidden = false;
      if (els.footprintOnboardingNotice) els.footprintOnboardingNotice.hidden = true;
      els.footprintDialog.classList.remove('modal--mandatory-onboarding');
    }
    renderPersonalFootprintCard();
    els.footprintDialog.close();
    syncScrollLock();
    showToast('La tua impronta annuale è stata salvata!', 'success');
    if (wasMandatoryOnboarding) {
      window.setTimeout(() => {
        startGuidedTour();
      }, 260);
    }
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

function resetSessionToAuthScreen() {
  hideMapDetail(els.mapBottomSheet);
  state.footprintMandatoryOnboarding = false;
  if (els.onboardingWelcomeDialog?.open) els.onboardingWelcomeDialog.close();
  if (els.footprintDialog?.open) els.footprintDialog.close();
  if (els.btnCloseFootprint) els.btnCloseFootprint.hidden = false;
  if (els.footprintOnboardingNotice) els.footprintOnboardingNotice.hidden = true;
  els.footprintDialog?.classList.remove('modal--mandatory-onboarding');
  clearAuth();
  state.impactScope = 'me';
  state.impactTimeFilter = 'all';
  state.impactSelectedYear = getCurrentCalendarYear();
  state.personalHistoryExpanded = false;
  state.personalReportsExpanded = false;
  state.communityContributorsExpanded = false;
  state.mapFilters = { cleanups: true, openReports: true, resolvedReports: true, onlyMine: false };
  state.mapHasInitialFit = false;
  state.hasSyncedInitialData = false;
  resetCleanupForm();
  resetReportForm();
  state.authMode = 'login';
  if (els.loginNome) els.loginNome.value = '';
  if (els.loginPin) els.loginPin.value = '';
  if (els.signupPasswordConfirm) els.signupPasswordConfirm.value = '';
  showAuthScreen();
  syncScrollLock();
}

const DELETE_ACCOUNT_PHRASE = 'io odio la natura';

function isDeleteAccountPhraseValid() {
  return String(els.inputDeleteAccountPhrase?.value || '').trim().toLowerCase() === DELETE_ACCOUNT_PHRASE;
}

function openDeleteAccountDialog() {
  if (!state.auth || !els.deleteAccountDialog) return;
  if (els.accountDialog?.open) els.accountDialog.close();
  if (els.inputDeleteAccountPhrase) {
    els.inputDeleteAccountPhrase.value = '';
    els.inputDeleteAccountPhrase.disabled = false;
  }
  if (els.btnConfirmDeleteAccount) {
    els.btnConfirmDeleteAccount.disabled = true;
  }
  if (els.btnCancelDeleteAccount) {
    els.btnCancelDeleteAccount.disabled = false;
  }
  if (els.btnCloseDeleteAccount) {
    els.btnCloseDeleteAccount.disabled = false;
  }
  if (els.deleteAccountError) {
    els.deleteAccountError.textContent = '';
    els.deleteAccountError.hidden = true;
  }
  els.deleteAccountDialog.showModal();
  syncScrollLock();
  els.inputDeleteAccountPhrase?.focus();
}

function closeDeleteAccountDialog() {
  if (els.deleteAccountDialog?.open) {
    els.deleteAccountDialog.close();
  }
  syncScrollLock();
}

async function handleDeleteAccountSubmit(event) {
  event.preventDefault();
  if (!state.auth || !isDeleteAccountPhraseValid()) return;

  const idleHtml = 'Elimina definitivamente';
  setButtonLoading(els.btnConfirmDeleteAccount, true, 'Elimino...', idleHtml);
  if (els.btnCancelDeleteAccount) els.btnCancelDeleteAccount.disabled = true;
  if (els.btnCloseDeleteAccount) els.btnCloseDeleteAccount.disabled = true;
  if (els.inputDeleteAccountPhrase) els.inputDeleteAccountPhrase.disabled = true;
  if (els.deleteAccountError) els.deleteAccountError.hidden = true;

  try {
    const deletedUserName = state.auth.nome;
    await deleteAccount({
      nome: state.auth.nome,
      password: state.auth.password,
      confirmationPhrase: els.inputDeleteAccountPhrase.value.trim()
    });
    setOnboardingStepForUser(deletedUserName, null);
    markQuickAddUsedForUser(deletedUserName, false);
    closeDeleteAccountDialog();
    resetSessionToAuthScreen();
    showToast('Account e dati eliminati definitivamente.', 'success');
    els.loginNome?.focus();
  } catch (err) {
    if (els.deleteAccountError) {
      els.deleteAccountError.textContent =
        err?.message || 'Errore di rete: impossibile completare l’eliminazione. Il tuo account non è stato modificato.';
      els.deleteAccountError.hidden = false;
    }
    showToast(err?.message || 'Impossibile eliminare l’account. Riprova.', 'error');
  } finally {
    setButtonLoading(els.btnConfirmDeleteAccount, false, '', idleHtml);
    if (els.btnCancelDeleteAccount) els.btnCancelDeleteAccount.disabled = false;
    if (els.btnCloseDeleteAccount) els.btnCloseDeleteAccount.disabled = false;
    if (els.inputDeleteAccountPhrase) els.inputDeleteAccountPhrase.disabled = false;
    if (els.btnConfirmDeleteAccount) {
      els.btnConfirmDeleteAccount.disabled = !isDeleteAccountPhraseValid();
    }
  }
}

let quickAddCloseTimer = 0;

function getQuickAddTotalCount() {
  return Object.values(state.quickAddCounts).reduce((sum, n) => sum + (Number(n) || 0), 0);
}

function syncQuickAddUI({ bumpedKey = null } = {}) {
  if (els.quickAddItems) {
    els.quickAddItems.querySelectorAll('[data-quick-item]').forEach((card) => {
      const key = card.dataset.quickItem;
      const qty = Math.max(0, Math.round(Number(state.quickAddCounts[key]) || 0));
      const active = qty >= 1;
      card.setAttribute('aria-pressed', String(active));

      const countEl = card.querySelector('.quick-item-card__count');
      const resetEl = card.querySelector('.quick-item-card__reset');
      if (countEl) {
        countEl.textContent = String(qty);
        countEl.hidden = !active;
        if (bumpedKey === key && active && !prefersReducedMotion()) {
          countEl.classList.remove('is-pop');
          void countEl.offsetWidth;
          countEl.classList.add('is-pop');
        }
      }
      if (resetEl) {
        resetEl.hidden = !active;
      }
      if (bumpedKey === key && !prefersReducedMotion()) {
        card.classList.remove('is-bump');
        void card.offsetWidth;
        card.classList.add('is-bump');
      }
    });
  }

  const total = getQuickAddTotalCount();
  if (els.btnQuickAddSave) {
    els.btnQuickAddSave.disabled = !(total > 0);
    els.btnQuickAddSave.textContent = total > 0 ? `Salva (${total})` : 'Salva';
  }
}

function openQuickAddSheet() {
  if (!state.auth || state.tourActive || !els.quickAddDialog) return;
  markQuickAddUsedForUser(state.auth.nome, true);
  triggerNavZapBurst();
  window.clearTimeout(quickAddCloseTimer);
  quickAddCloseTimer = 0;
  state.quickAddCounts = {};
  syncQuickAddUI();

  els.quickAddDialog.classList.remove('is-closing', 'is-open');
  if (!els.quickAddDialog.open) {
    els.quickAddDialog.showModal();
  }
  syncScrollLock();

  if (prefersReducedMotion()) {
    els.quickAddDialog.classList.add('is-open');
  } else {
    window.requestAnimationFrame(() => {
      window.requestAnimationFrame(() => {
        if (els.quickAddDialog?.open) {
          els.quickAddDialog.classList.add('is-open');
        }
      });
    });
  }
}

function closeQuickAddSheet() {
  if (!els.quickAddDialog?.open) {
    syncScrollLock();
    return;
  }
  window.clearTimeout(quickAddCloseTimer);
  if (prefersReducedMotion()) {
    els.quickAddDialog.classList.remove('is-open', 'is-closing');
    els.quickAddDialog.close();
    syncScrollLock();
    return;
  }
  els.quickAddDialog.classList.remove('is-open');
  els.quickAddDialog.classList.add('is-closing');
  quickAddCloseTimer = window.setTimeout(() => {
    quickAddCloseTimer = 0;
    if (els.quickAddDialog?.open) {
      els.quickAddDialog.close();
    }
    els.quickAddDialog?.classList.remove('is-closing');
    syncScrollLock();
  }, 205);
}

function handleQuickAddSave() {
  if (!state.auth) return;
  const qa = calculateQuickAdd(state.quickAddCounts);
  if (qa.entries.length === 0) return;

  const noteItems = qa.entries.map((e) => `${e.qty}× ${e.label}`).join(', ');
  const toastItems = qa.entries.map((e) => `+${e.qty} ${e.label}`).join(', ');

  const data = {
    dataOra: new Date().toISOString(),
    latitudine: null,
    longitudine: null,
    luogo: 'Aggiunta rapida',
    pesoKg: qa.peso_kg,
    plasticaPz: qa.pieces.plastica,
    alluminioPz: qa.pieces.alluminio,
    altroMetalloPz: qa.pieces.altro_metallo,
    vetroPz: qa.pieces.vetro,
    mozziconiPz: qa.pieces.mozziconi,
    indifferenziatoPz: qa.pieces.indifferenziato,
    plasticaKg: qa.kgByCategory.plastica,
    alluminioKg: qa.kgByCategory.alluminio,
    altroMetalloKg: qa.kgByCategory.altro_metallo,
    vetroKg: qa.kgByCategory.vetro,
    mozziconiKg: qa.kgByCategory.mozziconi,
    indifferenziatoKg: qa.kgByCategory.indifferenziato,
    co2RisparmiataKg: qa.impact.co2_kg,
    acquaSalvataLitri: qa.impact.acqua_litri,
    chiamateIA: 0,
    modalita: 'QuickAdd',
    note: `Aggiunta rapida: ${noteItems}`
  };

  const tempId = `QA-${Date.now()}`;
  const optimisticRecord = normalizeCleanupRecord({
    ...data,
    ID: tempId,
    Utente: state.auth.nome
  });

  state.cleanups = [optimisticRecord, ...state.cleanups];
  saveCachedCleanups(state.cleanups);
  renderImpactView();
  syncNavHintBubbles();
  state.quickAddCounts = {};
  closeQuickAddSheet();
  soundFx.playSaveCleanup();
  spawnTouchParticles(els.navBtnNew, 'emerald', 8);
  showToast(toastItems, 'success');

  // Sincronizza subito in background con Google Sheets (senza bloccare l'UX)
  saveCleanup({
    nome: state.auth.nome,
    password: state.auth.password,
    data
  })
    .then((savedRes) => {
      if (savedRes?.id) {
        state.cleanups = state.cleanups.map((c) =>
          c.id === tempId ? { ...c, id: String(savedRes.id) } : c
        );
        saveCachedCleanups(state.cleanups);
      }
      refreshCleanups({ silent: true });
    })
    .catch((err) => {
      console.warn('Sync aggiunta rapida non riuscita:', err);
    });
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
  syncThemeUI();
  syncDifficultyUI();
  refreshGpsPermissionStatus();

  if (!els.accountDialog.open) {
    els.accountDialog.showModal();
  }
  syncScrollLock();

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
  const oldPin = state.auth.password;
  const newPin = els.inputNewPin.value.trim();
  const confirmPin = els.inputConfirmNewPin.value.trim();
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
      state.hasSyncedInitialData = true;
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
      // Flusso di onboarding automatico (Step A -> Step B -> Step C) SOLO alla registrazione di un nuovo account
      if (isSignup) {
        setOnboardingStepForUser(state.auth.nome, 'welcome');
        window.setTimeout(() => {
          openOnboardingWelcome();
        }, 240);
      }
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

  if (els.themeSelector) {
    els.themeSelector.querySelectorAll('[data-theme-choice]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const choice = btn.dataset.themeChoice === 'light' ? 'light' : 'dark';
        if (state.theme === choice) return;
        applyTheme(choice, { save: true });
        soundFx.playTick();
      });
    });
  }

  if (els.difficultySelector) {
    hydrateSpeciesCards();
    els.difficultySelector.querySelectorAll('.difficulty-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const lvl = btn.dataset.difficulty;
        if (!lvl || !DIFFICULTY_META[lvl]) return;
        // Breve mossa speciale one-shot sulla silhouette articolata scelta
        btn.classList.remove('is-greet');
        void btn.offsetWidth;
        btn.classList.add('is-greet');
        window.setTimeout(() => btn.classList.remove('is-greet'), 940);

        if (lvl === state.difficulty) return;
        soundFx.playTick();
        saveDifficultyPref(lvl);
        const m = DIFFICULTY_META[lvl];
        showToast(`Sfida impostata: ${m.species} (${m.label}).`, 'success');
      });
    });
  }

  if (els.footprintSpeciesBtn) {
    els.footprintSpeciesBtn.addEventListener('click', () => {
      triggerHabitatSpecialMove();
    });
  }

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

  if (els.btnOpenDeleteAccount) {
    els.btnOpenDeleteAccount.addEventListener('click', () => {
      soundFx.playTick();
      openDeleteAccountDialog();
    });
  }
  if (els.btnCloseDeleteAccount) {
    els.btnCloseDeleteAccount.addEventListener('click', closeDeleteAccountDialog);
  }
  if (els.btnCancelDeleteAccount) {
    els.btnCancelDeleteAccount.addEventListener('click', closeDeleteAccountDialog);
  }
  if (els.deleteAccountDialog) {
    els.deleteAccountDialog.addEventListener('close', syncScrollLock);
    els.deleteAccountDialog.addEventListener('click', (e) => {
      if (e.target === els.deleteAccountDialog && !els.btnCancelDeleteAccount?.disabled) {
        closeDeleteAccountDialog();
      }
    });
  }
  if (els.inputDeleteAccountPhrase) {
    els.inputDeleteAccountPhrase.addEventListener('input', () => {
      if (els.btnConfirmDeleteAccount) {
        els.btnConfirmDeleteAccount.disabled = !isDeleteAccountPhraseValid();
      }
      if (els.deleteAccountError) {
        els.deleteAccountError.hidden = true;
      }
    });
  }
  if (els.deleteAccountForm) {
    els.deleteAccountForm.addEventListener('submit', handleDeleteAccountSubmit);
  }

  // Delete cleanup confirmation dialog
  els.btnCancelDeleteCleanup.addEventListener('click', () => {
    state.pendingDeleteCleanupId = null;
    els.deleteCleanupDialog.close();
  });
  els.btnConfirmDeleteCleanup.addEventListener('click', confirmDeleteCleanup);

  // Delete report confirmation dialog
  if (els.btnCancelDeleteReport) {
    els.btnCancelDeleteReport.addEventListener('click', closeDeleteReportDialog);
  }
  if (els.btnConfirmDeleteReport) {
    els.btnConfirmDeleteReport.addEventListener('click', confirmDeleteReport);
  }
  if (els.deleteReportDialog) {
    els.deleteReportDialog.addEventListener('close', syncScrollLock);
    els.deleteReportDialog.addEventListener('click', (e) => {
      if (e.target === els.deleteReportDialog && !els.btnCancelDeleteReport?.disabled) {
        closeDeleteReportDialog();
      }
    });
  }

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
    resetSessionToAuthScreen();
    els.loginNome.focus();
  });

  // Bottom Navigation (Impatto | + / Rapida | Mappa) — secondo tap sul fulmine apre Aggiunta rapida
  if (els.btnNavHintFirstGo) {
    els.btnNavHintFirstGo.addEventListener('click', () => {
      soundFx.playTick();
      switchView('new', true);
    });
  }
  if (els.btnNavHintFirstClose) {
    els.btnNavHintFirstClose.addEventListener('click', (e) => {
      e.stopPropagation();
      soundFx.playTick();
      if (state.auth) {
        dismissSessionHint(SESSION_FIRST_HINT_DISMISSED_KEY, state.auth.nome);
      }
      syncNavHintBubbles();
    });
  }
  if (els.btnNavHintQuickGo) {
    els.btnNavHintQuickGo.addEventListener('click', () => {
      soundFx.playTick();
      openQuickAddSheet();
    });
  }
  if (els.btnNavHintQuickClose) {
    els.btnNavHintQuickClose.addEventListener('click', (e) => {
      e.stopPropagation();
      soundFx.playTick();
      if (state.auth) {
        dismissSessionHint(SESSION_QUICK_HINT_DISMISSED_KEY, state.auth.nome);
      }
      syncNavHintBubbles();
    });
  }

  [els.navBtnImpact, els.navBtnNew, els.navBtnMap].forEach((btn) => {
    btn.addEventListener('click', (e) => {
      soundFx.playTick();
      if (btn === els.navBtnNew) {
        spawnTouchParticles(e, 'emerald', 8);
        if (state.activeView === 'new' && !state.tourActive) {
          openQuickAddSheet();
          return;
        }
      }
      switchView(btn.dataset.view, true);
    });
  });

  // Quick Add Floating Card listeners (tap-to-count + reset X + animated close)
  if (els.btnCloseQuickAdd) {
    els.btnCloseQuickAdd.addEventListener('click', closeQuickAddSheet);
  }
  if (els.quickAddDialog) {
    els.quickAddDialog.addEventListener('cancel', (e) => {
      e.preventDefault();
      closeQuickAddSheet();
    });
    els.quickAddDialog.addEventListener('close', syncScrollLock);
    els.quickAddDialog.addEventListener('click', (e) => {
      if (e.target === els.quickAddDialog) closeQuickAddSheet();
    });
  }
  if (els.quickAddItems) {
    els.quickAddItems.querySelectorAll('[data-quick-item]').forEach((card) => {
      const key = card.dataset.quickItem;
      const incrementItem = () => {
        if (!key || !IMPACT_CONFIG.QUICK_ADD_ITEMS[key]) return;
        const curr = Math.max(0, Math.round(Number(state.quickAddCounts[key]) || 0));
        if (curr >= 99) return;
        state.quickAddCounts[key] = curr + 1;
        soundFx.playTick();
        syncQuickAddUI({ bumpedKey: key });
      };
      card.addEventListener('click', incrementItem);
      card.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          incrementItem();
        }
      });

      const resetBtn = card.querySelector('[data-quick-reset]');
      if (resetBtn) {
        resetBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          if (!key) return;
          delete state.quickAddCounts[key];
          soundFx.playTick();
          syncQuickAddUI();
        });
      }
    });
  }
  if (els.btnQuickAddSave) {
    els.btnQuickAddSave.addEventListener('click', handleQuickAddSave);
  }

  // Escape chiude tour guidato o bottom-sheet della mappa unificata
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      if (state.tourActive) {
        stopGuidedTour();
      } else if (els.mapBottomSheet && !els.mapBottomSheet.hidden) {
        hideMapDetail(els.mapBottomSheet);
      }
    }
  });

  // Tour guidato interattivo (avviato solo su richiesta via pulsante ?)
  if (els.btnStartTour) {
    els.btnStartTour.addEventListener('click', (e) => {
      soundFx.playTick();
      spawnTouchParticles(e, 'water', 5);
      openTourIntro();
    });
  }
  if (els.btnCloseTourIntro) {
    els.btnCloseTourIntro.addEventListener('click', closeTourIntro);
  }
  if (els.tourIntroDialog) {
    els.tourIntroDialog.addEventListener('click', (e) => {
      if (e.target === els.tourIntroDialog) closeTourIntro();
    });
  }
  if (els.btnCloseInfoPopover) {
    els.btnCloseInfoPopover.addEventListener('click', closeInfoPopover);
  }
  if (els.infoPopoverDialog) {
    els.infoPopoverDialog.addEventListener('click', (e) => {
      if (e.target === els.infoPopoverDialog) closeInfoPopover();
    });
  }
  document.querySelectorAll('.info-btn[data-info]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      soundFx.playTick();
      openInfoPopover(btn.dataset.info);
    });
  });
  if (els.btnBeginTour) {
    els.btnBeginTour.addEventListener('click', () => {
      soundFx.playTick();
      closeTourIntro();
      startGuidedTour();
    });
  }
  els.tourBackdrop.addEventListener('click', stopGuidedTour);
  els.btnTourSkip.addEventListener('click', stopGuidedTour);
  els.btnTourPrev.addEventListener('click', () => {
    soundFx.playTick();
    goToTourStep(state.tourIndex - 1);
  });
  els.btnTourNext.addEventListener('click', () => {
    soundFx.playTick();
    if (state.tourIndex >= TOUR_STEPS.length - 1) {
      stopGuidedTour();
    } else {
      goToTourStep(state.tourIndex + 1);
    }
  });

  // Entry mode toggle (Raccolta vs Segnalazione)
  els.tabEntryCleanup.addEventListener('click', (e) => { soundFx.playTick(); spawnTouchParticles(e, 'emerald', 5); setNewEntryMode('cleanup'); });
  els.tabEntryReport.addEventListener('click', (e) => { soundFx.playTick(); spawnTouchParticles(e, 'danger', 5); setNewEntryMode('report'); });
  els.btnCancelEdit.addEventListener('click', cancelEditCleanup);

  // Raccolta mista: + Sacco e + Sfuso / Foto nella stessa uscita
  els.btnAddBagEntry.addEventListener('click', (e) => {
    if (state.cleanupEntries.length >= MAX_ENTRIES) {
      showToast(`Massimo ${MAX_ENTRIES} voci per raccolta.`, 'info');
      return;
    }
    soundFx.playTick();
    spawnTouchParticles(e, 'emerald', 5);
    const bag = createEmptyBagEntry();
    state.cleanupEntries.push(bag);
    state.activeEntryId = bag.id;
    renderEntriesList();
    updateLiveImpactPreview();
    els.entriesList.querySelector(`[data-entry-id="${bag.id}"]`)?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  });

  els.btnAddLooseEntry.addEventListener('click', (e) => {
    if (state.cleanupEntries.length >= MAX_ENTRIES) {
      showToast(`Massimo ${MAX_ENTRIES} voci per raccolta.`, 'info');
      return;
    }
    soundFx.playTick();
    spawnTouchParticles(e, 'water', 5);
    const loose = createEmptyLooseEntry();
    state.cleanupEntries.push(loose);
    state.activeEntryId = loose.id;
    renderEntriesList();
    updateLiveImpactPreview();
    els.entriesList.querySelector(`[data-entry-id="${loose.id}"]`)?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  });

  els.btnEstimateAllBags.addEventListener('click', handleEstimateAllBags);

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

  // Reset & salvataggio raccolta mista
  els.btnResetForm.addEventListener('click', () => {
    if (state.newEntryMode === 'report') {
      resetReportForm();
    } else {
      resetCleanupForm();
    }
    showToast('Modulo azzerato.', 'info');
  });

  els.cleanupForm.addEventListener('submit', handleSaveCleanup);

  // Onboarding Step A: Benvenuto post-registrazione (non chiudibile con Escape)
  if (els.onboardingWelcomeDialog) {
    els.onboardingWelcomeDialog.addEventListener('cancel', (e) => {
      e.preventDefault();
    });
  }
  if (els.btnOnboardingStart) {
    els.btnOnboardingStart.addEventListener('click', () => {
      soundFx.playTick();
      if (state.auth) {
        setOnboardingStepForUser(state.auth.nome, 'footprint');
      }
      if (els.onboardingWelcomeDialog?.open) {
        els.onboardingWelcomeDialog.close();
      }
      openFootprintDialog({ mandatory: true });
    });
  }

  // La mia impronta annuale (Personale + Dialog)
  els.btnOpenFootprintStart.addEventListener('click', () => openFootprintDialog({ mandatory: false }));
  els.btnOpenFootprintUpdate.addEventListener('click', () => openFootprintDialog({ mandatory: false }));
  els.btnCloseFootprint.addEventListener('click', () => {
    if (state.footprintMandatoryOnboarding) return;
    els.footprintDialog.close();
  });
  els.footprintDialog.addEventListener('cancel', (e) => {
    if (state.footprintMandatoryOnboarding) {
      e.preventDefault();
    }
  });
  els.footprintDialog.addEventListener('click', (e) => {
    if (e.target === els.footprintDialog && !state.footprintMandatoryOnboarding) {
      els.footprintDialog.close();
    }
  });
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

  // La mia impronta: toggle dettaglio voci con chevron animato
  if (els.btnToggleFootprintDetails && els.footprintDetailsPanel) {
    els.btnToggleFootprintDetails.addEventListener('click', () => {
      const willOpen = els.footprintDetailsPanel.hidden;
      els.footprintDetailsPanel.hidden = !willOpen;
      els.btnToggleFootprintDetails.setAttribute('aria-expanded', String(willOpen));
      soundFx.playTick();
    });
  }

  // Easter egg 0: tocco sulla card Acqua (pesciolini sotto l'onda + bollicine)
  if (els.impactWaterCard) {
    const onWaterTap = () => triggerWaterEasterEgg();
    els.impactWaterCard.addEventListener('click', onWaterTap);
    els.impactWaterCard.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        onWaterTap();
      }
    });
  }

  // Easter egg 1: tocco sull'albero CO2e nella Hero Card
  if (els.impactCo2Card) {
    const onTreeTap = () => triggerTreeEasterEgg(els.impactCo2Card, 'bloom');
    els.impactCo2Card.addEventListener('click', onTreeTap);
    els.impactCo2Card.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        onTreeTap();
      }
    });
  }

  // Easter egg 2: 3 tap rapidi sul logo foglia in header
  if (els.headerBrandLogo) {
    let logoTapCount = 0;
    let logoTapTimer = null;
    els.headerBrandLogo.addEventListener('click', () => {
      logoTapCount += 1;
      window.clearTimeout(logoTapTimer);
      if (logoTapCount >= 3) {
        logoTapCount = 0;
        triggerTreeEasterEgg(els.headerBrandLogo, 'fall');
      } else {
        logoTapTimer = window.setTimeout(() => { logoTapCount = 0; }, 900);
      }
    });
  }

  // Card Equivalenze grafiche: 3 pillole selettore
  if (els.equivPills) {
    els.equivPills.querySelectorAll('.trend-pill').forEach((pill) => {
      pill.addEventListener('click', (e) => {
        const nextTab = pill.dataset.equiv || 'bottles';
        if (nextTab === state.equivTab) return;
        state.equivTab = nextTab;
        soundFx.playTick();
        spawnTouchParticles(e, nextTab === 'water' ? 'water' : 'emerald', 4);
        const isCommunity = state.impactScope === 'community';
        const records = isCommunity ? getFilteredCommunityCleanups() : getFilteredPersonalCleanups();
        renderVisualEquivalences(computeSummaryStats(records));
      });
    });
  }

  // Impatto: Io | Community, Mostra tutte/meno & Time period filter
  els.tabImpactMe.addEventListener('click', (e) => {
    soundFx.playTick();
    spawnTouchParticles(e, 'emerald', 5);
    setImpactScope('me');
  });
  els.tabImpactCommunity.addEventListener('click', (e) => {
    soundFx.playTick();
    spawnTouchParticles(e, 'water', 5);
    setImpactScope('community');
  });

  els.btnTogglePersonalHistory.addEventListener('click', () => {
    state.personalHistoryExpanded = !state.personalHistoryExpanded;
    renderImpactView();
  });
  els.btnTogglePersonalReports.addEventListener('click', () => {
    state.personalReportsExpanded = !state.personalReportsExpanded;
    renderPersonalReportsSection();
  });
  if (els.btnToggleCommunityContributors) {
    els.btnToggleCommunityContributors.addEventListener('click', () => {
      soundFx.playTick();
      state.communityContributorsExpanded = !state.communityContributorsExpanded;
      renderImpactView();
    });
  }

  document.querySelectorAll('.time-filter-bar[data-time-scope="impact"] .time-chip').forEach((chip) => {
    chip.addEventListener('click', (e) => {
      soundFx.playTick();
      spawnTouchParticles(e, 'emerald', 4);
      const nextPeriod = chip.dataset.period || 'all';
      if (nextPeriod === 'year' && state.impactTimeFilter !== 'year') {
        state.impactSelectedYear = getCurrentCalendarYear();
      }
      state.impactTimeFilter = nextPeriod;
      state.personalHistoryExpanded = false;
      state.personalReportsExpanded = false;
      state.communityContributorsExpanded = false;
      renderImpactView();
    });
  });

  if (els.btnYearPrev) {
    els.btnYearPrev.addEventListener('click', () => {
      soundFx.playTick();
      stepImpactYear(-1);
    });
  }
  if (els.btnYearNext) {
    els.btnYearNext.addEventListener('click', () => {
      soundFx.playTick();
      stepImpactYear(1);
    });
  }

  // Mappa unificata: pillole filtro flottanti
  els.mapFilterCleanups.addEventListener('click', (e) => {
    soundFx.playTick();
    state.mapFilters.cleanups = !state.mapFilters.cleanups;
    if (state.mapFilters.cleanups) spawnTouchParticles(e, 'emerald', 5);
    hideMapDetail(els.mapBottomSheet);
    renderUnifiedMap({ fitBounds: false });
  });
  els.mapFilterOpen.addEventListener('click', (e) => {
    soundFx.playTick();
    state.mapFilters.openReports = !state.mapFilters.openReports;
    if (state.mapFilters.openReports) spawnTouchParticles(e, 'danger', 5);
    hideMapDetail(els.mapBottomSheet);
    renderUnifiedMap({ fitBounds: false });
  });
  els.mapFilterResolved.addEventListener('click', (e) => {
    soundFx.playTick();
    state.mapFilters.resolvedReports = !state.mapFilters.resolvedReports;
    if (state.mapFilters.resolvedReports) spawnTouchParticles(e, 'water', 5);
    hideMapDetail(els.mapBottomSheet);
    renderUnifiedMap({ fitBounds: false });
  });
  if (els.mapScopeAll) {
    els.mapScopeAll.addEventListener('click', (e) => {
      if (!state.mapFilters.onlyMine) return;
      soundFx.playTick();
      state.mapFilters.onlyMine = false;
      spawnTouchParticles(e, 'emerald', 4);
      hideMapDetail(els.mapBottomSheet);
      renderUnifiedMap({ fitBounds: false });
    });
  }
  if (els.mapScopeMe) {
    els.mapScopeMe.addEventListener('click', (e) => {
      if (state.mapFilters.onlyMine) return;
      soundFx.playTick();
      state.mapFilters.onlyMine = true;
      spawnTouchParticles(e, 'water', 4);
      hideMapDetail(els.mapBottomSheet);
      renderUnifiedMap({ fitBounds: false });
    });
  }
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
  initDesktopEcosystemListener();
  initValidationAriaSync();
  renderEntriesList();
  renderReportEquipmentUI();
  bindEvents();
  initScrollLockGuard();
  initPullToRefresh();
  registerServiceWorker();

  const savedAuth = loadSavedAuth();
  if (savedAuth) {
    state.auth = savedAuth;
    state.cleanups = loadCachedCleanups();
    state.reports = loadCachedReports();
    state.footprintProfile = loadCachedFootprint(savedAuth.nome);
    enterAppShell();
    window.setTimeout(() => resumeOnboardingIfPending(), 120);
    refreshCleanups({ silent: true });
  } else {
    showAuthScreen();
  }
}

init();
