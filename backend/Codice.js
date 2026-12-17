/**
 * ============================================================================
 * NATURA PULITA — BACKEND GOOGLE APPS SCRIPT
 * ============================================================================
 * Deployment fisso (non cambiare mai l'URL /exec):
 *   AKfycbyHITFIU4T7I-yoSZ5yT2-qfAMsiRLtLhm7-d_p9VULw4LROudu294I19ekt6PhNyKA
 *
 * Struttura Foglio "Raccolte" (retrocompatibile):
 *   1..16: ID, DataOra, Utente, Latitudine, Longitudine, Luogo, Ambiente,
 *          PesoKg, PlasticaPz, MetalloPz, VetroPz, MozziconiPz,
 *          IndifferenziatoPz, CO2RisparmiataKg, AcquaSalvataLitri, Note
 *   17:    ChiamateIA (accodata in fondo; fallback a 0 per record esistenti)
 */

const SHEET_UTENTI = 'Utenti';
const SHEET_RACCOLTE = 'Raccolte';

const RACCOLTE_HEADERS = [
  'ID', 'DataOra', 'Utente', 'Latitudine', 'Longitudine',
  'Luogo', 'Ambiente', 'PesoKg', 'PlasticaPz', 'MetalloPz',
  'VetroPz', 'MozziconiPz', 'IndifferenziatoPz',
  'CO2RisparmiataKg', 'AcquaSalvataLitri', 'Note', 'ChiamateIA'
];

/**
 * ============================================================================
 * CONFIGURAZIONE IA (GEMINI) — MODIFICABILE E STUDIABILE IN UN UNICO BLOCCO
 * ============================================================================
 * Qui sono centralizzati:
 *  - modello Gemini e parametri di generazione
 *  - valori esatti ammessi per il campo "ambiente" (allineati a index.html)
 *  - schema JSON atteso dal modello
 *  - regole deterministiche di validazione lato server (incluso blocco foto senza rifiuti)
 */
const AI_CONFIG = {
  // Modello vision usato via Gemini REST API
  model: 'gemini-3.5-flash-lite',
  endpointBase: 'https://generativelanguage.googleapis.com/v1beta/models/',
  temperature: 0,
  responseMimeType: 'application/json',
  maxPhotos: 8,

  // Valori esatti del selettore "Tipo di ambiente" presenti in index.html
  allowedEnvironments: [
    'Bosco/Sentiero',
    'Fiume/Lago',
    'Mare/Costa',
    'Urbano'
  ],

  // Soglie di sicurezza per evitare output anomali o negativi
  validationLimits: {
    maxPesoKg: 250,
    maxPiecesPerCategory: 5000
  },

  // Frasi tipiche nella descrizione che indicano chiaramente assenza di rifiuti
  // (controllo deterministico di sicurezza anche se il modello sbagliasse i numeri)
  noWastePatterns: [
    /\bnessun\s+rifiut[oi]\b/i,
    /\bnon\s+(?:sono|ci\s+sono|risultano)\s+(?:presenti\s+)?rifiut[oi]\b/i,
    /\bnon\s+contiene\s+rifiut[oi]\b/i,
    /\bassenza\s+di\s+rifiut[oi]\b/i,
    /\bnessuna\s+traccia\s+di\s+rifiut[oi]\b/i,
    /\bno\s+(?:waste|trash|litter|garbage)\b/i
  ],

  // Schema JSON richiesto nel prompt di sistema
  jsonSchemaDoc: `{
  "contieneRifiuti": true o false,
  "ambiente": "Bosco/Sentiero" | "Fiume/Lago" | "Mare/Costa" | "Urbano" | null,
  "pesoKg": numero decimale stimato totale (0 se contieneRifiuti è false),
  "plasticaPz": intero (0 se contieneRifiuti è false),
  "metalloPz": intero (0 se contieneRifiuti è false),
  "vetroPz": intero (0 se contieneRifiuti è false),
  "mozziconiPz": intero (0 se contieneRifiuti è false),
  "indifferenziatoPz": intero (0 se contieneRifiuti è false),
  "descrizione": "breve elenco sintetico in italiano (o spiegazione del perché non ci sono rifiuti)"
}`,

  // Costruisce il prompt di sistema completo in base al numero di foto
  buildSystemPrompt: function (photoCount) {
    const multiNote = photoCount > 1
      ? 'Ti vengono fornite ' + photoCount + ' foto della stessa uscita di raccolta. Analizzale TUTTE insieme e restituisci la somma complessiva dei rifiuti visibili. Se due foto inquadrano chiaramente lo stesso mucchio da angolazioni diverse, evita di contare due volte gli stessi oggetti.'
      : 'Analizza la foto per verificare se contiene rifiuti abbandonati o raccolti nella natura.';

    return [
      'Sei un classificatore ambientale rigoroso.',
      multiNote,
      '',
      'REGOLA FONDAMENTALE (FOTO SENZA RIFIUTI):',
      '- Se l\'immagine NON contiene rifiuti abbandonati o raccolti (es. opere d\'arte, reperti museali, protesi, persone, animali, paesaggi puliti, interni domestici o oggetti d\'uso quotidiano non abbandonati), DEVI impostare "contieneRifiuti": false e forzare TUTTI i valori numerici (pesoKg, plasticaPz, metalloPz, vetroPz, mozziconiPz, indifferenziatoPz) esattamente a 0.',
      '- Non stimare mai pesi o pezzi di oggetti che non sono rifiuti.',
      '',
      'REGOLA AMBIENTE:',
      '- Imposta "ambiente" scegliendo ESATTAMENTE uno tra questi 4 valori se riconoscibile dallo sfondo: "Bosco/Sentiero", "Fiume/Lago", "Mare/Costa", "Urbano".',
      '- Se lo sfondo non permette di capire l\'ambiente (es. interno, museo, sfondo neutro), imposta "ambiente": null.',
      '',
      'Restituisci SOLO un JSON valido con questo schema esatto:',
      AI_CONFIG.jsonSchemaDoc,
      '',
      'Riferimenti peso standard (solo quando contieneRifiuti è true): bottiglia PET 0.5L = 0.02kg, lattina = 0.015kg, bottiglia vetro = 0.25kg, mozzicone = 0.0003kg, sacchetto/involucro = 0.01kg. Se un oggetto non è chiaro, stima per difetto.'
    ].join('\n');
  }
};

/* ============================================================================
 * GESTIONE FOGLI GOOGLE SHEETS (RETROCOMPATIBILE)
 * ============================================================================ */

function setupSheets() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();

  let utSheet = ss.getSheetByName(SHEET_UTENTI);
  if (!utSheet) {
    utSheet = ss.insertSheet(SHEET_UTENTI);
    utSheet.appendRow(['Nome', 'Password']);
    utSheet.appendRow(['Alberto', '1234']);
  }

  let racSheet = ss.getSheetByName(SHEET_RACCOLTE);
  if (!racSheet) {
    racSheet = ss.insertSheet(SHEET_RACCOLTE);
    racSheet.appendRow(RACCOLTE_HEADERS);
  } else {
    ensureRaccolteColumns(racSheet);
  }
}

/**
 * Accoda in fondo eventuali nuove colonne mancanti (es. ChiamateIA)
 * senza alterare mai l'ordine delle 16 colonne storiche esistenti.
 */
function ensureRaccolteColumns(racSheet) {
  const lastCol = Math.max(1, racSheet.getLastColumn());
  const headerRange = racSheet.getRange(1, 1, 1, lastCol);
  const currentHeaders = headerRange.getValues()[0].map(function (h) {
    return String(h || '').trim();
  });

  if (currentHeaders.indexOf('ChiamateIA') === -1) {
    racSheet.getRange(1, currentHeaders.length + 1).setValue('ChiamateIA');
  }
}

/* ============================================================================
 * AUTENTICAZIONE UTENTI (SHA-256 + SALT, RETROCOMPATIBILE CON PIN IN CHIARO)
 * ============================================================================ */

function hashPassword(password, salt) {
  const raw = Utilities.computeDigest(
    Utilities.DigestAlgorithm.SHA_256,
    salt + ':' + String(password),
    Utilities.Charset.UTF_8
  );
  return raw
    .map(function (b) {
      return ('0' + ((b + 256) % 256).toString(16)).slice(-2);
    })
    .join('');
}

function createPasswordHash(password) {
  const salt = Utilities.getUuid().replace(/-/g, '').slice(0, 16);
  return 'sha256$' + salt + '$' + hashPassword(password, salt);
}

function verifyPasswordSecret(plainPassword, storedSecret) {
  const stored = String(storedSecret || '').trim();
  const input = String(plainPassword || '').trim();
  if (!stored || !input) return false;

  if (stored.indexOf('sha256$') === 0) {
    const parts = stored.split('$');
    if (parts.length !== 3) return false;
    return hashPassword(input, parts[1]) === parts[2];
  }

  // Retrocompatibilità con eventuali utenti esistenti con PIN/password in chiaro
  return stored === input;
}

function trovaUtente(nome) {
  setupSheets();
  const target = String(nome || '').trim().toLowerCase();
  if (!target) return null;

  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const data = ss.getSheetByName(SHEET_UTENTI).getDataRange().getValues();
  for (let i = 1; i < data.length; i++) {
    const storedName = String(data[i][0] || '').trim();
    if (storedName && storedName.toLowerCase() === target) {
      return {
        row: i + 1,
        nome: storedName,
        secret: String(data[i][1] || '').trim()
      };
    }
  }
  return null;
}

function verificaUtente(nome, password) {
  const found = trovaUtente(nome);
  if (!found) return null;
  return verifyPasswordSecret(password, found.secret) ? found.nome : null;
}

function registraUtente(nome, password) {
  const cleanName = String(nome || '').trim();
  const cleanPass = String(password || '').trim();

  if (cleanName.length < 2 || cleanName.length > 40) {
    return { ok: false, error: 'Il nome utente deve avere tra 2 e 40 caratteri.' };
  }
  if (cleanPass.length < 4 || cleanPass.length > 64) {
    return { ok: false, error: 'La password deve avere almeno 4 caratteri.' };
  }

  const existing = trovaUtente(cleanName);
  if (existing) {
    return {
      ok: false,
      code: 'USERNAME_TAKEN',
      error: 'Questo nome utente è già registrato. Accedi con la tua password oppure scegli un altro nome.'
    };
  }

  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const utSheet = ss.getSheetByName(SHEET_UTENTI);
  utSheet.appendRow([cleanName, createPasswordHash(cleanPass)]);

  return { ok: true, utente: cleanName };
}

/* ============================================================================
 * LETTURA E SCRITTURA RACCOLTE
 * ============================================================================ */

function getRaccolteList() {
  setupSheets();
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const rows = ss.getSheetByName(SHEET_RACCOLTE).getDataRange().getValues();
  if (!rows || rows.length <= 1) return [];

  const headers = rows[0];
  const raccolte = [];

  for (let i = 1; i < rows.length; i++) {
    const obj = {};
    headers.forEach(function (h, idx) {
      obj[h] = rows[i][idx];
    });
    // Fallback sicuro a 0 per record storici senza colonna ChiamateIA valorizzata
    const rawAi = Number(obj.ChiamateIA);
    obj.ChiamateIA = isFinite(rawAi) && rawAi > 0 ? Math.round(rawAi) : 0;
    raccolte.push(obj);
  }
  return raccolte;
}

function appendRaccoltaRow(sheet, utenteValido, d) {
  ensureRaccolteColumns(sheet);
  const id = 'RC-' + new Date().getTime();
  const lastCol = Math.max(RACCOLTE_HEADERS.length, sheet.getLastColumn());
  const headers = sheet.getRange(1, 1, 1, lastCol).getValues()[0].map(function (h) {
    return String(h || '').trim();
  });

  const safeAiCalls = Math.max(0, Math.round(Number(d.chiamateIA || d.aiCalls || 0) || 0));

  const valuesByHeader = {
    ID: id,
    DataOra: d.dataOra || new Date().toISOString(),
    Utente: utenteValido,
    Latitudine: d.latitudine !== null && d.latitudine !== undefined ? d.latitudine : '',
    Longitudine: d.longitudine !== null && d.longitudine !== undefined ? d.longitudine : '',
    Luogo: d.luogo || '',
    Ambiente: normalizeAllowedEnvironment(d.ambiente) || 'Bosco/Sentiero',
    PesoKg: Math.max(0, Number(d.pesoKg) || 0),
    PlasticaPz: Math.max(0, Math.round(Number(d.plasticaPz) || 0)),
    MetalloPz: Math.max(0, Math.round(Number(d.metalloPz) || 0)),
    VetroPz: Math.max(0, Math.round(Number(d.vetroPz) || 0)),
    MozziconiPz: Math.max(0, Math.round(Number(d.mozziconiPz) || 0)),
    IndifferenziatoPz: Math.max(0, Math.round(Number(d.indifferenziatoPz) || 0)),
    CO2RisparmiataKg: Math.max(0, Number(d.co2RisparmiataKg) || 0),
    AcquaSalvataLitri: Math.max(0, Math.round(Number(d.acquaSalvataLitri) || 0)),
    Note: d.note || '',
    ChiamateIA: safeAiCalls
  };

  const row = headers.map(function (h) {
    return Object.prototype.hasOwnProperty.call(valuesByHeader, h) ? valuesByHeader[h] : '';
  });

  sheet.appendRow(row);
  return id;
}

/* ============================================================================
 * ENDPOINT HTTP (doGet / doPost)
 * ============================================================================ */

function doGet(e) {
  const nome = (e && e.parameter && e.parameter.nome) || '';
  const password = (e && e.parameter && (e.parameter.password || e.parameter.pin)) || '';
  const utenteValido = verificaUtente(nome, password);

  if (!utenteValido) {
    return jsonResponse({
      ok: false,
      code: 'UNAUTHORIZED',
      error: 'Nome utente o password non validi.'
    });
  }

  return jsonResponse({
    ok: true,
    utente: utenteValido,
    raccolte: getRaccolteList()
  });
}

function doPost(e) {
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);

  try {
    const body = JSON.parse(e.postData.contents);
    const nome = body.nome || '';
    const password = body.password || body.pin || '';

    if (body.action === 'register') {
      const reg = registraUtente(nome, password);
      if (!reg.ok) {
        return jsonResponse(reg);
      }
      return jsonResponse({
        ok: true,
        utente: reg.utente,
        raccolte: getRaccolteList()
      });
    }

    const utenteValido = verificaUtente(nome, password);
    if (!utenteValido) {
      return jsonResponse({
        ok: false,
        code: 'UNAUTHORIZED',
        error: 'Nome utente o password non validi.'
      });
    }

    if (body.action === 'login') {
      return jsonResponse({
        ok: true,
        utente: utenteValido,
        raccolte: getRaccolteList()
      });
    }

    if (body.action === 'analyze_photo') {
      const images = normalizeIncomingImages(body);
      if (images.length === 0) {
        return jsonResponse({ ok: false, error: 'Nessuna foto valida inviata per l’analisi.' });
      }
      const analisi = analizzaConGemini(images);
      return jsonResponse({ ok: true, analisi: analisi, photoCount: images.length });
    }

    if (body.action === 'save_cleanup') {
      const ss = SpreadsheetApp.getActiveSpreadsheet();
      const sheet = ss.getSheetByName(SHEET_RACCOLTE);
      const id = appendRaccoltaRow(sheet, utenteValido, body.data || {});
      return jsonResponse({ ok: true, id: id });
    }

    return jsonResponse({ ok: false, error: 'Azione non riconosciuta' });
  } catch (err) {
    return jsonResponse({ ok: false, error: err.toString() });
  } finally {
    lock.releaseLock();
  }
}

/* ============================================================================
 * ANALISI IA GEMINI + VALIDAZIONE DETERMINISTICA LATO SERVER
 * ============================================================================ */

function normalizeIncomingImages(body) {
  const list = [];
  if (Array.isArray(body.images)) {
    for (let i = 0; i < body.images.length && list.length < AI_CONFIG.maxPhotos; i++) {
      const item = body.images[i];
      if (item && item.imageBase64) {
        list.push({
          imageBase64: String(item.imageBase64),
          mimeType: String(item.mimeType || 'image/jpeg')
        });
      }
    }
  } else if (body.imageBase64) {
    list.push({
      imageBase64: String(body.imageBase64),
      mimeType: String(body.mimeType || 'image/jpeg')
    });
  }
  return list;
}

function normalizeAllowedEnvironment(raw) {
  if (!raw) return null;
  const trimmed = String(raw).trim();
  if (AI_CONFIG.allowedEnvironments.indexOf(trimmed) !== -1) {
    return trimmed;
  }
  const s = trimmed.toLowerCase();
  if (s.indexOf('fium') !== -1 || s.indexOf('lag') !== -1 || s.indexOf('torr') !== -1 || s.indexOf('river') !== -1 || s.indexOf('lake') !== -1) {
    return 'Fiume/Lago';
  }
  if (s.indexOf('mar') !== -1 || s.indexOf('cost') !== -1 || s.indexOf('spiagg') !== -1 || s.indexOf('sea') !== -1 || s.indexOf('beach') !== -1) {
    return 'Mare/Costa';
  }
  if (s.indexOf('urb') !== -1 || s.indexOf('citt') !== -1 || s.indexOf('strad') !== -1 || s.indexOf('parco') !== -1 || s.indexOf('city') !== -1) {
    return 'Urbano';
  }
  if (s.indexOf('bosc') !== -1 || s.indexOf('sentier') !== -1 || s.indexOf('montagn') !== -1 || s.indexOf('forest') !== -1 || s.indexOf('trail') !== -1) {
    return 'Bosco/Sentiero';
  }
  return null;
}

function clampNonNegativeInt(val, maxVal) {
  const n = Math.round(Number(val));
  if (!isFinite(n) || n <= 0) return 0;
  return Math.min(n, maxVal);
}

function clampNonNegativeWeight(val, maxVal) {
  const n = Number(val);
  if (!isFinite(n) || n <= 0) return 0;
  return Math.round(Math.min(n, maxVal) * 100) / 100;
}

/**
 * Validazione deterministica dell'output Gemini:
 *  - blocca qualsiasi numero > 0 se contieneRifiuti è false o se la descrizione
 *    dichiara esplicitamente che non ci sono rifiuti;
 *  - normalizza ambiente ai soli 4 valori esatti dell'app (o null);
 *  - applica limiti di sicurezza su peso e contatori.
 */
function validateAndNormalizeAiResult(raw) {
  const src = raw && typeof raw === 'object' ? raw : {};
  const descrizione = String(src.descrizione || '').trim();
  const ambiente = normalizeAllowedEnvironment(src.ambiente);

  const explicitNoWaste =
    src.contieneRifiuti === false ||
    String(src.contieneRifiuti).trim().toLowerCase() === 'false';

  const descriptionSaysNoWaste = AI_CONFIG.noWastePatterns.some(function (rx) {
    return rx.test(descrizione);
  });

  if (explicitNoWaste || descriptionSaysNoWaste) {
    return {
      contieneRifiuti: false,
      ambiente: ambiente,
      pesoKg: 0,
      plasticaPz: 0,
      metalloPz: 0,
      vetroPz: 0,
      mozziconiPz: 0,
      indifferenziatoPz: 0,
      descrizione: descrizione || 'Nessun rifiuto rilevato nella foto.'
    };
  }

  const maxPz = AI_CONFIG.validationLimits.maxPiecesPerCategory;
  const maxKg = AI_CONFIG.validationLimits.maxPesoKg;

  const plasticaPz = clampNonNegativeInt(src.plasticaPz, maxPz);
  const metalloPz = clampNonNegativeInt(src.metalloPz, maxPz);
  const vetroPz = clampNonNegativeInt(src.vetroPz, maxPz);
  const mozziconiPz = clampNonNegativeInt(src.mozziconiPz, maxPz);
  const indifferenziatoPz = clampNonNegativeInt(src.indifferenziatoPz, maxPz);
  const pesoKg = clampNonNegativeWeight(src.pesoKg, maxKg);

  const totalPieces = plasticaPz + metalloPz + vetroPz + mozziconiPz + indifferenziatoPz;
  const hasAnyWaste = totalPieces > 0 || pesoKg > 0;

  return {
    contieneRifiuti: hasAnyWaste,
    ambiente: ambiente,
    pesoKg: hasAnyWaste ? pesoKg : 0,
    plasticaPz: hasAnyWaste ? plasticaPz : 0,
    metalloPz: hasAnyWaste ? metalloPz : 0,
    vetroPz: hasAnyWaste ? vetroPz : 0,
    mozziconiPz: hasAnyWaste ? mozziconiPz : 0,
    indifferenziatoPz: hasAnyWaste ? indifferenziatoPz : 0,
    descrizione: descrizione || (hasAnyWaste ? '' : 'Nessun rifiuto rilevato nella foto.')
  };
}

function analizzaConGemini(images) {
  const apiKey = PropertiesService.getScriptProperties().getProperty('GEMINI_API_KEY');
  if (!apiKey) throw new Error('GEMINI_API_KEY mancante nelle Proprietà Script');

  const url = AI_CONFIG.endpointBase + AI_CONFIG.model + ':generateContent?key=' + apiKey;
  const systemPrompt = AI_CONFIG.buildSystemPrompt(images.length);

  const parts = [{ text: systemPrompt }];
  for (let i = 0; i < images.length; i++) {
    parts.push({
      inline_data: {
        mime_type: images[i].mimeType || 'image/jpeg',
        data: images[i].imageBase64
      }
    });
  }

  const payload = {
    contents: [{ parts: parts }],
    generationConfig: {
      temperature: AI_CONFIG.temperature,
      responseMimeType: AI_CONFIG.responseMimeType
    }
  };

  const options = {
    method: 'post',
    contentType: 'application/json',
    payload: JSON.stringify(payload),
    muteHttpExceptions: true
  };

  const res = UrlFetchApp.fetch(url, options);
  const rawText = res.getContentText();
  const json = JSON.parse(rawText);

  if (json.error) {
    throw new Error(json.error.message);
  }

  const textResponse =
    json.candidates &&
    json.candidates[0] &&
    json.candidates[0].content &&
    json.candidates[0].content.parts &&
    json.candidates[0].content.parts[0] &&
    json.candidates[0].content.parts[0].text;

  if (!textResponse) {
    throw new Error('Risposta vuota dal modello IA. Riprova con foto più nitide.');
  }

  const cleaned = String(textResponse)
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();

  const parsed = JSON.parse(cleaned);
  return validateAndNormalizeAiResult(parsed);
}

function jsonResponse(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}
