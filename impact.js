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
 *  2. CO₂ risparmiata (kg CO₂e):
 *       co2_pezzi = Σ (pezzi_materiale × co2KgPerPiece[materiale])
 *       co2_peso  = peso_kg × co2KgPerKgFloor
 *       co2_evitata_kg = round2(max(co2_pezzi, co2_peso))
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

  /** Chilogrammi di CO₂e evitati per singolo pezzo recuperato/smaltito correttamente [kg CO₂e/pezzo] */
  co2KgPerPiece: Object.freeze({
    plastica: 0.085,     // ~30 g PET × ~2,8 kg CO₂e/kg
    metallo: 0.16,       // ~15 g alluminio × ~10,5 kg CO₂e/kg
    vetro: 0.07,         // ~200 g vetro × ~0,35 kg CO₂e/kg
    mozziconi: 0.005,    // filtri in acetato di cellulosa
    indifferenziato: 0.04
  }),

  /** Soglia minima conservativa di CO₂e evitata per kg raccolto [kg CO₂e/kg] */
  co2KgPerKgFloor: 1.8,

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
  })
});

// Alias retrocompatibile
export const IMPACT_FACTORS = IMPACT_CONFIG;

function toNonNegativeNumber(val) {
  const n = Number(val);
  return Number.isFinite(n) && n > 0 ? n : 0;
}

function toNonNegativeInt(val) {
  return Math.round(toNonNegativeNumber(val));
}

/**
 * Calcola CO₂ risparmiata (kg) e acqua protetta (litri) dai rifiuti raccolti.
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
  const pieceCo2 =
    p * c.plastica +
    m * c.metallo +
    v * c.vetro +
    moz * c.mozziconi +
    ind * c.indifferenziato;

  const weightCo2 = kg * IMPACT_CONFIG.co2KgPerKgFloor;
  const co2_kg = Math.round(Math.max(pieceCo2, weightCo2) * 100) / 100;

  const totalPieces = p + m + v + moz + ind;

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
 * Calcola il bilancio netto in chiaro: Impatto evitato − Costo stimato IA.
 */
export function calculateNetImpact({
  co2Kg = 0,
  waterLiters = 0,
  aiCalls = 0
} = {}) {
  const avoidedCo2Kg = toNonNegativeNumber(co2Kg);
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

export function formatCo2(n) {
  return `${fmtDec2.format(toNonNegativeNumber(n))} kg CO₂`;
}

/**
 * Formatta un valore di CO₂ in grammi (se < 1000 g) oppure in kg (con segno opzionale).
 */
export function formatCo2Smart(kgValue, { signed = false } = {}) {
  const n = Number(kgValue) || 0;
  const sign = signed ? (n > 0 ? '+' : n < 0 ? '−' : '') : (n < 0 ? '−' : '');
  const absKg = Math.abs(n);
  if (absKg === 0) return '0 g CO₂';
  if (absKg < 0.01) {
    return `${sign}${fmtDec2.format(absKg * 1000)} g CO₂`;
  }
  if (absKg < 1) {
    return `${sign}${fmtDec3.format(absKg)} kg CO₂`;
  }
  return `${sign}${fmtDec2.format(absKg)} kg CO₂`;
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
