const SHEET_UTENTI = 'Utenti';
const SHEET_RACCOLTE = 'Raccolte';
const MAX_AI_PHOTOS = 8;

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
    racSheet.appendRow([
      'ID', 'DataOra', 'Utente', 'Latitudine', 'Longitudine',
      'Luogo', 'Ambiente', 'PesoKg', 'PlasticaPz', 'MetalloPz',
      'VetroPz', 'MozziconiPz', 'IndifferenziatoPz',
      'CO2RisparmiataKg', 'AcquaSalvataLitri', 'Note'
    ]);
  }
}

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
    raccolte.push(obj);
  }
  return raccolte;
}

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
      const d = body.data;
      const id = 'RC-' + new Date().getTime();

      sheet.appendRow([
        id,
        d.dataOra || new Date().toISOString(),
        utenteValido,
        d.latitudine || '',
        d.longitudine || '',
        d.luogo || '',
        d.ambiente || 'Bosco/Sentiero',
        Number(d.pesoKg) || 0,
        Number(d.plasticaPz) || 0,
        Number(d.metalloPz) || 0,
        Number(d.vetroPz) || 0,
        Number(d.mozziconiPz) || 0,
        Number(d.indifferenziatoPz) || 0,
        Number(d.co2RisparmiataKg) || 0,
        Number(d.acquaSalvataLitri) || 0,
        d.note || ''
      ]);

      return jsonResponse({ ok: true, id: id });
    }

    return jsonResponse({ ok: false, error: 'Azione non riconosciuta' });
  } catch (err) {
    return jsonResponse({ ok: false, error: err.toString() });
  } finally {
    lock.releaseLock();
  }
}

function normalizeIncomingImages(body) {
  const list = [];
  if (Array.isArray(body.images)) {
    for (let i = 0; i < body.images.length && list.length < MAX_AI_PHOTOS; i++) {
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

function analizzaConGemini(images) {
  const apiKey = PropertiesService.getScriptProperties().getProperty('GEMINI_API_KEY');
  if (!apiKey) throw new Error('GEMINI_API_KEY mancante nelle Proprietà Script');

  const url = 'https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key=' + apiKey;

  const multiNote = images.length > 1
    ? `Ti vengono fornite ${images.length} foto della stessa uscita di raccolta. Analizzale TUTTE insieme e restituisci la somma complessiva dei rifiuti visibili. Se due foto inquadrano chiaramente lo stesso mucchio da angolazioni diverse, evita di contare due volte gli stessi oggetti.`
    : `Analizza la foto dei rifiuti raccolti nella natura.`;

  const systemPrompt = `Sei un classificatore ambientale. ${multiNote}
Restituisci SOLO un JSON valido con questo schema esatto:
{
  "pesoKg": numero decimale stimato totale (es. 0.45),
  "plasticaPz": intero,
  "metalloPz": intero,
  "vetroPz": intero,
  "mozziconiPz": intero,
  "indifferenziatoPz": intero,
  "descrizione": "breve elenco sintetico in italiano"
}
Riferimenti peso standard: bottiglia PET 0.5L = 0.02kg, lattina = 0.015kg, bottiglia vetro = 0.25kg, mozzicone = 0.0003kg, sacchetto/involucro = 0.01kg. Se un oggetto non è chiaro, stima per difetto.`;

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
      temperature: 0,
      responseMimeType: 'application/json'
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

  return JSON.parse(cleaned);
}

function jsonResponse(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}
