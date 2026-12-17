import {
  registerUser,
  verifyAndLoadData,
  analyzePhotos,
  saveCleanup,
  reverseGeocode,
  searchPlaces,
  extractComuneForCommunity,
  normalizeCleanupRecord
} from './api.js?v=4';
import {
  processPhotoFile,
  getBrowserLocation,
  toDatetimeLocalValue,
  MAX_PHOTOS
} from './media.js?v=4';
import {
  calculateImpact,
  calculateNetImpact,
  calculateEquivalences,
  formatInt,
  formatKg,
  formatCo2,
  formatCo2Smart,
  formatCo2Grams,
  formatLiters,
  formatWaterSmart,
  formatWaterMl,
  formatLitersFull,
  formatDateTime
} from './impact.js?v=4';

const STORAGE_AUTH_KEY = 'natura_pulita_auth_v1';
const STORAGE_CACHE_KEY = 'natura_pulita_cleanups_cache_v1';

const state = {
  auth: null, // { nome, password }
  authMode: 'login', // 'login' | 'signup'
  cleanups: [],
  activeView: 'new', // 'personal' | 'new' | 'community'
  personalTimeFilter: 'all', // 'today' | 'week' | 'month' | 'year' | 'all'
  communityTimeFilter: 'all', // 'today' | 'week' | 'month' | 'year' | 'all'
  photos: [], // Array<{ id, dataUrl, base64, mimeType, width, height, sizeKB, exif }>
  aiCalls: 0, // Numero foto/analisi IA effettuate per la raccolta corrente
  hasExifDateApplied: false,
  location: {
    lat: null,
    lng: null,
    source: null // 'exif' | 'gps' | 'search' | 'manual'
  },
  isAnalyzing: false,
  isSaving: false,
  isLoadingData: false,
  deferredInstallPrompt: null
};

let nextPhotoId = 1;

// Autocompletamento luoghi Nominatim (debounce + abort + cache leggera)
let placeSearchTimer = null;
let placeSearchAbort = null;
let placeSuggestionsItems = [];
let placeActiveIndex = -1;
const placeSearchCache = new Map();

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

  // Scheda Personale (Sinistra)
  personalSubtitle: $('personal-subtitle'),
  btnRefreshPersonal: $('btn-refresh-personal'),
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
  communityAiCallsBadge: $('community-ai-calls-badge'),
  communityBalAvoided: $('community-bal-avoided'),
  communityBalAiLabel: $('community-bal-ai-label'),
  communityBalAiCost: $('community-bal-ai-cost'),
  communityBalNet: $('community-bal-net'),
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
        renderPersonalMap(getFilteredPersonalCleanups());
      }
    }, 80);
  } else if (isCommunity) {
    renderCommunityView();
    window.setTimeout(() => {
      if (communityMapState.map) {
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
   Location, Place Autocomplete (Nominatim) & Reverse Geocoding
   ========================================================================== */

function updateLocationUI() {
  const { lat, lng, source } = state.location;

  if (lat !== null && lng !== null) {
    els.coordsDisplay.textContent = `${lat.toFixed(5)}, ${lng.toFixed(5)}`;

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

function closePlaceSuggestions() {
  placeSuggestionsItems = [];
  placeActiveIndex = -1;
  els.placeSuggestions.hidden = true;
  els.placeSuggestions.replaceChildren();
  els.fieldLuogo.setAttribute('aria-expanded', 'false');
}

function selectPlaceSuggestion(item) {
  if (!item) return;
  els.fieldLuogo.value = item.label;
  closePlaceSuggestions();
  applyCoordinates(item.lat, item.lng, 'search', { autoGeocode: false });
  showToast('Luogo e coordinate impostati dalla ricerca.', 'success');
}

function renderPlaceSuggestions(items) {
  placeSuggestionsItems = items;
  placeActiveIndex = -1;

  if (!items || items.length === 0) {
    closePlaceSuggestions();
    return;
  }

  els.placeSuggestions.replaceChildren(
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

      btn.addEventListener('click', () => selectPlaceSuggestion(item));
      li.append(btn);
      return li;
    })
  );

  els.placeSuggestions.hidden = false;
  els.fieldLuogo.setAttribute('aria-expanded', 'true');
}

function updateActivePlaceSuggestion(nextIdx) {
  const buttons = els.placeSuggestions.querySelectorAll('.place-suggestion-btn');
  if (buttons.length === 0) return;

  placeActiveIndex = (nextIdx + buttons.length) % buttons.length;
  buttons.forEach((btn, idx) => {
    const active = idx === placeActiveIndex;
    btn.classList.toggle('is-active', active);
    btn.parentElement?.setAttribute('aria-selected', String(active));
    if (active) {
      btn.scrollIntoView({ block: 'nearest' });
    }
  });
}

function schedulePlaceSearch(rawQuery) {
  const query = String(rawQuery || '').trim();
  if (placeSearchTimer) {
    window.clearTimeout(placeSearchTimer);
    placeSearchTimer = null;
  }
  if (placeSearchAbort) {
    placeSearchAbort.abort();
    placeSearchAbort = null;
  }

  if (query.length < 3) {
    els.placeSearchStatus.hidden = true;
    closePlaceSuggestions();
    return;
  }

  const cacheKey = query.toLowerCase();
  if (placeSearchCache.has(cacheKey)) {
    els.placeSearchStatus.hidden = true;
    renderPlaceSuggestions(placeSearchCache.get(cacheKey));
    return;
  }

  placeSearchTimer = window.setTimeout(async () => {
    placeSearchTimer = null;
    if (!navigator.onLine) {
      els.placeSearchStatus.hidden = true;
      closePlaceSuggestions();
      return;
    }

    placeSearchAbort = new AbortController();
    els.placeSearchStatus.hidden = false;

    try {
      const results = await searchPlaces(query, { signal: placeSearchAbort.signal });
      if (placeSearchCache.size >= 30) {
        const firstKey = placeSearchCache.keys().next().value;
        placeSearchCache.delete(firstKey);
      }
      placeSearchCache.set(cacheKey, results);

      if (els.fieldLuogo.value.trim().toLowerCase() === cacheKey) {
        renderPlaceSuggestions(results);
      }
    } catch (err) {
      if (err?.name !== 'AbortError') {
        closePlaceSuggestions();
      }
    } finally {
      els.placeSearchStatus.hidden = true;
    }
  }, 420);
}

async function applyCoordinates(lat, lng, source, { autoGeocode = true } = {}) {
  if (placeSearchTimer) {
    window.clearTimeout(placeSearchTimer);
    placeSearchTimer = null;
  }
  if (placeSearchAbort) {
    placeSearchAbort.abort();
    placeSearchAbort = null;
  }
  els.placeSearchStatus.hidden = true;
  closePlaceSuggestions();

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

    // Registra il numero di foto analizzate dall'IA per il calcolo del bilancio netto
    state.aiCalls += photoCount;

    // Aggiorna automaticamente il selettore Ambiente se riconosciuto dall'IA
    let detectedEnvApplied = null;
    if (result.ambiente) {
      const radio = els.cleanupForm.querySelector(`input[name="ambiente"][value="${CSS.escape(result.ambiente)}"]`);
      if (radio) {
        radio.checked = true;
        detectedEnvApplied = result.ambiente;
      }
    }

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

      els.aiFeedback.className = 'ai-feedback ai-feedback--warning';
      els.aiFeedback.textContent = `L'IA non ha rilevato rifiuti in questa foto${descNote}.${preserveNote}`;
      els.aiFeedback.hidden = false;
      showToast("L'IA non ha rilevato rifiuti in questa foto.", 'info');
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

    const photoSummary = photoCount > 1 ? ` (${photoCount} foto analizzate)` : '';
    const envSummary = detectedEnvApplied ? ` · Ambiente: ${detectedEnvApplied}` : '';
    els.aiFeedback.className = 'ai-feedback ai-feedback--success';
    els.aiFeedback.textContent = result.descrizione
      ? `Stima IA${photoSummary}${envSummary}: ${result.descrizione} — Controlla il peso con il dinamometro e modifica i campi se necessario.`
      : `Stima IA completata${photoSummary}${envSummary}! Controlla il peso con il dinamometro e ritocca i contatori se necessario prima di salvare.`;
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

  avoidedEl.textContent = `+${formatCo2Smart(net.avoidedCo2Kg)} · +${formatWaterSmart(net.avoidedWaterLiters)}`;

  if (calls === 0) {
    aiLabelEl.textContent = 'Costo stimato analisi IA (0 foto)';
    aiCostEl.textContent = '0 g CO₂ · 0 mL';
  } else {
    aiLabelEl.textContent = `Costo stimato analisi IA (${formatInt(calls)} ${calls === 1 ? 'foto' : 'foto'})`;
    aiCostEl.textContent = `−${formatCo2Grams(net.ai.co2Grams)} · −${formatWaterMl(net.ai.waterMl)}`;
  }

  netEl.textContent = `${formatCo2Smart(net.netCo2Kg, { signed: true })} · ${formatWaterSmart(net.netWaterLiters, { signed: true })}`;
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

function resetCleanupForm() {
  els.cleanupForm.reset();
  clearPhotoState();
  closePlaceSuggestions();
  state.aiCalls = 0;
  state.location = { lat: null, lng: null, source: null };
  updateLocationUI();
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
    chiamateIA: state.aiCalls,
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
    showToast('Libreria mappa non disponibile offline. Digita il nome del luogo qui sotto.', 'error');
    els.fieldLuogo.focus();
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

function filterCleanupsByPeriod(cleanups, period) {
  const startMs = getPeriodStartMs(period);
  if (startMs === null) return cleanups;
  return cleanups.filter((c) => {
    const ts = Date.parse(c.timestamp);
    return Number.isFinite(ts) && ts >= startMs;
  });
}

function getPersonalCleanups() {
  const me = (state.auth?.nome || '').trim().toLowerCase();
  return state.cleanups.filter((c) => c.nome.trim().toLowerCase() === me);
}

function getFilteredPersonalCleanups() {
  return filterCleanupsByPeriod(getPersonalCleanups(), state.personalTimeFilter);
}

function getFilteredCommunityCleanups() {
  return filterCleanupsByPeriod(state.cleanups, state.communityTimeFilter);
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

function renderPersonalView() {
  syncTimeFilterChips('personal', state.personalTimeFilter);
  const mine = getFilteredPersonalCleanups();
  const stats = computeSummaryStats(mine);
  const periodLabel = TIME_PERIOD_LABELS[state.personalTimeFilter] || 'Sempre';

  els.personalSubtitle.textContent =
    state.personalTimeFilter === 'all'
      ? `Le raccolte registrate da ${state.auth?.nome || 'te'}.`
      : `Le raccolte registrate da ${state.auth?.nome || 'te'} · ${periodLabel}.`;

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

  renderEquivalencesInto(els.personalEquivalencesList, stats);
  renderPersonalMap(mine);
  renderHistoryInto({
    listEl: els.personalHistoryList,
    countBadgeEl: els.personalHistoryCountBadge,
    emptyEl: els.personalHistoryEmpty,
    cleanups: mine,
    mapState: personalMapState,
    mapEl: els.personalMapEl,
    privacyMode: false
  });
}

function renderCommunityView() {
  syncTimeFilterChips('community', state.communityTimeFilter);
  const all = getFilteredCommunityCleanups();
  const stats = computeSummaryStats(all);
  const periodLabel = TIME_PERIOD_LABELS[state.communityTimeFilter] || 'Sempre';
  const periodSuffix = state.communityTimeFilter === 'all' ? '' : ` · ${periodLabel}`;

  els.communitySubtitle.textContent =
    stats.participantCount > 0
      ? `Risultato collettivo di ${stats.participantCount} ${stats.participantCount === 1 ? 'partecipante' : 'partecipanti'}${periodSuffix}.`
      : `L’impatto costruito insieme da tutti i partecipanti${periodSuffix}.`;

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
    privacyMode: true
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

function buildPopupHtml(c, { privacyMode = false } = {}) {
  const displayPlace = privacyMode ? extractComuneForCommunity(c.luogo) : c.luogo;
  const materials = [];
  if (c.plastica) materials.push(`Plastica: ${c.plastica}`);
  if (c.metallo) materials.push(`Metallo: ${c.metallo}`);
  if (c.vetro) materials.push(`Vetro: ${c.vetro}`);
  if (c.mozziconi) materials.push(`Mozziconi: ${c.mozziconi}`);
  if (c.indifferenziato) materials.push(`Indiff.: ${c.indifferenziato}`);

  return `
    <div>
      <p class="popup-title">${escapeHtml(displayPlace)}</p>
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

function renderCleanupsMap(mapState, { mapEl, pinsBadgeEl, emptyNoteEl, cleanups, defaultEmptyText, privacyMode = false }) {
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
    const displayPlace = privacyMode ? extractComuneForCommunity(c.luogo) : c.luogo;
    const marker = window.L.marker([c.lat, c.lng], {
      icon: buildPinIcon(isMine),
      title: `${displayPlace} (${formatKg(c.peso_kg)})`
    });
    marker.bindPopup(buildPopupHtml(c, { privacyMode }), {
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
    defaultEmptyText: 'Non hai ancora raccolte geotaggate in questo periodo. Quando registri una raccolta con GPS comparirà qui.',
    privacyMode: false
  });
}

function renderCommunityMap(allCleanups) {
  renderCleanupsMap(communityMapState, {
    mapEl: els.communityMapEl,
    pinsBadgeEl: els.communityMapPinsBadge,
    emptyNoteEl: els.communityMapEmptyNote,
    cleanups: allCleanups,
    defaultEmptyText: 'Nessuna raccolta geotaggata in questo periodo nella community. Le uscite con GPS compariranno qui come pin cliccabili.',
    privacyMode: true
  });
}

function renderHistoryInto({ listEl, countBadgeEl, emptyEl, cleanups, mapState, mapEl, privacyMode = false }) {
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
      place.textContent = privacyMode ? extractComuneForCommunity(c.luogo) : c.luogo;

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

  // Location actions & Place autocomplete
  els.btnGpsNow.addEventListener('click', () => triggerBrowserGps({ silent: false }));
  els.btnPickMap.addEventListener('click', openMapPicker);

  els.fieldLuogo.addEventListener('input', (e) => {
    schedulePlaceSearch(e.target.value);
  });

  els.fieldLuogo.addEventListener('keydown', (e) => {
    if (els.placeSuggestions.hidden || placeSuggestionsItems.length === 0) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      updateActivePlaceSuggestion(placeActiveIndex + 1);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      updateActivePlaceSuggestion(placeActiveIndex <= 0 ? placeSuggestionsItems.length - 1 : placeActiveIndex - 1);
    } else if (e.key === 'Enter' && placeActiveIndex >= 0) {
      e.preventDefault();
      selectPlaceSuggestion(placeSuggestionsItems[placeActiveIndex]);
    } else if (e.key === 'Escape') {
      e.preventDefault();
      closePlaceSuggestions();
    }
  });

  document.addEventListener('click', (e) => {
    if (!e.target.closest('.place-autocomplete')) {
      closePlaceSuggestions();
    }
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

  // Personal & Community refresh buttons & Time period filters
  els.btnRefreshPersonal.addEventListener('click', () => refreshCleanups({ silent: false }));
  els.btnRefreshCommunity.addEventListener('click', () => refreshCleanups({ silent: false }));

  document.querySelectorAll('.time-filter-bar[data-time-scope]').forEach((bar) => {
    const scope = bar.dataset.timeScope;
    bar.querySelectorAll('.time-chip').forEach((chip) => {
      chip.addEventListener('click', () => {
        const period = chip.dataset.period || 'all';
        if (scope === 'personal') {
          state.personalTimeFilter = period;
          renderPersonalView();
        } else if (scope === 'community') {
          state.communityTimeFilter = period;
          renderCommunityView();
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
