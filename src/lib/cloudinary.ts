import { ref, uploadBytes, getDownloadURL } from 'firebase/storage';
import { storage } from './firebase';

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

/**
 * Sube la foto al bucket de Firebase Storage y devuelve su URL de descarga.
 * Es el destino principal: las fotos quedan consolidadas en Firebase.
 */
const subirAFirebase = async (payload: Blob, fileName: string, folder: string): Promise<string> => {
  if (!storage) throw new Error('Firebase Storage no está inicializado.');
  const contentType = (payload instanceof File && payload.type) || 'image/jpeg';
  const nombre = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}-${fileName}`;
  const referencia = ref(storage, `fotos/${folder}/${nombre}`);
  await uploadBytes(referencia, payload, { contentType });
  return await getDownloadURL(referencia);
};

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

const isCloudinaryDeliveryUrl = (url: string): boolean =>
  !!CLOUDINARY_CLOUD_NAME &&
  url.trim().toLowerCase().startsWith(`https://res.cloudinary.com/${CLOUDINARY_CLOUD_NAME.toLowerCase()}/`);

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

export async function uploadImage(file: File, folder: string = CLOUDINARY_INSPECTIONS_FOLDER): Promise<string> {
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

  // 1) Firebase Storage: destino principal (todo queda en Firebase).
  try {
    return await subirAFirebase(payload, fileName, folder);
  } catch (err) {
    console.warn('[FOTOS] Firebase Storage no disponible, se intenta Cloudinary:', err);
  }

  // 2) Respaldo: Cloudinary (mientras el bucket no exista o Storage falle).
  assertConfigured(folder);

  const form = new FormData();
  form.append('file', payload, fileName);
  form.append('upload_preset', uploadPresetForFolder(folder));
  form.append('folder', folder);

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
