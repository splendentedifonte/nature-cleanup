import {
  registerUser,
  verifyAndLoadData,
  analyzePhotos,
  saveCleanup,
  reverseGeocode,
  normalizeCleanupRecord
} from './api.js?v=3';
import {
  processPhotoFile,
  getBrowserLocation,
  toDatetimeLocalValue,
  MAX_PHOTOS
} from './media.js?v=3';
import {
  calculateImpact,
  calculateEquivalences,
  formatInt,
  formatKg,
  formatCo2,
  formatLiters,
  formatLitersFull,
  formatDateTime
} from './impact.js?v=3';

const STORAGE_AUTH_KEY = 'natura_pulita_auth_v1';
const STORAGE_CACHE_KEY = 'natura_pulita_cleanups_cache_v1';

const state = {
  auth: null, // { nome, password }
  authMode: 'login', // 'login' | 'signup'
  cleanups: [],
  activeView: 'new', // 'personal' | 'new' | 'community'
  photos: [], // Array<{ id, dataUrl, base64, mimeType, width, height, sizeKB, exif }>
  hasExifDateApplied: false,
  location: {
    lat: null,
    lng: null,
    source: null // 'exif' | 'gps' | 'manual'
  },
  isAnalyzing: false,
  isSaving: false,
  isLoadingData: false,
  deferredInstallPrompt: null
};

let nextPhotoId = 1;

// Leaflet map instances (separate maps for Personal and Community views)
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
  headerUserName: $('header-user-name'),
  btnLogout: $('btn-logout'),
  mainContent: $('main-content'),

  viewPersonal: $('view-personal'),
  viewNew: $('view-new'),
  viewCommunity: $('view-community'),
  navBtnPersonal: $('nav-btn-personal'),
  navBtnNew: $('nav-btn-new'),
  navBtnCommunity: $('nav-btn-community'),

  // Nuova Raccolta
  cleanupForm: $('cleanup-form'),
  btnResetForm: $('btn-reset-form'),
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

  gpsSourceBadge: $('gps-source-badge'),
  coordsDisplay: $('coords-display'),
  btnGpsNow: $('btn-gps-now'),
  btnPickMap: $('btn-pick-map'),
  btnToggleManualCoords: $('btn-toggle-manual-coords'),
  manualCoordsPanel: $('manual-coords-panel'),
  fieldLat: $('field-lat'),
  fieldLng: $('field-lng'),
  btnApplyManualCoords: $('btn-apply-manual-coords'),
  fieldLuogo: $('field-luogo'),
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
  saveErrorBox: $('save-error-box'),
  btnSaveCleanup: $('btn-save-cleanup'),

  // Scheda Personale (Sinistra)
  personalSubtitle: $('personal-subtitle'),
  btnRefreshPersonal: $('btn-refresh-personal'),
  personalKpiKg: $('personal-kpi-kg'),
  personalKpiCountSummary: $('personal-kpi-count-summary'),
  personalKpiWater: $('personal-kpi-water'),
  personalKpiWaterSub: $('personal-kpi-water-sub'),
  personalKpiCo2: $('personal-kpi-co2'),
  personalKpiCo2Sub: $('personal-kpi-co2-sub'),
  personalEquivalencesList: $('personal-equivalences-list'),
  personalMapPinsBadge: $('personal-map-pins-badge'),
  personalMapEl: $('personal-map'),
  personalMapEmptyNote: $('personal-map-empty-note'),
  personalHistoryCountBadge: $('personal-history-count-badge'),
  personalHistoryList: $('personal-history-list'),
  personalHistoryEmpty: $('personal-history-empty'),

  // Scheda Community (Destra)
  communitySubtitle: $('community-subtitle'),
  btnRefreshCommunity: $('btn-refresh-community'),
  communityKpiKg: $('community-kpi-kg'),
  communityKpiCountSummary: $('community-kpi-count-summary'),
  communityKpiWater: $('community-kpi-water'),
  communityKpiWaterSub: $('community-kpi-water-sub'),
  communityKpiCo2: $('community-kpi-co2'),
  communityKpiCo2Sub: $('community-kpi-co2-sub'),
  communityEquivalencesList: $('community-equivalences-list'),
  communityMapPinsBadge: $('community-map-pins-badge'),
  communityMapEl: $('community-map'),
  communityMapEmptyNote: $('community-map-empty-note'),
  communityMembersCount: $('community-members-count'),
  communityContributorsList: $('community-contributors-list'),
  communityHistoryCountBadge: $('community-history-count-badge'),
  communityHistoryList: $('community-history-list'),
  communityHistoryEmpty: $('community-history-empty'),

  // Dialogs
  mapPickerDialog: $('map-picker-dialog'),
  pickerMapEl: $('picker-map'),
  pickerCoordsLabel: $('picker-coords-label'),
  btnClosePicker: $('btn-close-picker'),
  btnCancelPicker: $('btn-cancel-picker'),
  btnConfirmPicker: $('btn-confirm-picker'),

  logoutDialog: $('logout-dialog'),
  btnCancelLogout: $('btn-cancel-logout'),
  btnConfirmLogout: $('btn-confirm-logout'),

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

function showToast(message, type = 'info') {
  const toast = document.createElement('div');
  toast.className = `toast ${type === 'success' ? 'toast--success' : type === 'error' ? 'toast--error' : ''}`;
  const icon = type === 'success' ? '✅' : type === 'error' ? '⚠️' : 'ℹ️';

  const iconSpan = document.createElement('span');
  iconSpan.setAttribute('aria-hidden', 'true');
  iconSpan.textContent = icon;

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
  localStorage.removeItem(STORAGE_AUTH_KEY);
  localStorage.removeItem(STORAGE_CACHE_KEY);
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

function enterAppShell() {
  els.authScreen.hidden = true;
  els.appShell.hidden = false;
  els.headerUserName.textContent = state.auth?.nome || '';
  if (!els.fieldDatetime.value) {
    els.fieldDatetime.value = toDatetimeLocalValue(new Date());
  }
  updateLiveImpactPreview();
  switchView(state.activeView, false);
}

function setAuthMode(mode) {
  state.authMode = mode === 'signup' ? 'signup' : 'login';
  const isSignup = state.authMode === 'signup';

  els.authTabLogin.setAttribute('aria-pressed', String(!isSignup));
  els.authTabSignup.setAttribute('aria-pressed', String(isSignup));

  els.authIntro.textContent = isSignup
    ? 'Crea il tuo account scegliendo un nome utente e una password personale. Resterai connesso automaticamente su questo telefono.'
    : 'Inserisci il tuo nome utente e la tua password per accedere alle raccolte e registrare nuove uscite.';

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
  const idleRefreshHtml = '<span aria-hidden="true">↻</span><span>Aggiorna</span>';
  setButtonLoading(els.btnRefreshPersonal, true, 'Aggiorno...', idleRefreshHtml);
  setButtonLoading(els.btnRefreshCommunity, true, 'Aggiorno...', idleRefreshHtml);

  try {
    const result = await verifyAndLoadData(state.auth.nome, state.auth.password);
    state.cleanups = result.cleanups;
    saveCachedCleanups(state.cleanups);
    renderActiveDataView();
    if (!silent) {
      showToast(`Dati aggiornati (${state.cleanups.length} raccolte).`, 'success');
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
    setButtonLoading(els.btnRefreshPersonal, false, '', idleRefreshHtml);
    setButtonLoading(els.btnRefreshCommunity, false, '', idleRefreshHtml);
  }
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
        renderPersonalMap(getPersonalCleanups());
      }
    }, 80);
  } else if (isCommunity) {
    renderCommunityView();
    window.setTimeout(() => {
      if (communityMapState.map) {
        communityMapState.map.invalidateSize();
        renderCommunityMap(state.cleanups);
      }
    }, 80);
  }

  if (moveFocus) {
    window.scrollTo({ top: 0, behavior: 'instant' });
    els.mainContent.focus();
  }
}

/* ==========================================================================
   Location & Reverse Geocoding
   ========================================================================== */

function updateLocationUI() {
  const { lat, lng, source } = state.location;

  if (lat !== null && lng !== null) {
    els.coordsDisplay.textContent = `${lat.toFixed(5)}, ${lng.toFixed(5)}`;
    els.fieldLat.value = String(lat);
    els.fieldLng.value = String(lng);

    const labels = {
      exif: 'GPS da foto (EXIF)',
      gps: 'GPS dispositivo',
      manual: 'Punto manuale'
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
  const idleHtml = '<span aria-hidden="true">🧭</span><span>Usa GPS attuale</span>';
  setButtonLoading(els.btnGpsNow, true, 'Ricerca GPS...', idleHtml);
  try {
    const pos = await getBrowserLocation();
    await applyCoordinates(pos.lat, pos.lng, 'gps', { autoGeocode: true });
    if (!silent) {
      showToast('Posizione GPS acquisita.', 'success');
    }
  } catch (err) {
    if (!silent) {
      showToast(err.message, 'error');
    }
  } finally {
    setButtonLoading(els.btnGpsNow, false, '', idleHtml);
  }
}

/* ==========================================================================
   Photo Handling (Multi-Photo), EXIF & AI Analysis
   ========================================================================== */

function getAnalyzeIdleHtml() {
  const count = state.photos.length;
  const label = count > 1 ? `Analizza ${count} foto con IA` : 'Analizza foto con IA';
  return `<span aria-hidden="true">✨</span><span>${label}</span>`;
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

async function handleAnalyzeWithAi() {
  if (state.photos.length === 0 || !state.auth || state.isAnalyzing) return;

  const photoCount = state.photos.length;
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

    els.countPlastica.value = String(result.plastica);
    els.countMetallo.value = String(result.metallo);
    els.countVetro.value = String(result.vetro);
    els.countMozziconi.value = String(result.mozziconi);
    els.countIndifferenziato.value = String(result.indifferenziato);

    if (result.peso_kg > 0) {
      els.fieldPeso.value = formatWeightForInput(result.peso_kg);
    }

    if (result.ambiente) {
      const radio = els.cleanupForm.querySelector(`input[name="ambiente"][value="${CSS.escape(result.ambiente)}"]`);
      if (radio) radio.checked = true;
    }

    if (result.descrizione && !els.fieldNote.value.trim()) {
      els.fieldNote.value = result.descrizione;
    }

    updateLiveImpactPreview();

    const photoSummary = photoCount > 1 ? ` (${photoCount} foto analizzate)` : '';
    els.aiFeedback.className = 'ai-feedback ai-feedback--success';
    els.aiFeedback.textContent = result.descrizione
      ? `Stima IA${photoSummary}: ${result.descrizione} — Controlla il peso con il dinamometro e modifica i campi se necessario.`
      : `Stima IA completata${photoSummary}! Controlla il peso con il dinamometro e ritocca i contatori se necessario prima di salvare.`;
    els.aiFeedback.hidden = false;
    showToast(
      photoCount > 1
        ? `Contatori pre-compilati dall’IA su ${photoCount} foto.`
        : 'Contatori pre-compilati dall’IA.',
      'success'
    );
  } catch (err) {
    els.aiFeedback.className = 'ai-feedback ai-feedback--error';
    els.aiFeedback.textContent = err.message || 'Analisi IA non riuscita. Puoi inserire i dati manualmente.';
    els.aiFeedback.hidden = false;
    showToast('Analisi IA non riuscita.', 'error');
  } finally {
    state.isAnalyzing = false;
    setButtonLoading(els.btnAnalyzeAi, false, '', getAnalyzeIdleHtml());
  }
}

/* ==========================================================================
   Form Counters, Weight & Live Impact Preview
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
  els.previewCo2.textContent = formatCo2(impact.co2_kg);
  els.previewCo2Eq.textContent = `≈ ${formatInt(eq.carKmAvoided)} km in auto evitati`;
  els.previewWater.textContent = formatLiters(impact.acqua_litri);
  els.previewWaterEq.textContent =
    eq.bathtubsEquivalent >= 2
      ? `≈ ${formatInt(eq.bathtubsEquivalent)} vasche da bagno`
      : `≈ ${formatInt(eq.showersEquivalent)} docce protette`;
}

function resetCleanupForm() {
  els.cleanupForm.reset();
  clearPhotoState();
  state.location = { lat: null, lng: null, source: null };
  updateLocationUI();
  els.fieldLuogo.value = '';
  els.fieldLat.value = '';
  els.fieldLng.value = '';
  els.fieldPeso.value = '0';
  els.countPlastica.value = '0';
  els.countMetallo.value = '0';
  els.countVetro.value = '0';
  els.countMozziconi.value = '0';
  els.countIndifferenziato.value = '0';
  els.fieldNote.value = '';
  els.fieldDatetime.value = toDatetimeLocalValue(new Date());
  els.saveErrorBox.hidden = true;
  updateLiveImpactPreview();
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
    note: els.fieldNote.value.trim()
  };

  state.isSaving = true;
  const idleHtml = '<span>Salva Raccolta</span>';
  setButtonLoading(els.btnSaveCleanup, true, 'Salvataggio in corso...', idleHtml);

  try {
    await saveCleanup({
      nome: state.auth.nome,
      password: state.auth.password,
      data
    });

    // Inserimento ottimistico immediato seguito da sincronizzazione completa
    const optimisticRecord = normalizeCleanupRecord({
      ...data,
      Utente: state.auth.nome
    });
    state.cleanups = [optimisticRecord, ...state.cleanups];
    saveCachedCleanups(state.cleanups);

    resetCleanupForm();
    showToast('Raccolta salvata! Grazie per aver ripulito la natura.', 'success');
    switchView('personal', true);
    refreshCleanups({ silent: true });
  } catch (err) {
    els.saveErrorBox.textContent = err.message || 'Impossibile salvare la raccolta. Controlla la connessione e riprova.';
    els.saveErrorBox.hidden = false;
    showToast('Errore nel salvataggio.', 'error');
  } finally {
    state.isSaving = false;
    setButtonLoading(els.btnSaveCleanup, false, '', idleHtml);
  }
}

/* ==========================================================================
   Manual Map Picker Dialog (Leaflet)
   ========================================================================== */

function openMapPicker() {
  if (!window.L) {
    showToast('Libreria mappa non disponibile offline. Usa i campi Lat/Lng manuali.', 'error');
    els.manualCoordsPanel.hidden = false;
    els.btnToggleManualCoords.setAttribute('aria-expanded', 'true');
    els.fieldLat.focus();
    return;
  }

  pickerTempCoords =
    state.location.lat !== null && state.location.lng !== null
      ? { lat: state.location.lat, lng: state.location.lng }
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
   Personal & Community Views Rendering
   ========================================================================== */

function getPersonalCleanups() {
  const me = (state.auth?.nome || '').trim().toLowerCase();
  return state.cleanups.filter((c) => c.nome.trim().toLowerCase() === me);
}

function computeSummaryStats(cleanups) {
  let totalKg = 0;
  let totalCo2 = 0;
  let totalWater = 0;
  let totalPieces = 0;
  let totalPlastica = 0;
  let totalMozziconi = 0;
  const participants = new Set();

  for (const c of cleanups) {
    totalKg += c.peso_kg;
    totalCo2 += c.co2_kg;
    totalWater += c.acqua_litri;
    totalPlastica += c.plastica;
    totalMozziconi += c.mozziconi;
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

function renderPersonalView() {
  const mine = getPersonalCleanups();
  const stats = computeSummaryStats(mine);

  els.personalSubtitle.textContent = `Le raccolte registrate da ${state.auth?.nome || 'te'}.`;
  els.personalKpiKg.textContent = formatKg(stats.totalKg);
  els.personalKpiCountSummary.textContent =
    `${formatInt(mine.length)} ${mine.length === 1 ? 'raccolta' : 'raccolte'} · ${formatInt(stats.totalPieces)} pezzi contati`;
  els.personalKpiWater.textContent = formatLiters(stats.totalWater);
  els.personalKpiWaterSub.textContent =
    stats.eq.bathtubsEquivalent >= 2
      ? `≈ ${formatInt(stats.eq.bathtubsEquivalent)} vasche da bagno`
      : `≈ ${formatInt(stats.eq.showersEquivalent)} docce`;
  els.personalKpiCo2.textContent = formatCo2(stats.totalCo2);
  els.personalKpiCo2Sub.textContent = `≈ ${formatInt(stats.eq.carKmAvoided)} km in auto evitati`;

  renderEquivalencesInto(els.personalEquivalencesList, stats);
  renderPersonalMap(mine);
  renderHistoryInto({
    listEl: els.personalHistoryList,
    countBadgeEl: els.personalHistoryCountBadge,
    emptyEl: els.personalHistoryEmpty,
    cleanups: mine,
    mapState: personalMapState,
    mapEl: els.personalMapEl
  });
}

function renderCommunityView() {
  const all = state.cleanups;
  const stats = computeSummaryStats(all);

  els.communitySubtitle.textContent =
    stats.participantCount > 0
      ? `Risultato collettivo costruito insieme da ${stats.participantCount} ${stats.participantCount === 1 ? 'partecipante' : 'partecipanti'}.`
      : 'L’impatto costruito insieme da tutti i partecipanti.';

  els.communityKpiKg.textContent = formatKg(stats.totalKg);
  els.communityKpiCountSummary.textContent =
    `${formatInt(all.length)} ${all.length === 1 ? 'raccolta' : 'raccolte'} · ${formatInt(stats.participantCount)} ${stats.participantCount === 1 ? 'partecipante' : 'partecipanti'} · ${formatInt(stats.totalPieces)} pezzi`;
  els.communityKpiWater.textContent = formatLiters(stats.totalWater);
  els.communityKpiWaterSub.textContent =
    stats.eq.bathtubsEquivalent >= 2
      ? `≈ ${formatInt(stats.eq.bathtubsEquivalent)} vasche da bagno`
      : `≈ ${formatInt(stats.eq.showersEquivalent)} docce`;
  els.communityKpiCo2.textContent = formatCo2(stats.totalCo2);
  els.communityKpiCo2Sub.textContent = `≈ ${formatInt(stats.eq.carKmAvoided)} km in auto evitati`;

  renderEquivalencesInto(els.communityEquivalencesList, stats);
  renderCommunityMap(all);
  renderContributorsList(all, stats.totalKg);
  renderHistoryInto({
    listEl: els.communityHistoryList,
    countBadgeEl: els.communityHistoryCountBadge,
    emptyEl: els.communityHistoryEmpty,
    cleanups: all,
    mapState: communityMapState,
    mapEl: els.communityMapEl
  });
}

function renderEquivalencesInto(listEl, { eq, totalWater, totalCo2, totalMozziconi }) {
  const items = [
    {
      icon: '🧴',
      strong: `${formatInt(eq.bottlesEquivalent)} bottiglie di plastica`,
      rest: ' equivalenti (da 500 ml) rimosse dall’ambiente'
    },
    {
      icon: '💧',
      strong: formatLitersFull(totalWater),
      rest: ` protetti dalla contaminazione (≈ ${formatInt(eq.showersEquivalent)} docce da 50 L)`
    },
    {
      icon: '🚗',
      strong: `${formatInt(eq.carKmAvoided)} km in auto`,
      rest: ` di emissioni evitate (${formatCo2(totalCo2)}, pari a ~${eq.treesYear} alberi/anno)`
    }
  ];

  if (totalMozziconi > 0) {
    items.push({
      icon: '🚬',
      strong: `${formatInt(totalMozziconi)} mozziconi`,
      rest: ` raccolti prima che contaminassero ${formatLitersFull(totalMozziconi * 500)}`
    });
  }

  listEl.replaceChildren(
    ...items.map((item) => {
      const li = document.createElement('li');
      li.className = 'equiv-item';

      const icon = document.createElement('span');
      icon.className = 'equiv-item__icon';
      icon.setAttribute('aria-hidden', 'true');
      icon.textContent = item.icon;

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
    li.textContent = 'Nessuna raccolta ancora registrata nella community.';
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

function buildPopupHtml(c) {
  const materials = [];
  if (c.plastica) materials.push(`Plastica: ${c.plastica}`);
  if (c.metallo) materials.push(`Metallo: ${c.metallo}`);
  if (c.vetro) materials.push(`Vetro: ${c.vetro}`);
  if (c.mozziconi) materials.push(`Mozziconi: ${c.mozziconi}`);
  if (c.indifferenziato) materials.push(`Indiff.: ${c.indifferenziato}`);

  return `
    <div>
      <p class="popup-title">${escapeHtml(c.luogo)}</p>
      <p class="popup-meta">
        <strong>${escapeHtml(c.nome)}</strong> · ${escapeHtml(c.ambiente)}<br>
        ${escapeHtml(formatDateTime(c.timestamp))}
      </p>
      <div class="popup-stats">
        <span>⚖️ ${escapeHtml(formatKg(c.peso_kg))}</span>
        <span>🌱 ${escapeHtml(formatCo2(c.co2_kg))}</span>
        <span>💧 ${escapeHtml(formatLiters(c.acqua_litri))}</span>
        <span>📦 ${escapeHtml(String(c.plastica + c.metallo + c.vetro + c.mozziconi + c.indifferenziato))} pz</span>
      </div>
      ${materials.length ? `<p class="popup-meta" style="margin-top:6px;margin-bottom:0;">${escapeHtml(materials.join(' · '))}</p>` : ''}
      ${c.note ? `<p class="popup-meta" style="margin-top:6px;margin-bottom:0;font-style:italic;">"${escapeHtml(c.note)}"</p>` : ''}
    </div>
  `;
}

function renderCleanupsMap(mapState, { mapEl, pinsBadgeEl, emptyNoteEl, cleanups, defaultEmptyText }) {
  const geotagged = cleanups.filter((c) => c.lat !== null && c.lng !== null);
  pinsBadgeEl.textContent = `${geotagged.length} pin`;
  emptyNoteEl.hidden = geotagged.length > 0;
  emptyNoteEl.textContent = defaultEmptyText;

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
    const marker = window.L.marker([c.lat, c.lng], {
      icon: buildPinIcon(isMine),
      title: `${c.luogo} (${formatKg(c.peso_kg)})`
    });
    marker.bindPopup(buildPopupHtml(c), {
      maxWidth: 235,
      autoPanPaddingTopLeft: [48, 16],
      autoPanPaddingBottomRight: [16, 16]
    });
    marker.addTo(mapState.layer);
    mapState.markersById.set(c.id, marker);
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
    pinsBadgeEl: els.personalMapPinsBadge,
    emptyNoteEl: els.personalMapEmptyNote,
    cleanups: mineCleanups,
    defaultEmptyText: 'Non hai ancora raccolte geotaggate. Quando registri una raccolta con GPS comparirà qui.'
  });
}

function renderCommunityMap(allCleanups) {
  renderCleanupsMap(communityMapState, {
    mapEl: els.communityMapEl,
    pinsBadgeEl: els.communityMapPinsBadge,
    emptyNoteEl: els.communityMapEmptyNote,
    cleanups: allCleanups,
    defaultEmptyText: 'Nessuna raccolta geotaggata ancora nella community. Le uscite con GPS compariranno qui come pin cliccabili.'
  });
}

function renderHistoryInto({ listEl, countBadgeEl, emptyEl, cleanups, mapState, mapEl }) {
  const recent = cleanups.slice(0, 25);
  countBadgeEl.textContent = String(cleanups.length);
  emptyEl.hidden = recent.length > 0;

  if (recent.length === 0) {
    listEl.replaceChildren();
    return;
  }

  listEl.replaceChildren(
    ...recent.map((c) => {
      const li = document.createElement('li');
      li.className = 'history-item';

      const top = document.createElement('div');
      top.className = 'history-item__top';

      const info = document.createElement('div');
      const place = document.createElement('h3');
      place.className = 'history-item__place';
      place.textContent = c.luogo;

      const meta = document.createElement('p');
      meta.className = 'history-item__meta';
      meta.textContent = `${c.nome} · ${c.ambiente} · ${formatDateTime(c.timestamp)}`;

      info.append(place, meta);

      const weight = document.createElement('span');
      weight.className = 'history-item__weight tnum';
      weight.textContent = formatKg(c.peso_kg);

      top.append(info, weight);
      li.append(top);

      const chips = document.createElement('div');
      chips.className = 'history-item__chips';

      const addChip = (text, extraClass = '') => {
        const span = document.createElement('span');
        span.className = `mini-chip tnum ${extraClass}`.trim();
        span.textContent = text;
        chips.append(span);
      };

      addChip(`💧 ${formatLiters(c.acqua_litri)}`, 'mini-chip--water');
      addChip(`🌱 ${formatCo2(c.co2_kg)}`, 'mini-chip--co2');
      if (c.plastica) addChip(`Plastica ${c.plastica}`);
      if (c.metallo) addChip(`Metallo ${c.metallo}`);
      if (c.vetro) addChip(`Vetro ${c.vetro}`);
      if (c.mozziconi) addChip(`Mozziconi ${c.mozziconi}`);
      if (c.indifferenziato) addChip(`Indiff. ${c.indifferenziato}`);

      li.append(chips);

      if (c.note) {
        const noteP = document.createElement('p');
        noteP.className = 'history-item__note';
        noteP.textContent = c.note;
        li.append(noteP);
      }

      if (c.lat !== null && c.lng !== null && window.L) {
        const footer = document.createElement('div');
        footer.className = 'history-item__footer';
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'btn btn--secondary btn--sm';
        btn.textContent = 'Mostra su mappa';
        btn.addEventListener('click', () => {
          const marker = mapState.markersById.get(c.id);
          mapEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
          if (mapState.map && marker) {
            mapState.map.setView([c.lat, c.lng], 14, { animate: true });
            marker.openPopup();
          }
        });
        footer.append(btn);
        li.append(footer);
      }

      return li;
    })
  );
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
      saveCachedCleanups(state.cleanups);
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

  // Logout dialog
  els.btnLogout.addEventListener('click', () => {
    els.logoutDialog.showModal();
  });

  els.btnCancelLogout.addEventListener('click', () => {
    els.logoutDialog.close();
  });

  els.btnConfirmLogout.addEventListener('click', () => {
    els.logoutDialog.close();
    clearAuth();
    resetCleanupForm();
    showAuthScreen();
    els.loginNome.focus();
  });

  // Bottom Navigation (Personale | + Raccolta | Community)
  [els.navBtnPersonal, els.navBtnNew, els.navBtnCommunity].forEach((btn) => {
    btn.addEventListener('click', () => {
      switchView(btn.dataset.view, true);
    });
  });

  // Photo inputs
  els.inputPhotoCamera.addEventListener('change', handlePhotoSelected);
  els.inputPhotoGallery.addEventListener('change', handlePhotoSelected);
  els.btnRemovePhoto.addEventListener('click', clearPhotoState);
  els.btnAnalyzeAi.addEventListener('click', handleAnalyzeWithAi);

  // Location actions
  els.btnGpsNow.addEventListener('click', () => triggerBrowserGps({ silent: false }));
  els.btnPickMap.addEventListener('click', openMapPicker);

  els.btnToggleManualCoords.addEventListener('click', () => {
    const willOpen = els.manualCoordsPanel.hidden;
    els.manualCoordsPanel.hidden = !willOpen;
    els.btnToggleManualCoords.setAttribute('aria-expanded', String(willOpen));
  });

  els.btnApplyManualCoords.addEventListener('click', async () => {
    const lat = Number(String(els.fieldLat.value).replace(',', '.').trim());
    const lng = Number(String(els.fieldLng.value).replace(',', '.').trim());
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) {
      showToast('Inserisci coordinate valide (es. 45.4642 e 9.1900).', 'error');
      els.fieldLat.focus();
      return;
    }
    await applyCoordinates(lat, lng, 'manual', { autoGeocode: true });
    showToast('Coordinate manuali applicate.', 'success');
  });

  // Map picker dialog actions
  const closePicker = () => els.mapPickerDialog.close();
  els.btnClosePicker.addEventListener('click', closePicker);
  els.btnCancelPicker.addEventListener('click', closePicker);
  els.btnConfirmPicker.addEventListener('click', async () => {
    if (!pickerTempCoords) return;
    els.mapPickerDialog.close();
    await applyCoordinates(pickerTempCoords.lat, pickerTempCoords.lng, 'manual', { autoGeocode: true });
    showToast('Punto sulla mappa confermato.', 'success');
  });

  // Weight quick nudges
  els.cleanupForm.querySelectorAll('[data-weight-add]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const add = Number(btn.dataset.weightAdd) || 0;
      const current = parseDecimalInput(els.fieldPeso.value);
      els.fieldPeso.value = formatWeightForInput(current + add);
      updateLiveImpactPreview();
    });
  });

  els.cleanupForm.querySelectorAll('[data-weight-reset]').forEach((btn) => {
    btn.addEventListener('click', () => {
      els.fieldPeso.value = '0';
      updateLiveImpactPreview();
    });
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
  [
    els.fieldPeso,
    els.countPlastica,
    els.countMetallo,
    els.countVetro,
    els.countMozziconi,
    els.countIndifferenziato
  ].forEach((input) => {
    input.addEventListener('input', updateLiveImpactPreview);
  });

  els.btnResetForm.addEventListener('click', () => {
    resetCleanupForm();
    showToast('Modulo azzerato.', 'info');
  });

  els.cleanupForm.addEventListener('submit', handleSaveCleanup);

  // Personal & Community refresh buttons
  els.btnRefreshPersonal.addEventListener('click', () => refreshCleanups({ silent: false }));
  els.btnRefreshCommunity.addEventListener('click', () => refreshCleanups({ silent: false }));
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
  initValidationAriaSync();
  bindEvents();
  registerServiceWorker();

  const savedAuth = loadSavedAuth();
  if (savedAuth) {
    state.auth = savedAuth;
    state.cleanups = loadCachedCleanups();
    enterAppShell();
    refreshCleanups({ silent: true });
  } else {
    showAuthScreen();
  }
}

init();
