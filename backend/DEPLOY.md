# Backend Google Apps Script (clasp)

## Identificativi del progetto

- **Script ID**: `1VAqsl3j3V8mowp28iIMZd5qWt9G_nCLGVTjCah_2RcxhPAOvEvwjvxcM`
- **Deployment ID (fisso)**: `AKfycbyHITFIU4T7I-yoSZ5yT2-qfAMsiRLtLhm7-d_p9VULw4LROudu294I19ekt6PhNyKA`
- **Web App URL (`/exec`)**: `https://script.google.com/macros/s/AKfycbyHITFIU4T7I-yoSZ5yT2-qfAMsiRLtLhm7-d_p9VULw4LROudu294I19ekt6PhNyKA/exec`

## Aggiornamento del backend senza cambiare l'URL `/exec`

Eseguire sempre da `backend/` passando `-i` con il Deployment ID fisso (non eseguire mai `clasp deploy` senza `-i`, altrimenti viene creato un nuovo deployment con un URL diverso):

```powershell
cd backend
npx @google/clasp push
npx @google/clasp deploy -i AKfycbyHITFIU4T7I-yoSZ5yT2-qfAMsiRLtLhm7-d_p9VULw4LROudu294I19ekt6PhNyKA -d "Descrizione modifica"
```

> Su Windows PowerShell, se l'execution policy blocca `npx.ps1`, usare `npx.cmd` al posto di `npx`.

## Credenziali

Il login OAuth di `clasp` salva il token in `~/.clasprc.json`. Eventuali copie locali come `backend/.clasprc.json` o altri file di credenziali sono ignorati dal `.gitignore` nella root del repository.
