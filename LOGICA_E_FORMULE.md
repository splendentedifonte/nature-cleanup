# Logica IA e Formule di Impatto — Natura Pulita

Questo documento riassume in modo chiaro e schematico:
1. Come viene interrogata l'IA (Gemini) e come vengono validati i dati lato backend e frontend.
2. Tutte le formule ambientali usate per calcolare l'impatto dei rifiuti raccolti, l'impronta stimata delle chiamate IA e il bilancio netto.

---

## 1. Analisi foto con IA (Gemini)

Tutta la configurazione IA è isolata nell'oggetto `AI_CONFIG` in cima a [`backend/Codice.js`](backend/Codice.js).

### 1.1 Modello e chiamata API
- **Modello**: `gemini-3.5-flash-lite` (configurabile in `AI_CONFIG.model`).
- **Endpoint**: `https://generativelanguage.googleapis.com/v1beta/models/<model>:generateContent` (con `GEMINI_API_KEY` letta da `PropertiesService.getScriptProperties()`).
- **Parametri generazione**: `temperature: 0`, `responseMimeType: "application/json"`.
- **Multi-foto**: supporta da 1 fino a `8` immagini compresse (`MAX_PHOTOS = 8`, lato lungo max `1000px`, JPEG qualità `0.78`) inviate insieme nello stesso turno multimodale, così il modello somma i rifiuti di tutte le foto evitando doppi conteggi dello stesso mucchio.

### 1.2 Azioni IA supportate e Schema JSON

1. **Analisi Foto (`analyze_photo`)** e **Stima Sacchi chiusi (`estimate_bag`)**:
```json
{
  "contieneRifiuti": true,
  "ambiente": "Bosco/Sentiero",
  "pesoKg": 0.45,
  "plasticaPz": 2,
  "metalloPz": 1,
  "vetroPz": 0,
  "mozziconiPz": 5,
  "indifferenziatoPz": 1,
  "materialiPericolosi": [],
  "descrizione": "breve elenco sintetico in italiano"
}
```
- **`contieneRifiuti`**: booleano (`true` / `false`). Se la foto mostra oggetti che non sono rifiuti (opere d'arte, reperti museali, protesi, persone, animali, paesaggi puliti, interni domestici), il modello imposta `false`, `materialiPericolosi: []` e forza tutti i numeri a `0`.
- **`materialiPericolosi`**: array popolato **solo per pericoli reali e concreti** (vetri rotti/taglienti, siringhe/aghi, batterie/pile, vernici/solventi, liquidi infiammabili/corrosivi, bombole sotto pressione, amianto, RAEE rotti). Sono espressamente vietati falsi allarmi su rifiuti comuni (bottiglie di plastica intatte, lattine integre, carta, mozziconi).
- **`ambiente`**: vincolato esattamente ai 4 valori del selettore in `index.html`: `Bosco/Sentiero`, `Fiume/Lago`, `Mare/Costa`, `Urbano` (oppure `null`).
- **Modalità Sacchi multi-sacco (`estimate_bag`)**: supporta da 1 fino a 10 sacchi nella stessa raccolta (`bags[]`) inviati in **un'unica chiamata IA** (`+1` in `ChiamateIA` per ogni stima); ogni sacco può includere opzionalmente una foto compressa (`imageBase64`, `mimeType`) inviata come `inline_data` etichettata (`Foto Sacco #N`) così l'IA stima in modo più realistico litraggio, peso (specie se `"Non so"`) e ambiente di sfondo, incrociandoli con tipo prevalente e descrizione. Salva `Modalita = "Sacchi"` nella colonna 18 di `Raccolte` (con riepilogo sacchi nelle note).

2. **Analisi Segnalazione (`analyze_report`)**:
```json
{
  "contieneRifiuti": true,
  "descrizione": "quantitativo stimato da recuperare e tipologia dei rifiuti",
  "materialiPericolosi": [],
  "attrezzaturaConsigliata": ["Guanti monouso", "Sacchi pesanti"]
}
```
- L'attrezzatura viene restituita come **array JSON** usando un vocabolario sobrio e proporzionato allineato alle pillole predefinite del frontend (niente attrezzature esagerate per piccoli rifiuti comuni; guanti antitaglio/pinza/stivali/furgone solo per rischi o ingombranti reali).
- Salva le segnalazioni nel foglio dedicato `Segnalazioni` (`ID`, `DataOra`, `Utente`, `Latitudine`, `Longitudine`, `Luogo`, `Descrizione`, `Stato`, `AttrezzaturaConsigliata`, `MaterialiPericolosi`, `ChiamateIA`, `Note`). L'impatto ambientale viene accreditato solo a chi registra la raccolta effettiva.

### 1.3 Gestione Rate Limit (`AI_RATE_LIMIT`) e Validazione deterministica lato server
- **Troppa affluenza / Rate Limit**: `callGeminiApi()` intercetta HTTP `429`/`503`, `RESOURCE_EXHAUSTED`, `"too many requests"`, `"quota exceeded"`, `"overloaded"` e risponde con `{ ok: false, errorCode: "AI_RATE_LIMIT", error: "..." }` in italiano amichevole (mai testo tecnico inglese).
- **Guardia anti-falsi-positivi**: se `contieneRifiuti === false` **oppure** se `descrizione` contiene frasi che indicano assenza di rifiuti (`AI_CONFIG.noWastePatterns`), il server forza `contieneRifiuti = false`, `materialiPericolosi = []` e azzera `pesoKg` e tutti i 5 contatori a `0`.
- **Coerenza zeri e limiti**: ogni contatore è limitato in `[0, 5000]` e `pesoKg` in `[0, 250]`; `normalizeAllowedEnvironment` accetta solo i 4 valori ammessi dell'app (o `null`).

### 1.4 Comportamento lato frontend (`app.js`)
- Se `contieneRifiuti === false`:
  - Mostra un avviso chiaro (`L'IA non ha rilevato rifiuti in questa foto`).
  - Se l'utente aveva già compilato peso o contatori a mano, **non sovrascrive** i dati manuali; se il modulo era vuoto, imposta tutti i campi a `0`.
- Se `ambiente` è valorizzato: seleziona automaticamente il corrispondente radio button in **Tipo di ambiente** (sempre modificabile a mano).

---

## 2. Formule di impatto ambientale e bilancio netto IA

Tutti i coefficienti sono raccolti in un unico oggetto costante `IMPACT_CONFIG` in cima a [`impact.js`](impact.js).

### 2.1 Impatto evitato (rifiuti raccolti)

#### Acqua protetta (litri)
Coefficienti per singolo pezzo (`IMPACT_CONFIG.waterLitersPerPiece`):
| Materiale | Acqua protetta per pezzo |
|---|---|
| Mozziconi | `500 L` |
| Plastica | `25 L` |
| Indifferenziato | `20 L` |
| Metallo | `15 L` |
| Vetro | `5 L` |

Soglia minima a peso (`waterLitersPerKgFloor`): **`120 L / kg`**.

$$\text{Acqua}_{\text{evitata}} = \max\!\left(\sum_m \text{pezzi}_m \cdot w_m,\; \text{round}(\text{peso\_kg} \times 120)\right)$$

#### Bilancio CO₂e (kg CO₂e — con malus indifferenziata)
Coefficienti per singolo pezzo (`IMPACT_CONFIG.co2KgPerPiece`):
| Materiale | CO₂e per pezzo | Segno |
|---|---|---|
| Metallo | `+0,16 kg CO₂e` | Risparmio da riciclo |
| Plastica | `+0,085 kg CO₂e` | Risparmio da riciclo |
| Vetro | `+0,07 kg CO₂e` | Risparmio da riciclo |
| Mozziconi | `+0,005 kg CO₂e` | Rimozione / recupero |
| **Indifferenziato** | **`−0,02 kg CO₂e`** | **Malus smaltimento** (`~50 g × −0,4 kg/kg`) |

- **Soglia minima a peso (solo frazioni riciclabili):** **`+1,8 kg CO₂e / kg`** (`co2KgPerKgFloor`).
- **Malus a peso (indifferenziata / non riciclabile):** **`−0,4 kg CO₂e / kg`** (`co2KgPerKgIndifferenziato`), saldo netto prudenziale tra combustione/smaltimento e parziale recupero energetico.
- Nelle raccolte miste il peso viene ripartito proporzionalmente tra pezzi riciclabili e indifferenziati; nelle raccolte di sola indifferenziata il bilancio CO₂e risulta negativo (mentre l'acqua protetta resta sempre positiva, perché rimuovere il rifiuto dalla natura evita contaminazione). Il segno (`+` / `−`) è sempre mostrato in chiaro ovunque.

### 2.2 Equivalenze concrete (`IMPACT_CONFIG.equivalences`)
- **Bottiglie PET equivalenti (0,5 L)**: `max(plasticaPz, round(peso_kg / 0,03))`
- **Docce medie protette**: `round(acqua_L / 50)`
- **Vasche da bagno protette**: `round(acqua_L / 150)`
- **Km in auto evitati**: `round(co2_kg / 0,12)`
- **Alberi equivalenti / anno**: `round_1(co2_kg / 22)`

### 2.3 Impronta stimata della singola analisi IA (`IMPACT_CONFIG.aiCallFootprint`)
Stima prudenziale e indicativa da letteratura/benchmark pubblici per **1 foto analizzata** con modello multimodale leggero (Gemini Flash Lite), comprensiva di inferenza e overhead data center (PUE/WUE):
- **Energia**: `0,5 Wh` / foto analizzata
- **CO₂**: `0,25 g CO₂e` (`0,00025 kg CO₂e`) / foto analizzata
- **Acqua**: `1,5 mL` (`0,0015 L`) / foto analizzata

Il numero totale di foto analizzate con IA per ogni raccolta viene salvato nella colonna `ChiamateIA` del foglio `Raccolte` (con fallback automatico a `0` per inserimenti manuali o record storici precedenti).

### 2.4 Bilancio netto (mostrato in chiaro nell'app)
$$\text{Bilancio Netto CO}_2 = \text{CO}_{2,\text{evitata}} - \frac{\text{ChiamateIA} \times 0.25}{1000}\;[\text{kg CO}_2\text{e}]$$

$$\text{Bilancio Netto Acqua} = \text{Acqua}_{\text{evitata}} - \frac{\text{ChiamateIA} \times 1.5}{1000}\;[\text{L}]$$

> Esempio concreto: raccogliere anche solo **1 bottiglia di plastica** (`~85 g CO₂`, `25 L acqua`) compensa circa **340 analisi foto IA** in termini di CO₂ e oltre **16.000 analisi IA** in termini d'acqua.

---

## 3. Modulo "La mia impronta annuale" (privato, ibrido deterministico + IA)

Il profilo di impronta annuale è salvato nel foglio dedicato **`ProfiloImpatto`** (`Utente | DataAggiornamento | TotaleCO2eKgAnno | QuotaCompensabileKgAnno | ProfiloJSON | UltimeNote | ChiamateIA`), con **1 sola riga per utente** accessibile esclusivamente previa verifica di `nome + password/pin` e mai condivisa nella vista Community.

### 3.1 Coefficienti deterministici dei fondamentali (`IMPACT_CONFIG.annualFootprint` in `impact.js`)

| Ambito | Scelta | Coefficiente |
|---|---|---|
| **Dieta** | Onnivora media / Poca carne / Vegetariana / Vegana | `2.100` / `1.550` / `1.250` / `950 kg CO₂e/anno` |
| **Spostamenti** | Auto / Moto / Elettrica-Ibrida / Mezzi pubblici / Bici-Piedi | `0,17` / `0,11` / `0,08` / `0,045` / `0 kg CO₂e/km` ($\times \text{km/sett.} \times 52$) |
| **Voli aerei** | 0 voli / 1–2 corto raggio / 3+ o lungo raggio | `0` / `550` / `1.800 kg CO₂e/anno` |
| **Energia & riscaldamento casa** | Basso / Medio / Alto | `750` / `1.350` / `2.200 kg CO₂e/anno` |

### 3.2 Scomposizione IA, aggiornamento incrementale e giro di chiarimento
- **Prima compilazione (`estimate_footprint`):** i fondamentali vengono calcolati in locale (`0` chiamate IA se il campo libero è vuoto). Se l'utente descrive hobby, acquisti o abitudini extra, `gemini-3.5-flash-lite` scompone il testo in singole voci (`nome`, `co2KgAnno`, `notaBreve`) separando **`vociGeneraliExtra`** dalla **`vociCompensabili`** (quota hobby & extra confrontata con la barra di avanzamento rispetto alla CO₂ netta risparmiata dalle proprie raccolte nell'anno corrente).
- **Aggiornamento incrementale (`update_footprint_with_note`):** invia all'IA il **`ProfiloJSON` precedente + la nuova nota**. Il modello aggiorna o aggiunge solo le voci coinvolte (senza azzerare né reinventare il resto) e restituisce il nuovo JSON completo con un `riepilogoModifiche` di 1–2 righe e la variazione in `kg CO₂e/anno`.
- **Controllo sufficienza dati (no chat):** se mancano dati essenziali di ordine di grandezza, l'IA risponde con `datiSufficienti: false` e al massimo 3 `domandeChiarimento` concrete. Il backend **non salva e non sovrascrive** il profilo, il frontend lascia il testo originale nella textarea e propone **`Riprova con il testo aggiornato`** oppure **`Salva comunque con stima media`** (`forceEstimate: true`). Ogni chiamata IA rispetta la gestione `AI_RATE_LIMIT` e aggiorna `ChiamateIA` in `ProfiloImpatto`.
