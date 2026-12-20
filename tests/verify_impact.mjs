import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

import {
  IMPACT_CONFIG,
  LEGACY_METALLO_CATEGORY,
  COMMUNITY_CO2_PER_MEMBER_KG,
  COMMUNITY_WATER_PER_MEMBER_L,
  calculateImpact,
  calculateQuickAdd,
  estimateBagOffline,
  calculateAiFootprint,
  calculateEquivalences,
  calculateBaseFootprint,
  resolveAnnualFootprints,
  computeAllDifficultyTargets,
  getCommunityRegisteredCount,
  computeCommunityGoals,
  round2,
  round4
} from '../impact.js';

import { normalizeCleanupRecord, normalizeAnalyzeResponse } from '../api.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

let passed = 0;
let failed = 0;

function test(name, fn) {
  try {
    fn();
    passed += 1;
    console.log(`PASS - ${name}`);
  } catch (err) {
    failed += 1;
    console.error(`FAIL - ${name}\n  ${err.stack || err.message}`);
  }
}

function approxEqual(actual, expected, eps = 1e-6, label = '') {
  assert.ok(
    Math.abs(actual - expected) <= eps,
    `${label ? label + ': ' : ''}expected ${expected} (±${eps}), got ${actual}`
  );
}

// Load backend/Codice.js inside an isolated VM sandbox to verify 1:1 parity and prompt injection
function loadGasSandbox() {
  const code = fs.readFileSync(path.join(ROOT, 'backend', 'Codice.js'), 'utf8');
  const sandbox = {
    console,
    Math,
    Number,
    String,
    Array,
    Object,
    JSON,
    Date,
    RegExp,
    Error,
    isFinite,
    parseInt,
    parseFloat
  };
  vm.createContext(sandbox);
  vm.runInContext(
    code + '\n;this.__EXPORTS = { IMPACT_CONFIG, AI_CONFIG, computeServerImpact, validateAndNormalizeAiResult, RACCOLTE_HEADERS };',
    sandbox
  );
  return sandbox.__EXPORTS;
}

const GAS = loadGasSandbox();

/* ============================================================================
 * 1. Quick Add singolo (Sezione 9.1)
 * ============================================================================ */

test('9.1a Quick Add — 1 mozzicone -> 0.0003 kg, 50 L, 0 kg CO2e', () => {
  const r = calculateQuickAdd({ mozzicone: 1 });
  approxEqual(r.peso_kg, 0.0003, 1e-6, 'peso_kg');
  approxEqual(r.impact.acqua_litri, 50, 1e-6, 'acqua_litri');
  approxEqual(r.impact.co2_kg, 0, 1e-6, 'co2_kg');
});

test('9.1b Quick Add — 100 mozziconi singoli sommati -> 0.030 kg (non 1 kg), 5000 L, 0 kg CO2e', () => {
  let sumKg = 0;
  let sumWater = 0;
  let sumCo2 = 0;
  for (let i = 0; i < 100; i++) {
    const r = calculateQuickAdd({ mozzicone: 1 });
    sumKg += r.peso_kg;
    sumWater += r.impact.acqua_litri;
    sumCo2 += r.impact.co2_kg;
  }
  approxEqual(round4(sumKg), 0.03, 1e-6, 'sumKg');
  approxEqual(round2(sumWater), 5000, 1e-6, 'sumWater');
  approxEqual(round4(sumCo2), 0, 1e-6, 'sumCo2');
});

test('9.1c Quick Add — 1 plastica piccola -> 0.004 kg, 3.4 L, 0.0052 kg CO2e', () => {
  const r = calculateQuickAdd({ plastica_piccola: 1 });
  approxEqual(r.peso_kg, 0.004, 1e-6, 'peso_kg');
  approxEqual(r.impact.acqua_litri, 3.4, 1e-6, 'acqua_litri');
  approxEqual(r.impact.co2_kg, 0.0052, 1e-6, 'co2_kg');
});

test('9.1d Quick Add — 1 bottiglia PET -> 0.020 kg, 17 L, 0.026 kg CO2e', () => {
  const r = calculateQuickAdd({ bottiglia_pet: 1 });
  approxEqual(r.peso_kg, 0.02, 1e-6, 'peso_kg');
  approxEqual(r.impact.acqua_litri, 17, 1e-6, 'acqua_litri');
  approxEqual(r.impact.co2_kg, 0.026, 1e-6, 'co2_kg');
});

test('9.1e Quick Add — 1 lattina alluminio -> 0.015 kg, 0 L, 0.135 kg CO2e', () => {
  const r = calculateQuickAdd({ lattina_alluminio: 1 });
  approxEqual(r.peso_kg, 0.015, 1e-6, 'peso_kg');
  approxEqual(r.impact.acqua_litri, 0, 1e-6, 'acqua_litri');
  approxEqual(r.impact.co2_kg, 0.135, 1e-6, 'co2_kg');
});

test('9.1f Quick Add — 1 bottiglia vetro -> 0.250 kg, 0 L, 0.075 kg CO2e', () => {
  const r = calculateQuickAdd({ bottiglia_vetro: 1 });
  approxEqual(r.peso_kg, 0.25, 1e-6, 'peso_kg');
  approxEqual(r.impact.acqua_litri, 0, 1e-6, 'acqua_litri');
  approxEqual(r.impact.co2_kg, 0.075, 1e-6, 'co2_kg');
});

test('9.1g Quick Add — 1 cartaccia -> 0.004 kg, 0 L, 0 kg CO2e (nessun malus)', () => {
  const r = calculateQuickAdd({ cartaccia: 1 });
  approxEqual(r.peso_kg, 0.004, 1e-6, 'peso_kg');
  approxEqual(r.impact.acqua_litri, 0, 1e-6, 'acqua_litri');
  approxEqual(r.impact.co2_kg, 0, 1e-6, 'co2_kg');
  assert.equal(r.pieces.indifferenziato, 1);
});

/* ============================================================================
 * 2. Caso misto mozziconi + indifferenziato (ex bug #1) (Sezione 9.2)
 * ============================================================================ */

test('9.2 Misto mozziconi + indifferenziato (peso 2.006 kg) -> 0 kg CO2e, 1000 L', () => {
  const imp = calculateImpact({
    mozziconi: 20,
    indifferenziato: 1,
    peso_kg: 2.006
  });
  approxEqual(imp.co2_kg, 0, 1e-6, 'co2_kg');
  approxEqual(imp.acqua_litri, 1000, 1e-6, 'acqua_litri');
});

/* ============================================================================
 * 3. Raccolta completa con pesi per categoria (Sezione 9.3)
 * ============================================================================ */

test('9.3 Raccolta completa con pesi per categoria -> CO2 1.085, Acqua 1670, PET 10, Km 6, Vasche 11', () => {
  const imp = calculateImpact({
    mozziconi: 30,
    kgByCategory: {
      plastica: 0.200,
      alluminio: 0.075,
      vetro: 0.500,
      indifferenziato: 0.500
    }
  });
  approxEqual(imp.co2_kg, 1.085, 1e-6, 'co2_kg');
  approxEqual(imp.acqua_litri, 1670, 1e-6, 'acqua_litri');

  const eq = calculateEquivalences({
    kgPlastica: imp.kgByCategory.plastica,
    co2Kg: imp.co2_kg,
    waterLiters: imp.acqua_litri
  });
  assert.equal(eq.bottlesEquivalent, 10, 'Bottiglie PET eq');
  assert.equal(eq.carKmAvoided, 6, 'Km auto eq');
  assert.equal(eq.useBathtubs, true);
  assert.equal(eq.bathtubsEquivalent, 11, 'Vasche eq');
});

/* ============================================================================
 * 4. Edge case Docce / Vasche (Sezione 9.4)
 * ============================================================================ */

test('9.4a Edge case Docce/Vasche — 300 L -> 2 vasche (>= 2, nessun buco)', () => {
  const eq = calculateEquivalences({ waterLiters: 300 });
  assert.equal(eq.useBathtubs, true);
  assert.equal(eq.waterUnitCount, 2);
  assert.equal(eq.waterUnitLabel, 'vasche');
});

test('9.4b Edge case Docce/Vasche — 299 L -> 6 docce (< 2 vasche)', () => {
  const eq = calculateEquivalences({ waterLiters: 299 });
  assert.equal(eq.useBathtubs, false);
  assert.equal(eq.waterUnitCount, 6);
  assert.equal(eq.waterUnitLabel, 'docce');
});

/* ============================================================================
 * 5. Costo IA informativo separato (Sezione 9.5)
 * ============================================================================ */

test('9.5 Costo IA — 10 chiamate -> 15 Wh, 7.5 g CO2e (~44 m auto), 45 mL acqua; totali invariati', () => {
  const baseImp = calculateImpact({ kgByCategory: { plastica: 1 } });
  const ai = calculateAiFootprint(10);
  approxEqual(ai.energyWh, 15, 1e-6, 'energyWh');
  approxEqual(ai.co2Grams, 7.5, 1e-6, 'co2Grams');
  approxEqual(ai.co2Kg, 0.0075, 1e-6, 'co2Kg');
  approxEqual(ai.waterMl, 45, 1e-6, 'waterMl');
  assert.equal(ai.carMeters, 44, 'carMeters (~44 m)');
  // Verifica che calculateImpact non sottragga mai il costo IA
  approxEqual(baseImp.co2_kg, 1.3, 1e-6);
  approxEqual(baseImp.acqua_litri, 850, 1e-6);
});

/* ============================================================================
 * 6. Fallback sfide e Community + bug #7 fix (Sezione 9.6)
 * ============================================================================ */

test('9.6 Fallback sfide e Community con 3 altri membri (di cui 1 solo segnalazioni)', () => {
  const targets = computeAllDifficultyTargets(null);
  assert.equal(targets.hasProfile, false);
  assert.deepEqual(targets.co2Kg, { easy: 35, medium: 105, hard: 350, hardcore: 7000 });
  assert.deepEqual(targets.waterL, { easy: 10000, medium: 30000, hard: 80000, hardcore: 200000 });

  assert.equal(COMMUNITY_CO2_PER_MEMBER_KG, 100);
  assert.equal(COMMUNITY_WATER_PER_MEMBER_L, 30000);

  const cleanups = [
    { nome: 'Alice' },
    { nome: 'Bob' }
  ];
  // Charlie appare SOLO nelle segnalazioni usando la chiave `nome` (ex bug #7)
  const reports = [
    { nome: 'Charlie' }
  ];
  const memberCount = getCommunityRegisteredCount({
    cleanups,
    reports,
    currentUserName: 'Alberto'
  });
  assert.equal(memberCount, 4, 'Alberto + Alice + Bob + Charlie = 4 iscritti');

  const comm = computeCommunityGoals({
    myFootprintProfile: null,
    cleanups,
    reports,
    currentUserName: 'Alberto'
  });
  assert.equal(comm.memberCount, 4);
  assert.equal(comm.otherMembers, 3);
  assert.equal(comm.co2Kg, 405, '105 + 3*100 = 405 kg');
  assert.equal(comm.waterLiters, 120000, '30000 + 3*30000 = 120000 L');
});

/* ============================================================================
 * 7. Lettura vecchia riga Foglio con valori stantii (Sezione 9.7)
 * ============================================================================ */

test('9.7 Vecchia riga Foglio con valori stantii (500 L mozzicone, +0.04 CO2 indiff) -> ricalcolati 50 L e 0 kg', () => {
  const rec = normalizeCleanupRecord({
    ID: 'RC-LEGACY-1',
    Utente: 'Marco',
    DataOra: '2025-05-01T10:00:00.000Z',
    Ambiente: 'Bosco/Sentiero',
    PesoKg: 0.0503,
    MozziconiPz: 1,
    IndifferenziatoPz: 1,
    CO2RisparmiataKg: 0.04,
    AcquaSalvataLitri: 500
  });
  approxEqual(rec.acqua_litri, 50, 1e-6, 'acqua_litri ricalcolata');
  approxEqual(rec.co2_kg, 0, 1e-6, 'co2_kg ricalcolata');
});

/* ============================================================================
 * 8. Edge case aggiuntivi (Sezione 9.8)
 * ============================================================================ */

test('9.8a somma_p === 0 -> nessuna divisione per zero né NaN', () => {
  const imp = calculateImpact({ peso_kg: 1.5 });
  assert.ok(Number.isFinite(imp.co2_kg));
  assert.ok(Number.isFinite(imp.acqua_litri));
  assert.equal(imp.co2_kg, 0);
  assert.equal(imp.acqua_litri, 0);
});

test('9.8b Mozziconi solo-peso (pezzi=0, kg=0.003) -> 10 mozziconi -> 500 L', () => {
  const imp = calculateImpact({ mozziconi: 0, kgByCategory: { mozziconi: 0.003 } });
  approxEqual(imp.acqua_litri, 500, 1e-6, 'acqua_litri');
  approxEqual(imp.co2_kg, 0, 1e-6, 'co2_kg');
});

test('9.8c Riga legacy con solo colonna metallo -> mappata su LEGACY_METALLO_CATEGORY (altro_metallo, 1.8 kg/kg)', () => {
  assert.equal(LEGACY_METALLO_CATEGORY, 'altro_metallo');
  const rec = normalizeCleanupRecord({
    ID: 'RC-LEGACY-MET',
    Utente: 'Luca',
    PesoKg: 1.0,
    MetalloPz: 10,
    CO2RisparmiataKg: 99,
    AcquaSalvataLitri: 999
  });
  assert.equal(rec.altro_metallo, 10);
  assert.equal(rec.alluminio, 0);
  approxEqual(rec.kgByCategory.altro_metallo, 1.0, 1e-6);
  approxEqual(rec.co2_kg, 1.8, 1e-6);
  approxEqual(rec.acqua_litri, 0, 1e-6);
});

test('9.8d Valori sporchi dal Foglio (null, "", "1,25", NaN, negativi) gestiti senza crash né NaN', () => {
  const rec = normalizeCleanupRecord({
    ID: 'RC-DIRTY',
    Utente: 'Test',
    PesoKg: '1,25',
    PlasticaPz: '2',
    AlluminioPz: null,
    AltroMetalloPz: '',
    VetroPz: NaN,
    MozziconiPz: -5,
    IndifferenziatoPz: 'abc',
    PlasticaKg: '0,5000',
    AlluminioKg: '-1',
    CO2RisparmiataKg: 'NaN',
    AcquaSalvataLitri: null
  });
  assert.ok(Number.isFinite(rec.peso_kg));
  assert.ok(Number.isFinite(rec.co2_kg));
  assert.ok(Number.isFinite(rec.acqua_litri));
  approxEqual(rec.kgByCategory.plastica, 0.5, 1e-6);
  approxEqual(rec.co2_kg, 0.65, 1e-6);
  approxEqual(rec.acqua_litri, 425, 1e-6);
});

/* ============================================================================
 * 9. Verifiche extra: Footprint, Offline Bag Fallback, Single Source of Truth GAS
 * ============================================================================ */

test('Extra A — Impronta base include +1800 kg beni/servizi, 2+ lungo raggio = 4000, Acqua grigia solo dieta+casa', () => {
  const base = calculateBaseFootprint({
    dieta: 'onnivora_media',
    commuteMode: 'auto',
    kmSettimana: 100,
    voli: '2_piu_lungo',
    energiaCasa: 'medio'
  });
  // 2100 + round(100*52*0.17 = 884) + 4000 + 1350 + 1800 = 10134
  assert.equal(base.totaleBaseKgAnno, 10134);
  // Acqua grigia: 185000 + 15000 = 200000 (nessun fattore pneumatici o CO2*75)
  assert.equal(base.totaleAcquaGrigiaLAnno, 200000);

  const veganLow = calculateBaseFootprint({
    dieta: 'vegana',
    commuteMode: 'auto',
    kmSettimana: 500,
    voli: '0',
    energiaCasa: 'basso'
  });
  // Acqua grigia NON dipende dai km auto: 90000 + 10000 = 100000
  assert.equal(veganLow.totaleAcquaGrigiaLAnno, 100000);
});

test('Extra B — Offline bag fallback rispetta densità IMPACT_CONFIG, bilancia prioritaria e soglia > 25 kg', () => {
  const glass110 = estimateBagOffline({
    pesoNonSo: true,
    volumeLitri: 110,
    volumeNonSo: false,
    contenutoTipo: 'Vetro'
  });
  approxEqual(glass110.peso_kg, 44, 1e-6);
  assert.equal(glass110.exceedsPlausibilityLimit, true);

  const manualWins = estimateBagOffline({
    pesoKg: 3.2,
    pesoNonSo: false,
    volumeLitri: 110,
    volumeNonSo: false,
    contenutoTipo: 'Vetro'
  });
  approxEqual(manualWins.peso_kg, 3.2, 1e-6);
  assert.equal(manualWins.usedManualWeight, true);
  assert.equal(manualWins.exceedsPlausibilityLimit, false);
});

test('Extra C — Sync 1:1 tra IMPACT_CONFIG di impact.js e backend/Codice.js + prompt Gemini', () => {
  const gasCfg = JSON.parse(JSON.stringify(GAS.IMPACT_CONFIG));
  assert.deepEqual(gasCfg.CATEGORIES, [...IMPACT_CONFIG.CATEGORIES]);
  assert.equal(gasCfg.LEGACY_METALLO_CATEGORY, IMPACT_CONFIG.LEGACY_METALLO_CATEGORY);
  assert.deepEqual(gasCfg.CO2_KG_PER_KG, { ...IMPACT_CONFIG.CO2_KG_PER_KG });
  assert.deepEqual(gasCfg.WATER_L_PER_KG, { ...IMPACT_CONFIG.WATER_L_PER_KG });
  assert.deepEqual(gasCfg.WATER_L_PER_PIECE, { ...IMPACT_CONFIG.WATER_L_PER_PIECE });
  assert.deepEqual(gasCfg.UNIT_WEIGHTS_KG, { ...IMPACT_CONFIG.UNIT_WEIGHTS_KG });
  assert.deepEqual(gasCfg.CATEGORY_AVG_WEIGHT_KG, { ...IMPACT_CONFIG.CATEGORY_AVG_WEIGHT_KG });
  assert.deepEqual(gasCfg.BAG_VOLUME_PRESETS, [...IMPACT_CONFIG.BAG_VOLUME_PRESETS]);
  assert.deepEqual(gasCfg.BAG_FALLBACK_DENSITY_KG_PER_L, { ...IMPACT_CONFIG.BAG_FALLBACK_DENSITY_KG_PER_L });
  assert.deepEqual(gasCfg.BAG_AI_DENSITY_RANGES, { ...IMPACT_CONFIG.BAG_AI_DENSITY_RANGES });

  const sysPrompt = GAS.AI_CONFIG.buildSystemPrompt(1);
  assert.ok(sysPrompt.includes(String(IMPACT_CONFIG.UNIT_WEIGHTS_KG.mozzicone)), 'prompt injects mozzicone weight');
  assert.ok(sysPrompt.includes(String(IMPACT_CONFIG.UNIT_WEIGHTS_KG.lattina_alluminio)), 'prompt injects lattina weight');
  assert.ok(!sysPrompt.includes('Bosco/Sentiero'), 'prompt has no Tipo di ambiente');

  const bagPrompt = GAS.AI_CONFIG.buildBagPrompt([{ volumeLitri: 30, contenutoTipo: 'Alluminio', pesoNonSo: true, imageBase64: 'AAA' }]);
  assert.ok(bagPrompt.includes('0.025–0.035 kg/L'), 'bag prompt includes loose aluminum range');
  assert.ok(bagPrompt.includes('0.06–0.10 kg/L'), 'bag prompt includes crushed aluminum range');
  assert.ok(bagPrompt.includes('10L/30L/60L/110L'), 'bag prompt injects BAG_VOLUME_PRESETS');
  assert.ok(!bagPrompt.includes('Bosco/Sentiero'), 'bag prompt has no Tipo di ambiente');

  // Server vs Client calculation parity (including legacy metallo nested kg)
  const sample = {
    plasticaKg: 0.2,
    alluminioKg: 0.075,
    vetroKg: 0.5,
    mozziconiPz: 30,
    indifferenziatoKg: 0.5
  };
  const srv = GAS.computeServerImpact(sample);
  const cli = calculateImpact(sample);
  approxEqual(srv.co2RisparmiataKg, cli.co2_kg, 1e-6, 'server vs client CO2');
  approxEqual(srv.acquaSalvataLitri, cli.acqua_litri, 1e-6, 'server vs client Water');

  const legacyNested = { kgByCategory: { metallo: 2 } };
  approxEqual(GAS.computeServerImpact(legacyNested).co2RisparmiataKg, calculateImpact(legacyNested).co2_kg, 1e-6, 'legacy metallo nested parity');

  // Verify normalizeAnalyzeResponse parses 6 categories & nested kgByCategory
  const aiResp = normalizeAnalyzeResponse({
    analisi: {
      contieneRifiuti: true,
      pesoKg: 0.285,
      plasticaPz: 1,
      alluminioPz: 1,
      altroMetalloPz: 0,
      vetroPz: 1,
      mozziconiPz: 0,
      indifferenziatoPz: 0,
      kgByCategory: { plastica: 0.02, alluminio: 0.015, vetro: 0.25 }
    }
  });
  assert.equal(aiResp.alluminio, 1);
  approxEqual(aiResp.kgByCategory.alluminio, 0.015, 1e-6);
  assert.equal('ambiente' in aiResp, false);
});

test('Extra D — Regressioni QA Ciclo 1 (resolveAnnualFootprints JSON-string/fondamentali, round Infinity, empty nome fallback)', () => {
  // JSON string profile without totaleCO2eKgAnno
  const strProf = resolveAnnualFootprints({
    profilo: JSON.stringify({
      fondamentali: { dieta: 'vegana', commuteMode: 'bici_piedi', kmSettimana: 0, voli: '0', energiaCasa: 'basso' },
      vociBase: []
    })
  });
  assert.equal(strProf.hasProfile, true);
  // 950 + 0 + 0 + 750 + 1800 = 3500 kg CO2e; 90000 + 10000 = 100000 L acqua grigia
  assert.equal(strProf.totalCo2Kg, 3500);
  assert.equal(strProf.totalWaterL, 100000);

  // round4 / round2 Infinity safety
  assert.equal(round4(Infinity), 0);
  assert.equal(round2(-Infinity), 0);

  // getCommunityRegisteredCount empty string nome falls back to utente
  assert.equal(
    getCommunityRegisteredCount({ reports: [{ nome: '', utente: 'Eva' }], currentUserName: 'Alberto' }),
    2
  );
});

console.log(`\nSummary: ${passed} passed, ${failed} failed.`);
if (failed > 0) {
  process.exit(1);
}
