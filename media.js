/**
 * Estrazione metadati EXIF (GPS e Data/Ora originale) prima della compressione,
 * compressione immagine client-side (max 1000px lato lungo, JPEG 0.8),
 * e geolocalizzazione fallback via browser.
 */

const MAX_LONG_EDGE = 1000;
const JPEG_QUALITY = 0.78;
export const MAX_PHOTOS = 8;

/**
 * Estrae Latitudine, Longitudine e Data/Ora originale dal file foto originale
 * tramite la libreria exifr caricata da CDN.
 */
async function extractExifMetadata(file) {
  const empty = {
    lat: null,
    lng: null,
    timestamp: null,
    hasGps: false,
    hasDate: false
  };

  if (!window.exifr) {
    return empty;
  }

  try {
    const parsed = await window.exifr.parse(file, {
      gps: true,
      exif: true,
      tiff: true
    });

    if (!parsed) return empty;

    let lat = typeof parsed.latitude === 'number' && Number.isFinite(parsed.latitude)
      ? parsed.latitude
      : null;
    let lng = typeof parsed.longitude === 'number' && Number.isFinite(parsed.longitude)
      ? parsed.longitude
      : null;

    if ((lat === null || lng === null) && typeof window.exifr.gps === 'function') {
      const gps = await window.exifr.gps(file).catch(() => null);
      if (gps && Number.isFinite(gps.latitude) && Number.isFinite(gps.longitude)) {
        lat = gps.latitude;
        lng = gps.longitude;
      }
    }

    const rawDate = parsed.DateTimeOriginal || parsed.CreateDate || parsed.ModifyDate || null;
    let timestamp = null;
    if (rawDate instanceof Date && !Number.isNaN(rawDate.getTime())) {
      timestamp = rawDate.toISOString();
    } else if (typeof rawDate === 'string') {
      // Gestisce formato EXIF "YYYY:MM:DD HH:MM:SS"
      const normalized = rawDate.replace(/^(\d{4}):(\d{2}):(\d{2})/, '$1-$2-$3');
      const d = new Date(normalized);
      if (!Number.isNaN(d.getTime())) {
        timestamp = d.toISOString();
      }
    }

    return {
      lat: lat !== null ? Number(lat.toFixed(6)) : null,
      lng: lng !== null ? Number(lng.toFixed(6)) : null,
      timestamp,
      hasGps: lat !== null && lng !== null,
      hasDate: timestamp !== null
    };
  } catch (err) {
    console.warn('Estrazione EXIF non riuscita:', err);
    return empty;
  }
}

/**
 * Decodifica immagine rispettando l'orientamento EXIF e la comprime
 * a max 1000px sul lato lungo in formato JPEG qualità 0.8.
 */
async function compressImage(file) {
  let bitmap = null;
  let imgElement = null;
  let objectUrl = null;

  try {
    let srcWidth;
    let srcHeight;

    if (typeof createImageBitmap === 'function') {
      try {
        try {
          bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
        } catch {
          bitmap = await createImageBitmap(file);
        }
        srcWidth = bitmap.width;
        srcHeight = bitmap.height;
      } catch {
        bitmap = null;
      }
    }

    if (!bitmap) {
      objectUrl = URL.createObjectURL(file);
      imgElement = await new Promise((resolve, reject) => {
        const img = new Image();
        img.onload = () => resolve(img);
        img.onerror = () => reject(new Error('Impossibile leggere il file immagine.'));
        img.src = objectUrl;
      });
      srcWidth = imgElement.naturalWidth;
      srcHeight = imgElement.naturalHeight;
    }

    const longEdge = Math.max(srcWidth, srcHeight);
    const scale = longEdge > MAX_LONG_EDGE ? MAX_LONG_EDGE / longEdge : 1;
    const width = Math.max(1, Math.round(srcWidth * scale));
    const height = Math.max(1, Math.round(srcHeight * scale));

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;

    const ctx = canvas.getContext('2d', { alpha: false });
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, width, height);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';

    if (bitmap) {
      ctx.drawImage(bitmap, 0, 0, width, height);
    } else {
      ctx.drawImage(imgElement, 0, 0, width, height);
    }

    const mimeType = 'image/jpeg';
    const dataUrl = canvas.toDataURL(mimeType, JPEG_QUALITY);
    const base64 = dataUrl.split(',')[1] || '';
    const sizeKB = Math.max(1, Math.round((base64.length * 3) / 4 / 1024));

    return {
      dataUrl,
      base64,
      mimeType,
      width,
      height,
      sizeKB
    };
  } finally {
    if (bitmap && typeof bitmap.close === 'function') {
      bitmap.close();
    }
    if (objectUrl) {
      URL.revokeObjectURL(objectUrl);
    }
  }
}

/**
 * Elabora una foto caricata: prima estrae gli EXIF originali, poi comprime.
 */
export async function processPhotoFile(file) {
  const isImageByType = Boolean(file?.type && file.type.startsWith('image/'));
  const isImageByName = Boolean(file?.name && /\.(jpe?g|png|webp|gif|heic|heif|bmp)$/i.test(file.name));
  if (!file || (!isImageByType && !isImageByName)) {
    throw new Error('Seleziona un file immagine valido (JPEG, PNG, WebP o HEIC supportato).');
  }

  // 1. Estrai EXIF dal file originale PRIMA della compressione
  const exif = await extractExifMetadata(file);

  // 2. Comprimi per l'invio all'IA e al backend
  const compressed = await compressImage(file);

  return {
    ...compressed,
    exif
  };
}

/**
 * Ottiene la posizione corrente dal GPS del dispositivo come fallback.
 */
export function getBrowserLocation() {
  return new Promise((resolve, reject) => {
    if (!('geolocation' in navigator)) {
      reject(new Error('Geolocalizzazione non supportata da questo browser.'));
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        resolve({
          lat: Number(pos.coords.latitude.toFixed(6)),
          lng: Number(pos.coords.longitude.toFixed(6)),
          accuracy: Math.round(pos.coords.accuracy || 0)
        });
      },
      (err) => {
        const messages = {
          1: 'Permesso posizione negato dal browser. Sbloccalo dalle impostazioni del browser oppure usa "Cerca luogo" o "Scegli su mappa".',
          2: 'Segnale GPS non disponibile al momento. Riprova o seleziona il punto manualmente.',
          3: 'Tempo scaduto nella ricerca GPS. Riprova all’aperto o imposta il punto sulla mappa.'
        };
        const wrapped = new Error(messages[err.code] || 'Impossibile ottenere la posizione GPS.');
        wrapped.geoCode = err.code;
        wrapped.isPermissionDenied = err.code === 1;
        reject(wrapped);
      },
      {
        enableHighAccuracy: true,
        timeout: 12000,
        maximumAge: 30000
      }
    );
  });
}

/**
 * Formatta un oggetto Date o ISO string per un input datetime-local (ora locale).
 */
export function toDatetimeLocalValue(isoOrDate = new Date()) {
  const d = isoOrDate instanceof Date ? isoOrDate : new Date(isoOrDate);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
