const SHEET_UTENTI = 'Utenti';
const SHEET_RACCOLTE = 'Raccolte';

function setupSheets() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  
  let utSheet = ss.getSheetByName(SHEET_UTENTI);
  if (!utSheet) {
    utSheet = ss.insertSheet(SHEET_UTENTI);
    utSheet.appendRow(['Nome', 'PIN']);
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

function verificaUtente(nome, pin) {
  setupSheets();
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const data = ss.getSheetByName(SHEET_UTENTI).getDataRange().getValues();
  for (let i = 1; i < data.length; i++) {
    if (String(data[i][0]).trim().toLowerCase() === String(nome).trim().toLowerCase() &&
        String(data[i][1]).trim() === String(pin).trim()) {
      return String(data[i][0]).trim();
    }
  }
  return null;
}

function doGet(e) {
  const nome = e.parameter.nome || '';
  const pin = e.parameter.pin || '';
  const utenteValido = verificaUtente(nome, pin);
  
  if (!utenteValido) {
    return jsonResponse({ ok: false, error: 'Nome o PIN non validi' });
  }
  
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const rows = ss.getSheetByName(SHEET_RACCOLTE).getDataRange().getValues();
  const headers = rows[0];
  const raccolte = [];
  
  for (let i = 1; i < rows.length; i++) {
    let obj = {};
    headers.forEach((h, idx) => obj[h] = rows[i][idx]);
    raccolte.push(obj);
  }
  
  return jsonResponse({ ok: true, utente: utenteValido, raccolte: raccolte });
}

function doPost(e) {
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  
  try {
    const body = JSON.parse(e.postData.contents);
    const utenteValido = verificaUtente(body.nome, body.pin);
    
    if (!utenteValido) {
      return jsonResponse({ ok: false, error: 'Nome o PIN non validi' });
    }
    
    if (body.action === 'analyze_photo') {
      const analisi = analizzaConGemini(body.imageBase64, body.mimeType || 'image/jpeg');
      return jsonResponse({ ok: true, analisi: analisi });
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

function analizzaConGemini(base64Data, mimeType) {
  const apiKey = PropertiesService.getScriptProperties().getProperty('GEMINI_API_KEY');
  if (!apiKey) throw new Error('GEMINI_API_KEY mancante nelle Proprietà Script');
  
  const url = 'https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key=' + apiKey;
  
  const systemPrompt = `Sei un classificatore ambientale. Analizza la foto dei rifiuti raccolti nella natura e restituisci SOLO un JSON valido con questo schema esatto:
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

  const payload = {
    contents: [{
      parts: [
        { text: systemPrompt },
        { inline_data: { mime_type: mimeType, data: base64Data } }
      ]
    }],
    generationConfig: {
      temperature: 0,
      responseMimeType: "application/json"
    }
  };
  
  const options = {
    method: 'post',
    contentType: 'application/json',
    payload: JSON.stringify(payload),
    muteHttpExceptions: true
  };
  
  const res = UrlFetchApp.fetch(url, options);
  const json = JSON.parse(res.getContentText());
  
  if (json.error) {
    throw new Error(json.error.message);
  }
  
  const textResponse = json.candidates[0].content.parts[0].text;
  return JSON.parse(textResponse);
}

function jsonResponse(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}