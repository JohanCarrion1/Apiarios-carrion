import { auth } from './firebase';

const env = import.meta.env;

export const CLOUDINARY_CLOUD_NAME: string = env.VITE_CLOUDINARY_CLOUD_NAME || '';

/** Preset unsigned de las fotos de inspecciones. */
export const CLOUDINARY_UPLOAD_PRESET: string = env.VITE_CLOUDINARY_UPLOAD_PRESET || '';

export const CLOUDINARY_PRODUCTS_UPLOAD_PRESET: string =
  env.VITE_CLOUDINARY_PRODUCTS_UPLOAD_PRESET || CLOUDINARY_UPLOAD_PRESET;

export const CLOUDINARY_INSPECTIONS_FOLDER = 'inspections';
export const CLOUDINARY_PRODUCTS_FOLDER = 'productos';

export const MAX_CLOUDINARY_FILE_MB = 10;

export const CLOUDINARY_UPLOAD_URL = `https://api.cloudinary.com/v1_1/${CLOUDINARY_CLOUD_NAME}/image/upload`;

/** Prefijo de las URLs de descarga de Firebase Storage. */
const FIREBASE_STORAGE_URL_PREFIX = 'https://firebasestorage.googleapis.com/';

/** true si la URL apunta al bucket de Firebase Storage. */
export const isFirebaseStorageUrl = (url: string): boolean =>
  url.trim().toLowerCase().startsWith(FIREBASE_STORAGE_URL_PREFIX);

/** Preset unsigned que corresponde a una carpeta de destino. */
export const uploadPresetForFolder = (folder: string): string =>
  folder === CLOUDINARY_PRODUCTS_FOLDER ? CLOUDINARY_PRODUCTS_UPLOAD_PRESET : CLOUDINARY_UPLOAD_PRESET;

const assertConfigured = (folder: string): void => {
  if (!CLOUDINARY_CLOUD_NAME) {
    throw new Error('Falta la configuración de Cloudinary (VITE_CLOUDINARY_CLOUD_NAME).');
  }
  if (!uploadPresetForFolder(folder)) {
    throw new Error(
      `Falta el upload preset de Cloudinary para la carpeta "${folder}" (VITE_CLOUDINARY_UPLOAD_PRESET).`
    );
  }
};

// Cualquier URL de entrega de Cloudinary vale (si la variable del cloud no cargó, no hay que borrar las fotos).
const isCloudinaryDeliveryUrl = (url: string): boolean =>
  url.trim().toLowerCase().startsWith('https://res.cloudinary.com/');

export function normalizeProductImageUrl(url: string | null | undefined): string {
  const raw = (url || '').trim();
  if (!raw) return '';
  if (raw.startsWith('data:')) return raw;
  if (raw.startsWith('/')) return raw;
  if (isFirebaseStorageUrl(raw)) return raw;
  if (isCloudinaryDeliveryUrl(raw)) return getOptimizedImageUrl(raw);
  if (!/^https?:\/\//i.test(raw)) return '';
  console.warn(
    `[CLOUDINARY] Se ignora la imagen externa "${raw.slice(0, 80)}" y se usa el placeholder local.`
  );
  return '';
}

const assertUploadable = (file: File): void => {
  if (!file || !file.type.startsWith('image/')) {
    throw new Error('Solo se permiten archivos de imagen.');
  }
  if (file.size > MAX_CLOUDINARY_FILE_MB * 1024 * 1024) {
    throw new Error(`La imagen "${file.name}" es demasiado grande (máximo ${MAX_CLOUDINARY_FILE_MB}MB).`);
  }
};

/** Texto seguro para nombre de carpeta/etiqueta de Cloudinary (sin espacios ni símbolos raros). */
const limpiarSegmento = (t: string): string =>
  t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().replace(/[^A-Za-z0-9_-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40);

/** yyyy-MM-dd en hora local (Perú), no UTC. */
const fechaLocal = (d: Date = new Date()): string =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

export interface UploadOptions {
  /** Código de la colmena, núcleo o fecundador (el "hexágono"): crea una carpeta propia. */
  unidad?: string;
}

/** Uid del usuario con sesión; las fotos de cada usuario van en su propia carpeta. */
const uidActual = (): string => limpiarSegmento(auth?.currentUser?.uid ?? '') || 'sin-sesion';

/**
 * Carpeta de destino en Cloudinary (una por usuario, luego por unidad y día):
 *  - usuarios/{uid}/inspections/C-01/2026-10-26
 *  - usuarios/{uid}/asistente-ia/2026-10-26
 *  - productos  (catálogo de la tienda, compartido)
 */
export const carpetaDestino = (
  folder: string,
  unidad?: string,
  fecha: string = fechaLocal(),
  uid: string = uidActual()
): string => {
  if (folder === CLOUDINARY_PRODUCTS_FOLDER) return folder;
  const u = unidad ? limpiarSegmento(unidad) : '';
  const base = `usuarios/${uid}/${folder}`;
  return u ? `${base}/${u}/${fecha}` : `${base}/${fecha}`;
};

export async function uploadImage(
  file: File,
  folder: string = CLOUDINARY_INSPECTIONS_FOLDER,
  opciones: UploadOptions = {}
): Promise<string> {
  assertUploadable(file);

  let payload: Blob = file;
  let fileName = file.name;
  try {
    const compressed = await compressImage(file);
    if (compressed !== file) {
      payload = compressed;
      fileName = file.name.replace(/\.[a-z0-9]+$/i, '') + '.jpg';
    }
  } catch (err) {
    console.warn('[FOTOS] Compresión omitida, se sube el original:', err);
  }

  // Las fotos se guardan solo en Cloudinary, ordenadas por unidad (hexágono) y fecha.
  assertConfigured(folder);

  const form = new FormData();
  form.append('file', payload, fileName);
  form.append('upload_preset', uploadPresetForFolder(folder));
  const fecha = fechaLocal();
  form.append('folder', carpetaDestino(folder, opciones.unidad, fecha));
  // Etiquetas para buscar en Cloudinary por unidad o por día.
  const etiquetas = [limpiarSegmento(folder), fecha];
  if (folder !== CLOUDINARY_PRODUCTS_FOLDER) etiquetas.push(`usuario-${uidActual()}`);
  if (opciones.unidad) etiquetas.push(limpiarSegmento(opciones.unidad));
  form.append('tags', etiquetas.filter(Boolean).join(','));

  let res: Response;
  try {
    res = await fetch(CLOUDINARY_UPLOAD_URL, { method: 'POST', body: form });
  } catch {
    throw new Error('Error de conexión al subir la foto. Verifica tu internet e inténtalo de nuevo.');
  }

  const data = (await res.json().catch(() => null)) as
    | { secure_url?: string; error?: { message?: string } }
    | null;

  if (!res.ok) {
    const detail = data?.error?.message || `HTTP ${res.status}`;
    throw new Error(`Cloudinary rechazó la foto: ${detail}`);
  }
  if (!data?.secure_url) {
    throw new Error('Cloudinary respondió sin la URL de la foto.');
  }
  return data.secure_url;
}

const CLOUDINARY_UPLOAD_URL_RE = /^(https?:\/\/res\.cloudinary\.com\/[^/]+\/(?:image|video|raw)\/upload\/)(.*)$/;
const VERSION_SEGMENT_RE = /^v\d+$/;

export function getOptimizedImageUrl(url: string): string {
  if (!url || !/^https?:\/\//.test(url)) return url;
  if (url.includes('q_auto') || url.includes('f_auto')) return url;

  const match = url.match(CLOUDINARY_UPLOAD_URL_RE);
  if (!match) return url;

  const [, prefix, rest] = match;
  const segments = rest.split('/');

  if (VERSION_SEGMENT_RE.test(segments[0])) {
    // URL sin transformaciones: se antepone el bloque nuevo.
    segments.unshift('q_auto,f_auto');
  } else if (segments.slice(1).some((s) => VERSION_SEGMENT_RE.test(s))) {
    segments[0] = `${segments[0]},q_auto,f_auto`;
  } else {
    // Sin versión ni transformaciones (URL de api.cloudinary.com o similar).
    segments.unshift('q_auto,f_auto');
  }

  return prefix + segments.join('/');
}

export async function compressImage(file: File, quality: number = 0.8): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  try {
    const canvas = document.createElement('canvas');
    canvas.width = bitmap.width;
    canvas.height = bitmap.height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('No se pudo crear el contexto del canvas');
    ctx.drawImage(bitmap, 0, 0);

    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, 'image/jpeg', quality)
    );
    if (!blob || blob.size >= file.size) return file;
    return blob;
  } finally {
    bitmap.close();
  }
}
