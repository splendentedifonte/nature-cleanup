/**
 * ============================================================================
 * NATURA PULITA — UNICA FONTE DI VERITÀ PER CALCOLI, COEFFICIENTI E SFIDE
 * ============================================================================
 * Tutte le categorie, i pesi unitari medi, i coefficienti CO₂e e acqua grigia,
 * le densità di fallback dei sacchi, i fattori di impronta annuale, i livelli
 * di sfida e il costo stimato delle chiamate IA sono definiti SOLO qui.
 *
 * PRINCIPI:
 *  1. Doppia metrica separata (mai mescolare grandezze diverse):
 *       - CO₂e evitata (kg)         → solo riciclabili (plastica, alluminio,
 *                                     altro_metallo, vetro). Indifferenziato = 0.
 *       - Acqua grigia protetta (L) → contaminazione potenziale evitata solo da
 *                                     mozziconi (50 L/pz) e plastica (850 L/kg).
 *  2. Nessuna sottrazione del costo IA dai totali né dalle barre di progresso.
 *  3. Ricalcolo sempre dai dati grezzi (pezzi e kg per categoria).
 */

const UNIT_WEIGHTS_KG = Object.freeze({
  mozzicone: 0.0003,
  plastica_piccola: 0.004,
  bottiglia_pet: 0.020,
  lattina_alluminio: 0.015,
  bottiglia_vetro: 0.250,
  cartaccia: 0.004,
  indifferenziato: 0.050
});

const CATEGORY_AVG_WEIGHT_KG = Object.freeze({
  plastica: UNIT_WEIGHTS_KG.bottiglia_pet,       // 0.020 kg
  alluminio: UNIT_WEIGHTS_KG.lattina_alluminio,  // 0.015 kg
  altro_metallo: 0.060,                          // barattolo / banda stagnata / ferro leggero
  vetro: UNIT_WEIGHTS_KG.bottiglia_vetro,        // 0.250 kg
  mozziconi: UNIT_WEIGHTS_KG.mozzicone,          // 0.0003 kg
  indifferenziato: UNIT_WEIGHTS_KG.indifferenziato // 0.050 kg
});

export const LEGACY_METALLO_CATEGORY = 'altro_metallo';

export const COMMUNITY_CO2_PER_MEMBER_KG = 100;
export const COMMUNITY_WATER_PER_MEMBER_L = 30000;

export const IMPACT_CONFIG = Object.freeze({
  /** Le 6 categorie ufficiali di rifiuti */
  CATEGORIES: Object.freeze([
    'plastica',
    'alluminio',
    'altro_metallo',
    'vetro',
    'mozziconi',
    'indifferenziato'
  ]),

  /** Etichette leggibili per categoria */
  CATEGORY_LABELS: Object.freeze({
    plastica: 'Plastica',
    alluminio: 'Alluminio',
    altro_metallo: 'Altro metallo',
    vetro: 'Vetro',
    mozziconi: 'Mozziconi',
    indifferenziato: 'Indifferenziato'
  }),

  /** Mappatura conservativa per record storici con sola colonna `metallo` */
  LEGACY_METALLO_CATEGORY,

  /**
   * CO₂e evitata per kg di materiale avviato a riciclo [kg CO₂e / kg].
   * Valori sempre >= 0; nessun malus sull'indifferenziato.
   */
  CO2_KG_PER_KG: Object.freeze({
    plastica: 1.3,
    alluminio: 9.0,
    altro_metallo: 1.8,
    vetro: 0.3,
    mozziconi: 0,
    indifferenziato: 0
  }),

  /** Acqua grigia protetta per kg di materiale [L / kg] */
  WATER_L_PER_KG: Object.freeze({
    plastica: 850,
    alluminio: 0,
    altro_metallo: 0,
    vetro: 0,
    mozziconi: 0,
    indifferenziato: 0
  }),

  /** Acqua grigia protetta per singolo pezzo [L / pezzo] */
  WATER_L_PER_PIECE: Object.freeze({
    plastica: 0,
    alluminio: 0,
    altro_metallo: 0,
    vetro: 0,
    mozziconi: 50,
    indifferenziato: 0
  }),

  /** Pesi unitari medi condivisi (rifiuti tipicamente asciutti) [kg / pezzo] */
  UNIT_WEIGHTS_KG,

  /** Peso medio per categoria usato per ripartizioni teoriche da soli conteggi [kg / pezzo] */
  CATEGORY_AVG_WEIGHT_KG,

  /** Voci Quick Add (7 pulsanti; `altro_metallo` resta nel form completo / sacchi / IA) */
  QUICK_ADD_ITEMS: Object.freeze({
    mozzicone: Object.freeze({
      label: 'Mozzicone',
      category: 'mozziconi',
      unitKg: UNIT_WEIGHTS_KG.mozzicone
    }),
    plastica_piccola: Object.freeze({
      label: 'Plastica piccola',
      category: 'plastica',
      unitKg: UNIT_WEIGHTS_KG.plastica_piccola
    }),
    bottiglia_pet: Object.freeze({
      label: 'Bottiglia PET',
      category: 'plastica',
      unitKg: UNIT_WEIGHTS_KG.bottiglia_pet
    }),
    lattina_alluminio: Object.freeze({
      label: 'Lattina alluminio',
      category: 'alluminio',
      unitKg: UNIT_WEIGHTS_KG.lattina_alluminio
    }),
    bottiglia_vetro: Object.freeze({
      label: 'Bottiglia vetro',
      category: 'vetro',
      unitKg: UNIT_WEIGHTS_KG.bottiglia_vetro
    }),
    cartaccia: Object.freeze({
      label: 'Cartaccia',
      category: 'indifferenziato',
      unitKg: UNIT_WEIGHTS_KG.cartaccia
    }),
    indifferenziato: Object.freeze({
      label: 'Indifferenziato',
      category: 'indifferenziato',
      unitKg: UNIT_WEIGHTS_KG.indifferenziato
    })
  }),

  /** Preset volume sacchi [L] */
  BAG_VOLUME_PRESETS: Object.freeze(['10', '30', '60', '110']),

  /** Densità di fallback locale offline per sacchi [kg / L] */
  BAG_FALLBACK_DENSITY_KG_PER_L: Object.freeze({
    plastica: 0.035,
    alluminio: 0.030,
    altro_metallo: 0.090,
    vetro: 0.400,
    indifferenziato: 0.090
  }),

  /** Intervalli densità di riferimento iniettati nei prompt Gemini [kg / L] */
  BAG_AI_DENSITY_RANGES: Object.freeze({
    plastica: '0.03–0.05 kg/L',
    alluminioSfuse: '0.025–0.035 kg/L',
    alluminioSchiacciate: '0.06–0.10 kg/L',
    altroMetallo: '0.08–0.10 kg/L',
    vetro: '0.35–0.50 kg/L',
    indifferenziato: '0.08–0.14 kg/L'
  }),

  /** Soglia di avviso plausibilità per singolo sacco [kg] */
  BAG_PLAUSIBILITY_WARNING_KG: 25,

  /** Fattori di conversione per le equivalenze visive */
  EQUIVALENCES: Object.freeze({
    petBottleKg: UNIT_WEIGHTS_KG.bottiglia_pet, // 0.020 kg (bottiglia PET ~20 g)
    showerLiters: 50,                           // 1 doccia media ≈ 50 L (volume equivalente)
    bathtubLiters: 150,                         // 1 vasca da bagno ≈ 150 L (volume equivalente)
    carKgCo2PerKm: 0.17                         // coerente con fattore auto in "La mia impronta"
  }),

  /**
   * Stima orientativa prudenziale unificata per singola chiamata IA
   * (tarata sulle chiamate con foto; MAI sottratta dai totali né dalle barre).
   */
  AI_CALL_FOOTPRINT: Object.freeze({
    energia_wh: 1.5,      // ~1–3 Wh range tipico indicativo
    co2_kg: 0.00075,      // 0,75 g CO₂e (~500 g CO₂e/kWh)
    co2_g: 0.75,
    acqua_l: 0.0045,      // 4,5 mL acqua di raffreddamento/processo (~3 L/kWh)
    acqua_ml: 4.5
  }),

  /**
   * Coefficienti deterministici per "La mia impronta" (CO₂e + Acqua grigia).
   */
  ANNUAL_FOOTPRINT: Object.freeze({
    /** Impronta annua alimentazione [kg CO₂e / anno] */
    dietKgCo2Year: Object.freeze({
      onnivora_media: 2100,
      poca_carne: 1550,
      vegetariana: 1250,
      vegana: 950
    }),

    /** Emissioni per chilometro percorso negli spostamenti [kg CO₂e / km] */
    commuteKgCo2PerKm: Object.freeze({
      auto: 0.17,
      moto: 0.11,
      auto_elettrica_ibrida: 0.08,
      mezzi: 0.045,
      bici_piedi: 0
    }),

    /** Impronta annua voli aerei [kg CO₂e / anno] */
    flightsKgCo2Year: Object.freeze({
      '0': 0,
      '1_2_corto': 550,
      '3_piu_o_lungo': 1800,
      '2_piu_lungo': 4000
    }),

    /** Impronta annua energia casa (per persona) [kg CO₂e / anno] */
    homeEnergyKgCo2Year: Object.freeze({
      basso: 750,
      medio: 1350,
      alto: 2200
    }),

    /** Quota fissa media beni, servizi e infrastrutture [kg CO₂e / anno] */
    fixedGoodsServicesKgCo2Year: 1800,

    /** Settimane in un anno */
    weeksPerYear: 52,

    /**
     * Indice convenzionale di impronta idrica grigia annuale [L / anno]
     * (danno potenziale equivalente, non compensazione chimica degli stessi inquinanti).
     */
    dietGreyWaterLYear: Object.freeze({
      onnivora_media: 185000,
      poca_carne: 145000,
      vegetariana: 110000,
      vegana: 90000
    }),

    /** Quota idrica grigia energia/consumi casa (per persona) [L / anno] */
    homeEnergyGreyWaterLYear: Object.freeze({
      basso: 10000,
      medio: 15000,
      alto: 25000
    })
  }),

  /** I 4 livelli di sfida su due tracce indipendenti (Acqua grigia e CO₂e) */
  CHALLENGE_LEVELS: Object.freeze({
    fallbackFootprintCo2Kg: 7000,
    fallbackFootprintWaterL: 200000,
    levels: Object.freeze({
      easy: Object.freeze({
        key: 'easy',
        label: 'Easy',
        species: 'Axolotl',
        co2Share: 0.005,
        fallbackCo2Kg: 35,
        waterShare: 0.05,
        fallbackWaterL: 10000
      }),
      medium: Object.freeze({
        key: 'medium',
        label: 'Medium',
        species: 'Vaquita',
        co2Share: 0.015,
        fallbackCo2Kg: 105,
        waterShare: 0.15,
        fallbackWaterL: 30000
      }),
      hard: Object.freeze({
        key: 'hard',
        label: 'Hard',
        species: 'Ibis eremita',
        co2Share: 0.05,
        fallbackCo2Kg: 350,
        waterShare: 0.40,
        fallbackWaterL: 80000
      }),
      hardcore: Object.freeze({
        key: 'hardcore',
        label: 'Hardcore',
        species: 'Pangolino',
        co2Share: 1.0,
        fallbackCo2Kg: 7000,
        waterShare: 1.0,
        fallbackWaterL: 200000
      })
    })
  }),

  /** Costanti obiettivo Community (due tracce separate CO₂e e Acqua) */
  COMMUNITY: Object.freeze({
    co2PerMemberKg: COMMUNITY_CO2_PER_MEMBER_KG,
    waterPerMemberL: COMMUNITY_WATER_PER_MEMBER_L
  })
});

export const IMPACT_FACTORS = IMPACT_CONFIG;

/* ============================================================================
 * PARSING SICURO E ARROTONDAMENTI AD ALTA PRECISIONE
 * ============================================================================ */

export function parseSafeNumber(val, fallback = 0) {
  if (typeof val === 'number') return Number.isFinite(val) ? val : fallback;
  if (typeof val === 'string') {
    const trimmed = val.trim();
    if (!trimmed) return fallback;
    const parsed = Number(trimmed.replace(',', '.'));
    return Number.isFinite(parsed) ? parsed : fallback;
  }
  return fallback;
}

export function toNonNegativeNumber(val) {
  const n = parseSafeNumber(val, 0);
  return n > 0 ? n : 0;
}

export function toNonNegativeInt(val) {
  return Math.round(toNonNegativeNumber(val));
}

export function round2(n) {
  const num = Number(n);
  return Number.isFinite(num) ? Math.round(num * 100) / 100 : 0;
}

export function round4(n) {
  const num = Number(n);
  return Number.isFinite(num) ? Math.round(num * 10000) / 10000 : 0;
}

export function round6(n) {
  const num = Number(n);
  return Number.isFinite(num) ? Math.round(num * 1000000) / 1000000 : 0;
}

/* ============================================================================
 * RISOLUZIONE PESI PER CATEGORIA E CALCOLO IMPATTO RACCOLTA
 * ============================================================================ */

function readExplicitKg(input) {
  const src = input || {};
  const nested = src.kgByCategory && typeof src.kgByCategory === 'object' ? src.kgByCategory : {};

  const plastica = toNonNegativeNumber(nested.plastica ?? src.plastica_kg ?? src.plasticaKg ?? src.PlasticaKg);
  let alluminio = toNonNegativeNumber(nested.alluminio ?? src.alluminio_kg ?? src.alluminioKg ?? src.AlluminioKg);
  let altro_metallo = toNonNegativeNumber(nested.altro_metallo ?? src.altro_metallo_kg ?? src.altroMetalloKg ?? src.AltroMetalloKg);
  const vetro = toNonNegativeNumber(nested.vetro ?? src.vetro_kg ?? src.vetroKg ?? src.VetroKg);
  const mozziconi = toNonNegativeNumber(nested.mozziconi ?? src.mozziconi_kg ?? src.mozziconiKg ?? src.MozziconiKg);
  const indifferenziato = toNonNegativeNumber(nested.indifferenziato ?? src.indifferenziato_kg ?? src.indifferenziatoKg ?? src.IndifferenziatoKg);

  // Retrocompatibilità eventuale campo legacy metallo_kg
  const legacyMetalKg = toNonNegativeNumber(nested.metallo ?? src.metallo_kg ?? src.metalloKg ?? src.MetalloKg);
  if (legacyMetalKg > 0 && alluminio === 0 && altro_metallo === 0) {
    if (IMPACT_CONFIG.LEGACY_METALLO_CATEGORY === 'alluminio') {
      alluminio = legacyMetalKg;
    } else {
      altro_metallo = legacyMetalKg;
    }
  }

  return {
    plastica: round4(plastica),
    alluminio: round4(alluminio),
    altro_metallo: round4(altro_metallo),
    vetro: round4(vetro),
    mozziconi: round4(mozziconi),
    indifferenziato: round4(indifferenziato)
  };
}

function readPieces(input) {
  const src = input || {};
  const nested = src.pieces && typeof src.pieces === 'object' ? src.pieces : {};

  const plastica = toNonNegativeInt(nested.plastica ?? src.plastica ?? src.plasticaPz ?? src.PlasticaPz);
  let alluminio = toNonNegativeInt(nested.alluminio ?? src.alluminio ?? src.alluminioPz ?? src.AlluminioPz);
  let altro_metallo = toNonNegativeInt(nested.altro_metallo ?? src.altro_metallo ?? src.altroMetallo ?? src.altroMetalloPz ?? src.AltroMetalloPz);
  const vetro = toNonNegativeInt(nested.vetro ?? src.vetro ?? src.vetroPz ?? src.VetroPz);
  const mozziconi = toNonNegativeInt(nested.mozziconi ?? src.mozziconi ?? src.mozziconiPz ?? src.MozziconiPz);
  const indifferenziato = toNonNegativeInt(nested.indifferenziato ?? src.indifferenziato ?? src.indifferenziatoPz ?? src.IndifferenziatoPz);

  // Retrocompatibilità colonna storica `metallo` / `MetalloPz`
  const legacyMetal = toNonNegativeInt(nested.metallo ?? src.metallo ?? src.metalloPz ?? src.MetalloPz);
  if (legacyMetal > 0 && alluminio === 0 && altro_metallo === 0) {
    if (IMPACT_CONFIG.LEGACY_METALLO_CATEGORY === 'alluminio') {
      alluminio = legacyMetal;
    } else {
      altro_metallo = legacyMetal;
    }
  }

  return {
    plastica,
    alluminio,
    altro_metallo,
    vetro,
    mozziconi,
    indifferenziato
  };
}

/**
 * Risolve i kg per ciascuna delle 6 categorie seguendo rigorosamente le 3 regole:
 *  1. Se sono presenti kg espliciti per categoria, li usa direttamente (e per eventuali
 *     altre categorie con soli pezzi, es. mozziconi, usa pezzi × peso_medio_cat).
 *  2. Se ci sono solo pezzi e nessun peso totale (peso_kg === 0), usa pezzi × peso_medio_cat.
 *  3. Se ci sono pezzi + peso totale misurato (senza breakdown kg), ripartisce peso_kg
 *     in proporzione ai pesi teorici (p[i] = pezzi[i] * peso_medio_cat[i]), mai per numero pezzi.
 *     Se somma_p === 0, lascia tutti i kg per categoria a 0 (nessuna divisione per zero).
 */
export function resolveCategoryWeights(input = {}) {
  const pieces = readPieces(input);
  const explicit = readExplicitKg(input);
  const declaredTotalKg = round4(toNonNegativeNumber(input.peso_kg ?? input.pesoKg ?? input.PesoKg));
  const avg = IMPACT_CONFIG.CATEGORY_AVG_WEIGHT_KG;
  const cats = IMPACT_CONFIG.CATEGORIES;

  const hasExplicitKg = cats.some((cat) => explicit[cat] > 0);
  const kgByCategory = {
    plastica: 0,
    alluminio: 0,
    altro_metallo: 0,
    vetro: 0,
    mozziconi: 0,
    indifferenziato: 0
  };

  if (hasExplicitKg) {
    // Regola 1: usa direttamente i kg espliciti per categoria
    for (const cat of cats) {
      if (explicit[cat] > 0) {
        kgByCategory[cat] = explicit[cat];
      } else if (pieces[cat] > 0) {
        kgByCategory[cat] = round4(pieces[cat] * avg[cat]);
      }
    }
  } else {
    // Calcola pesi teorici dai pezzi
    const theoretical = {};
    let sommaP = 0;
    for (const cat of cats) {
      const p = pieces[cat] * avg[cat];
      theoretical[cat] = p;
      sommaP += p;
    }

    if (declaredTotalKg > 0) {
      // Regola 3: ripartizione proporzionale ai pesi teorici (mai divisione per zero)
      if (sommaP > 0) {
        for (const cat of cats) {
          kgByCategory[cat] = round4(declaredTotalKg * (theoretical[cat] / sommaP));
        }
      }
    } else if (sommaP > 0) {
      // Regola 2: solo pezzi -> pezzi * peso medio
      for (const cat of cats) {
        kgByCategory[cat] = round4(theoretical[cat]);
      }
    }
  }

  const sumResolvedKg = round4(cats.reduce((s, cat) => s + kgByCategory[cat], 0));
  const peso_kg = declaredTotalKg > 0 ? declaredTotalKg : sumResolvedKg;

  return {
    peso_kg,
    pieces,
    kgByCategory
  };
}

/**
 * Calcola CO₂e evitata (kg, sempre >= 0) e Acqua grigia protetta (L, sempre >= 0)
 * a partire dai dati grezzi di una raccolta.
 */
export function calculateImpact(input = {}) {
  const { peso_kg, pieces, kgByCategory } = resolveCategoryWeights(input);
  const co2Map = IMPACT_CONFIG.CO2_KG_PER_KG;
  const waterKgMap = IMPACT_CONFIG.WATER_L_PER_KG;
  const waterPzMap = IMPACT_CONFIG.WATER_L_PER_PIECE;

  const co2Raw =
    kgByCategory.plastica * co2Map.plastica +
    kgByCategory.alluminio * co2Map.alluminio +
    kgByCategory.altro_metallo * co2Map.altro_metallo +
    kgByCategory.vetro * co2Map.vetro;

  // Caso limite solo-peso per mozziconi: stima i pezzi solo ai fini del calcolo acqua
  let effectiveMozziconiPieces = pieces.mozziconi;
  if (effectiveMozziconiPieces === 0 && kgByCategory.mozziconi > 0) {
    effectiveMozziconiPieces = kgByCategory.mozziconi / IMPACT_CONFIG.UNIT_WEIGHTS_KG.mozzicone;
  }

  const waterRaw =
    effectiveMozziconiPieces * waterPzMap.mozziconi +
    kgByCategory.plastica * waterKgMap.plastica;

  const co2_kg = round4(Math.max(0, co2Raw));
  const acqua_litri = round2(Math.max(0, waterRaw));
  const totalPieces = IMPACT_CONFIG.CATEGORIES.reduce((s, cat) => s + pieces[cat], 0);

  return {
    peso_kg,
    co2_kg,
    acqua_litri,
    totalPieces,
    pieces,
    kgByCategory
  };
}

/* ============================================================================
 * QUICK ADD E FALLBACK OFFLINE SACCHI (BASATI SU IMPACT_CONFIG)
 * ============================================================================ */

/**
 * Calcola peso totale (senza alcun clamp minimo 0.01 kg), pezzi, kg per categoria
 * e impatto per una selezione Quick Add.
 */
export function calculateQuickAdd(countsMap = {}) {
  const items = IMPACT_CONFIG.QUICK_ADD_ITEMS;
  const pieces = {
    plastica: 0,
    alluminio: 0,
    altro_metallo: 0,
    vetro: 0,
    mozziconi: 0,
    indifferenziato: 0
  };
  const kgByCategory = {
    plastica: 0,
    alluminio: 0,
    altro_metallo: 0,
    vetro: 0,
    mozziconi: 0,
    indifferenziato: 0
  };

  const entries = [];
  for (const [key, cfg] of Object.entries(items)) {
    const qty = Math.min(999, toNonNegativeInt(countsMap[key]));
    if (qty <= 0) continue;
    entries.push({ key, qty, label: cfg.label, category: cfg.category, unitKg: cfg.unitKg });
    pieces[cfg.category] += qty;
    kgByCategory[cfg.category] = round4(kgByCategory[cfg.category] + qty * cfg.unitKg);
  }

  const peso_kg = round4(
    IMPACT_CONFIG.CATEGORIES.reduce((sum, cat) => sum + kgByCategory[cat], 0)
  );
  const impact = calculateImpact({ peso_kg, pieces, kgByCategory });

  return {
    entries,
    peso_kg,
    pieces,
    kgByCategory,
    impact
  };
}

export function mapBagContentTypeToCategory(contenutoTipo) {
  const s = String(contenutoTipo || '').trim().toLowerCase();
  if (s === 'plastica') return 'plastica';
  if (s === 'alluminio') return 'alluminio';
  if (s === 'altro metallo' || s === 'altro_metallo' || s === 'metallo') return 'altro_metallo';
  if (s === 'vetro') return 'vetro';
  return 'indifferenziato';
}

/**
 * Fallback locale offline per sacchi: usato SOLO se l'IA fallisce / manca connessione.
 * Il peso misurato manualmente con bilancia ha sempre la precedenza su stima volume×densità.
 */
export function estimateBagOffline({
  pesoKg = 0,
  pesoNonSo = false,
  volumeLitri = 0,
  volumeNonSo = false,
  contenutoTipo = 'Misto'
} = {}) {
  const category = mapBagContentTypeToCategory(contenutoTipo);
  const declaredKg = !pesoNonSo ? round4(toNonNegativeNumber(pesoKg)) : 0;
  const volL = !volumeNonSo ? toNonNegativeNumber(volumeLitri) : 0;
  const density = IMPACT_CONFIG.BAG_FALLBACK_DENSITY_KG_PER_L[category] ?? IMPACT_CONFIG.BAG_FALLBACK_DENSITY_KG_PER_L.indifferenziato;

  const estKg = declaredKg > 0 ? declaredKg : (volL > 0 ? round4(volL * density) : 0);
  const kgByCategory = {
    plastica: 0,
    alluminio: 0,
    altro_metallo: 0,
    vetro: 0,
    mozziconi: 0,
    indifferenziato: 0
  };
  const pieces = {
    plastica: 0,
    alluminio: 0,
    altro_metallo: 0,
    vetro: 0,
    mozziconi: 0,
    indifferenziato: 0
  };

  if (estKg > 0) {
    kgByCategory[category] = estKg;
    const avgW = IMPACT_CONFIG.CATEGORY_AVG_WEIGHT_KG[category] || 0.05;
    pieces[category] = Math.max(1, Math.round(estKg / avgW));
  }

  return {
    peso_kg: estKg,
    category,
    densityUsed: density,
    usedManualWeight: declaredKg > 0,
    exceedsPlausibilityLimit: estKg > IMPACT_CONFIG.BAG_PLAUSIBILITY_WARNING_KG,
    pieces,
    kgByCategory
  };
}

/* ============================================================================
 * COSTO STIMATO CHIAMATE IA (INFORMATIVO SEPARATO, MAI SOTTRATTO)
 * ============================================================================ */

export function calculateAiFootprint(aiCalls = 0) {
  const calls = toNonNegativeInt(aiCalls);
  const cfg = IMPACT_CONFIG.AI_CALL_FOOTPRINT;
  const carKgPerKm = IMPACT_CONFIG.EQUIVALENCES.carKgCo2PerKm;

  const energyWh = round2(calls * cfg.energia_wh);
  const co2Grams = round2(calls * cfg.co2_g);
  const co2Kg = round6(calls * cfg.co2_kg);
  const waterMl = round2(calls * cfg.acqua_ml);
  const waterLiters = round6(calls * cfg.acqua_l);
  const carMetersExact = carKgPerKm > 0 ? (co2Kg / carKgPerKm) * 1000 : 0;
  const carMeters = carMetersExact < 10 ? round2(carMetersExact) : Math.round(carMetersExact);

  return {
    aiCalls: calls,
    energyWh,
    co2Grams,
    co2Kg,
    waterMl,
    waterLiters,
    carMeters,
    carMetersExact: round2(carMetersExact)
  };
}

/* ============================================================================
 * EQUIVALENZE VISIVE
 * ============================================================================ */

/**
 * Calcola le equivalenze visive:
 *  - Bottiglie PET (0,5 L ~20 g): SOLO su kg_plastica (mai su kg totali!)
 *  - Volume acqua equivalente: vasche = acqua / 150; se vasche >= 2 -> vasche, altrimenti docce (/ 50)
 *  - Km auto evitati: co2_evitata_kg / 0.17 (coerente con "La mia impronta")
 */
export function calculateEquivalences({
  kgPlastica = 0,
  co2Kg = 0,
  waterLiters = 0
} = {}) {
  const plasticKg = toNonNegativeNumber(kgPlastica);
  const co2 = toNonNegativeNumber(co2Kg);
  const water = toNonNegativeNumber(waterLiters);
  const eq = IMPACT_CONFIG.EQUIVALENCES;

  const bottlesEquivalent = Math.round(plasticKg / eq.petBottleKg);
  const rawBathtubs = water / eq.bathtubLiters;
  const useBathtubs = rawBathtubs >= 2;
  const showersEquivalent = Math.round(water / eq.showerLiters);
  const bathtubsEquivalent = Math.round(rawBathtubs);
  const carKmAvoided = Math.round(co2 / eq.carKgCo2PerKm);

  return {
    bottlesEquivalent,
    showersEquivalent,
    bathtubsEquivalent,
    useBathtubs,
    waterUnitCount: useBathtubs ? bathtubsEquivalent : showersEquivalent,
    waterUnitLabel: useBathtubs ? 'vasche' : 'docce',
    waterUnitSingular: useBathtubs ? 'vasca' : 'doccia',
    carKmAvoided
  };
}

/* ============================================================================
 * IMPRONTA ANNUALE (CO₂e + ACQUA GRIGIA) E SFIDE / COMMUNITY
 * ============================================================================ */

/**
 * Calcola i fondamentali deterministici dell'impronta annuale (CO₂e e Acqua grigia).
 */
export function calculateBaseFootprint({
  dieta = 'onnivora_media',
  commuteMode = 'auto',
  kmSettimana = 0,
  voli = '0',
  energiaCasa = 'medio'
} = {}) {
  const cfg = IMPACT_CONFIG.ANNUAL_FOOTPRINT;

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
    '3_piu_o_lungo': '3+ corti o 1 lungo raggio',
    '2_piu_lungo': '2+ lungo raggio'
  };
  const energyLabels = {
    basso: 'Consumi casa bassi (per persona)',
    medio: 'Consumi casa medi (per persona)',
    alto: 'Consumi casa alti (per persona)'
  };

  const dietKg = cfg.dietKgCo2Year[safeDiet];
  const kmYear = safeKmWeek * cfg.weeksPerYear;
  const commuteKg = Math.round(kmYear * cfg.commuteKgCo2PerKm[safeCommute]);
  const flightsKg = cfg.flightsKgCo2Year[safeFlights];
  const energyKg = cfg.homeEnergyKgCo2Year[safeEnergy];
  const fixedGoodsKg = cfg.fixedGoodsServicesKgCo2Year;

  const dietWaterL = cfg.dietGreyWaterLYear[safeDiet];
  const energyWaterL = cfg.homeEnergyGreyWaterLYear[safeEnergy];
  const totaleAcquaGrigiaLAnno = dietWaterL + energyWaterL;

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
      nome: `Energia casa (${energyLabels[safeEnergy]})`,
      co2KgAnno: energyKg,
      notaBreve: energyLabels[safeEnergy]
    },
    {
      nome: 'Beni, servizi e infrastrutture',
      co2KgAnno: fixedGoodsKg,
      notaBreve: 'Stima media annua di consumi, beni e servizi pubblici'
    }
  ];

  const totaleBaseKgAnno = dietKg + commuteKg + flightsKg + energyKg + fixedGoodsKg;

  return {
    risposte: {
      dieta: safeDiet,
      commuteMode: safeCommute,
      kmSettimana: safeKmWeek,
      voli: safeFlights,
      energiaCasa: safeEnergy
    },
    vociBase,
    totaleBaseKgAnno,
    totaleAcquaGrigiaLAnno,
    acquaGrigiaBreakdown: {
      dietWaterL,
      energyWaterL
    }
  };
}

/**
 * Estrae impronta CO₂e e impronta idrica grigia annuale da un profilo salvato
 * (o segnala hasProfile: false se non compilato).
 */
export function resolveAnnualFootprints(fp) {
  let prof = fp?.profilo ?? {};
  if (typeof prof === 'string') {
    try { prof = JSON.parse(prof); } catch { prof = {}; }
  }
  if (!prof || typeof prof !== 'object') prof = {};

  const vociBase = Array.isArray(prof.vociBase) ? prof.vociBase : [];
  const vociExtra = Array.isArray(prof.vociGeneraliExtra) ? prof.vociGeneraliExtra : [];
  const vociComp = Array.isArray(prof.vociCompensabili) ? prof.vociCompensabili : [];
  const hasFondamentali = Boolean(prof.fondamentali && typeof prof.fondamentali === 'object');

  const hasProfile = Boolean(
    fp &&
    (toNonNegativeNumber(fp.totaleCO2eKgAnno) > 0 ||
      hasFondamentali ||
      vociBase.length > 0 ||
      vociExtra.length > 0 ||
      vociComp.length > 0)
  );

  if (!hasProfile) {
    return {
      hasProfile: false,
      totalCo2Kg: IMPACT_CONFIG.CHALLENGE_LEVELS.fallbackFootprintCo2Kg,
      totalWaterL: IMPACT_CONFIG.CHALLENGE_LEVELS.fallbackFootprintWaterL
    };
  }

  const sumItems = (arr) => arr.reduce((s, v) => s + toNonNegativeNumber(v?.co2KgAnno), 0);
  const baseFromFondamentali = hasFondamentali ? calculateBaseFootprint(prof.fondamentali) : null;

  const hasFixedGoodsItem = vociBase.some((v) => /beni,\s*servizi|infrastrutture/i.test(String(v?.nome || '')));
  const extraFixedQuota = (!hasFixedGoodsItem && vociBase.length > 0)
    ? IMPACT_CONFIG.ANNUAL_FOOTPRINT.fixedGoodsServicesKgCo2Year
    : 0;

  const baseCo2 = vociBase.length > 0
    ? sumItems(vociBase) + extraFixedQuota
    : (baseFromFondamentali ? baseFromFondamentali.totaleBaseKgAnno : 0);
  const extraCo2 = sumItems(vociExtra) + sumItems(vociComp);
  const itemsTotal = baseCo2 + extraCo2;
  const storedTotal = toNonNegativeNumber(fp.totaleCO2eKgAnno) + (vociBase.length === 0 ? 0 : extraFixedQuota);
  const totalCo2Kg = Math.max(
    1,
    Math.round(itemsTotal > 0 ? itemsTotal : storedTotal || IMPACT_CONFIG.CHALLENGE_LEVELS.fallbackFootprintCo2Kg)
  );

  const totalWaterL = baseFromFondamentali
    ? baseFromFondamentali.totaleAcquaGrigiaLAnno
    : IMPACT_CONFIG.CHALLENGE_LEVELS.fallbackFootprintWaterL;

  return {
    hasProfile: true,
    totalCo2Kg,
    totalWaterL
  };
}

/**
 * Calcola gli obiettivi annuali per i 4 livelli di sfida su due tracce indipendenti:
 * CO₂e (kg/anno) e Acqua grigia (L/anno).
 */
export function computeAllDifficultyTargets(fp) {
  const { hasProfile, totalCo2Kg, totalWaterL } = resolveAnnualFootprints(fp);
  const levelsCfg = IMPACT_CONFIG.CHALLENGE_LEVELS.levels;

  const co2Kg = {};
  const waterL = {};
  for (const key of ['easy', 'medium', 'hard', 'hardcore']) {
    const cfg = levelsCfg[key];
    if (!hasProfile) {
      co2Kg[key] = cfg.fallbackCo2Kg;
      waterL[key] = cfg.fallbackWaterL;
    } else {
      co2Kg[key] = Math.max(1, Math.round(totalCo2Kg * cfg.co2Share));
      waterL[key] = Math.max(1, Math.round(totalWaterL * cfg.waterShare));
    }
  }

  return {
    hasProfile,
    totalCo2Kg,
    totalWaterL,
    co2Kg,
    waterL
  };
}

/**
 * Conta i membri registrati unici considerando raccolte, segnalazioni (r.nome || r.utente)
 * e utente attualmente loggato.
 */
export function getCommunityRegisteredCount({ cleanups = [], reports = [], currentUserName = '' } = {}) {
  const allUsers = new Set();
  for (const c of cleanups || []) {
    const name = (String(c?.nome || '').trim() || String(c?.utente || '').trim()).toLowerCase();
    if (name) allUsers.add(name);
  }
  for (const r of reports || []) {
    const name = (String(r?.nome || '').trim() || String(r?.utente || '').trim()).toLowerCase();
    if (name) allUsers.add(name);
  }
  const me = String(currentUserName || '').trim().toLowerCase();
  if (me) allUsers.add(me);
  return Math.max(1, allUsers.size);
}

/**
 * Calcola i due obiettivi separati della Community (CO₂e e Acqua):
 *  - community_co2_target   = target_co2_medium_personale   + (100 * altri_membri_registrati)
 *  - community_water_target = target_acqua_medium_personale + (30000 * altri_membri_registrati)
 */
export function computeCommunityGoals({
  myFootprintProfile = null,
  cleanups = [],
  reports = [],
  currentUserName = ''
} = {}) {
  const memberCount = getCommunityRegisteredCount({ cleanups, reports, currentUserName });
  const otherMembers = Math.max(0, memberCount - 1);
  const myTargets = computeAllDifficultyTargets(myFootprintProfile);

  const co2Kg = Math.round(
    myTargets.co2Kg.medium + IMPACT_CONFIG.COMMUNITY.co2PerMemberKg * otherMembers
  );
  const waterLiters = Math.round(
    myTargets.waterL.medium + IMPACT_CONFIG.COMMUNITY.waterPerMemberL * otherMembers
  );

  return {
    memberCount,
    otherMembers,
    co2Kg,
    waterLiters
  };
}

/* ============================================================================
 * FORMATTER NUMERICI (IT-IT)
 * ============================================================================ */

const fmtInt = new Intl.NumberFormat('it-IT', { maximumFractionDigits: 0, useGrouping: 'always' });
const fmtDec1 = new Intl.NumberFormat('it-IT', { minimumFractionDigits: 0, maximumFractionDigits: 1 });
const fmtDec2 = new Intl.NumberFormat('it-IT', { minimumFractionDigits: 0, maximumFractionDigits: 2 });
const fmtDec3 = new Intl.NumberFormat('it-IT', { minimumFractionDigits: 0, maximumFractionDigits: 3 });
const fmtDec4 = new Intl.NumberFormat('it-IT', { minimumFractionDigits: 0, maximumFractionDigits: 4 });

export function formatInt(n) {
  return fmtInt.format(Math.round(toNonNegativeNumber(n)));
}

export function formatKg(n) {
  const val = toNonNegativeNumber(n);
  if (val > 0 && val < 0.01) {
    return `${fmtDec4.format(val)} kg`;
  }
  if (val > 0 && val < 0.1) {
    return `${fmtDec3.format(val)} kg`;
  }
  return `${fmtDec2.format(val)} kg`;
}

export function formatTonnesOrKgCo2(kgValue) {
  const kg = toNonNegativeNumber(kgValue);
  if (kg >= 1000) {
    return `${fmtDec1.format(kg / 1000)} t CO₂e`;
  }
  return `${fmtInt.format(Math.round(kg))} kg CO₂e`;
}

export function formatCo2(n, { signed = false, unit = 'kg CO₂e' } = {}) {
  const val = toNonNegativeNumber(n);
  const sign = signed && val > 0 ? '−' : '';
  if (val > 0 && val < 0.01) {
    return `${sign}${fmtDec4.format(val)} ${unit}`;
  }
  if (val > 0 && val < 1) {
    return `${sign}${fmtDec3.format(val)} ${unit}`;
  }
  return `${sign}${fmtDec2.format(val)} ${unit}`;
}

export function formatCo2Smart(kgValue, { signed = false } = {}) {
  const absKg = toNonNegativeNumber(kgValue);
  const sign = signed && absKg > 0 ? '−' : '';
  if (absKg === 0) return '0 kg CO₂e';
  if (absKg < 0.01) {
    return `${sign}${fmtDec2.format(absKg * 1000)} g CO₂e`;
  }
  if (absKg < 1) {
    return `${sign}${fmtDec3.format(absKg)} kg CO₂e`;
  }
  return `${sign}${fmtDec2.format(absKg)} kg CO₂e`;
}

export function formatCo2Grams(grams) {
  const g = toNonNegativeNumber(grams);
  if (g >= 1000) {
    return `${fmtDec2.format(g / 1000)} kg CO₂e`;
  }
  return `${fmtDec2.format(g)} g CO₂e`;
}

export function formatLiters(n) {
  const val = toNonNegativeNumber(n);
  if (val >= 10000) {
    return `${fmtDec1.format(val / 1000)}k L`;
  }
  if (val > 0 && val < 10 && Math.abs(val - Math.round(val)) > 0.01) {
    return `${fmtDec1.format(val)} L`;
  }
  return `${fmtInt.format(Math.round(val))} L`;
}

export function formatWaterSmart(litersValue) {
  const absL = toNonNegativeNumber(litersValue);
  if (absL === 0) return '0 L';
  if (absL < 0.9995) {
    return `${fmtDec1.format(absL * 1000)} mL`;
  }
  if (absL >= 10000) {
    return `${fmtDec1.format(absL / 1000)}k L`;
  }
  if (absL < 10) {
    return `${fmtDec1.format(absL)} L`;
  }
  return `${fmtInt.format(Math.round(absL))} L`;
}

export function formatWaterMl(ml) {
  const val = toNonNegativeNumber(ml);
  if (val >= 1000) {
    return `${fmtDec2.format(val / 1000)} L`;
  }
  return `${fmtDec1.format(val)} mL`;
}

export function formatLitersFull(n) {
  const val = toNonNegativeNumber(n);
  if (val > 0 && val < 10 && Math.abs(val - Math.round(val)) > 0.01) {
    return `${fmtDec1.format(val)} litri`;
  }
  return `${fmtInt.format(Math.round(val))} litri`;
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
