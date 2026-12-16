import {
  verifyAndLoadData,
  analyzePhoto,
  saveCleanup,
  reverseGeocode,
  normalizeCleanupRecord
} from './api.js';
import {
  processPhotoFile,
  getBrowserLocation,
  toDatetimeLocalValue
} from './media.js';
import {
  calculateImpact,
  calculateEquivalences,
  formatInt,
  formatKg,
  formatCo2,
  formatLiters,
  formatLitersFull,
  formatDateTime
} from './impact.js';

const STORAGE_AUTH_KEY = 'natura_pulita_auth_v1';
const STORAGE_CACHE_KEY = 'natura_pulita_cleanups_cache_v1';

const state = {
  auth: null, // { nome, pin }
  cleanups: [],
  activeView: 'new', // 'new' | 'impact'
  impactScope: 'mine', // 'mine' | 'group'
  photo: null, // { dataUrl, base64, mimeType, width, height, sizeKB, exif }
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

// Leaflet map instances
let impactMap = null;
let impactMarkersLayer = null;
const impactMarkersById = new Map();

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
  loginForm: $('login-form'),
  loginNome: $('login-nome'),
  loginPin: $('login-pin'),
  btnTogglePin: $('btn-toggle-pin'),
  loginServerError: $('login-server-error'),
  btnLoginSubmit: $('btn-login-submit'),

  appShell: $('app-shell'),
  headerUserName: $('header-user-name'),
  btnLogout: $('btn-logout'),
  mainContent: $('main-content'),

  viewNew: $('view-new'),
  viewImpact: $('view-impact'),
  navBtnNew: $('nav-btn-new'),
  navBtnImpact: $('nav-btn-impact'),

  // Nuova Raccolta
  cleanupForm: $('cleanup-form'),
  btnResetForm: $('btn-reset-form'),
  inputPhotoCamera: $('input-photo-camera'),
  inputPhotoGallery: $('input-photo-gallery'),
  exifBadge: $('exif-badge'),
  photoPreviewBox: $('photo-preview-box'),
  photoPreviewImg: $('photo-preview-img'),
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

  // Impatto & Mappa
  impactSubtitle: $('impact-subtitle'),
  btnRefreshData: $('btn-refresh-data'),
  toggleScopeMine: $('toggle-scope-mine'),
  toggleScopeGroup: $('toggle-scope-group'),
  kpiKg: $('kpi-kg'),
  kpiCountSummary: $('kpi-count-summary'),
  kpiWater: $('kpi-water'),
  kpiWaterSub: $('kpi-water-sub'),
  kpiCo2: $('kpi-co2'),
  kpiCo2Sub: $('kpi-co2-sub'),
  equivalencesList: $('equivalences-list'),
  leaderboardCard: $('leaderboard-card'),
  leaderboardCount: $('leaderboard-count'),
  leaderboardList: $('leaderboard-list'),
  mapPinsBadge: $('map-pins-badge'),
  impactMapEl: $('impact-map'),
  mapEmptyNote: $('map-empty-note'),
  historyCountBadge: $('history-count-badge'),
  historyList: $('history-list'),
  historyEmpty: $('history-empty'),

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
    if (parsed?.nome && parsed?.pin) {
      return { nome: String(parsed.nome), pin: String(parsed.pin) };
    }
  } catch {
    // ignore corrupted localStorage
  }
  return null;
}

function saveAuth(auth) {
  state.auth = auth;
  localStorage.setItem(STORAGE_AUTH_KEY, JSON.stringify(auth));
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

function showAuthScreen(errorMessage = '') {
  els.appShell.hidden = true;
  els.authScreen.hidden = false;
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
  setButtonLoading(els.btnRefreshData, true, 'Aggiorno...', idleRefreshHtml);

  try {
    const result = await verifyAndLoadData(state.auth.nome, state.auth.pin);
    state.cleanups = result.cleanups;
    saveCachedCleanups(state.cleanups);
    renderImpactView();
    if (!silent) {
      showToast(`Dati aggiornati (${state.cleanups.length} raccolte).`, 'success');
    }
  } catch (err) {
    if (err.isAuthError) {
      clearAuth();
      showAuthScreen(err.message || 'PIN non più valido. Effettua nuovamente l’accesso.');
      return;
    }
    if (!silent) {
      showToast(err.message || 'Errore di connessione durante l’aggiornamento.', 'error');
    }
  } finally {
    state.isLoadingData = false;
    setButtonLoading(els.btnRefreshData, false, '', idleRefreshHtml);
  }
}

/* ==========================================================================
   Navigation
   ========================================================================== */

function switchView(view, moveFocus = true) {
  state.activeView = view;
  const isNew = view === 'new';

  els.viewNew.hidden = !isNew;
  els.viewImpact.hidden = isNew;

  els.navBtnNew.setAttribute('aria-current', isNew ? 'page' : 'false');
  els.navBtnImpact.setAttribute('aria-current', isNew ? 'false' : 'page');

  if (!isNew) {
    renderImpactView();
    window.setTimeout(() => {
      if (impactMap) {
        impactMap.invalidateSize();
        renderImpactMap(getScopedCleanups());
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
   Photo Handling, EXIF & AI Analysis
   ========================================================================== */

async function handlePhotoSelected(event) {
  const file = event.target.files?.[0];
  // Consente di ricaricare la stessa foto se rimossa
  event.target.value = '';
  if (!file) return;

  els.aiFeedback.hidden = true;
  showToast('Elaborazione foto ed estrazione metadati EXIF...', 'info');

  try {
    const processed = await processPhotoFile(file);
    state.photo = processed;

    els.photoPreviewImg.src = processed.dataUrl;
    els.photoPreviewMeta.textContent = `${processed.width}×${processed.height}px · ${processed.sizeKB} KB (JPEG 0.8)`;
    els.photoPreviewBox.hidden = false;
    els.aiBlock.hidden = false;

    const { exif } = processed;
    const exifParts = [];
    if (exif.hasGps) exifParts.push('GPS');
    if (exif.hasDate) exifParts.push('Data/Ora');

    if (exifParts.length > 0) {
      els.exifBadge.textContent = `EXIF: ${exifParts.join(' + ')}`;
      els.exifBadge.className = 'card__badge card__badge--water';
      els.exifBadge.hidden = false;
    } else {
      els.exifBadge.textContent = 'Nessun EXIF';
      els.exifBadge.className = 'card__badge card__badge--amber';
      els.exifBadge.hidden = false;
    }

    if (exif.hasDate && exif.timestamp) {
      els.fieldDatetime.value = toDatetimeLocalValue(exif.timestamp);
    }

    if (exif.hasGps) {
      await applyCoordinates(exif.lat, exif.lng, 'exif', { autoGeocode: true });
      showToast('Coordinate e luogo estratti dai metadati della foto!', 'success');
    } else {
      // Fallback automatico su navigator.geolocation se mancano EXIF GPS
      showToast('Foto senza GPS EXIF: provo a rilevare la posizione attuale...', 'info');
      await triggerBrowserGps({ silent: false });
    }
  } catch (err) {
    showToast(err.message || 'Errore durante l’elaborazione della foto.', 'error');
  }
}

function clearPhotoState() {
  state.photo = null;
  els.photoPreviewImg.removeAttribute('src');
  els.photoPreviewBox.hidden = true;
  els.aiBlock.hidden = true;
  els.aiFeedback.hidden = true;
  els.exifBadge.hidden = true;
}

async function handleAnalyzeWithAi() {
  if (!state.photo || !state.auth || state.isAnalyzing) return;

  state.isAnalyzing = true;
  const idleHtml = '<span aria-hidden="true">✨</span><span>Analizza con IA</span>';
  setButtonLoading(els.btnAnalyzeAi, true, 'Analisi IA in corso...', idleHtml);
  els.aiFeedback.hidden = true;

  try {
    const result = await analyzePhoto({
      nome: state.auth.nome,
      pin: state.auth.pin,
      imageBase64: state.photo.base64,
      mimeType: state.photo.mimeType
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

    els.aiFeedback.className = 'ai-feedback ai-feedback--success';
    els.aiFeedback.textContent = result.descrizione
      ? `Stima IA: ${result.descrizione} — Controlla il peso con il dinamometro e modifica i campi se necessario.`
      : 'Stima IA completata! Controlla il peso con il dinamometro e ritocca i contatori se necessario prima di salvare.';
    els.aiFeedback.hidden = false;
    showToast('Contatori pre-compilati dall’IA.', 'success');
  } catch (err) {
    els.aiFeedback.className = 'ai-feedback ai-feedback--error';
    els.aiFeedback.textContent = err.message || 'Analisi IA non riuscita. Puoi inserire i dati manualmente.';
    els.aiFeedback.hidden = false;
    showToast('Analisi IA non riuscita.', 'error');
  } finally {
    state.isAnalyzing = false;
    setButtonLoading(els.btnAnalyzeAi, false, '', idleHtml);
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
      pin: state.auth.pin,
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
    switchView('impact', true);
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
   Impact & Map Screen Rendering
   ========================================================================== */

function getScopedCleanups() {
  if (state.impactScope === 'group') {
    return state.cleanups;
  }
  const me = (state.auth?.nome || '').trim().toLowerCase();
  return state.cleanups.filter((c) => c.nome.trim().toLowerCase() === me);
}

function renderImpactView() {
  const scoped = getScopedCleanups();
  const isGroup = state.impactScope === 'group';

  els.toggleScopeMine.setAttribute('aria-pressed', String(!isGroup));
  els.toggleScopeGroup.setAttribute('aria-pressed', String(isGroup));
  els.impactSubtitle.textContent = isGroup
    ? 'Contributo combinato di tutti gli amici del gruppo.'
    : `Le raccolte registrate da ${state.auth?.nome || 'te'}.`;

  let totalKg = 0;
  let totalCo2 = 0;
  let totalWater = 0;
  let totalPieces = 0;
  let totalPlastica = 0;
  let totalMozziconi = 0;

  for (const c of scoped) {
    totalKg += c.peso_kg;
    totalCo2 += c.co2_kg;
    totalWater += c.acqua_litri;
    totalPlastica += c.plastica;
    totalMozziconi += c.mozziconi;
    totalPieces += c.plastica + c.metallo + c.vetro + c.mozziconi + c.indifferenziato;
  }

  const eq = calculateEquivalences({
    totalKg,
    totalPlastica,
    co2Kg: totalCo2,
    waterLiters: totalWater
  });

  // KPI cards
  els.kpiKg.textContent = formatKg(totalKg);
  els.kpiCountSummary.textContent =
    `${formatInt(scoped.length)} ${scoped.length === 1 ? 'raccolta' : 'raccolte'} · ${formatInt(totalPieces)} pezzi contati`;
  els.kpiWater.textContent = formatLiters(totalWater);
  els.kpiWaterSub.textContent =
    eq.bathtubsEquivalent >= 2
      ? `≈ ${formatInt(eq.bathtubsEquivalent)} vasche da bagno`
      : `≈ ${formatInt(eq.showersEquivalent)} docce`;
  els.kpiCo2.textContent = formatCo2(totalCo2);
  els.kpiCo2Sub.textContent = `≈ ${formatInt(eq.carKmAvoided)} km in auto evitati`;

  // Concrete Equivalences
  renderEquivalences({ eq, totalWater, totalCo2, totalMozziconi });

  // Leaderboard (Group mode)
  els.leaderboardCard.hidden = !isGroup;
  if (isGroup) {
    renderLeaderboard(state.cleanups);
  }

  // Interactive Map
  renderImpactMap(scoped);

  // Recent History
  renderHistoryList(scoped);
}

function renderEquivalences({ eq, totalWater, totalCo2, totalMozziconi }) {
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

  els.equivalencesList.replaceChildren(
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

function renderLeaderboard(allCleanups) {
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

  const ranked = [...map.values()].sort((a, b) => b.kg - a.kg || b.count - a.count);
  const maxKg = ranked[0]?.kg || 1;
  const meKey = (state.auth?.nome || '').trim().toLowerCase();

  els.leaderboardCount.textContent = `${ranked.length} ${ranked.length === 1 ? 'amico' : 'amici'}`;

  if (ranked.length === 0) {
    const li = document.createElement('li');
    li.className = 'empty-state';
    li.textContent = 'Nessuna raccolta ancora registrata nel gruppo.';
    els.leaderboardList.replaceChildren(li);
    return;
  }

  els.leaderboardList.replaceChildren(
    ...ranked.map((entry, idx) => {
      const isMe = entry.nome.trim().toLowerCase() === meKey;
      const li = document.createElement('li');
      li.className = `leader-row ${isMe ? 'leader-row--me' : ''}`;

      const top = document.createElement('div');
      top.className = 'leader-row__top';

      const who = document.createElement('div');
      who.className = 'leader-row__who';

      const rank = document.createElement('span');
      rank.className = `leader-rank ${idx < 3 ? `leader-rank--${idx + 1}` : ''}`;
      rank.textContent = String(idx + 1);

      const nameEl = document.createElement('span');
      nameEl.textContent = isMe ? `${entry.nome} (tu)` : entry.nome;

      who.append(rank, nameEl);

      const right = document.createElement('div');
      right.style.textAlign = 'right';

      const kgEl = document.createElement('div');
      kgEl.className = 'leader-row__metrics tnum';
      kgEl.textContent = formatKg(entry.kg);

      const subEl = document.createElement('div');
      subEl.className = 'leader-row__sub tnum';
      subEl.textContent = `${entry.count} ${entry.count === 1 ? 'uscita' : 'uscite'} · ${formatLiters(entry.water)}`;

      right.append(kgEl, subEl);
      top.append(who, right);

      const bar = document.createElement('div');
      bar.className = 'leader-bar';
      const fill = document.createElement('div');
      fill.className = 'leader-bar__fill';
      const pct = maxKg > 0 ? Math.max(6, Math.round((entry.kg / maxKg) * 100)) : 6;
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

function renderImpactMap(scopedCleanups) {
  const geotagged = scopedCleanups.filter((c) => c.lat !== null && c.lng !== null);
  els.mapPinsBadge.textContent = `${geotagged.length} ${geotagged.length === 1 ? 'pin' : 'pin'}`;
  els.mapEmptyNote.hidden = geotagged.length > 0;

  if (!window.L) {
    els.mapEmptyNote.hidden = false;
    els.mapEmptyNote.textContent = 'Mappa non disponibile senza connessione internet.';
    return;
  }

  if (!impactMap) {
    impactMap = window.L.map(els.impactMapEl, { zoomControl: true }).setView([42.5, 12.5], 5);
    window.L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 19
    }).addTo(impactMap);
    impactMarkersLayer = window.L.layerGroup().addTo(impactMap);
  }

  impactMarkersLayer.clearLayers();
  impactMarkersById.clear();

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
    marker.addTo(impactMarkersLayer);
    impactMarkersById.set(c.id, marker);
    bounds.push([c.lat, c.lng]);
  }

  if (bounds.length === 1) {
    impactMap.setView(bounds[0], 13);
  } else if (bounds.length > 1) {
    impactMap.fitBounds(bounds, { padding: [32, 32], maxZoom: 14 });
  } else {
    impactMap.setView([42.5, 12.5], 5);
  }
}

function renderHistoryList(scopedCleanups) {
  const recent = scopedCleanups.slice(0, 25);
  els.historyCountBadge.textContent = String(scopedCleanups.length);
  els.historyEmpty.hidden = recent.length > 0;

  if (recent.length === 0) {
    els.historyList.replaceChildren();
    return;
  }

  els.historyList.replaceChildren(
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
          const marker = impactMarkersById.get(c.id);
          els.impactMapEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
          if (impactMap && marker) {
            impactMap.setView([c.lat, c.lng], 14, { animate: true });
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

  // PIN visibility toggle
  els.btnTogglePin.addEventListener('click', () => {
    const isPassword = els.loginPin.type === 'password';
    els.loginPin.type = isPassword ? 'text' : 'password';
    els.btnTogglePin.setAttribute('aria-pressed', String(isPassword));
    els.btnTogglePin.setAttribute('aria-label', isPassword ? 'Nascondi PIN' : 'Mostra PIN');
    const iconShow = $('icon-pin-show');
    const iconHide = $('icon-pin-hide');
    if (iconShow && iconHide) {
      iconShow.hidden = isPassword;
      iconHide.hidden = !isPassword;
    }
  });

  // Login Form
  els.loginForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    els.loginServerError.hidden = true;

    if (!els.loginForm.checkValidity()) {
      const firstInvalid = els.loginForm.querySelector(':invalid');
      if (firstInvalid) {
        firstInvalid.dispatchEvent(new Event('invalid', { cancelable: true }));
        firstInvalid.focus();
      }
      return;
    }

    const nome = els.loginNome.value.trim();
    const pin = els.loginPin.value.trim();
    const idleHtml = '<span>Accedi al gruppo</span>';
    setButtonLoading(els.btnLoginSubmit, true, 'Verifica in corso...', idleHtml);

    try {
      const res = await verifyAndLoadData(nome, pin);
      saveAuth({ nome: res.user.nome || nome, pin });
      state.cleanups = res.cleanups;
      saveCachedCleanups(state.cleanups);
      els.loginForm.reset();
      enterAppShell();
      showToast(`Benvenuto/a, ${state.auth.nome}!`, 'success');
    } catch (err) {
      els.loginServerError.textContent = err.message || 'Verifica fallita. Controlla Nome e PIN.';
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

  // Bottom Navigation
  [els.navBtnNew, els.navBtnImpact].forEach((btn) => {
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

  // Impact view scope toggle & refresh
  els.toggleScopeMine.addEventListener('click', () => {
    state.impactScope = 'mine';
    renderImpactView();
  });

  els.toggleScopeGroup.addEventListener('click', () => {
    state.impactScope = 'group';
    renderImpactView();
  });

  els.btnRefreshData.addEventListener('click', () => refreshCleanups({ silent: false }));
}

function registerServiceWorker() {
  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('./sw.js').catch((err) => {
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
