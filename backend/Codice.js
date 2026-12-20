/**
 * ============================================================================
 * NATURA PULITA — BACKEND GOOGLE APPS SCRIPT
 * ============================================================================
 * Deployment fisso (non cambiare mai l'URL /exec):
 *   AKfycbyHITFIU4T7I-yoSZ5yT2-qfAMsiRLtLhm7-d_p9VULw4LROudu294I19ekt6PhNyKA
 *
 * Struttura Fogli (100% retrocompatibile):
 *   - Utenti:
 *       1..2: Nome, Password (o PIN storico in chiaro, supportato in lettura)
 *   - Raccolte:
 *       1..16: ID, DataOra, Utente, Latitudine, Longitudine, Luogo, Ambiente,
 *              PesoKg, PlasticaPz, MetalloPz, VetroPz, MozziconiPz,
 *              IndifferenziatoPz, CO2RisparmiataKg, AcquaSalvataLitri, Note
 *       17:    ChiamateIA (accodata in fondo; fallback 0)
 *       18:    Modalita   (accodata in fondo; fallback 'Foto/Manuale')
 *   - Segnalazioni (nuovo foglio dedicato, creato automaticamente):
 *       1..12: ID, DataOra, Utente, Latitudine, Longitudine, Luogo,
 *              Descrizione, Stato, AttrezzaturaConsigliata,
 *              MaterialiPericolosi, ChiamateIA, Note
 *   - ProfiloImpatto (foglio privato per utente — 1 riga per utente):
 *       1..7:  Utente, DataAggiornamento, TotaleCO2eKgAnno,
 *              QuotaCompensabileKgAnno, ProfiloJSON, UltimeNote, ChiamateIA
 */

const SHEET_UTENTI = 'Utenti';
const SHEET_RACCOLTE = 'Raccolte';
const SHEET_SEGNALAZIONI = 'Segnalazioni';
const SHEET_PROFILO_IMPATTO = 'ProfiloImpatto';

const RACCOLTE_HEADERS = [
  'ID', 'DataOra', 'Utente', 'Latitudine', 'Longitudine',
  'Luogo', 'Ambiente', 'PesoKg', 'PlasticaPz', 'MetalloPz',
  'VetroPz', 'MozziconiPz', 'IndifferenziatoPz',
  'CO2RisparmiataKg', 'AcquaSalvataLitri', 'Note', 'ChiamateIA', 'Modalita'
];

const SEGNALAZIONI_HEADERS = [
  'ID', 'DataOra', 'Utente', 'Latitudine', 'Longitudine',
  'Luogo', 'Descrizione', 'Stato', 'AttrezzaturaConsigliata',
  'MaterialiPericolosi', 'ChiamateIA', 'Note'
];

const PROFILO_IMPATTO_HEADERS = [
  'Utente', 'DataAggiornamento', 'TotaleCO2eKgAnno',
  'QuotaCompensabileKgAnno', 'ProfiloJSON', 'UltimeNote', 'ChiamateIA'
];

// Coefficienti speculari a impact.js per ricalcolo sicuro lato server in update_cleanup
const SERVER_IMPACT_FACTORS = {
  waterPerPiece: {
    mozziconi: 500,
    plastica: 25,
    metallo: 15,
    vetro: 5,
    indifferenziato: 20
  },
  waterPerKgFloor: 120,
  co2PerPiece: {
    plastica: 0.085,
    metallo: 0.16,
    vetro: 0.07,
    mozziconi: 0.005,
    indifferenziato: 0.04
  },
  co2PerKgFloor: 1.8
};

/**
 * ============================================================================
 * CONFIGURAZIONE IA (GEMINI) — MODIFICABILE E STUDIABILE IN UN UNICO BLOCCO
 * ============================================================================
 */
const AI_CONFIG = {
  model: 'gemini-3.5-flash-lite',
  endpointBase: 'https://generativelanguage.googleapis.com/v1beta/models/',
  temperature: 0,
  responseMimeType: 'application/json',
  maxPhotos: 8,

  allowedEnvironments: [
    'Bosco/Sentiero',
    'Fiume/Lago',
    'Mare/Costa',
    'Urbano'
  ],

  // Vocabolario standard attrezzatura consigliata (allineato alle pillole predefinite del frontend)
  standardReportEquipment: [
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
  ],

  validationLimits: {
    maxPesoKg: 250,
    maxPiecesPerCategory: 5000,
    maxBags: 10,
    maxHazards: 8,
    maxEquipment: 8,
    maxFootprintItems: 25,
    maxFootprintItemKg: 50000,
    maxClarificationQuestions: 3
  },

  rateLimitMessageIt:
    'In questo momento il servizio IA sta ricevendo troppe richieste. Aspetta qualche secondo e riprova, oppure inserisci i dati manualmente.',

  rateLimitPatterns: [
    /resource_exhausted/i,
    /too\s+many\s+requests/i,
    /quota\s+exceeded/i,
    /rate[\s_-]*limit/i,
    /overloaded/i,
    /\b429\b/
  ],

  noWastePatterns: [
    /\bnessun\s+rifiut[oi]\b/i,
    /\bnon\s+(?:sono|ci\s+sono|risultano)\s+(?:presenti\s+)?rifiut[oi]\b/i,
    /\bnon\s+contiene\s+rifiut[oi]\b/i,
    /\bassenza\s+di\s+rifiut[oi]\b/i,
    /\bnessuna\s+traccia\s+di\s+rifiut[oi]\b/i,
    /\bno\s+(?:waste|trash|litter|garbage)\b/i
  ],

  // Regola condivisa sui materiali pericolosi: solo pericoli reali, mai falsi allarmi
  hazardRulePrompt: [
    'REGOLA MATERIALI PERICOLOSI (REALISTICA — ZERO FALSI ALLARMI):',
    '- Compila "materialiPericolosi" SOLO se sono chiaramente presenti pericoli reali e concreti: vetri rotti o taglienti, siringhe/aghi, batterie/pile, vernici o solventi, contenitori di liquidi infiammabili o corrosivi, bombole sotto pressione, amianto/eternit, rifiuti elettronici rotti o lamiere taglienti.',
    '- È SEVERAMENTE VIETATO segnalare come pericolosi rifiuti comuni come bottiglie di plastica intatte, lattine integre, carta, cartone, mozziconi, tessuti o normali imballaggi alimentari.',
    '- Se non ci sono pericoli reali, restituisci SEMPRE un array vuoto: [].'
  ].join('\n'),

  jsonSchemaDoc: `{
  "contieneRifiuti": true o false,
  "ambiente": "Bosco/Sentiero" | "Fiume/Lago" | "Mare/Costa" | "Urbano" | null,
  "pesoKg": numero decimale stimato totale (0 se contieneRifiuti è false),
  "plasticaPz": intero (0 se contieneRifiuti è false),
  "metalloPz": intero (0 se contieneRifiuti è false),
  "vetroPz": intero (0 se contieneRifiuti è false),
  "mozziconiPz": intero (0 se contieneRifiuti è false),
  "indifferenziatoPz": intero (0 se contieneRifiuti è false),
  "materialiPericolosi": ["eventuali pericoli reali, oppure []"],
  "descrizione": "breve elenco sintetico in italiano (o spiegazione del perché non ci sono rifiuti)"
}`,

  reportJsonSchemaDoc: `{
  "contieneRifiuti": true o false,
  "descrizione": "descrizione chiara in italiano del quantitativo stimato da recuperare e tipologia dei rifiuti",
  "materialiPericolosi": ["eventuali pericoli reali, oppure []"],
  "attrezzaturaConsigliata": ["elenco concreto di attrezzature per il recupero, es. Guanti antitaglio, Sacchi pesanti"]
}`,

  footprintEstimateSchemaDoc: `{
  "datiSufficienti": true o false,
  "domandeChiarimento": ["max 3 domande brevi, concrete e pratiche — SOLO se datiSufficienti è false, altrimenti []"],
  "vociGeneraliExtra": [
    { "nome": "Voce generale extra", "co2KgAnno": 120, "notaBreve": "breve spiegazione del calcolo" }
  ],
  "vociCompensabili": [
    { "nome": "Hobby o spesa discrezionale compensabile", "co2KgAnno": 45, "notaBreve": "breve spiegazione del calcolo" }
  ],
  "riepilogoModifiche": "1-2 righe sintetiche in italiano sul risultato della stima"
}`,

  footprintUpdateSchemaDoc: `{
  "datiSufficienti": true o false,
  "domandeChiarimento": ["max 3 domande brevi, concrete e pratiche — SOLO se datiSufficienti è false, altrimenti []"],
  "vociBase": [
    { "nome": "...", "co2KgAnno": 1550, "notaBreve": "..." }
  ],
  "vociGeneraliExtra": [
    { "nome": "...", "co2KgAnno": 120, "notaBreve": "..." }
  ],
  "vociCompensabili": [
    { "nome": "...", "co2KgAnno": 45, "notaBreve": "..." }
  ],
  "riepilogoModifiche": "1-2 righe chiare in italiano che spiegano cosa è cambiato e di quanti kg CO₂e/anno è variato il totale"
}`,

  buildSystemPrompt: function (photoCount) {
    const multiNote = photoCount > 1
      ? 'Ti vengono fornite ' + photoCount + ' foto della stessa uscita di raccolta. Analizzale TUTTE insieme e restituisci la somma complessiva dei rifiuti visibili. Se due foto inquadrano chiaramente lo stesso mucchio da angolazioni diverse, evita di contare due volte gli stessi oggetti.'
      : 'Analizza la foto per verificare se contiene rifiuti abbandonati o raccolti nella natura.';

    return [
      'Sei un classificatore ambientale rigoroso.',
      multiNote,
      '',
      'REGOLA FONDAMENTALE (FOTO SENZA RIFIUTI):',
      '- Se l\'immagine NON contiene rifiuti abbandonati o raccolti (es. opere d\'arte, reperti museali, protesi, persone, animali, paesaggi puliti, interni domestici o oggetti d\'uso quotidiano non abbandonati), DEVI impostare "contieneRifiuti": false, "materialiPericolosi": [] e forzare TUTTI i valori numerici (pesoKg, plasticaPz, metalloPz, vetroPz, mozziconiPz, indifferenziatoPz) esattamente a 0.',
      '- Non stimare mai pesi o pezzi di oggetti che non sono rifiuti.',
      '',
      AI_CONFIG.hazardRulePrompt,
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
  },

  buildBagPrompt: function (bags) {
    const bagList = Array.isArray(bags) ? bags : [bags || {}];
    const isMulti = bagList.length > 1;
    let totalDeclaredKg = 0;
    let allWeightsKnown = true;
    let photoCount = 0;

    const bagLines = bagList.map(function (bag, idx) {
      const hasWeight = !bag.pesoNonSo && Number(bag.pesoKg) > 0;
      if (hasWeight) {
        totalDeclaredKg += Number(bag.pesoKg);
      } else {
        allWeightsKnown = false;
      }

      const hasPhoto = Boolean(bag && bag.imageBase64);
      if (hasPhoto) photoCount += 1;

      const pesoInfo = hasWeight
        ? String(bag.pesoKg) + ' kg (misurato/dichiarato)'
        : 'Non noto';
      const volumeInfo = !bag.volumeNonSo && Number(bag.volumeLitri) > 0
        ? String(bag.volumeLitri) + ' litri'
        : 'Non noto';
      const photoInfo = hasPhoto
        ? 'Sì (vedi immagine "Foto Sacco #' + (idx + 1) + '")'
        : 'No';

      return (
        'Sacco #' + (idx + 1) + ':\n' +
        '  - Peso dichiarato: ' + pesoInfo + '\n' +
        '  - Volume/litraggio: ' + volumeInfo + '\n' +
        '  - Tipo prevalente: ' + (bag.contenutoTipo || 'Misto') + '\n' +
        '  - Descrizione utente: ' + (bag.descrizione || 'Nessuna descrizione aggiuntiva') + '\n' +
        '  - Foto allegata: ' + photoInfo
      );
    });

    const sumHint = isMulti
      ? 'Sono stati inseriti ' + bagList.length + ' sacchi nella stessa raccolta. Devi restituire la SOMMA TOTALE complessiva di tutti i ' + bagList.length + ' sacchi.'
      : 'L\'utente ha raccolto rifiuti in un sacco chiuso e NON vuole riaprirlo per contare i singoli pezzi.';

    const weightConstraint = allWeightsKnown && totalDeclaredKg > 0
      ? '- Tutti i pesi sono stati dichiarati dall\'utente (somma esatta: ' + (Math.round(totalDeclaredKg * 100) / 100) + ' kg): mantieni "pesoKg" uguale a questa somma.'
      : (totalDeclaredKg > 0
        ? '- Alcuni sacchi hanno peso dichiarato (totale parziale noto: ' + (Math.round(totalDeclaredKg * 100) / 100) + ' kg): il "pesoKg" finale deve includere almeno questo peso noto più la stima dei sacchi con peso "Non noto".'
        : '- I pesi non sono noti: stima "pesoKg" realisticamente da foto (se presente), volume, tipo contenuto e descrizione.');

    const photoInstruction = photoCount > 0
      ? '- ANALISI VISIVA FOTO SACCHI: per i sacchi con foto allegata, osserva attentamente la foto per stimare in modo più realistico la grandezza/litraggio del sacco (confrontandolo con mani, terreno, oggetti di riferimento e sacchi standard da 10L/30L/60L/110L), il grado di riempimento e il peso credibile (soprattutto dove indicato "Non noto"), incrociando ciò che vedi con tipo prevalente e descrizione scritta dall\'utente.'
      : '';

    const envInstruction = photoCount > 0
      ? '- Imposta "ambiente" scegliendo ESATTAMENTE uno tra ("Bosco/Sentiero", "Fiume/Lago", "Mare/Costa", "Urbano") se riconoscibile dallo sfondo della foto o menzionato nella descrizione; altrimenti null.'
      : '- Imposta "ambiente" solo se una descrizione menziona esplicitamente uno dei 4 ambienti ("Bosco/Sentiero", "Fiume/Lago", "Mare/Costa", "Urbano"), altrimenti null.';

    const instructions = [
      'Sei un esperto di raccolta rifiuti ambientali. ' + sumHint,
      'Dati dei sacchi:',
      bagLines.join('\n\n'),
      '',
      'ISTRUZIONI DI STIMA:',
      '- Per eventuali parametri "Non noto", stima come rifiuti medi realistici in base agli altri dati noti (densità tipiche: plastica leggera ~0.04-0.06 kg/L, indifferenziato/misto ~0.08-0.14 kg/L, metallo/lattine ~0.06-0.10 kg/L, vetro ~0.35-0.55 kg/L).'
    ];
    if (photoInstruction) {
      instructions.push(photoInstruction);
    }
    instructions.push(
      weightConstraint,
      '- Stima un numero credibile di pezzi per categoria coerente con la somma di tutti i sacchi.',
      envInstruction,
      '- Se tutti i sacchi risultano vuoti o senza rifiuti, imposta "contieneRifiuti": false e tutti i numeri a 0.',
      '',
      AI_CONFIG.hazardRulePrompt,
      '',
      'Restituisci SOLO un JSON valido con questo schema esatto:',
      AI_CONFIG.jsonSchemaDoc
    );

    return instructions.join('\n');
  },

  buildReportPrompt: function (photoCount, userDescription) {
    const mediaContext = photoCount > 0
      ? 'Ti vengono fornite ' + photoCount + ' foto di una zona con rifiuti NON ancora raccolti (segnalazione per un futuro intervento).'
      : 'Non sono allegate foto; basati esclusivamente sulla descrizione dell\'utente.';

    const descContext = userDescription
      ? 'Descrizione scritta dall\'utente: "' + userDescription + '"'
      : 'Nessuna descrizione testuale aggiuntiva fornita dall\'utente.';

    return [
      'Sei un coordinatore esperto e pragmatico di interventi di pulizia ambientale.',
      mediaContext,
      descContext,
      '',
      'COMPITO:',
      '1. Verifica se ci sono davvero rifiuti da recuperare ("contieneRifiuti": true/false).',
      '2. Scrivi una "descrizione" chiara, concreta e sintetica in italiano del quantitativo stimato da recuperare (es. numero di oggetti o sacchi indicativi e tipologia rifiuti).',
      '3. Compila "attrezzaturaConsigliata" come ARRAY JSON di stringhe brevi (mai una stringa unica con ";").',
      '',
      'REGOLA ATTREZZATURA SOBRIA E PROPORZIONATA (MOLTO IMPORTANTE):',
      '- Usa il più possibile queste voci esatte quando servono: ' + AI_CONFIG.standardReportEquipment.map(function (x) { return '"' + x + '"'; }).join(', ') + '.',
      '- NON esagerare MAI con attrezzature complesse per pochi rifiuti comuni o piccoli! Per una singola bottiglia, poche lattine o piccoli imballaggi leggeri consiglia SOLO ["Guanti monouso", "Sacchi pesanti"] (o solo ["Guanti monouso"]).',
      '- Riserva "Guanti antitaglio" e "Pinza raccoglitrice" SOLO a vetri rotti, siringhe, lamiere taglienti o rovi/rifiuti igienicamente rischiosi.',
      '- Riserva "Stivali impermeabili" SOLO a fango profondo, fiumi, laghi o zone allagate.',
      '- Riserva "Carriola / carrello" o "Auto / furgone" SOLO a rifiuti pesanti, ingombranti (elettrodomestici, pneumatici, mobili, macerie) o grandi accumuli (> 3-4 sacchi pieni).',
      '- Se contieneRifiuti è false, restituisci [].',
      '',
      AI_CONFIG.hazardRulePrompt,
      '',
      'Restituisci SOLO un JSON valido con questo schema esatto:',
      AI_CONFIG.reportJsonSchemaDoc
    ].join('\n');
  },

  buildFootprintEstimatePrompt: function (vociBase, testoLibero, forceEstimate) {
    const baseSummary = (Array.isArray(vociBase) ? vociBase : []).map(function (v) {
      return '- ' + v.nome + ': ' + v.co2KgAnno + ' kg CO2e/anno';
    }).join('\n');

    const sufficiencyRule = forceEstimate
      ? 'MODALITÀ STIMA MEDIA FORZATA: imposta SEMPRE "datiSufficienti": true e "domandeChiarimento": []. Se mancano dettagli precisi, usa medie realistiche italiane/europee e spiegale brevemente in "notaBreve".'
      : [
          'REGOLA SUFFICIENZA DATI:',
          '- Imposta "datiSufficienti": false SOLO quando mancano dati essenziali di ordine di grandezza (es. frequenza, ore/settimana, kg/anno, tratta del volo, numero di ordini o durata) che cambierebbero molto la stima (es. di 3x o più).',
          '- In quel caso inserisci in "domandeChiarimento" al massimo 3 domande brevi, concrete e pratiche in italiano (niente convenevoli), e lascia vuoti gli array delle voci.',
          '- Se il testo è già ragionevolmente stimabile, imposta "datiSufficienti": true e lascia "domandeChiarimento": [].'
        ].join('\n');

    return [
      'Sei un analista rigoroso di impronta carbonica personale (contesto Italia/Europa).',
      'L\'utente ha già stimato deterministicamente i suoi fondamentali annuali:',
      baseSummary || '(nessuna voce base)',
      '',
      'Testo libero scritto dall\'utente su altro, hobby, acquisti e abitudini extra:',
      '"' + String(testoLibero || '').trim() + '"',
      '',
      'COMPITO:',
      '1. Scomponi il testo libero in SINGOLE VOCI realistiche in kg CO2e/anno (interi >= 0), SENZA duplicare voci già coperte nei fondamentali.',
      '2. Separa chiaramente:',
      '   - "vociGeneraliExtra": elementi di vita quotidiana, viaggi o consumi strutturali extra.',
      '   - "vociCompensabili": hobby, passatempi, stampa 3D, prototipi, elettronica/acquisti extra, attività discrezionali che l\'utente vuole compensare raccogliendo rifiuti.',
      '3. Ogni voce deve avere "nome", "co2KgAnno" (numero intero realistico, non esagerato) e "notaBreve" (max 120 caratteri).',
      '',
      sufficiencyRule,
      '',
      'Restituisci SOLO un JSON valido con questo schema esatto:',
      AI_CONFIG.footprintEstimateSchemaDoc
    ].join('\n');
  },

  buildFootprintUpdatePrompt: function (prevProfile, nota, forceEstimate) {
    const cleanPrev = {
      vociBase: Array.isArray(prevProfile && prevProfile.vociBase) ? prevProfile.vociBase : [],
      vociGeneraliExtra: Array.isArray(prevProfile && prevProfile.vociGeneraliExtra) ? prevProfile.vociGeneraliExtra : [],
      vociCompensabili: Array.isArray(prevProfile && prevProfile.vociCompensabili) ? prevProfile.vociCompensabili : []
    };

    const sufficiencyRule = forceEstimate
      ? 'MODALITÀ STIMA MEDIA FORZATA: imposta SEMPRE "datiSufficienti": true e "domandeChiarimento": []. Per eventuali dettagli non specificati usa stime medie realistiche italiane/europee.'
      : [
          'REGOLA SUFFICIENZA DATI:',
          '- Imposta "datiSufficienti": false SOLO quando nella nuova nota mancano dati essenziali di ordine di grandezza (es. frequenza, tratta del volo, tipo di auto/km, numero di ordini, ore/settimana) che cambierebbero molto la stima.',
          '- In quel caso inserisci in "domandeChiarimento" al massimo 3 domande brevi, concrete e pratiche in italiano e restituisci invariate le voci precedenti.',
          '- Se la novità è già stimabile con ragionevole precisione, imposta "datiSufficienti": true e lascia "domandeChiarimento": [].'
        ].join('\n');

    return [
      'Sei un analista rigoroso di impronta carbonica personale (contesto Italia/Europa).',
      'Report JSON precedente dell\'utente:',
      JSON.stringify(cleanPrev, null, 2),
      '',
      'Nuova nota scritta dall\'utente ("È cambiato qualcosa"):',
      '"' + String(nota || '').trim() + '"',
      '',
      'COMPITO:',
      '1. Integra la novità nel report esistente aggiornando, rimuovendo o aggiungendo SOLO le voci coinvolte dalla nota.',
      '2. REGOLA FONDAMENTALE: NON azzerare, NON alterare e NON reinventare le altre voci non citate nella nota; mantienile identiche al report precedente.',
      '3. Restituisci il JSON completo aggiornato ("vociBase", "vociGeneraliExtra", "vociCompensabili") mantenendo ben separati i fondamentali/generali dalla quota hobby/extra compensabile.',
      '4. Scrivi un "riepilogoModifiche" chiaro di 1-2 righe in italiano che spieghi cosa è cambiato e di quanti kg CO2e/anno è variato il totale.',
      '',
      sufficiencyRule,
      '',
      'Restituisci SOLO un JSON valido con questo schema esatto:',
      AI_CONFIG.footprintUpdateSchemaDoc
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
    ensureColumns(racSheet, RACCOLTE_HEADERS);
  }

  let segSheet = ss.getSheetByName(SHEET_SEGNALAZIONI);
  if (!segSheet) {
    segSheet = ss.insertSheet(SHEET_SEGNALAZIONI);
    segSheet.appendRow(SEGNALAZIONI_HEADERS);
  } else {
    ensureColumns(segSheet, SEGNALAZIONI_HEADERS);
  }

  let profSheet = ss.getSheetByName(SHEET_PROFILO_IMPATTO);
  if (!profSheet) {
    profSheet = ss.insertSheet(SHEET_PROFILO_IMPATTO);
    profSheet.appendRow(PROFILO_IMPATTO_HEADERS);
  } else {
    ensureColumns(profSheet, PROFILO_IMPATTO_HEADERS);
  }
}

/**
 * Accoda in fondo eventuali nuove colonne mancanti senza alterare mai
 * l'ordine delle colonne storiche esistenti.
 */
function ensureColumns(sheet, requiredHeaders) {
  const lastCol = Math.max(1, sheet.getLastColumn());
  const currentHeaders = sheet.getRange(1, 1, 1, lastCol).getValues()[0].map(function (h) {
    return String(h || '').trim();
  });

  let nextCol = currentHeaders.length;
  for (let i = 0; i < requiredHeaders.length; i++) {
    const colName = requiredHeaders[i];
    if (currentHeaders.indexOf(colName) === -1) {
      nextCol += 1;
      sheet.getRange(1, nextCol).setValue(colName);
      currentHeaders.push(colName);
    }
  }
  return currentHeaders;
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
    return { ok: false, error: 'La password / PIN deve avere almeno 4 caratteri.' };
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

function cambiaPinUtente(nome, currentPassword, newPassword) {
  const found = trovaUtente(nome);
  if (!found || !verifyPasswordSecret(currentPassword, found.secret)) {
    return {
      ok: false,
      code: 'INVALID_CURRENT_PIN',
      error: 'Il PIN / password attuale non è corretto.'
    };
  }

  const cleanNew = String(newPassword || '').trim();
  if (cleanNew.length < 4 || cleanNew.length > 64) {
    return {
      ok: false,
      error: 'Il nuovo PIN / password deve avere tra 4 e 64 caratteri.'
    };
  }

  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const utSheet = ss.getSheetByName(SHEET_UTENTI);
  utSheet.getRange(found.row, 2).setValue(createPasswordHash(cleanNew));

  return { ok: true, utente: found.nome };
}

/**
 * Elimina fisicamente (dal basso verso l'alto, senza lasciare righe vuote)
 * tutte le righe appartenenti a un utente in un dato foglio.
 */
function deleteRowsOwnedByUserBottomUp(sheet, headerName, targetLower, fallbackColIdx) {
  if (!sheet) return 0;
  const rows = sheet.getDataRange().getValues();
  if (!rows || rows.length <= 1) return 0;

  const headers = rows[0].map(function (h) { return String(h || '').trim(); });
  let colIdx = headers.indexOf(headerName);
  if (colIdx === -1 && typeof fallbackColIdx === 'number') {
    colIdx = fallbackColIdx;
  }
  if (colIdx === -1) return 0;

  let removed = 0;
  for (let i = rows.length - 1; i >= 1; i--) {
    const owner = String(rows[i][colIdx] || '').trim().toLowerCase();
    if (owner && owner === targetLower) {
      sheet.deleteRow(i + 1);
      removed++;
    }
  }
  return removed;
}

/**
 * Rimuove definitivamente account e tutti i dati dell'utente autenticato:
 * - Segnalazioni dell'utente
 * - Raccolte dell'utente (preservando le raccolte di altri utenti e scollegando
 *   eventuali tag [SEG:id|DA:utente] che puntavano all'utente eliminato)
 * - ProfiloImpatto / Impronta dell'utente
 * - Utenti (credenziali)
 */
function eliminaAccountUtente(utenteValido) {
  setupSheets();
  const targetLower = String(utenteValido || '').trim().toLowerCase();
  if (!targetLower) {
    return { ok: false, errorCode: 'UNAUTHORIZED', error: 'Utente non valido.' };
  }

  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const deletedReportIds = {};

  // 1. Segnalazioni: raccoglie gli ID dell'utente ed elimina dal basso verso l'alto
  let removedSegnalazioni = 0;
  const segSheet = ss.getSheetByName(SHEET_SEGNALAZIONI);
  if (segSheet) {
    const segRows = segSheet.getDataRange().getValues();
    if (segRows && segRows.length > 1) {
      const segHeaders = segRows[0].map(function (h) { return String(h || '').trim(); });
      const segUserIdx = segHeaders.indexOf('Utente');
      const segIdIdx = segHeaders.indexOf('ID');
      if (segUserIdx !== -1) {
        for (let i = segRows.length - 1; i >= 1; i--) {
          const owner = String(segRows[i][segUserIdx] || '').trim().toLowerCase();
          if (owner && owner === targetLower) {
            if (segIdIdx !== -1) {
              const repId = String(segRows[i][segIdIdx] || '').trim();
              if (repId) deletedReportIds[repId] = true;
            }
            segSheet.deleteRow(i + 1);
            removedSegnalazioni++;
          }
        }
      }
    }
  }

  // 2. Raccolte: elimina solo quelle dell'utente (bottom-up); su quelle di ALTRI utenti
  //    preserva la raccolta intatta ma scollega eventuali riferimenti [SEG:...|DA:utente]
  let removedRaccolte = 0;
  let unlinkedSharedNotes = 0;
  const racSheet = ss.getSheetByName(SHEET_RACCOLTE);
  if (racSheet) {
    const racRows = racSheet.getDataRange().getValues();
    if (racRows && racRows.length > 1) {
      const racHeaders = racRows[0].map(function (h) { return String(h || '').trim(); });
      const racUserIdx = racHeaders.indexOf('Utente');
      const racNoteIdx = racHeaders.indexOf('Note');
      const segTagRe = /\[SEG:([^|\]]+)(?:\|DA:([^\]]+))?\]/i;
      if (racUserIdx !== -1) {
        for (let i = racRows.length - 1; i >= 1; i--) {
          const owner = String(racRows[i][racUserIdx] || '').trim().toLowerCase();
          if (owner && owner === targetLower) {
            racSheet.deleteRow(i + 1);
            removedRaccolte++;
          } else if (racNoteIdx !== -1) {
            const rawNote = String(racRows[i][racNoteIdx] || '');
            const m = rawNote.match(segTagRe);
            if (m) {
              const tagId = String(m[1] || '').trim();
              const tagReporter = String(m[2] || '').trim().toLowerCase();
              if (tagReporter === targetLower || (tagId && deletedReportIds[tagId])) {
                const cleanedNote = rawNote.replace(/\s*\[SEG:[^\]]+\]\s*/gi, ' ').trim();
                racSheet.getRange(i + 1, racNoteIdx + 1).setValue(cleanedNote);
                unlinkedSharedNotes++;
              }
            }
          }
        }
      }
    }
  }

  // 3. ProfiloImpatto (e eventuale foglio legacy 'Impronta')
  let removedImpronta = deleteRowsOwnedByUserBottomUp(
    ss.getSheetByName(SHEET_PROFILO_IMPATTO),
    'Utente',
    targetLower,
    0
  );
  const legacyImpSheet = ss.getSheetByName('Impronta');
  if (legacyImpSheet) {
    removedImpronta += deleteRowsOwnedByUserBottomUp(legacyImpSheet, 'Utente', targetLower, 0);
  }

  // 4. Utenti (rimosso per ultimo così eventuali errori precedenti non lasciano dati orfani)
  const removedUtenti = deleteRowsOwnedByUserBottomUp(
    ss.getSheetByName(SHEET_UTENTI),
    'Nome',
    targetLower,
    0
  );

  return {
    ok: true,
    deleted: {
      utenti: removedUtenti,
      profiloImpatto: removedImpronta,
      raccolte: removedRaccolte,
      segnalazioni: removedSegnalazioni,
      unlinkedSharedNotes: unlinkedSharedNotes
    }
  };
}

/* ============================================================================
 * CALCOLO IMPATTO LATO SERVER (PER UPDATE SICURO)
 * ============================================================================ */

function computeServerImpact(d) {
  const kg = Math.max(0, Number(d.pesoKg) || 0);
  const p = Math.max(0, Math.round(Number(d.plasticaPz) || 0));
  const m = Math.max(0, Math.round(Number(d.metalloPz) || 0));
  const v = Math.max(0, Math.round(Number(d.vetroPz) || 0));
  const moz = Math.max(0, Math.round(Number(d.mozziconiPz) || 0));
  const ind = Math.max(0, Math.round(Number(d.indifferenziatoPz) || 0));

  const w = SERVER_IMPACT_FACTORS.waterPerPiece;
  const pieceWater =
    moz * w.mozziconi + p * w.plastica + m * w.metallo + v * w.vetro + ind * w.indifferenziato;
  const acquaSalvataLitri = Math.max(pieceWater, Math.round(kg * SERVER_IMPACT_FACTORS.waterPerKgFloor));

  const c = SERVER_IMPACT_FACTORS.co2PerPiece;
  const pieceCo2 =
    p * c.plastica + m * c.metallo + v * c.vetro + moz * c.mozziconi + ind * c.indifferenziato;
  const co2RisparmiataKg = Math.round(Math.max(pieceCo2, kg * SERVER_IMPACT_FACTORS.co2PerKgFloor) * 100) / 100;

  return { co2RisparmiataKg: co2RisparmiataKg, acquaSalvataLitri: acquaSalvataLitri };
}

/* ============================================================================
 * LETTURA, SCRITTURA, MODIFICA ED ELIMINAZIONE RACCOLTE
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
    const rawAi = Number(obj.ChiamateIA);
    obj.ChiamateIA = isFinite(rawAi) && rawAi > 0 ? Math.round(rawAi) : 0;
    obj.Modalita = String(obj.Modalita || '').trim() || 'Foto/Manuale';
    raccolte.push(obj);
  }
  return raccolte;
}

function appendRaccoltaRow(sheet, utenteValido, d) {
  const headers = ensureColumns(sheet, RACCOLTE_HEADERS);
  const id = 'RC-' + new Date().getTime();
  const safeAiCalls = Math.max(0, Math.round(Number(d.chiamateIA || d.aiCalls || 0) || 0));
  const safeModalita = String(d.modalita || '').trim() === 'Sacchi' ? 'Sacchi' : 'Foto/Manuale';
  const computed = computeServerImpact(d);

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
    CO2RisparmiataKg: Number(d.co2RisparmiataKg) > 0 ? Number(d.co2RisparmiataKg) : computed.co2RisparmiataKg,
    AcquaSalvataLitri: Number(d.acquaSalvataLitri) > 0 ? Math.round(Number(d.acquaSalvataLitri)) : computed.acquaSalvataLitri,
    Note: d.note || '',
    ChiamateIA: safeAiCalls,
    Modalita: safeModalita
  };

  const row = headers.map(function (h) {
    return Object.prototype.hasOwnProperty.call(valuesByHeader, h) ? valuesByHeader[h] : '';
  });

  sheet.appendRow(row);
  return id;
}

function findRowById(sheet, targetId) {
  const cleanId = String(targetId || '').trim();
  if (!cleanId) return null;

  const rows = sheet.getDataRange().getValues();
  if (!rows || rows.length <= 1) return null;

  const headers = rows[0].map(function (h) { return String(h || '').trim(); });
  const idIdx = headers.indexOf('ID');
  if (idIdx === -1) return null;

  for (let i = 1; i < rows.length; i++) {
    if (String(rows[i][idIdx] || '').trim() === cleanId) {
      return {
        rowNumber: i + 1,
        headers: headers,
        values: rows[i]
      };
    }
  }
  return null;
}

function updateRaccoltaRow(sheet, utenteValido, targetId, d) {
  const headers = ensureColumns(sheet, RACCOLTE_HEADERS);
  const found = findRowById(sheet, targetId);
  if (!found) {
    return { ok: false, errorCode: 'NOT_FOUND', error: 'Raccolta non trovata.' };
  }

  const userIdx = found.headers.indexOf('Utente');
  const rowOwner = userIdx !== -1 ? String(found.values[userIdx] || '').trim() : '';
  if (!rowOwner || rowOwner.toLowerCase() !== utenteValido.trim().toLowerCase()) {
    return {
      ok: false,
      errorCode: 'FORBIDDEN',
      error: 'Puoi modificare solo le raccolte registrate dal tuo account.'
    };
  }

  const computed = computeServerImpact(d);
  const existingMap = {};
  found.headers.forEach(function (h, idx) {
    existingMap[h] = found.values[idx];
  });

  const updatedMap = {
    ID: existingMap.ID,
    DataOra: d.dataOra || existingMap.DataOra || new Date().toISOString(),
    Utente: rowOwner,
    Latitudine: d.latitudine !== undefined ? (d.latitudine === null ? '' : d.latitudine) : existingMap.Latitudine,
    Longitudine: d.longitudine !== undefined ? (d.longitudine === null ? '' : d.longitudine) : existingMap.Longitudine,
    Luogo: d.luogo !== undefined ? String(d.luogo || '') : existingMap.Luogo,
    Ambiente: normalizeAllowedEnvironment(d.ambiente) || existingMap.Ambiente || 'Bosco/Sentiero',
    PesoKg: Math.max(0, Number(d.pesoKg) || 0),
    PlasticaPz: Math.max(0, Math.round(Number(d.plasticaPz) || 0)),
    MetalloPz: Math.max(0, Math.round(Number(d.metalloPz) || 0)),
    VetroPz: Math.max(0, Math.round(Number(d.vetroPz) || 0)),
    MozziconiPz: Math.max(0, Math.round(Number(d.mozziconiPz) || 0)),
    IndifferenziatoPz: Math.max(0, Math.round(Number(d.indifferenziatoPz) || 0)),
    CO2RisparmiataKg: computed.co2RisparmiataKg,
    AcquaSalvataLitri: computed.acquaSalvataLitri,
    Note: d.note !== undefined ? String(d.note || '') : existingMap.Note,
    ChiamateIA: d.chiamateIA !== undefined
      ? Math.max(0, Math.round(Number(d.chiamateIA) || 0))
      : (Math.max(0, Math.round(Number(existingMap.ChiamateIA) || 0))),
    Modalita: d.modalita ? (String(d.modalita).trim() === 'Sacchi' ? 'Sacchi' : 'Foto/Manuale') : (existingMap.Modalita || 'Foto/Manuale')
  };

  const newRow = headers.map(function (h) {
    return Object.prototype.hasOwnProperty.call(updatedMap, h) ? updatedMap[h] : (existingMap[h] !== undefined ? existingMap[h] : '');
  });

  sheet.getRange(found.rowNumber, 1, 1, newRow.length).setValues([newRow]);
  return {
    ok: true,
    id: String(existingMap.ID),
    co2RisparmiataKg: computed.co2RisparmiataKg,
    acquaSalvataLitri: computed.acquaSalvataLitri
  };
}

function deleteRaccoltaRow(sheet, utenteValido, targetId) {
  const found = findRowById(sheet, targetId);
  if (!found) {
    return { ok: false, errorCode: 'NOT_FOUND', error: 'Raccolta non trovata.' };
  }

  const userIdx = found.headers.indexOf('Utente');
  const rowOwner = userIdx !== -1 ? String(found.values[userIdx] || '').trim() : '';
  if (!rowOwner || rowOwner.toLowerCase() !== utenteValido.trim().toLowerCase()) {
    return {
      ok: false,
      errorCode: 'FORBIDDEN',
      error: 'Puoi eliminare solo le raccolte registrate dal tuo account.'
    };
  }

  sheet.deleteRow(found.rowNumber);
  return { ok: true, id: String(targetId) };
}

/* ============================================================================
 * SEGNALAZIONI (FOGLIO DEDICATO)
 * ============================================================================ */

function splitListField(raw) {
  if (Array.isArray(raw)) {
    return raw.map(function (x) { return String(x || '').trim(); }).filter(Boolean);
  }
  const s = String(raw || '').trim();
  if (!s) return [];
  return s.split(/\s*[;•\n]\s*/).map(function (x) { return x.trim(); }).filter(Boolean);
}

function getSegnalazioniList() {
  setupSheets();
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName(SHEET_SEGNALAZIONI);
  if (!sheet) return [];

  const rows = sheet.getDataRange().getValues();
  if (!rows || rows.length <= 1) return [];

  const headers = rows[0];
  const list = [];

  for (let i = 1; i < rows.length; i++) {
    const obj = {};
    headers.forEach(function (h, idx) {
      obj[h] = rows[i][idx];
    });
    const rawAi = Number(obj.ChiamateIA);
    obj.ChiamateIA = isFinite(rawAi) && rawAi > 0 ? Math.round(rawAi) : 0;
    obj.Stato = String(obj.Stato || '').trim() || 'Aperta';
    obj.AttrezzaturaConsigliata = splitListField(obj.AttrezzaturaConsigliata);
    obj.MaterialiPericolosi = splitListField(obj.MaterialiPericolosi);
    list.push(obj);
  }
  return list;
}

function appendSegnalazioneRow(sheet, utenteValido, d) {
  const headers = ensureColumns(sheet, SEGNALAZIONI_HEADERS);
  const id = 'SG-' + new Date().getTime();
  const equipmentStr = splitListField(d.attrezzaturaConsigliata).join('; ');
  const hazardsStr = splitListField(d.materialiPericolosi).join('; ');
  const safeAiCalls = Math.max(0, Math.round(Number(d.chiamateIA || d.aiCalls || 0) || 0));

  const valuesByHeader = {
    ID: id,
    DataOra: d.dataOra || new Date().toISOString(),
    Utente: utenteValido,
    Latitudine: d.latitudine !== null && d.latitudine !== undefined ? d.latitudine : '',
    Longitudine: d.longitudine !== null && d.longitudine !== undefined ? d.longitudine : '',
    Luogo: String(d.luogo || '').trim(),
    Descrizione: String(d.descrizione || '').trim(),
    Stato: 'Aperta',
    AttrezzaturaConsigliata: equipmentStr,
    MaterialiPericolosi: hazardsStr,
    ChiamateIA: safeAiCalls,
    Note: String(d.note || '').trim()
  };

  const row = headers.map(function (h) {
    return Object.prototype.hasOwnProperty.call(valuesByHeader, h) ? valuesByHeader[h] : '';
  });

  sheet.appendRow(row);
  return id;
}

function resolveSegnalazioneRow(sheet, utenteValido, targetId) {
  ensureColumns(sheet, SEGNALAZIONI_HEADERS);
  const found = findRowById(sheet, targetId);
  if (!found) {
    return { ok: false, errorCode: 'NOT_FOUND', error: 'Segnalazione non trovata.' };
  }

  const statoIdx = found.headers.indexOf('Stato');
  if (statoIdx === -1) {
    return { ok: false, error: 'Colonna Stato mancante nel foglio Segnalazioni.' };
  }

  sheet.getRange(found.rowNumber, statoIdx + 1).setValue('Risolta');

  const noteIdx = found.headers.indexOf('Note');
  if (noteIdx !== -1) {
    const prevNote = String(found.values[noteIdx] || '').trim();
    const resolvedTag = 'Risolta da ' + utenteValido;
    if (prevNote.indexOf(resolvedTag) === -1) {
      const nextNote = prevNote ? prevNote + ' | ' + resolvedTag : resolvedTag;
      sheet.getRange(found.rowNumber, noteIdx + 1).setValue(nextNote);
    }
  }

  return { ok: true, id: String(targetId), stato: 'Risolta' };
}

function deleteSegnalazioneRow(sheet, utenteValido, targetId) {
  ensureColumns(sheet, SEGNALAZIONI_HEADERS);
  const found = findRowById(sheet, targetId);
  if (!found) {
    return { ok: false, errorCode: 'NOT_FOUND', error: 'Segnalazione non trovata.' };
  }

  const userIdx = found.headers.indexOf('Utente');
  const rowOwner = userIdx !== -1 ? String(found.values[userIdx] || '').trim() : '';
  if (!rowOwner || rowOwner.toLowerCase() !== String(utenteValido || '').trim().toLowerCase()) {
    return {
      ok: false,
      errorCode: 'FORBIDDEN',
      error: 'Puoi eliminare solo le segnalazioni create dal tuo account.'
    };
  }

  // Elimina fisicamente la riga da Segnalazioni senza lasciare righe vuote
  // e senza toccare eventuali raccolte registrate da altri utenti in Raccolte.
  sheet.deleteRow(found.rowNumber);
  return { ok: true, id: String(targetId) };
}

/* ============================================================================
 * PROFILO IMPATTO ANNUALE (PRIVATO PER SINGOLO UTENTE)
 * ============================================================================ */

function sanitizeFootprintItems(rawList) {
  if (!Array.isArray(rawList)) return [];
  const maxItems = AI_CONFIG.validationLimits.maxFootprintItems;
  const maxKg = AI_CONFIG.validationLimits.maxFootprintItemKg;
  const out = [];
  for (let i = 0; i < rawList.length && out.length < maxItems; i++) {
    const item = rawList[i];
    if (!item || typeof item !== 'object') continue;
    const nome = String(item.nome || item.name || '').trim().slice(0, 120);
    if (!nome) continue;
    const rawKg = Math.round(Number(item.co2KgAnno !== undefined ? item.co2KgAnno : item.co2Kg) || 0);
    const co2KgAnno = isFinite(rawKg) && rawKg > 0 ? Math.min(rawKg, maxKg) : 0;
    const notaBreve = String(item.notaBreve || item.nota || '').trim().slice(0, 220);
    out.push({
      nome: nome,
      co2KgAnno: co2KgAnno,
      notaBreve: notaBreve
    });
  }
  return out;
}

function sumFootprintItems(items) {
  let total = 0;
  for (let i = 0; i < items.length; i++) {
    total += Math.max(0, Math.round(Number(items[i].co2KgAnno) || 0));
  }
  return total;
}

function findProfiloImpattoRow(sheet, utenteValido) {
  const target = String(utenteValido || '').trim().toLowerCase();
  if (!target) return null;
  const rows = sheet.getDataRange().getValues();
  if (!rows || rows.length <= 1) return null;
  const headers = rows[0].map(function (h) { return String(h || '').trim(); });
  const userIdx = headers.indexOf('Utente');
  if (userIdx === -1) return null;

  for (let i = 1; i < rows.length; i++) {
    const rowUser = String(rows[i][userIdx] || '').trim();
    if (rowUser && rowUser.toLowerCase() === target) {
      const map = {};
      headers.forEach(function (h, idx) {
        map[h] = rows[i][idx];
      });
      return {
        rowNumber: i + 1,
        headers: headers,
        map: map
      };
    }
  }
  return null;
}

function formatProfiloImpattoFromMap(map) {
  let parsedJson = null;
  try {
    parsedJson = map.ProfiloJSON ? JSON.parse(String(map.ProfiloJSON)) : null;
  } catch (e) {
    parsedJson = null;
  }

  const vociBase = sanitizeFootprintItems(parsedJson && parsedJson.vociBase);
  const vociGeneraliExtra = sanitizeFootprintItems(parsedJson && parsedJson.vociGeneraliExtra);
  const vociCompensabili = sanitizeFootprintItems(parsedJson && parsedJson.vociCompensabili);
  const computedTotal = sumFootprintItems(vociBase) + sumFootprintItems(vociGeneraliExtra) + sumFootprintItems(vociCompensabili);
  const computedComp = sumFootprintItems(vociCompensabili);

  const storedTotal = Math.round(Number(map.TotaleCO2eKgAnno) || 0);
  const storedComp = Math.round(Number(map.QuotaCompensabileKgAnno) || 0);
  const totaleCO2eKgAnno = computedTotal > 0 ? computedTotal : Math.max(0, storedTotal);
  const quotaCompensabileKgAnno = vociCompensabili.length > 0 ? computedComp : Math.max(0, storedComp);
  const rawAi = Number(map.ChiamateIA);
  const chiamateIA = isFinite(rawAi) && rawAi > 0 ? Math.round(rawAi) : 0;

  return {
    utente: String(map.Utente || '').trim(),
    dataAggiornamento: map.DataAggiornamento ? String(map.DataAggiornamento) : '',
    totaleCO2eKgAnno: totaleCO2eKgAnno,
    quotaCompensabileKgAnno: quotaCompensabileKgAnno,
    chiamateIA: chiamateIA,
    ultimeNote: String(map.UltimeNote || '').trim(),
    profilo: {
      version: 1,
      fondamentali: (parsedJson && parsedJson.fondamentali) || null,
      testoLibero: String((parsedJson && parsedJson.testoLibero) || '').trim(),
      vociBase: vociBase,
      vociGeneraliExtra: vociGeneraliExtra,
      vociCompensabili: vociCompensabili,
      totaleCO2eKgAnno: totaleCO2eKgAnno,
      quotaCompensabileKgAnno: quotaCompensabileKgAnno,
      riepilogoModifiche: String((parsedJson && parsedJson.riepilogoModifiche) || map.UltimeNote || '').trim()
    }
  };
}

/**
 * Legge esclusivamente la riga dell'utente autenticato (privacy garantita lato server).
 */
function getProfiloImpattoForUser(utenteValido) {
  setupSheets();
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName(SHEET_PROFILO_IMPATTO);
  if (!sheet) return null;
  const found = findProfiloImpattoRow(sheet, utenteValido);
  if (!found) return null;
  return formatProfiloImpattoFromMap(found.map);
}

function upsertProfiloImpattoRow(sheet, utenteValido, payload) {
  const headers = ensureColumns(sheet, PROFILO_IMPATTO_HEADERS);
  const found = findProfiloImpattoRow(sheet, utenteValido);
  const prevAi = found ? Math.max(0, Math.round(Number(found.map.ChiamateIA) || 0)) : 0;
  const addAi = Math.max(0, Math.round(Number(payload.aiCallsDelta) || 0)) +
    Math.max(0, Math.round(Number(payload.pendingAiCalls) || 0));
  const nextAi = prevAi + addAi;

  const vociBase = sanitizeFootprintItems(payload.profiloObj && payload.profiloObj.vociBase);
  const vociGeneraliExtra = sanitizeFootprintItems(payload.profiloObj && payload.profiloObj.vociGeneraliExtra);
  const vociCompensabili = sanitizeFootprintItems(payload.profiloObj && payload.profiloObj.vociCompensabili);
  const totaleCO2eKgAnno = sumFootprintItems(vociBase) + sumFootprintItems(vociGeneraliExtra) + sumFootprintItems(vociCompensabili);
  const quotaCompensabileKgAnno = sumFootprintItems(vociCompensabili);
  const nowIso = new Date().toISOString();

  const normalizedProfile = {
    version: 1,
    fondamentali: (payload.profiloObj && payload.profiloObj.fondamentali) || null,
    testoLibero: String((payload.profiloObj && payload.profiloObj.testoLibero) || '').trim().slice(0, 1200),
    vociBase: vociBase,
    vociGeneraliExtra: vociGeneraliExtra,
    vociCompensabili: vociCompensabili,
    totaleCO2eKgAnno: totaleCO2eKgAnno,
    quotaCompensabileKgAnno: quotaCompensabileKgAnno,
    riepilogoModifiche: String(payload.riepilogoModifiche || '').trim().slice(0, 400)
  };

  const ultimeNote = String(payload.ultimeNote || normalizedProfile.riepilogoModifiche || '').trim().slice(0, 500);
  const valuesByHeader = {
    Utente: utenteValido,
    DataAggiornamento: nowIso,
    TotaleCO2eKgAnno: totaleCO2eKgAnno,
    QuotaCompensabileKgAnno: quotaCompensabileKgAnno,
    ProfiloJSON: JSON.stringify(normalizedProfile),
    UltimeNote: ultimeNote,
    ChiamateIA: nextAi
  };

  const row = headers.map(function (h) {
    return Object.prototype.hasOwnProperty.call(valuesByHeader, h) ? valuesByHeader[h] : '';
  });

  if (found) {
    sheet.getRange(found.rowNumber, 1, 1, row.length).setValues([row]);
  } else {
    sheet.appendRow(row);
  }

  return formatProfiloImpattoFromMap(valuesByHeader);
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
    raccolte: getRaccolteList(),
    segnalazioni: getSegnalazioniList(),
    profiloImpatto: getProfiloImpattoForUser(utenteValido)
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
        raccolte: getRaccolteList(),
        segnalazioni: getSegnalazioniList(),
        profiloImpatto: null
      });
    }

    if (body.action === 'change_pin' || body.action === 'change_password') {
      const currentSecret = body.currentPassword || body.currentPin || password;
      const newSecret = body.newPassword || body.newPin || '';
      return jsonResponse(cambiaPinUtente(nome, currentSecret, newSecret));
    }

    const utenteValido = verificaUtente(nome, password);
    if (!utenteValido) {
      return jsonResponse({
        ok: false,
        code: 'UNAUTHORIZED',
        error: 'Nome utente o password non validi.'
      });
    }

    if (body.action === 'deleteAccount' || body.action === 'delete_account') {
      const phrase = String(body.confirmationPhrase || '').trim().toLowerCase();
      if (phrase && phrase !== 'io odio la natura') {
        return jsonResponse({
          ok: false,
          errorCode: 'INVALID_CONFIRMATION',
          error: 'Frase di conferma non valida.'
        });
      }
      return jsonResponse(eliminaAccountUtente(utenteValido));
    }

    if (body.action === 'login') {
      return jsonResponse({
        ok: true,
        utente: utenteValido,
        raccolte: getRaccolteList(),
        segnalazioni: getSegnalazioniList(),
        profiloImpatto: getProfiloImpattoForUser(utenteValido)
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

    if (body.action === 'estimate_bag') {
      const rawBags = Array.isArray(body.bags) && body.bags.length > 0
        ? body.bags.slice(0, AI_CONFIG.validationLimits.maxBags)
        : [body.bag || body.data || body];
      const topImage = body.imageBase64
        ? { imageBase64: String(body.imageBase64), mimeType: String(body.mimeType || 'image/jpeg') }
        : null;
      const result = stimaSacchiConGemini(rawBags, topImage);
      return jsonResponse({
        ok: true,
        analisi: result.analisi,
        bagCount: rawBags.length,
        photoCount: result.photoCount
      });
    }

    if (body.action === 'analyze_report') {
      const images = normalizeIncomingImages(body);
      const userDesc = String(body.descrizione || '').trim();
      if (images.length === 0 && userDesc.length < 3) {
        return jsonResponse({
          ok: false,
          error: 'Aggiungi almeno una foto oppure scrivi una breve descrizione per avviare l’analisi IA.'
        });
      }
      const analisi = analizzaSegnalazioneConGemini(images, userDesc);
      return jsonResponse({ ok: true, analisi: analisi, photoCount: images.length });
    }

    if (body.action === 'save_cleanup') {
      const ss = SpreadsheetApp.getActiveSpreadsheet();
      const sheet = ss.getSheetByName(SHEET_RACCOLTE);
      const id = appendRaccoltaRow(sheet, utenteValido, body.data || {});
      return jsonResponse({ ok: true, id: id });
    }

    if (body.action === 'update_cleanup') {
      const ss = SpreadsheetApp.getActiveSpreadsheet();
      const sheet = ss.getSheetByName(SHEET_RACCOLTE);
      const targetId = body.id || (body.data && body.data.id) || '';
      return jsonResponse(updateRaccoltaRow(sheet, utenteValido, targetId, body.data || {}));
    }

    if (body.action === 'delete_cleanup') {
      const ss = SpreadsheetApp.getActiveSpreadsheet();
      const sheet = ss.getSheetByName(SHEET_RACCOLTE);
      const targetId = body.id || '';
      return jsonResponse(deleteRaccoltaRow(sheet, utenteValido, targetId));
    }

    if (body.action === 'save_report') {
      const ss = SpreadsheetApp.getActiveSpreadsheet();
      const sheet = ss.getSheetByName(SHEET_SEGNALAZIONI);
      const id = appendSegnalazioneRow(sheet, utenteValido, body.data || {});
      return jsonResponse({ ok: true, id: id });
    }

    if (body.action === 'resolve_report') {
      const ss = SpreadsheetApp.getActiveSpreadsheet();
      const sheet = ss.getSheetByName(SHEET_SEGNALAZIONI);
      const targetId = body.id || '';
      return jsonResponse(resolveSegnalazioneRow(sheet, utenteValido, targetId));
    }

    if (body.action === 'deleteReport' || body.action === 'delete_report') {
      const ss = SpreadsheetApp.getActiveSpreadsheet();
      const sheet = ss.getSheetByName(SHEET_SEGNALAZIONI);
      const targetId = body.id || '';
      return jsonResponse(deleteSegnalazioneRow(sheet, utenteValido, targetId));
    }

    if (body.action === 'get_footprint_profile') {
      return jsonResponse({
        ok: true,
        profilo: getProfiloImpattoForUser(utenteValido)
      });
    }

    if (body.action === 'estimate_footprint' || body.action === 'save_footprint_profile') {
      const ss = SpreadsheetApp.getActiveSpreadsheet();
      const sheet = ss.getSheetByName(SHEET_PROFILO_IMPATTO);
      const d = body.data || body;
      const fondamentali = d.fondamentali || null;
      const vociBase = sanitizeFootprintItems(d.vociBase);
      const testoLibero = String(d.testoLibero || '').trim();
      const forceEstimate = Boolean(d.forceEstimate || body.forceEstimate);
      const pendingAiCalls = Math.max(0, Math.round(Number(d.pendingAiCalls || body.pendingAiCalls) || 0));

      if (vociBase.length === 0) {
        return jsonResponse({ ok: false, error: 'Compila prima le risposte fondamentali dell’impronta.' });
      }

      if (testoLibero.length < 3) {
        const riepilogo = 'Stima salvata dai fondamentali annuali (nessuna voce extra).';
        const saved = upsertProfiloImpattoRow(sheet, utenteValido, {
          profiloObj: {
            fondamentali: fondamentali,
            testoLibero: '',
            vociBase: vociBase,
            vociGeneraliExtra: [],
            vociCompensabili: []
          },
          riepilogoModifiche: riepilogo,
          ultimeNote: riepilogo,
          aiCallsDelta: 0,
          pendingAiCalls: pendingAiCalls
        });
        return jsonResponse({
          ok: true,
          datiSufficienti: true,
          saved: true,
          aiCallsDelta: 0,
          domandeChiarimento: [],
          riepilogoModifiche: riepilogo,
          profilo: saved
        });
      }

      const aiRes = stimaImprontaConGemini(vociBase, testoLibero, forceEstimate);
      if (!forceEstimate && aiRes.datiSufficienti === false && aiRes.domandeChiarimento.length > 0) {
        return jsonResponse({
          ok: true,
          datiSufficienti: false,
          saved: false,
          aiCallsDelta: 1,
          domandeChiarimento: aiRes.domandeChiarimento
        });
      }

      const riepilogo = aiRes.riepilogoModifiche || 'Impronta annuale stimata con fondamentali e note personalizzate.';
      const saved = upsertProfiloImpattoRow(sheet, utenteValido, {
        profiloObj: {
          fondamentali: fondamentali,
          testoLibero: testoLibero,
          vociBase: vociBase,
          vociGeneraliExtra: aiRes.vociGeneraliExtra,
          vociCompensabili: aiRes.vociCompensabili
        },
        riepilogoModifiche: riepilogo,
        ultimeNote: riepilogo,
        aiCallsDelta: 1,
        pendingAiCalls: pendingAiCalls
      });

      return jsonResponse({
        ok: true,
        datiSufficienti: true,
        saved: true,
        aiCallsDelta: 1,
        domandeChiarimento: [],
        riepilogoModifiche: riepilogo,
        profilo: saved
      });
    }

    if (body.action === 'update_footprint_with_note') {
      const ss = SpreadsheetApp.getActiveSpreadsheet();
      const sheet = ss.getSheetByName(SHEET_PROFILO_IMPATTO);
      const existing = getProfiloImpattoForUser(utenteValido);
      if (!existing || !existing.profilo) {
        return jsonResponse({
          ok: false,
          errorCode: 'NO_PROFILE',
          error: 'Compila prima la tua impronta iniziale prima di registrare una novità.'
        });
      }

      const nota = String(body.nota || (body.data && body.data.nota) || '').trim();
      if (nota.length < 3) {
        return jsonResponse({
          ok: false,
          error: 'Scrivi una breve nota su cosa è cambiato (almeno 3 caratteri).'
        });
      }

      const forceEstimate = Boolean(body.forceEstimate || (body.data && body.data.forceEstimate));
      const pendingAiCalls = Math.max(0, Math.round(Number(body.pendingAiCalls || (body.data && body.data.pendingAiCalls)) || 0));

      const aiRes = aggiornaImprontaConNotaGemini(existing.profilo, nota, forceEstimate);
      if (!forceEstimate && aiRes.datiSufficienti === false && aiRes.domandeChiarimento.length > 0) {
        return jsonResponse({
          ok: true,
          datiSufficienti: false,
          saved: false,
          aiCallsDelta: 1,
          domandeChiarimento: aiRes.domandeChiarimento
        });
      }

      const nextVociBase = aiRes.vociBase.length > 0 ? aiRes.vociBase : existing.profilo.vociBase;
      const nextTotal = sumFootprintItems(nextVociBase) +
        sumFootprintItems(aiRes.vociGeneraliExtra) +
        sumFootprintItems(aiRes.vociCompensabili);
      const deltaKgAnno = nextTotal - existing.totaleCO2eKgAnno;
      const deltaSign = deltaKgAnno > 0 ? '+' : '';
      const fallbackSummary = 'Impronta aggiornata dalla tua nota (' + deltaSign + deltaKgAnno + ' kg CO₂e/anno).';
      const riepilogo = aiRes.riepilogoModifiche || fallbackSummary;

      const saved = upsertProfiloImpattoRow(sheet, utenteValido, {
        profiloObj: {
          fondamentali: existing.profilo.fondamentali,
          testoLibero: existing.profilo.testoLibero,
          vociBase: nextVociBase,
          vociGeneraliExtra: aiRes.vociGeneraliExtra,
          vociCompensabili: aiRes.vociCompensabili
        },
        riepilogoModifiche: riepilogo,
        ultimeNote: nota + ' → ' + riepilogo,
        aiCallsDelta: 1,
        pendingAiCalls: pendingAiCalls
      });

      return jsonResponse({
        ok: true,
        datiSufficienti: true,
        saved: true,
        aiCallsDelta: 1,
        deltaKgAnno: deltaKgAnno,
        domandeChiarimento: [],
        riepilogoModifiche: riepilogo,
        profilo: saved
      });
    }

    return jsonResponse({ ok: false, error: 'Azione non riconosciuta' });
  } catch (err) {
    if (err && err.errorCode === 'AI_RATE_LIMIT') {
      return jsonResponse({
        ok: false,
        errorCode: 'AI_RATE_LIMIT',
        error: err.message || AI_CONFIG.rateLimitMessageIt
      });
    }
    return jsonResponse({ ok: false, error: err && err.message ? err.message : String(err) });
  } finally {
    lock.releaseLock();
  }
}

/* ============================================================================
 * ANALISI IA GEMINI + GESTIONE RATE LIMIT + VALIDAZIONE DETERMINISTICA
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

function sanitizeStringArray(raw, maxItems) {
  if (!Array.isArray(raw)) return [];
  const seen = {};
  const out = [];
  for (let i = 0; i < raw.length && out.length < maxItems; i++) {
    const txt = String(raw[i] || '').trim();
    if (!txt) continue;
    const key = txt.toLowerCase();
    if (seen[key]) continue;
    seen[key] = true;
    out.push(txt);
  }
  return out;
}

function isGeminiRateLimitError(statusCode, rawMessage) {
  if (statusCode === 429 || statusCode === 503) return true;
  const msg = String(rawMessage || '');
  return AI_CONFIG.rateLimitPatterns.some(function (rx) {
    return rx.test(msg);
  });
}

function callGeminiApi(parts) {
  const apiKey = PropertiesService.getScriptProperties().getProperty('GEMINI_API_KEY');
  if (!apiKey) throw new Error('GEMINI_API_KEY mancante nelle Proprietà Script');

  const url = AI_CONFIG.endpointBase + AI_CONFIG.model + ':generateContent?key=' + apiKey;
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
  const statusCode = typeof res.getResponseCode === 'function' ? res.getResponseCode() : 200;
  const rawText = res.getContentText();

  let json = null;
  try {
    json = JSON.parse(rawText);
  } catch (parseErr) {
    if (isGeminiRateLimitError(statusCode, rawText)) {
      const rateErr = new Error(AI_CONFIG.rateLimitMessageIt);
      rateErr.errorCode = 'AI_RATE_LIMIT';
      throw rateErr;
    }
    throw new Error('Risposta non valida dal servizio IA. Riprova tra qualche istante.');
  }

  if (json && json.error) {
    const errText = (json.error.status || '') + ' ' + (json.error.message || '');
    if (isGeminiRateLimitError(statusCode, errText)) {
      const rateErr = new Error(AI_CONFIG.rateLimitMessageIt);
      rateErr.errorCode = 'AI_RATE_LIMIT';
      throw rateErr;
    }
    throw new Error('Servizio IA temporaneamente non disponibile. Riprova o inserisci i dati manualmente.');
  }

  if (isGeminiRateLimitError(statusCode, '')) {
    const rateErr = new Error(AI_CONFIG.rateLimitMessageIt);
    rateErr.errorCode = 'AI_RATE_LIMIT';
    throw rateErr;
  }

  const textResponse =
    json &&
    json.candidates &&
    json.candidates[0] &&
    json.candidates[0].content &&
    json.candidates[0].content.parts &&
    json.candidates[0].content.parts[0] &&
    json.candidates[0].content.parts[0].text;

  if (!textResponse) {
    throw new Error('Risposta vuota dal modello IA. Riprova con foto o dettagli più chiari.');
  }

  const cleaned = String(textResponse)
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();

  return JSON.parse(cleaned);
}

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
      materialiPericolosi: [],
      descrizione: descrizione || 'Nessun rifiuto rilevato.'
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
  const materialiPericolosi = hasAnyWaste
    ? sanitizeStringArray(src.materialiPericolosi, AI_CONFIG.validationLimits.maxHazards)
    : [];

  return {
    contieneRifiuti: hasAnyWaste,
    ambiente: ambiente,
    pesoKg: hasAnyWaste ? pesoKg : 0,
    plasticaPz: hasAnyWaste ? plasticaPz : 0,
    metalloPz: hasAnyWaste ? metalloPz : 0,
    vetroPz: hasAnyWaste ? vetroPz : 0,
    mozziconiPz: hasAnyWaste ? mozziconiPz : 0,
    indifferenziatoPz: hasAnyWaste ? indifferenziatoPz : 0,
    materialiPericolosi: materialiPericolosi,
    descrizione: descrizione || (hasAnyWaste ? '' : 'Nessun rifiuto rilevato.')
  };
}

function validateAndNormalizeReportAiResult(raw) {
  const src = raw && typeof raw === 'object' ? raw : {};
  const descrizione = String(src.descrizione || '').trim();

  const explicitNoWaste =
    src.contieneRifiuti === false ||
    String(src.contieneRifiuti).trim().toLowerCase() === 'false';

  const descriptionSaysNoWaste = AI_CONFIG.noWastePatterns.some(function (rx) {
    return rx.test(descrizione);
  });

  if (explicitNoWaste || descriptionSaysNoWaste) {
    return {
      contieneRifiuti: false,
      descrizione: descrizione || 'Nessun rifiuto da recuperare rilevato.',
      materialiPericolosi: [],
      attrezzaturaConsigliata: []
    };
  }

  return {
    contieneRifiuti: true,
    descrizione: descrizione || 'Rifiuti rilevati nella zona segnalata.',
    materialiPericolosi: sanitizeStringArray(splitListField(src.materialiPericolosi), AI_CONFIG.validationLimits.maxHazards),
    attrezzaturaConsigliata: sanitizeStringArray(splitListField(src.attrezzaturaConsigliata), AI_CONFIG.validationLimits.maxEquipment)
  };
}

function analizzaConGemini(images) {
  const parts = [{ text: AI_CONFIG.buildSystemPrompt(images.length) }];
  for (let i = 0; i < images.length; i++) {
    parts.push({
      inline_data: {
        mime_type: images[i].mimeType || 'image/jpeg',
        data: images[i].imageBase64
      }
    });
  }
  return validateAndNormalizeAiResult(callGeminiApi(parts));
}

function stimaSacchiConGemini(bags, topLevelImage) {
  const rawList = Array.isArray(bags) && bags.length > 0 ? bags : [{}];
  const normalized = rawList.slice(0, AI_CONFIG.validationLimits.maxBags).map(function (b, idx) {
    const src = b && typeof b === 'object' ? b : {};
    let imgBase64 = src.imageBase64 ? String(src.imageBase64) : '';
    let imgMime = src.mimeType ? String(src.mimeType) : 'image/jpeg';
    if (!imgBase64 && idx === 0 && topLevelImage && topLevelImage.imageBase64) {
      imgBase64 = String(topLevelImage.imageBase64);
      imgMime = String(topLevelImage.mimeType || 'image/jpeg');
    }
    return {
      pesoKg: src.pesoKg,
      pesoNonSo: src.pesoNonSo,
      volumeLitri: src.volumeLitri,
      volumeNonSo: src.volumeNonSo,
      contenutoTipo: src.contenutoTipo,
      descrizione: src.descrizione,
      imageBase64: imgBase64,
      mimeType: imgMime
    };
  });

  const parts = [{ text: AI_CONFIG.buildBagPrompt(normalized) }];
  let photoCount = 0;

  for (let i = 0; i < normalized.length; i++) {
    if (normalized[i].imageBase64) {
      photoCount += 1;
      parts.push({ text: 'Foto Sacco #' + (i + 1) + ':' });
      parts.push({
        inline_data: {
          mime_type: normalized[i].mimeType || 'image/jpeg',
          data: normalized[i].imageBase64
        }
      });
    }
  }

  return {
    analisi: validateAndNormalizeAiResult(callGeminiApi(parts)),
    photoCount: photoCount
  };
}

function analizzaSegnalazioneConGemini(images, userDescription) {
  const parts = [{ text: AI_CONFIG.buildReportPrompt(images.length, userDescription) }];
  for (let i = 0; i < images.length; i++) {
    parts.push({
      inline_data: {
        mime_type: images[i].mimeType || 'image/jpeg',
        data: images[i].imageBase64
      }
    });
  }
  return validateAndNormalizeReportAiResult(callGeminiApi(parts));
}

function validateFootprintEstimateAiResult(raw, forceEstimate) {
  const src = raw && typeof raw === 'object' ? raw : {};
  const explicitInsufficient =
    !forceEstimate &&
    (src.datiSufficienti === false || String(src.datiSufficienti).trim().toLowerCase() === 'false');
  const domande = sanitizeStringArray(
    splitListField(src.domandeChiarimento),
    AI_CONFIG.validationLimits.maxClarificationQuestions
  );

  if (explicitInsufficient && domande.length > 0) {
    return {
      datiSufficienti: false,
      domandeChiarimento: domande,
      vociGeneraliExtra: [],
      vociCompensabili: [],
      riepilogoModifiche: ''
    };
  }

  return {
    datiSufficienti: true,
    domandeChiarimento: [],
    vociGeneraliExtra: sanitizeFootprintItems(src.vociGeneraliExtra),
    vociCompensabili: sanitizeFootprintItems(src.vociCompensabili),
    riepilogoModifiche: String(src.riepilogoModifiche || '').trim().slice(0, 400)
  };
}

function validateFootprintUpdateAiResult(raw, prevProfile, forceEstimate) {
  const src = raw && typeof raw === 'object' ? raw : {};
  const explicitInsufficient =
    !forceEstimate &&
    (src.datiSufficienti === false || String(src.datiSufficienti).trim().toLowerCase() === 'false');
  const domande = sanitizeStringArray(
    splitListField(src.domandeChiarimento),
    AI_CONFIG.validationLimits.maxClarificationQuestions
  );

  if (explicitInsufficient && domande.length > 0) {
    return {
      datiSufficienti: false,
      domandeChiarimento: domande,
      vociBase: prevProfile && Array.isArray(prevProfile.vociBase) ? prevProfile.vociBase : [],
      vociGeneraliExtra: prevProfile && Array.isArray(prevProfile.vociGeneraliExtra) ? prevProfile.vociGeneraliExtra : [],
      vociCompensabili: prevProfile && Array.isArray(prevProfile.vociCompensabili) ? prevProfile.vociCompensabili : [],
      riepilogoModifiche: ''
    };
  }

  return {
    datiSufficienti: true,
    domandeChiarimento: [],
    vociBase: sanitizeFootprintItems(src.vociBase),
    vociGeneraliExtra: sanitizeFootprintItems(src.vociGeneraliExtra),
    vociCompensabili: sanitizeFootprintItems(src.vociCompensabili),
    riepilogoModifiche: String(src.riepilogoModifiche || '').trim().slice(0, 400)
  };
}

function stimaImprontaConGemini(vociBase, testoLibero, forceEstimate) {
  const parts = [{ text: AI_CONFIG.buildFootprintEstimatePrompt(vociBase, testoLibero, Boolean(forceEstimate)) }];
  return validateFootprintEstimateAiResult(callGeminiApi(parts), Boolean(forceEstimate));
}

function aggiornaImprontaConNotaGemini(prevProfile, nota, forceEstimate) {
  const parts = [{ text: AI_CONFIG.buildFootprintUpdatePrompt(prevProfile, nota, Boolean(forceEstimate)) }];
  return validateFootprintUpdateAiResult(callGeminiApi(parts), prevProfile, Boolean(forceEstimate));
}

function jsonResponse(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}
