/**
 * Calcolo deterministico dell'impatto ambientale ("Bene Fatto")
 * ed equivalenze concrete per la raccolta rifiuti nella natura.
 */

export const IMPACT_FACTORS = Object.freeze({
  waterLitersPerPiece: {
    mozziconi: 500,      // 1 mozzicone contamina fino a ~500 L d'acqua
    plastica: 25,        // rilascio microplastiche e additivi
    metallo: 15,         // ossidazione e metalli pesanti
    vetro: 5,            // frammentazione e residui
    indifferenziato: 20  // rifiuti misti / imballaggi composti
  },
  waterLitersPerKgFloor: 120, // stima conservativa se si pesa il sacco senza contare i singoli pezzi
  co2KgPerPiece: {
    plastica: 0.085,     // ~30g plastica * ~2.8 kg CO2/kg
    metallo: 0.16,       // ~15g alluminio * ~10.5 kg CO2/kg
    vetro: 0.07,         // ~200g vetro * ~0.35 kg CO2/kg
    mozziconi: 0.005,    // filtri in acetato di cellulosa
    indifferenziato: 0.04
  },
  co2KgPerKgFloor: 1.8   // kg CO2e evitati per kg di rifiuti recuperati/avviati a corretto smaltimento
});

function toNonNegativeNumber(val) {
  const n = Number(val);
  return Number.isFinite(n) && n > 0 ? n : 0;
}

function toNonNegativeInt(val) {
  return Math.round(toNonNegativeNumber(val));
}

/**
 * Calcola CO2 risparmiata (kg) e acqua protetta (litri) in modo deterministico.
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

  const w = IMPACT_FACTORS.waterLitersPerPiece;
  const pieceWater =
    moz * w.mozziconi +
    p * w.plastica +
    m * w.metallo +
    v * w.vetro +
    ind * w.indifferenziato;

  const weightWater = Math.round(kg * IMPACT_FACTORS.waterLitersPerKgFloor);
  const acqua_litri = Math.max(pieceWater, weightWater);

  const c = IMPACT_FACTORS.co2KgPerPiece;
  const pieceCo2 =
    p * c.plastica +
    m * c.metallo +
    v * c.vetro +
    moz * c.mozziconi +
    ind * c.indifferenziato;

  const weightCo2 = kg * IMPACT_FACTORS.co2KgPerKgFloor;
  const co2_kg = Math.round(Math.max(pieceCo2, weightCo2) * 100) / 100;

  const totalPieces = p + m + v + moz + ind;

  return {
    co2_kg,
    acqua_litri,
    totalPieces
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

  // Bottiglia PET da 0,5L ≈ 30g
  const bottlesEquivalent = Math.max(toNonNegativeInt(totalPlastica), Math.round(kg / 0.03));
  // 1 doccia media ≈ 50 L, 1 vasca da bagno ≈ 150 L
  const showersEquivalent = Math.round(water / 50);
  const bathtubsEquivalent = Math.round(water / 150);
  // 1 km auto media ≈ 0.12 kg CO2
  const carKmAvoided = Math.round(co2 / 0.12);
  // 1 albero adulto assorbe ~22 kg CO2/anno
  const treesYear = Math.round((co2 / 22) * 10) / 10;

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

export function formatInt(n) {
  return fmtInt.format(Math.round(toNonNegativeNumber(n)));
}

export function formatKg(n) {
  return `${fmtDec2.format(toNonNegativeNumber(n))} kg`;
}

export function formatCo2(n) {
  return `${fmtDec2.format(toNonNegativeNumber(n))} kg CO₂`;
}

export function formatLiters(n) {
  const val = Math.round(toNonNegativeNumber(n));
  if (val >= 10000) {
    return `${fmtDec1.format(val / 1000)}k L`;
  }
  return `${fmtInt.format(val)} L`;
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
