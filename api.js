/**
 * Client API per il backend Google Apps Script e reverse geocoding OpenStreetMap Nominatim.
 * Nota CORS GAS: tutte le POST usano Content-Type: text/plain;charset=utf-8 e redirect: 'follow'.
 */

import {
  IMPACT_CONFIG,
  calculateImpact,
  parseSafeNumber,
  round4
} from './impact.js?v=12';

export const BACKEND_URL =
  'https://script.google.com/macros/s/AKfycbyHITFIU4T7I-yoSZ5yT2-qfAMsiRLtLhm7-d_p9VULw4LROudu294I19ekt6PhNyKA/exec';

function firstDefined(obj, keys, fallback = undefined) {
  if (!obj || typeof obj !== 'object') return fallback;
  for (const key of keys) {
    if (obj[key] !== undefined && obj[key] !== null && obj[key] !== '') {
      return obj[key];
    }
  }
  return fallback;
}

function toNum(val, fallback = 0) {
  return parseSafeNumber(val, fallback);
}

function toOptionalCoord(val) {
  if (val === null || val === undefined || val === '') return null;
  const n = toNum(val, NaN);
  return Number.isFinite(n) && n !== 0 ? n : null;
}

const STREET_PREFIX_RE =
  /^(via|viale|v\.le|piazza|piazzale|p\.zza|corso|c\.so|largo|vicolo|vico|strada|str\.|lungomare|lungolago|passaggio|traversa|contrada|borgo|salita|discesa|circonvallazione|s\.s\.|s\.p\.|ss\s?\d|sp\s?\d)\b/i;

const RAW_COORDS_RE = /^-?\d+(?:\.\d+)?\s*,\s*-?\d+(?:\.\d+)?$/;

/**
 * Estrae solo il Comune/località generica da un luogo completo per la privacy nella vista Community
 * (rimuove vie, piazze, numeri civici, CAP e coordinate grezze).
 */
export function extractComuneForCommunity(luogo) {
  const raw = String(luogo || '').trim();
  if (!raw || /^luogo non specificato$/i.test(raw)) {
    return 'Località non indicata';
  }
  if (RAW_COORDS_RE.test(raw)) {
    return 'Area geolocalizzata';
  }

  const parts = raw
    .split(',')
    .map((p) => p.trim())
    .filter(Boolean);

  if (parts.length > 1) {
    // Rimuove eventuali suffissi come Paese, sigle provincia (2 lettere) o CAP puri
    const cleaned = parts
      .map((p) => p.replace(/^\d{5}\s+/, '').replace(/\s*\([A-Z]{2}\)$/, '').trim())
      .filter(
        (p) =>
          p &&
          !/^(italia|italy|svizzera|switzerland|francia|france|austria|slovenia)$/i.test(p) &&
          !/^[A-Z]{2}$/.test(p) &&
          !/^\d{5}$/.test(p)
      );

    // Prende l'ultimo segmento che non è una via/indirizzo
    for (let i = cleaned.length - 1; i >= 0; i--) {
      if (!STREET_PREFIX_RE.test(cleaned[i])) {
        return cleaned[i];
      }
    }
    return 'Zona riservata';
  }

  const single = parts[0].replace(/^\d{5}\s+/, '').replace(/\s*\([A-Z]{2}\)$/, '').trim();
  if (!single || STREET_PREFIX_RE.test(single)) {
    return 'Zona riservata';
  }
  return single;
}

/**
 * Normalizza un record di raccolta proveniente da Google Sheets / GAS.
 * Ricalcola SEMPRE CO₂e e Acqua grigia lato client a partire dai dati grezzi
 * (pezzi e kg per categoria), ignorando eventuali totali storici precalcolati sul Foglio.
 * Eventuali valori storici nella colonna legacy Ambiente sono ignorati senza errori.
 */
export function normalizeCleanupRecord(raw, idx = 0) {
  const nome = String(
    firstDefined(raw, ['Utente', 'utente', 'nome', 'Nome', 'user', 'autore', 'amico'], 'Amico')
  ).trim();

  const timestamp = String(
    firstDefined(raw, [
      'DataOra', 'dataOra', 'timestamp', 'Timestamp', 'data_ora',
      'data', 'Data', 'date', 'created_at', 'createdAt'
    ], '')
  );

  const lat = toOptionalCoord(firstDefined(raw, ['Latitudine', 'latitudine', 'lat', 'Lat', 'latitude']));
  const lng = toOptionalCoord(firstDefined(raw, ['Longitudine', 'longitudine', 'lng', 'Lng', 'lon', 'Lon', 'longitude']));

  const luogo = String(
    firstDefined(raw, ['Luogo', 'luogo', 'localita', 'Localita', 'location', 'place', 'indirizzo'], '')
  ).trim();

  const declaredPesoKg = round4(
    Math.max(0, toNum(firstDefined(raw, ['PesoKg', 'pesoKg', 'peso_kg', 'peso', 'Peso', 'weight_kg', 'weightKg', 'weight'], 0)))
  );

  const plastica = Math.max(
    0,
    Math.round(toNum(firstDefined(raw, ['PlasticaPz', 'plasticaPz', 'plastica', 'Plastica', 'plastic', 'pezzi_plastica', 'pezziPlastica'], 0)))
  );
  let alluminio = Math.max(
    0,
    Math.round(toNum(firstDefined(raw, ['AlluminioPz', 'alluminioPz', 'alluminio', 'Alluminio', 'aluminum'], 0)))
  );
  let altro_metallo = Math.max(
    0,
    Math.round(toNum(firstDefined(raw, ['AltroMetalloPz', 'altroMetalloPz', 'altro_metallo', 'altroMetallo'], 0)))
  );
  const legacyMetallo = Math.max(
    0,
    Math.round(toNum(firstDefined(raw, ['MetalloPz', 'metalloPz', 'metallo', 'Metallo', 'metal', 'pezzi_metallo', 'pezziMetallo'], 0)))
  );
  if (legacyMetallo > 0 && alluminio === 0 && altro_metallo === 0) {
    if (IMPACT_CONFIG.LEGACY_METALLO_CATEGORY === 'alluminio') {
      alluminio = legacyMetallo;
    } else {
      altro_metallo = legacyMetallo;
    }
  }
  const vetro = Math.max(
    0,
    Math.round(toNum(firstDefined(raw, ['VetroPz', 'vetroPz', 'vetro', 'Vetro', 'glass', 'pezzi_vetro', 'pezziVetro'], 0)))
  );
  const mozziconi = Math.max(
    0,
    Math.round(toNum(firstDefined(raw, ['MozziconiPz', 'mozziconiPz', 'mozziconi', 'Mozziconi', 'butts', 'cigarette_butts', 'sigarette'], 0)))
  );
  const indifferenziato = Math.max(
    0,
    Math.round(toNum(firstDefined(raw, ['IndifferenziatoPz', 'indifferenziatoPz', 'indifferenziato', 'Indifferenziato', 'altro', 'misto', 'other', 'general'], 0)))
  );

  const rawKgNested = raw?.kgByCategory && typeof raw.kgByCategory === 'object' ? raw.kgByCategory : {};
  const plasticaKg = round4(Math.max(0, toNum(firstDefined(raw, ['PlasticaKg', 'plasticaKg', 'plastica_kg'], rawKgNested.plastica ?? 0))));
  let alluminioKg = round4(Math.max(0, toNum(firstDefined(raw, ['AlluminioKg', 'alluminioKg', 'alluminio_kg'], rawKgNested.alluminio ?? 0))));
  let altroMetalloKg = round4(Math.max(0, toNum(firstDefined(raw, ['AltroMetalloKg', 'altroMetalloKg', 'altro_metallo_kg'], rawKgNested.altro_metallo ?? 0))));
  const legacyMetalKg = round4(Math.max(0, toNum(firstDefined(raw, ['MetalloKg', 'metalloKg', 'metallo_kg'], rawKgNested.metallo ?? 0))));
  if (legacyMetalKg > 0 && alluminioKg === 0 && altroMetalloKg === 0) {
    if (IMPACT_CONFIG.LEGACY_METALLO_CATEGORY === 'alluminio') {
      alluminioKg = legacyMetalKg;
    } else {
      altroMetalloKg = legacyMetalKg;
    }
  }
  const vetroKg = round4(Math.max(0, toNum(firstDefined(raw, ['VetroKg', 'vetroKg', 'vetro_kg'], rawKgNested.vetro ?? 0))));
  const mozziconiKg = round4(Math.max(0, toNum(firstDefined(raw, ['MozziconiKg', 'mozziconiKg', 'mozziconi_kg'], rawKgNested.mozziconi ?? 0))));
  const indifferenziatoKg = round4(Math.max(0, toNum(firstDefined(raw, ['IndifferenziatoKg', 'indifferenziatoKg', 'indifferenziato_kg'], rawKgNested.indifferenziato ?? 0))));

  // Ricalcolo SEMPRE lato client dai dati grezzi (ignora CO2RisparmiataKg / AcquaSalvataLitri stantii dal Foglio)
  const computed = calculateImpact({
    peso_kg: declaredPesoKg,
    plastica,
    alluminio,
    altro_metallo,
    vetro,
    mozziconi,
    indifferenziato,
    kgByCategory: {
      plastica: plasticaKg,
      alluminio: alluminioKg,
      altro_metallo: altroMetalloKg,
      vetro: vetroKg,
      mozziconi: mozziconiKg,
      indifferenziato: indifferenziatoKg
    }
  });

  const note = String(firstDefined(raw, ['Note', 'note', 'descrizione', 'commento', 'notes'], '')).trim();
  const fotoUrl = String(firstDefined(raw, ['foto_url', 'fotoUrl', 'imageUrl', 'photoUrl', 'foto'], '')).trim();
  const aiCalls = Math.max(
    0,
    Math.round(toNum(firstDefined(raw, ['ChiamateIA', 'chiamateIA', 'chiamate_ia', 'aiCalls', 'ai_calls'], 0)))
  );
  const modalita = String(firstDefined(raw, ['Modalita', 'modalita'], 'Foto/Manuale')).trim() || 'Foto/Manuale';

  return {
    id: String(firstDefined(raw, ['ID', 'id', 'row'], `${timestamp || 'rec'}-${idx}`)),
    nome,
    timestamp,
    lat,
    lng,
    luogo: luogo || (lat !== null && lng !== null ? `${lat.toFixed(4)}, ${lng.toFixed(4)}` : 'Luogo non specificato'),
    peso_kg: computed.peso_kg,
    plastica: computed.pieces.plastica,
    alluminio: computed.pieces.alluminio,
    altro_metallo: computed.pieces.altro_metallo,
    vetro: computed.pieces.vetro,
    mozziconi: computed.pieces.mozziconi,
    indifferenziato: computed.pieces.indifferenziato,
    kgByCategory: computed.kgByCategory,
    co2_kg: computed.co2_kg,
    acqua_litri: computed.acqua_litri,
    totalPieces: computed.totalPieces,
    aiCalls,
    modalita,
    note,
    fotoUrl
  };
}

function normalizeStringList(raw) {
  if (Array.isArray(raw)) {
    return raw.map((x) => String(x || '').trim()).filter(Boolean);
  }
  const s = String(raw || '').trim();
  if (!s) return [];
  return s.split(/\s*[;•\n]\s*/).map((x) => x.trim()).filter(Boolean);
}

/**
 * Normalizza un record proveniente dal foglio "Segnalazioni".
 */
export function normalizeReportRecord(raw, idx = 0) {
  const nome = String(firstDefined(raw, ['Utente', 'utente', 'nome', 'Nome'], 'Partecipante')).trim();
  const timestamp = String(firstDefined(raw, ['DataOra', 'dataOra', 'timestamp'], ''));
  const lat = toOptionalCoord(firstDefined(raw, ['Latitudine', 'latitudine', 'lat']));
  const lng = toOptionalCoord(firstDefined(raw, ['Longitudine', 'longitudine', 'lng', 'lon']));
  const luogo = String(firstDefined(raw, ['Luogo', 'luogo'], '')).trim();
  const descrizione = String(firstDefined(raw, ['Descrizione', 'descrizione'], '')).trim();
  const rawStato = String(firstDefined(raw, ['Stato', 'stato'], 'Aperta')).trim().toLowerCase();
  const stato = rawStato === 'risolta' || rawStato === 'resolved' ? 'Risolta' : 'Aperta';
  const attrezzaturaConsigliata = normalizeStringList(
    firstDefined(raw, ['AttrezzaturaConsigliata', 'attrezzaturaConsigliata'], [])
  );
  const materialiPericolosi = normalizeStringList(
    firstDefined(raw, ['MaterialiPericolosi', 'materialiPericolosi'], [])
  );
  const aiCalls = Math.max(0, Math.round(toNum(firstDefined(raw, ['ChiamateIA', 'chiamateIA', 'aiCalls'], 0))));
  const note = String(firstDefined(raw, ['Note', 'note'], '')).trim();

  return {
    id: String(firstDefined(raw, ['ID', 'id'], `SG-${timestamp || 'rec'}-${idx}`)),
    nome,
    timestamp,
    lat,
    lng,
    luogo: luogo || (lat !== null && lng !== null ? `${lat.toFixed(4)}, ${lng.toFixed(4)}` : 'Luogo non specificato'),
    descrizione,
    stato,
    attrezzaturaConsigliata,
    materialiPericolosi,
    aiCalls,
    note
  };
}

async function parseGasResponse(response) {
  const text = await response.text();
  if (!response.ok) {
    throw new Error(`Errore server (${response.status}). Riprova tra qualche istante.`);
  }

  let json;
  try {
    json = JSON.parse(text);
  } catch {
    if (text.includes('<!DOCTYPE') || text.includes('<html')) {
      throw new Error('Risposta HTML dal backend Google Apps Script. Verifica che la Web App sia pubblicata con accesso "Chiunque".');
    }
    throw new Error('Risposta non valida dal server.');
  }

  const explicitFailure =
    json?.ok === false ||
    json?.success === false ||
    json?.authorized === false ||
    json?.status === 'error' ||
    json?.status === 'unauthorized' ||
    Boolean(json?.error);

  if (explicitFailure) {
    const serverMsg = json?.error || json?.message || json?.messaggio || 'Credenziali non valide o operazione rifiutata.';
    const err = new Error(serverMsg);
    const errCode = json?.errorCode || json?.code || null;
    err.code = errCode;
    err.errorCode = errCode;
    err.isRateLimit = errCode === 'AI_RATE_LIMIT';
    if (errCode === 'UNAUTHORIZED') {
      err.isAuthError = true;
    } else if (errCode) {
      err.isAuthError = false;
    } else {
      err.isAuthError =
        json?.authorized === false ||
        json?.status === 'unauthorized' ||
        /password|pin|accesso|autorizz|credenzial|unauthorized|forbidden/i.test(serverMsg);
    }
    throw err;
  }

  return json;
}

function extractRecordsArray(json) {
  if (Array.isArray(json)) return json;
  const candidates = ['raccolte', 'cleanups', 'data', 'records', 'rows', 'items', 'storico'];
  for (const key of candidates) {
    if (Array.isArray(json?.[key])) {
      return json[key];
    }
  }
  return [];
}

/**
 * Normalizza la risposta di analyze_photo / estimate_bag (6 categorie: pezzi + kg).
 */
export function normalizeAnalyzeResponse(json) {
  const src = json?.analisi || json?.data || json?.result || json?.analysis || json?.stima || json;

  const descrizione = String(
    firstDefined(src, ['descrizione', 'note', 'summary', 'commento'], '')
  ).trim();

  const rawContains = src?.contieneRifiuti;
  const explicitNoWaste =
    rawContains === false || String(rawContains ?? '').trim().toLowerCase() === 'false';

  const zeroKg = {
    plastica: 0,
    alluminio: 0,
    altro_metallo: 0,
    vetro: 0,
    mozziconi: 0,
    indifferenziato: 0
  };

  if (explicitNoWaste) {
    return {
      contieneRifiuti: false,
      plastica: 0,
      alluminio: 0,
      altro_metallo: 0,
      vetro: 0,
      mozziconi: 0,
      indifferenziato: 0,
      kgByCategory: zeroKg,
      peso_kg: 0,
      materialiPericolosi: [],
      descrizione,
      note: descrizione
    };
  }

  const plastica = Math.max(0, Math.round(toNum(firstDefined(src, ['plasticaPz', 'PlasticaPz', 'plastica', 'plastic'], 0))));
  let alluminio = Math.max(0, Math.round(toNum(firstDefined(src, ['alluminioPz', 'AlluminioPz', 'alluminio'], 0))));
  let altro_metallo = Math.max(0, Math.round(toNum(firstDefined(src, ['altroMetalloPz', 'AltroMetalloPz', 'altro_metallo', 'altroMetallo'], 0))));
  const legacyMetal = Math.max(0, Math.round(toNum(firstDefined(src, ['metalloPz', 'MetalloPz', 'metallo', 'metal'], 0))));
  if (legacyMetal > 0 && alluminio === 0 && altro_metallo === 0) {
    if (IMPACT_CONFIG.LEGACY_METALLO_CATEGORY === 'alluminio') alluminio = legacyMetal;
    else altro_metallo = legacyMetal;
  }
  const vetro = Math.max(0, Math.round(toNum(firstDefined(src, ['vetroPz', 'VetroPz', 'vetro', 'glass'], 0))));
  const mozziconi = Math.max(0, Math.round(toNum(firstDefined(src, ['mozziconiPz', 'MozziconiPz', 'mozziconi', 'butts'], 0))));
  const indifferenziato = Math.max(0, Math.round(toNum(firstDefined(src, ['indifferenziatoPz', 'IndifferenziatoPz', 'indifferenziato', 'altro', 'misto'], 0))));

  const nestedKg = src?.kgByCategory && typeof src.kgByCategory === 'object' ? src.kgByCategory : {};
  const plasticaKg = round4(Math.max(0, toNum(firstDefined(src, ['plasticaKg', 'PlasticaKg', 'plastica_kg'], nestedKg.plastica ?? 0))));
  let alluminioKg = round4(Math.max(0, toNum(firstDefined(src, ['alluminioKg', 'AlluminioKg', 'alluminio_kg'], nestedKg.alluminio ?? 0))));
  let altroMetalloKg = round4(Math.max(0, toNum(firstDefined(src, ['altroMetalloKg', 'AltroMetalloKg', 'altro_metallo_kg'], nestedKg.altro_metallo ?? 0))));
  const legacyMetalKg = round4(Math.max(0, toNum(firstDefined(src, ['metalloKg', 'MetalloKg', 'metallo_kg'], nestedKg.metallo ?? 0))));
  if (legacyMetalKg > 0 && alluminioKg === 0 && altroMetalloKg === 0) {
    if (IMPACT_CONFIG.LEGACY_METALLO_CATEGORY === 'alluminio') alluminioKg = legacyMetalKg;
    else altroMetalloKg = legacyMetalKg;
  }
  const vetroKg = round4(Math.max(0, toNum(firstDefined(src, ['vetroKg', 'VetroKg', 'vetro_kg'], nestedKg.vetro ?? 0))));
  const mozziconiKg = round4(Math.max(0, toNum(firstDefined(src, ['mozziconiKg', 'MozziconiKg', 'mozziconi_kg'], nestedKg.mozziconi ?? 0))));
  const indifferenziatoKg = round4(Math.max(0, toNum(firstDefined(src, ['indifferenziatoKg', 'IndifferenziatoKg', 'indifferenziato_kg'], nestedKg.indifferenziato ?? 0))));

  const kgByCategory = {
    plastica: plasticaKg,
    alluminio: alluminioKg,
    altro_metallo: altroMetalloKg,
    vetro: vetroKg,
    mozziconi: mozziconiKg,
    indifferenziato: indifferenziatoKg
  };
  const sumCatKg = round4(
    plasticaKg + alluminioKg + altroMetalloKg + vetroKg + mozziconiKg + indifferenziatoKg
  );
  const declaredPeso = round4(
    Math.max(0, toNum(firstDefined(src, ['pesoKg', 'PesoKg', 'peso_kg', 'peso_stimato_kg', 'peso', 'weight_kg'], 0)))
  );
  const peso_kg = declaredPeso > 0 ? declaredPeso : sumCatKg;

  const totalPieces = plastica + alluminio + altro_metallo + vetro + mozziconi + indifferenziato;
  const contieneRifiuti = totalPieces > 0 || peso_kg > 0;

  const materialiPericolosi = contieneRifiuti
    ? normalizeStringList(firstDefined(src, ['materialiPericolosi', 'MaterialiPericolosi', 'hazards'], []))
    : [];

  return {
    contieneRifiuti,
    plastica,
    alluminio,
    altro_metallo,
    vetro,
    mozziconi,
    indifferenziato,
    kgByCategory,
    peso_kg,
    materialiPericolosi,
    descrizione,
    note: descrizione
  };
}

/**
 * Normalizza la risposta di analyze_report (Segnalazioni).
 */
export function normalizeReportAnalyzeResponse(json) {
  const src = json?.analisi || json?.data || json?.result || json;
  const rawContains = src?.contieneRifiuti;
  const contieneRifiuti = !(rawContains === false || String(rawContains ?? '').trim().toLowerCase() === 'false');
  const descrizione = String(firstDefined(src, ['descrizione', 'summary', 'note'], '')).trim();

  return {
    contieneRifiuti,
    descrizione,
    materialiPericolosi: contieneRifiuti
      ? normalizeStringList(firstDefined(src, ['materialiPericolosi', 'MaterialiPericolosi'], []))
      : [],
    attrezzaturaConsigliata: contieneRifiuti
      ? normalizeStringList(firstDefined(src, ['attrezzaturaConsigliata', 'AttrezzaturaConsigliata'], []))
      : []
  };
}

function normalizeFootprintItems(list) {
  if (!Array.isArray(list)) return [];
  return list
    .filter((item) => item && typeof item === 'object' && String(item.nome || item.name || '').trim())
    .map((item) => ({
      nome: String(item.nome || item.name || '').trim(),
      co2KgAnno: Math.max(0, Math.round(toNum(item.co2KgAnno ?? item.co2Kg, 0))),
      notaBreve: String(item.notaBreve || item.nota || '').trim()
    }));
}

/**
 * Normalizza il profilo annuale personale "La mia impronta" proveniente da GAS.
 */
export function normalizeFootprintProfile(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const inner = raw.profilo && typeof raw.profilo === 'object' ? raw.profilo : raw;
  const vociBase = normalizeFootprintItems(inner.vociBase);
  const vociGeneraliExtra = normalizeFootprintItems(inner.vociGeneraliExtra);
  const vociCompensabili = normalizeFootprintItems(inner.vociCompensabili);

  const computedTotal =
    vociBase.reduce((s, x) => s + x.co2KgAnno, 0) +
    vociGeneraliExtra.reduce((s, x) => s + x.co2KgAnno, 0) +
    vociCompensabili.reduce((s, x) => s + x.co2KgAnno, 0);
  const computedComp = vociCompensabili.reduce((s, x) => s + x.co2KgAnno, 0);

  const totaleCO2eKgAnno =
    computedTotal > 0
      ? computedTotal
      : Math.max(0, Math.round(toNum(raw.totaleCO2eKgAnno ?? inner.totaleCO2eKgAnno, 0)));
  const quotaCompensabileKgAnno =
    vociCompensabili.length > 0
      ? computedComp
      : Math.max(0, Math.round(toNum(raw.quotaCompensabileKgAnno ?? inner.quotaCompensabileKgAnno, 0)));

  if (totaleCO2eKgAnno === 0 && vociBase.length === 0 && vociGeneraliExtra.length === 0 && vociCompensabili.length === 0) {
    return null;
  }

  return {
    utente: String(raw.utente || raw.Utente || '').trim(),
    dataAggiornamento: String(raw.dataAggiornamento || raw.DataAggiornamento || ''),
    totaleCO2eKgAnno,
    quotaCompensabileKgAnno,
    chiamateIA: Math.max(0, Math.round(toNum(raw.chiamateIA ?? raw.ChiamateIA, 0))),
    ultimeNote: String(raw.ultimeNote || raw.UltimeNote || inner.riepilogoModifiche || '').trim(),
    profilo: {
      version: 1,
      fondamentali: inner.fondamentali || null,
      testoLibero: String(inner.testoLibero || '').trim(),
      vociBase,
      vociGeneraliExtra,
      vociCompensabili,
      totaleCO2eKgAnno,
      quotaCompensabileKgAnno,
      riepilogoModifiche: String(inner.riepilogoModifiche || raw.ultimeNote || '').trim()
    }
  };
}

function buildAuthDataResponse(json, fallbackName) {
  const rawList = extractRecordsArray(json);
  const cleanups = rawList
    .map((item, idx) => normalizeCleanupRecord(item, idx))
    .sort((a, b) => (Date.parse(b.timestamp) || 0) - (Date.parse(a.timestamp) || 0));

  const rawReports = Array.isArray(json?.segnalazioni) ? json.segnalazioni : [];
  const reports = rawReports
    .map((item, idx) => normalizeReportRecord(item, idx))
    .sort((a, b) => (Date.parse(b.timestamp) || 0) - (Date.parse(a.timestamp) || 0));

  const footprintProfile = normalizeFootprintProfile(json?.profiloImpatto ?? json?.profilo);

  return {
    raw: json,
    cleanups,
    reports,
    footprintProfile,
    user: {
      nome: String(firstDefined(json, ['utente', 'Utente', 'nome', 'Nome', 'user'], fallbackName)).trim()
    }
  };
}

async function postGasAction(payload) {
  const response = await fetch(BACKEND_URL, {
    method: 'POST',
    redirect: 'follow',
    headers: {
      'Content-Type': 'text/plain;charset=utf-8'
    },
    body: JSON.stringify(payload)
  });
  return parseGasResponse(response);
}

/**
 * Registra un nuovo utente (Nome utente + Password) e restituisce subito le raccolte.
 */
export async function registerUser(nome, password) {
  const payload = {
    action: 'register',
    nome: nome.trim(),
    password: password.trim()
  };

  const response = await fetch(BACKEND_URL, {
    method: 'POST',
    redirect: 'follow',
    headers: {
      'Content-Type': 'text/plain;charset=utf-8'
    },
    body: JSON.stringify(payload)
  });

  const json = await parseGasResponse(response);
  return buildAuthDataResponse(json, nome);
}

/**
 * Verifica Nome utente + Password via POST (evitando credenziali nella URL)
 * e scarica le raccolte del gruppo.
 * Risposta attesa: { ok: true, utente: "...", raccolte: [...] }
 */
export async function verifyAndLoadData(nome, password) {
  const secret = String(password || '').trim();
  const payload = {
    action: 'login',
    nome: nome.trim(),
    password: secret,
    pin: secret
  };

  const response = await fetch(BACKEND_URL, {
    method: 'POST',
    redirect: 'follow',
    headers: {
      'Content-Type': 'text/plain;charset=utf-8'
    },
    body: JSON.stringify(payload)
  });

  const json = await parseGasResponse(response);
  return buildAuthDataResponse(json, nome);
}

/**
 * Invia una o più foto compresse all'IA tramite POST GAS per stimare materiali e peso.
 */
export async function analyzePhotos({ nome, password, pin, images }) {
  const secret = String(password ?? pin ?? '').trim();
  const normalizedImages = (Array.isArray(images) ? images : []).map((img) => ({
    imageBase64: img.base64 || img.imageBase64,
    mimeType: img.mimeType || 'image/jpeg'
  }));

  const payload = {
    action: 'analyze_photo',
    nome: nome.trim(),
    password: secret,
    pin: secret,
    images: normalizedImages
  };

  // Retrocompatibilità singola foto
  if (normalizedImages.length === 1) {
    payload.imageBase64 = normalizedImages[0].imageBase64;
    payload.mimeType = normalizedImages[0].mimeType;
  }

  const response = await fetch(BACKEND_URL, {
    method: 'POST',
    redirect: 'follow',
    headers: {
      'Content-Type': 'text/plain;charset=utf-8'
    },
    body: JSON.stringify(payload)
  });

  const json = await parseGasResponse(response);
  return normalizeAnalyzeResponse(json);
}

/**
 * Salva una nuova raccolta sul backend Google Apps Script.
 */
export async function saveCleanup({ nome, password, pin, data }) {
  const secret = String(password ?? pin ?? '').trim();
  return postGasAction({
    action: 'save_cleanup',
    nome: nome.trim(),
    password: secret,
    pin: secret,
    data
  });
}

/**
 * Stima il contenuto di uno o più sacchi chiusi tramite IA (modalità "Sacchi"),
 * supportando opzionalmente una foto compressa per singolo sacco.
 */
export async function estimateBags({ nome, password, pin, bags, bag }) {
  const secret = String(password ?? pin ?? '').trim();
  const rawList = Array.isArray(bags) && bags.length > 0 ? bags : (bag ? [bag] : []);
  const bagList = rawList.map((b) => {
    const item = {
      pesoKg: b.pesoKg,
      pesoNonSo: Boolean(b.pesoNonSo),
      volumeLitri: b.volumeLitri,
      volumeNonSo: Boolean(b.volumeNonSo),
      contenutoTipo: b.contenutoTipo || 'Misto',
      descrizione: String(b.descrizione || '').trim()
    };
    const imgBase64 = b.imageBase64 || b.photo?.base64 || '';
    if (imgBase64) {
      item.imageBase64 = imgBase64;
      item.mimeType = b.mimeType || b.photo?.mimeType || 'image/jpeg';
    }
    return item;
  });

  const payload = {
    action: 'estimate_bag',
    nome: nome.trim(),
    password: secret,
    pin: secret,
    bags: bagList
  };
  if (bagList.length === 1) {
    payload.bag = bagList[0];
    if (bagList[0].imageBase64) {
      payload.imageBase64 = bagList[0].imageBase64;
      payload.mimeType = bagList[0].mimeType;
    }
  }
  const json = await postGasAction(payload);
  return normalizeAnalyzeResponse(json);
}

export const estimateBag = estimateBags;

/**
 * Aggiorna una propria raccolta esistente (verifica lato server del proprietario).
 */
export async function updateCleanup({ nome, password, pin, id, data }) {
  const secret = String(password ?? pin ?? '').trim();
  return postGasAction({
    action: 'update_cleanup',
    nome: nome.trim(),
    password: secret,
    pin: secret,
    id,
    data
  });
}

/**
 * Elimina una propria raccolta esistente (verifica lato server del proprietario).
 */
export async function deleteCleanup({ nome, password, pin, id }) {
  const secret = String(password ?? pin ?? '').trim();
  return postGasAction({
    action: 'delete_cleanup',
    nome: nome.trim(),
    password: secret,
    pin: secret,
    id
  });
}

/**
 * Analizza foto/descrizione di una segnalazione (rifiuti non ancora raccolti) tramite IA.
 */
export async function analyzeReport({ nome, password, pin, images = [], descrizione = '' }) {
  const secret = String(password ?? pin ?? '').trim();
  const normalizedImages = (Array.isArray(images) ? images : []).map((img) => ({
    imageBase64: img.base64 || img.imageBase64,
    mimeType: img.mimeType || 'image/jpeg'
  }));

  const json = await postGasAction({
    action: 'analyze_report',
    nome: nome.trim(),
    password: secret,
    pin: secret,
    images: normalizedImages,
    descrizione: String(descrizione || '').trim()
  });
  return normalizeReportAnalyzeResponse(json);
}

/**
 * Salva una nuova segnalazione nel foglio "Segnalazioni".
 */
export async function saveReport({ nome, password, pin, data }) {
  const secret = String(password ?? pin ?? '').trim();
  return postGasAction({
    action: 'save_report',
    nome: nome.trim(),
    password: secret,
    pin: secret,
    data
  });
}

/**
 * Segna una segnalazione esistente come "Risolta".
 */
export async function resolveReport({ nome, password, pin, id }) {
  const secret = String(password ?? pin ?? '').trim();
  return postGasAction({
    action: 'resolve_report',
    nome: nome.trim(),
    password: secret,
    pin: secret,
    id
  });
}

/**
 * Elimina definitivamente una segnalazione creata dall'utente autenticato.
 */
export async function deleteReport({ nome, password, pin, id }) {
  const secret = String(password ?? pin ?? '').trim();
  return postGasAction({
    action: 'deleteReport',
    nome: nome.trim(),
    password: secret,
    pin: secret,
    id
  });
}

/**
 * Aggiorna il PIN / password dell'account autenticato nel foglio "Utenti".
 */
export async function changePin({ nome, currentPassword, newPassword }) {
  return postGasAction({
    action: 'change_pin',
    nome: nome.trim(),
    currentPassword: String(currentPassword || '').trim(),
    newPassword: String(newPassword || '').trim()
  });
}

/**
 * Elimina definitivamente l'account autenticato e tutti i suoi dati dai fogli Google.
 */
export async function deleteAccount({ nome, password, pin, confirmationPhrase = 'io odio la natura' }) {
  const secret = String(password ?? pin ?? '').trim();
  return postGasAction({
    action: 'deleteAccount',
    nome: nome.trim(),
    password: secret,
    pin: secret,
    confirmationPhrase: String(confirmationPhrase || '').trim()
  });
}

/**
 * Carica il profilo privato "La mia impronta" dell'utente autenticato.
 */
export async function getFootprintProfile({ nome, password, pin }) {
  const secret = String(password ?? pin ?? '').trim();
  const json = await postGasAction({
    action: 'get_footprint_profile',
    nome: nome.trim(),
    password: secret,
    pin: secret
  });
  return normalizeFootprintProfile(json?.profilo);
}

/**
 * Salva / stima la prima compilazione (o modifica completa) dell'impronta annuale.
 * Supporta datiSufficienti: false con domandeChiarimento e forceEstimate: true.
 */
export async function estimateFootprint({
  nome,
  password,
  pin,
  fondamentali,
  vociBase,
  testoLibero = '',
  forceEstimate = false,
  pendingAiCalls = 0
}) {
  const secret = String(password ?? pin ?? '').trim();
  const json = await postGasAction({
    action: 'estimate_footprint',
    nome: nome.trim(),
    password: secret,
    pin: secret,
    data: {
      fondamentali,
      vociBase,
      testoLibero: String(testoLibero || '').trim(),
      forceEstimate: Boolean(forceEstimate),
      pendingAiCalls: Math.max(0, Math.round(Number(pendingAiCalls) || 0))
    }
  });

  return {
    datiSufficienti: json?.datiSufficienti !== false,
    saved: Boolean(json?.saved),
    aiCallsDelta: Math.max(0, Math.round(toNum(json?.aiCallsDelta, 0))),
    domandeChiarimento: normalizeStringList(json?.domandeChiarimento),
    riepilogoModifiche: String(json?.riepilogoModifiche || '').trim(),
    profilo: normalizeFootprintProfile(json?.profilo)
  };
}

/**
 * Aggiorna incrementalmente il profilo esistente con una nota testuale libera ("È cambiato qualcosa").
 */
export async function updateFootprintWithNote({
  nome,
  password,
  pin,
  nota,
  forceEstimate = false,
  pendingAiCalls = 0
}) {
  const secret = String(password ?? pin ?? '').trim();
  const json = await postGasAction({
    action: 'update_footprint_with_note',
    nome: nome.trim(),
    password: secret,
    pin: secret,
    data: {
      nota: String(nota || '').trim(),
      forceEstimate: Boolean(forceEstimate),
      pendingAiCalls: Math.max(0, Math.round(Number(pendingAiCalls) || 0))
    }
  });

  return {
    datiSufficienti: json?.datiSufficienti !== false,
    saved: Boolean(json?.saved),
    aiCallsDelta: Math.max(0, Math.round(toNum(json?.aiCallsDelta, 0))),
    deltaKgAnno: Math.round(toNum(json?.deltaKgAnno, 0)),
    domandeChiarimento: normalizeStringList(json?.domandeChiarimento),
    riepilogoModifiche: String(json?.riepilogoModifiche || '').trim(),
    profilo: normalizeFootprintProfile(json?.profilo)
  };
}

/**
 * Reverse geocoding gratuito tramite OpenStreetMap Nominatim.
 */
export async function reverseGeocode(lat, lng) {
  const url =
    `https://nominatim.openstreetmap.org/reverse?format=jsonv2` +
    `&lat=${encodeURIComponent(lat)}&lon=${encodeURIComponent(lng)}` +
    `&zoom=16&addressdetails=1&accept-language=it`;

  const response = await fetch(url, {
    headers: {
      Accept: 'application/json'
    },
    referrerPolicy: 'no-referrer'
  });

  if (!response.ok) {
    throw new Error('Nominatim non raggiungibile');
  }

  const data = await response.json();
  const addr = data?.address || {};

  // Priorità a elementi naturali / aree outdoor, poi strada e località
  const primary =
    data?.name ||
    addr.natural ||
    addr.park ||
    addr.leisure ||
    addr.waterway ||
    addr.beach ||
    addr.forest ||
    addr.road ||
    addr.pedestrian ||
    addr.path ||
    addr.suburb ||
    addr.hamlet;

  const locality =
    addr.village ||
    addr.town ||
    addr.city ||
    addr.municipality ||
    addr.county;

  const parts = [];
  if (primary) parts.push(primary);
  if (locality && locality !== primary) parts.push(locality);

  if (parts.length > 0) {
    return parts.join(', ');
  }

  if (data?.display_name) {
    return data.display_name.split(',').slice(0, 3).map((s) => s.trim()).join(', ');
  }

  return `${Number(lat).toFixed(5)}, ${Number(lng).toFixed(5)}`;
}

/**
 * Ricerca luoghi con autocompletamento tramite OpenStreetMap Nominatim.
 * Supporta AbortController per annullare chiamate superate e restituisce
 * fino a 5 suggerimenti puliti con coordinate e comune.
 */
export async function searchPlaces(query, { signal } = {}) {
  const q = String(query || '').trim();
  if (q.length < 3) return [];

  // Viewbox centrato su Italia e arco alpino (senza bounded=1: dà priorità all'Italia senza bloccare località di confine)
  const url =
    `https://nominatim.openstreetmap.org/search?format=jsonv2` +
    `&q=${encodeURIComponent(q)}` +
    `&limit=5&addressdetails=1&dedupe=1&accept-language=it&viewbox=6.6,47.1,18.6,35.5`;

  const response = await fetch(url, {
    signal,
    headers: {
      Accept: 'application/json'
    },
    referrerPolicy: 'no-referrer'
  });

  if (!response.ok) {
    throw new Error('Ricerca luoghi momentaneamente non disponibile.');
  }

  const list = await response.json();
  if (!Array.isArray(list)) return [];

  const seen = new Set();
  const results = [];

  for (const item of list) {
    const lat = Number(item?.lat);
    const lng = Number(item?.lon);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue;

    const addr = item?.address || {};
    const primary =
      item?.name ||
      addr.natural ||
      addr.park ||
      addr.leisure ||
      addr.waterway ||
      addr.beach ||
      addr.forest ||
      addr.road ||
      addr.pedestrian ||
      addr.village ||
      addr.town ||
      addr.city ||
      addr.municipality;

    const locality =
      addr.village ||
      addr.town ||
      addr.city ||
      addr.municipality;

    const regionParts = [addr.county || addr.province, addr.state]
      .filter((x) => x && x !== locality && x !== primary);

    const labelParts = [];
    if (primary) labelParts.push(primary);
    if (locality && locality !== primary) labelParts.push(locality);

    const label =
      labelParts.length > 0
        ? labelParts.join(', ')
        : String(item.display_name || '').split(',').slice(0, 2).map((s) => s.trim()).join(', ');

    if (!label) continue;
    const dedupeKey = `${label.toLowerCase()}|${lat.toFixed(3)}|${lng.toFixed(3)}`;
    if (seen.has(dedupeKey)) continue;
    seen.add(dedupeKey);

    results.push({
      label,
      sublabel: regionParts.join(', ') || String(item.display_name || ''),
      comune: locality || primary || '',
      lat: Number(lat.toFixed(6)),
      lng: Number(lng.toFixed(6))
    });
  }

  return results;
}
