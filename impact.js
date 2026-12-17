/**
 * ============================================================================
 * NATURA PULITA — COEFFICIENTI AMBIENTALI, IMPRONTA IA E FORMULE DI IMPATTO
 * ============================================================================
 * Tutti i parametri numerici sono raccolti nell'oggetto IMPACT_CONFIG qui sotto
 * così da poter essere studiati, verificati e modificati da un unico punto.
 *
 * FORMULE PRINCIPALI:
 *  1. Acqua protetta (L):
 *       acqua_pezzi = Σ (pezzi_materiale × waterLitersPerPiece[materiale])
 *       acqua_peso  = round(peso_kg × waterLitersPerKgFloor)
 *       acqua_evitata_L = max(acqua_pezzi, acqua_peso)
 *
 *  2. Bilancio CO₂e (kg CO₂e — può essere positivo o negativo):
 *       - Frazioni riciclabili (plastica, metallo, vetro, mozziconi):
 *           co2_riciclabili = max(Σ pezzi_ric × co2KgPerPiece, peso_ric × co2KgPerKgFloor)
 *       - Indifferenziata / non riciclabile (MALUS realistico: -0,4 kg CO₂e/kg):
 *           co2_indiff = min(pezzi_indiff × co2KgPerPiece.indifferenziato,
 *                            peso_indiff × co2KgPerKgIndifferenziato)
 *       - Bilancio CO₂e = round2(co2_riciclabili + co2_indiff)
 *         (sempre mostrato con segno esplicito + / −)
 *
 *  3. Impronta stimata chiamate IA (Gemini Flash Lite, stima prudenziale):
 *       energia_IA_Wh  = chiamateIA × aiCallFootprint.energyWhPerCall
 *       co2_IA_g       = chiamateIA × aiCallFootprint.co2GramsPerCall
 *       co2_IA_kg      = co2_IA_g / 1000
 *       acqua_IA_mL    = chiamateIA × aiCallFootprint.waterMlPerCall
 *       acqua_IA_L     = acqua_IA_mL / 1000
 *
 *  4. Bilancio netto trasparente:
 *       bilancio_netto_co2_kg = co2_evitata_kg − co2_IA_kg
 *       bilancio_netto_acqua_L = acqua_evitata_L − acqua_IA_L
 */

export const IMPACT_CONFIG = Object.freeze({
  /** Litri d'acqua protetti dalla contaminazione per singolo pezzo rimosso [L/pezzo] */
  waterLitersPerPiece: Object.freeze({
    mozziconi: 500,      // 1 mozzicone può contaminare fino a ~500 L d'acqua
    plastica: 25,        // rilascio microplastiche e additivi plastificanti
    metallo: 15,         // ossidazione e rilascio metalli pesanti
    vetro: 5,            // frammentazione e residui
    indifferenziato: 20  // rifiuti misti / imballaggi compositi
  }),

  /** Soglia minima conservativa di acqua protetta per kg raccolto [L/kg] (usata se non si contano i pezzi) */
  waterLitersPerKgFloor: 120,

  /**
   * Chilogrammi di CO₂e per singolo pezzo [kg CO₂e/pezzo]:
   *  - positivo = emissioni evitate grazie al recupero/riciclo
   *  - negativo (indifferenziato) = malus netto da smaltimento/combustione con parziale recupero energetico
   */
  co2KgPerPiece: Object.freeze({
    plastica: 0.085,        // ~30 g PET × ~2,8 kg CO₂e/kg
    metallo: 0.16,          // ~15 g alluminio × ~10,5 kg CO₂e/kg
    vetro: 0.07,            // ~200 g vetro × ~0,35 kg CO₂e/kg
    mozziconi: 0.005,       // filtri in acetato di cellulosa
    indifferenziato: -0.02  // malus prudenziale (~50 g/pz × -0,4 kg CO₂e/kg)
  }),

  /** Soglia minima conservativa di CO₂e evitata per kg di rifiuti riciclabili [kg CO₂e/kg] */
  co2KgPerKgFloor: 1.8,

  /**
   * Malus CO₂e per kg di indifferenziata / non riciclabile [kg CO₂e/kg]:
   * saldo netto prudenziale tra emissioni da combustione/smaltimento e parziale recupero energetico.
   */
  co2KgPerKgIndifferenziato: -0.4,

  /** Obiettivo annuale predefinito di acqua protetta per la Hero Card [L/anno] */
  defaultWaterGoalLiters: 10000,

  /** Fattori di conversione per le equivalenze concrete leggibili dall'utente */
  equivalences: Object.freeze({
    petBottleKg: 0.03,      // 1 bottiglia PET da 0,5 L ≈ 0,03 kg (30 g)
    showerLiters: 50,       // 1 doccia media ≈ 50 L
    bathtubLiters: 150,     // 1 vasca da bagno ≈ 150 L
    carKgCo2PerKm: 0.12,    // 1 km auto media europea ≈ 0,12 kg CO₂e
    treeKgCo2PerYear: 22    // 1 albero adulto assorbe ~22 kg CO₂/anno
  }),

  /**
   * Stima prudenziale indicativa dell'impronta ambientale di UNA singola foto/analisi
   * con modello multimodale leggero (Gemini Flash Lite), basata su letteratura e benchmark
   * pubblici su inferenza LLM/vision leggera + overhead data center (PUE/WUE).
   * Valori intenzionalmente prudenziali e facilmente modificabili qui.
   */
  aiCallFootprint: Object.freeze({
    energyWhPerCall: 0.5,   // Wh per singola foto/chiamata vision leggera [Wh]
    co2GramsPerCall: 0.25,  // grammi di CO₂e per singola foto/chiamata [g CO₂e]
    waterMlPerCall: 1.5     // millilitri d'acqua (raffreddamento + generazione) [mL]
  }),

  /**
   * Coefficienti deterministici per la stima dell'impronta annuale personale ("La mia impronta").
   * Valori medi indicativi europei/italiani in [kg CO₂e / anno] o [kg CO₂e / km],
   * isolati qui per essere facilmente studiati e calibrati.
   */
  annualFootprint: Object.freeze({
    /** Impronta annua alimentazione [kg CO₂e / anno] */
    dietKgCo2Year: Object.freeze({
      onnivora_media: 2100, // dieta onnivora media europea/italiana
      poca_carne: 1550,     // carne saltuaria / flexitariana
      vegetariana: 1250,    // latto-ovo vegetariana
      vegana: 950           // 100% vegetale
    }),

    /** Emissioni per chilometro percorso negli spostamenti quotidiani [kg CO₂e / km] */
    commuteKgCo2PerKm: Object.freeze({
      auto: 0.17,                   // auto media termica (ciclo reale)
      moto: 0.11,                   // moto/scooter termico
      auto_elettrica_ibrida: 0.08,  // auto elettrica/ibrida plug-in (mix elettrico IT)
      mezzi: 0.045,                 // treno/bus/metro media
      bici_piedi: 0                 // bicicletta o a piedi
    }),

    /** Impronta annua voli aerei [kg CO₂e / anno] (include effetto non-CO₂ in quota) */
    flightsKgCo2Year: Object.freeze({
      '0': 0,                 // nessun volo
      '1_2_corto': 550,       // 1–2 A/R corto/medio raggio Europa
      '3_piu_o_lungo': 1800   // 3+ voli oppure almeno 1 lungo raggio
    }),

    /** Impronta annua riscaldamento ed energia elettrica domestica (pro capite) [kg CO₂e / anno] */
    homeEnergyKgCo2Year: Object.freeze({
      basso: 750,   // casa efficiente / consumi ridotti / rinnovabili
      medio: 1350,  // consumi domestici medi italiani
      alto: 2200    // casa grande o poco isolata / consumi elevati
    }),

    /** Settimane in un anno per conversione km/settimana -> km/anno */
    weeksPerYear: 52
  })
});

// Alias retrocompatibile
export const IMPACT_FACTORS = IMPACT_CONFIG;

function toFiniteNumber(val) {
  const n = Number(val);
  return Number.isFinite(n) ? n : 0;
}

function toNonNegativeNumber(val) {
  const n = Number(val);
  return Number.isFinite(n) && n > 0 ? n : 0;
}

function toNonNegativeInt(val) {
  return Math.round(toNonNegativeNumber(val));
}

/**
 * Calcola bilancio CO₂e (kg, con possibile malus negativo per indifferenziata)
 * e acqua protetta (litri, sempre >= 0 perché rimuovere rifiuti evita contaminazione).
 */
export function calculateImpact({
  peso_kg = 0,
  plastica = 0,
  metallo = 0,
  vetro = 0,
  mozziconi = 0,
  indifferenziato = 0
} = {}) {
  const kg = toNonNegativeNumber(peso_kg);
  const p = toNonNegativeInt(plastica);
  const m = toNonNegativeInt(metallo);
  const v = toNonNegativeInt(vetro);
  const moz = toNonNegativeInt(mozziconi);
  const ind = toNonNegativeInt(indifferenziato);

  const w = IMPACT_CONFIG.waterLitersPerPiece;
  const pieceWater =
    moz * w.mozziconi +
    p * w.plastica +
    m * w.metallo +
    v * w.vetro +
    ind * w.indifferenziato;

  const weightWater = Math.round(kg * IMPACT_CONFIG.waterLitersPerKgFloor);
  const acqua_litri = Math.max(pieceWater, weightWater);

  const c = IMPACT_CONFIG.co2KgPerPiece;
  const recyclablePieces = p + m + v + moz;
  const totalPieces = recyclablePieces + ind;
  const recyclablePieceCo2 =
    p * c.plastica +
    m * c.metallo +
    v * c.vetro +
    moz * c.mozziconi;

  let co2Raw = 0;
  if (ind === 0) {
    // Solo frazioni riciclabili (o peso generico senza dettaglio pezzi)
    co2Raw = Math.max(recyclablePieceCo2, kg * IMPACT_CONFIG.co2KgPerKgFloor);
  } else if (recyclablePieces === 0) {
    // Solo indifferenziata: malus negativo coerente con pezzi e peso
    const pieceMalus = ind * c.indifferenziato;
    const weightMalus = kg * IMPACT_CONFIG.co2KgPerKgIndifferenziato;
    co2Raw = kg > 0 ? Math.min(pieceMalus, weightMalus) : pieceMalus;
  } else {
    // Raccolta mista: ripartizione proporzionale del peso tra riciclabili e indifferenziata
    const recyclableShare = recyclablePieces / totalPieces;
    const indShare = ind / totalPieces;
    const recyclableCo2 = Math.max(
      recyclablePieceCo2,
      kg * recyclableShare * IMPACT_CONFIG.co2KgPerKgFloor
    );
    const pieceMalus = ind * c.indifferenziato;
    const weightMalus = kg * indShare * IMPACT_CONFIG.co2KgPerKgIndifferenziato;
    const indMalus = kg > 0 ? Math.min(pieceMalus, weightMalus) : pieceMalus;
    co2Raw = recyclableCo2 + indMalus;
  }

  const co2_kg = Math.round(co2Raw * 100) / 100;

  return {
    co2_kg,
    acqua_litri,
    totalPieces
  };
}

/**
 * Calcola l'impronta stimata delle chiamate/foto analizzate tramite IA.
 */
export function calculateAiFootprint(aiCalls = 0) {
  const calls = toNonNegativeInt(aiCalls);
  const cfg = IMPACT_CONFIG.aiCallFootprint;

  const energyWh = Math.round(calls * cfg.energyWhPerCall * 100) / 100;
  const co2Grams = Math.round(calls * cfg.co2GramsPerCall * 100) / 100;
  const co2Kg = co2Grams / 1000;
  const waterMl = Math.round(calls * cfg.waterMlPerCall * 100) / 100;
  const waterLiters = waterMl / 1000;

  return {
    aiCalls: calls,
    energyWh,
    co2Grams,
    co2Kg,
    waterMl,
    waterLiters
  };
}

/**
 * Calcola il bilancio netto in chiaro: Bilancio CO₂e rifiuti (anche negativo) − Costo stimato IA.
 */
export function calculateNetImpact({
  co2Kg = 0,
  waterLiters = 0,
  aiCalls = 0
} = {}) {
  const avoidedCo2Kg = toFiniteNumber(co2Kg);
  const avoidedWaterLiters = toNonNegativeNumber(waterLiters);
  const ai = calculateAiFootprint(aiCalls);

  return {
    avoidedCo2Kg,
    avoidedWaterLiters,
    ai,
    netCo2Kg: avoidedCo2Kg - ai.co2Kg,
    netWaterLiters: avoidedWaterLiters - ai.waterLiters
  };
}

/**
 * Calcola equivalenze concrete leggibili dall'utente.
 */
export function calculateEquivalences({
  totalKg = 0,
  totalPlastica = 0,
  co2Kg = 0,
  waterLiters = 0
} = {}) {
  const kg = toNonNegativeNumber(totalKg);
  const co2 = toNonNegativeNumber(co2Kg);
  const water = toNonNegativeNumber(waterLiters);
  const eq = IMPACT_CONFIG.equivalences;

  const bottlesEquivalent = Math.max(toNonNegativeInt(totalPlastica), Math.round(kg / eq.petBottleKg));
  const showersEquivalent = Math.round(water / eq.showerLiters);
  const bathtubsEquivalent = Math.round(water / eq.bathtubLiters);
  const carKmAvoided = Math.round(co2 / eq.carKgCo2PerKm);
  const treesYear = Math.round((co2 / eq.treeKgCo2PerYear) * 10) / 10;

  return {
    bottlesEquivalent,
    showersEquivalent,
    bathtubsEquivalent,
    carKmAvoided,
    treesYear
  };
}

const fmtInt = new Intl.NumberFormat('it-IT', { maximumFractionDigits: 0 });
const fmtDec1 = new Intl.NumberFormat('it-IT', { minimumFractionDigits: 0, maximumFractionDigits: 1 });
const fmtDec2 = new Intl.NumberFormat('it-IT', { minimumFractionDigits: 0, maximumFractionDigits: 2 });
const fmtDec3 = new Intl.NumberFormat('it-IT', { minimumFractionDigits: 0, maximumFractionDigits: 3 });

export function formatInt(n) {
  return fmtInt.format(Math.round(toNonNegativeNumber(n)));
}

export function formatKg(n) {
  return `${fmtDec2.format(toNonNegativeNumber(n))} kg`;
}

/**
 * Calcola la parte deterministica (fondamentali) dell'impronta annuale personale.
 */
export function calculateBaseFootprint({
  dieta = 'onnivora_media',
  commuteMode = 'auto',
  kmSettimana = 0,
  voli = '0',
  energiaCasa = 'medio'
} = {}) {
  const cfg = IMPACT_CONFIG.annualFootprint;

  const safeDiet = Object.prototype.hasOwnProperty.call(cfg.dietKgCo2Year, dieta) ? dieta : 'onnivora_media';
  const safeCommute = Object.prototype.hasOwnProperty.call(cfg.commuteKgCo2PerKm, commuteMode) ? commuteMode : 'auto';
  const safeFlights = Object.prototype.hasOwnProperty.call(cfg.flightsKgCo2Year, String(voli)) ? String(voli) : '0';
  const safeEnergy = Object.prototype.hasOwnProperty.call(cfg.homeEnergyKgCo2Year, energiaCasa) ? energiaCasa : 'medio';
  const safeKmWeek = safeCommute === 'bici_piedi'
    ? 0
    : Math.min(5000, Math.round(toNonNegativeNumber(kmSettimana)));

  const dietLabels = {
    onnivora_media: 'Dieta onnivora media',
    poca_carne: 'Dieta con poca carne',
    vegetariana: 'Dieta vegetariana',
    vegana: 'Dieta vegana'
  };
  const commuteLabels = {
    auto: 'Auto',
    moto: 'Moto/Scooter',
    auto_elettrica_ibrida: 'Auto elettrica/ibrida',
    mezzi: 'Mezzi pubblici',
    bici_piedi: 'Bici / a piedi'
  };
  const flightLabels = {
    '0': 'Nessun volo',
    '1_2_corto': '1–2 voli corto raggio',
    '3_piu_o_lungo': '3+ voli o lungo raggio'
  };
  const energyLabels = {
    basso: 'Consumi casa bassi',
    medio: 'Consumi casa medi',
    alto: 'Consumi casa alti'
  };

  const dietKg = cfg.dietKgCo2Year[safeDiet];
  const kmYear = safeKmWeek * cfg.weeksPerYear;
  const commuteKg = Math.round(kmYear * cfg.commuteKgCo2PerKm[safeCommute]);
  const flightsKg = cfg.flightsKgCo2Year[safeFlights];
  const energyKg = cfg.homeEnergyKgCo2Year[safeEnergy];

  const vociBase = [
    {
      nome: `Alimentazione (${dietLabels[safeDiet]})`,
      co2KgAnno: dietKg,
      notaBreve: `${dietLabels[safeDiet]} — stima media annua`
    },
    {
      nome: `Spostamenti (${commuteLabels[safeCommute]})`,
      co2KgAnno: commuteKg,
      notaBreve: safeCommute === 'bici_piedi'
        ? 'Spostamenti a zero emissioni dirette'
        : `${safeKmWeek} km/sett. (${fmtInt.format(kmYear)} km/anno)`
    },
    {
      nome: `Voli aerei (${flightLabels[safeFlights]})`,
      co2KgAnno: flightsKg,
      notaBreve: flightLabels[safeFlights]
    },
    {
      nome: `Riscaldamento ed energia (${energyLabels[safeEnergy]})`,
      co2KgAnno: energyKg,
      notaBreve: energyLabels[safeEnergy]
    }
  ];

  const totaleBaseKgAnno = dietKg + commuteKg + flightsKg + energyKg;

  return {
    risposte: {
      dieta: safeDiet,
      commuteMode: safeCommute,
      kmSettimana: safeKmWeek,
      voli: safeFlights,
      energiaCasa: safeEnergy
    },
    vociBase,
    totaleBaseKgAnno
  };
}

/**
 * Formatta un'impronta annuale in tonnellate (es. "4,2 t CO₂e") se >= 1000 kg,
 * oppure in chilogrammi (es. "340 kg CO₂e").
 */
export function formatTonnesOrKgCo2(kgValue) {
  const kg = toNonNegativeNumber(kgValue);
  if (kg >= 1000) {
    return `${fmtDec1.format(kg / 1000)} t CO₂e`;
  }
  return `${fmtInt.format(Math.round(kg))} kg CO₂e`;
}

export function formatCo2(n, { signed = true, unit = 'kg CO₂e' } = {}) {
  const val = toFiniteNumber(n);
  const abs = Math.abs(val);
  const sign = val < 0 ? '−' : (signed && val > 0 ? '+' : '');
  return `${sign}${fmtDec2.format(abs)} ${unit}`;
}

/**
 * Formatta un valore di CO₂e in grammi (se < 1000 g) oppure in kg (con segno esplicito opzionale).
 */
export function formatCo2Smart(kgValue, { signed = true } = {}) {
  const n = toFiniteNumber(kgValue);
  const sign = n < 0 ? '−' : (signed && n > 0 ? '+' : '');
  const absKg = Math.abs(n);
  if (absKg === 0) return '0 kg CO₂e';
  if (absKg < 0.01) {
    return `${sign}${fmtDec2.format(absKg * 1000)} g CO₂e`;
  }
  if (absKg < 1) {
    return `${sign}${fmtDec3.format(absKg)} kg CO₂e`;
  }
  return `${sign}${fmtDec2.format(absKg)} kg CO₂e`;
}

/**
 * Formatta un costo CO₂ in grammi (es. "0,25 g CO₂" o "1,2 kg CO₂").
 */
export function formatCo2Grams(grams) {
  const g = toNonNegativeNumber(grams);
  if (g >= 1000) {
    return `${fmtDec2.format(g / 1000)} kg CO₂`;
  }
  return `${fmtDec2.format(g)} g CO₂`;
}

export function formatLiters(n) {
  const val = Math.round(toNonNegativeNumber(n));
  if (val >= 10000) {
    return `${fmtDec1.format(val / 1000)}k L`;
  }
  return `${fmtInt.format(val)} L`;
}

/**
 * Formatta un volume d'acqua in mL (se < 1 L) oppure in litri (con segno opzionale).
 */
export function formatWaterSmart(litersValue, { signed = false } = {}) {
  const n = Number(litersValue) || 0;
  const sign = signed ? (n > 0 ? '+' : n < 0 ? '−' : '') : (n < 0 ? '−' : '');
  const absL = Math.abs(n);
  if (absL === 0) return '0 L';
  if (absL < 1) {
    return `${sign}${fmtDec1.format(absL * 1000)} mL`;
  }
  if (absL >= 10000) {
    return `${sign}${fmtDec1.format(absL / 1000)}k L`;
  }
  if (absL < 10) {
    return `${sign}${fmtDec2.format(absL)} L`;
  }
  return `${sign}${fmtDec1.format(absL)} L`;
}

/**
 * Formatta un costo idrico in mL o L (es. "1,5 mL" o "1,2 L").
 */
export function formatWaterMl(ml) {
  const val = toNonNegativeNumber(ml);
  if (val >= 1000) {
    return `${fmtDec2.format(val / 1000)} L`;
  }
  return `${fmtDec1.format(val)} mL`;
}

export function formatLitersFull(n) {
  return `${fmtInt.format(Math.round(toNonNegativeNumber(n)))} litri`;
}

export function formatDateTime(isoString) {
  if (!isoString) return 'Data non disponibile';
  const d = new Date(isoString);
  if (Number.isNaN(d.getTime())) return String(isoString);
  return new Intl.DateTimeFormat('it-IT', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  }).format(d);
}
