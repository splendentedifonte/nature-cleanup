# Logica IA, Coefficienti e Formule di Impatto — Natura Pulita

Questo documento descrive l'unica fonte di verità (`IMPACT_CONFIG` in [`impact.js`](impact.js), rispecchiata in [`backend/Codice.js`](backend/Codice.js)) per tutti i calcoli ambientali, Quick Add, fallback sacchi, prompt Gemini, impronta annuale e obiettivi di sfida/Community.

---

## 1. Principi architetturali
1. **Unica fonte di verità (`IMPACT_CONFIG`)**: tutte le 6 categorie, i pesi unitari medi, i coefficienti CO₂e e acqua grigia, le densità offline dei sacchi, i fattori di impronta e i livelli di sfida vivono in `IMPACT_CONFIG`.
2. **Doppia metrica separata**:
   - **CO₂e evitata (`kg`, sempre `>= 0`)** — solo dalle frazioni riciclabili (`plastica`, `alluminio`, `altro_metallo`, `vetro`). Nessun malus sull'indifferenziato.
   - **Acqua grigia protetta (`L`, sempre `>= 0`)** — contaminazione potenziale evitata solo da `mozziconi` e `plastica`.
3. **Nessuna sottrazione del costo IA** dai totali personali, dalle equivalenze né dalle barre di avanzamento.
4. **Ricalcolo sempre lato client dai dati grezzi**: il Foglio Google salva pezzi e kg per ciascuna delle 6 categorie (con precisione a 4 decimali e senza clamp minimo `0.01 kg`); in lettura `api.js` ricalcola sempre CO₂e e acqua grigia tramite `calculateImpact()`, ignorando eventuali totali storici precalcolati.

---

## 2. Le 6 categorie e i coefficienti unitari (`IMPACT_CONFIG`)

| Categoria | CO₂e evitata (`kg CO₂e / kg`) | Acqua grigia protetta |
| :--- | :--- | :--- |
| `plastica` | `1.3` | `850 L / kg` |
| `alluminio` | `9.0` | `0` |
| `altro_metallo` (acciaio/ferro/banda stagnata) | `1.8` | `0` |
| `vetro` | `0.3` | `0` |
| `mozziconi` | `0` | `50 L / pezzo` |
| `indifferenziato` | `0` (nessun malus) | `0` |

- **Retrocompatibilità colonna storica `MetalloPz`**: mappata su `LEGACY_METALLO_CATEGORY = 'altro_metallo'` in lettura sui vecchi record senza breakdown `alluminio` / `altro_metallo`.

### Risoluzione dei pesi per categoria
1. Se il record ha già i **kg espliciti per categoria** (es. Quick Add, stima IA, fallback sacchi), si usano direttamente.
2. Se ha solo **pezzi** (`peso_kg === 0`), si calcola `kg_cat[i] = pezzi[i] * peso_medio_cat[i]`.
3. Se ha **pezzi + peso totale misurato** senza breakdown kg: si calcolano i pesi teorici `p[i] = pezzi[i] * peso_medio_cat[i]` e si ripartisce `peso_kg` in proporzione a `p[i] / sum(p)` (mai per numero di pezzi; nessuna divisione per zero se `sum(p) === 0`).

### Formule finali per raccolta
- `co2_evitata_kg = (kg_plastica * 1.3) + (kg_alluminio * 9.0) + (kg_altro_metallo * 1.8) + (kg_vetro * 0.3)`
- `acqua_protetta_l = (pezzi_mozziconi * 50) + (kg_plastica * 850)` (se `pezzi_mozziconi === 0` e `kg_mozziconi > 0`, stima `kg_mozziconi / 0.0003` solo ai fini del calcolo acqua).

---

## 3. Pesi unitari condivisi (`UNIT_WEIGHTS_KG`) e Quick Add

| Voce Quick Add | Peso unitario (`kg`) | Categoria | Effetto per 1 pezzo |
| :--- | :--- | :--- | :--- |
| Mozzicone | `0.0003` | `mozziconi` | `50 L`, `0 kg CO₂e` |
| Plastica piccola | `0.004` | `plastica` | `3.4 L`, `0.0052 kg CO₂e` |
| Bottiglia PET | `0.020` | `plastica` | `17 L`, `0.026 kg CO₂e` |
| Lattina alluminio | `0.015` | `alluminio` | `0 L`, `0.135 kg CO₂e` |
| Bottiglia vetro | `0.250` | `vetro` | `0 L`, `0.075 kg CO₂e` |
| Cartaccia | `0.004` | `indifferenziato` | `0 L`, `0 kg CO₂e` |
| Indifferenziato | `0.050` | `indifferenziato` | `0 L`, `0 kg CO₂e` |

---

## 4. Sacchi, prompt Gemini e fallback offline
- **Preset volumi sacchi**: `10 L`, `30 L`, `60 L`, `110 L`.
- **Prompt Gemini** (`backend/Codice.js`): iniettano dinamicamente `UNIT_WEIGHTS_KG` e `BAG_AI_DENSITY_RANGES` via template string e richiedono JSON con pezzi (`*Pz`) e pesi (`*Kg`) per tutte le 6 categorie, distinguendo `alluminio` (lattine sfuse `0.025–0.035 kg/L` vs schiacciate `0.06–0.10 kg/L`) da `altro_metallo` (`0.08–0.10 kg/L`).
- **Fallback locale offline** (solo se l'IA fallisce e manca peso da bilancia): `plastica 0.035`, `alluminio 0.030`, `altro_metallo 0.090`, `vetro 0.400`, `indifferenziato 0.090 kg/L`. Il peso misurato con bilancia ha sempre la precedenza.
- **Avviso plausibilità**: avviso in UI e conferma prima del salvataggio se un singolo sacco supera `25 kg`.
- **Foto lato client (`media.js`)**: ridimensionamento automatico a max `1000 px` lato lungo (JPEG qualità `0.78`) prima dell'invio all'IA.
- **Campo "Tipo di ambiente"**: rimosso da form, calcoli e card (eventuali valori storici sul Foglio vengono ignorati senza errori).

---

## 5. Stima chiamate IA (riquadro informativo separato)
Stima orientativa prudenziale unificata per singola chiamata IA (tarata su analisi con foto, **mai sottratta** dai totali né dalle barre):
- **Energia**: `1.5 Wh`
- **CO₂e**: `0.00075 kg` (`0.75 g CO₂e` ≈ `4.4 m` in auto a `0.17 kg CO₂e/km`)
- **Acqua di raffreddamento/processo**: `0.0045 L` (`4.5 mL`, distinta dall'acqua grigia protetta)

---

## 6. "La mia impronta", livelli di sfida e Community
- **Impronta CO₂e annuale (`kg CO₂e/anno`)**:
  - Dieta: `2100` / `1550` / `1250` / `950`
  - Trasporti (`km/sett * 52 * fattore`): auto `0.17`, moto `0.11`, elettrica/ibrida `0.08`, mezzi `0.045`, bici/piedi `0`
  - Voli: `0` / `550` / `1800` / `4000` (`2+ lungo raggio`)
  - Energia casa (per persona): `750` / `1350` / `2200`
  - Quota fissa media beni, servizi e infrastrutture: `+1800 kg CO₂e/anno`
- **Indice convenzionale di impronta idrica grigia (`L/anno`)**:
  - Dieta: `185000` / `145000` / `110000` / `90000`
  - Energia casa (per persona): `10000` / `15000` / `25000`
- **Livelli di sfida su 2 tracce indipendenti (Fiume = Acqua grigia; barra dedicata = CO₂e)**:
  - Easy (Axolotl): `0.5%` CO₂e (fallback `35 kg`) · `5%` Acqua (fallback `10000 L`)
  - Medium (Vaquita): `1.5%` CO₂e (fallback `105 kg`) · `15%` Acqua (fallback `30000 L`)
  - Hard (Ibis eremita): `5%` CO₂e (fallback `350 kg`) · `40%` Acqua (fallback `80000 L`)
  - Hardcore (Pangolino): `100%` CO₂e (fallback `7000 kg`) · `100%` Acqua (fallback `200000 L`)
- **Obiettivi Community (separati)**:
  - `community_co2_target = target_co2_medium_personale + 100 * altri_membri_registrati`
  - `community_water_target = target_acqua_medium_personale + 30000 * altri_membri_registrati`

---

## 7. Equivalenze visive
- **Bottiglie PET (~20 g)**: `Math.round(kg_plastica / 0.020)` (solo su `kg_plastica`).
- **Volume equivalente acqua**: `vasche = acqua / 150`; se `vasche >= 2` → `Math.round(vasche)` vasche, altrimenti `Math.round(acqua / 50)` docce.
- **Km in auto evitati**: `Math.round(co2_evitata_kg / 0.17)`.
