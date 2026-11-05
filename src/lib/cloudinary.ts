import { auth } from './firebase';
import { USA_SUPABASE } from './backend';
import { subirFotoSupabase, miniaturaSupabase, esUrlFotoSupabase } from './fotosSupabase';

const env = import.meta.env;

export const CLOUDINARY_CLOUD_NAME: string = env.VITE_CLOUDINARY_CLOUD_NAME || '';

export const CLOUDINARY_UPLOAD_PRESET: string = env.VITE_CLOUDINARY_UPLOAD_PRESET || '';

export const CLOUDINARY_PRODUCTS_UPLOAD_PRESET: string =
  env.VITE_CLOUDINARY_PRODUCTS_UPLOAD_PRESET || CLOUDINARY_UPLOAD_PRESET;

export const CLOUDINARY_INSPECTIONS_FOLDER = 'inspections';
export const CLOUDINARY_PRODUCTS_FOLDER = 'productos';

export const MAX_CLOUDINARY_FILE_MB = 10;

const UPLOAD_TIMEOUT_MS = 60_000;

export const CLOUDINARY_UPLOAD_URL = `https://api.cloudinary.com/v1_1/${CLOUDINARY_CLOUD_NAME}/image/upload`;

const FIREBASE_STORAGE_URL_PREFIX = 'https://firebasestorage.googleapis.com/';

export const isFirebaseStorageUrl = (url: string): boolean =>
  url.trim().toLowerCase().startsWith(FIREBASE_STORAGE_URL_PREFIX);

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

const limpiarSegmento = (t: string): string =>
  t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().replace(/[^A-Za-z0-9_-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40);

const fechaLocal = (d: Date = new Date()): string =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

export interface UploadOptions {
  unidad?: string;
}

const uidActual = (): string => limpiarSegmento(auth?.currentUser?.uid ?? '') || 'sin-sesion';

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

  if (USA_SUPABASE && folder !== CLOUDINARY_PRODUCTS_FOLDER) {
    const uid = auth?.currentUser?.uid;
    if (!uid) throw new Error('Inicia sesión para subir fotos.');
    const u = opciones.unidad ? limpiarSegmento(opciones.unidad) : '';
    const carpeta = [limpiarSegmento(folder), u, fechaLocal()].filter(Boolean).join('/');
    return subirFotoSupabase(payload, carpeta, uid);
  }

  assertConfigured(folder);

  const form = new FormData();
  form.append('file', payload, fileName);
  form.append('upload_preset', uploadPresetForFolder(folder));
  const fecha = fechaLocal();
  form.append('folder', carpetaDestino(folder, opciones.unidad, fecha));
  const etiquetas = [limpiarSegmento(folder), fecha];
  if (folder !== CLOUDINARY_PRODUCTS_FOLDER) etiquetas.push(`usuario-${uidActual()}`);
  if (opciones.unidad) etiquetas.push(limpiarSegmento(opciones.unidad));
  form.append('tags', etiquetas.filter(Boolean).join(','));

  let res: Response;
  const control = new AbortController();
  const limite = setTimeout(() => control.abort(), UPLOAD_TIMEOUT_MS);
  try {
    res = await fetch(CLOUDINARY_UPLOAD_URL, { method: 'POST', body: form, signal: control.signal });
  } catch (err) {
    if ((err as { name?: string })?.name === 'AbortError') {
      throw new Error('La foto tardó demasiado en subir. Revisa tu señal e inténtalo de nuevo.');
    }
    throw new Error('Error de conexión al subir la foto. Verifica tu internet e inténtalo de nuevo.');
  } finally {
    clearTimeout(limite);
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
    segments.unshift('q_auto,f_auto');
  } else if (segments.slice(1).some((s) => VERSION_SEGMENT_RE.test(s))) {
    segments[0] = `${segments[0]},q_auto,f_auto`;
  } else {
    segments.unshift('q_auto,f_auto');
  }

  return prefix + segments.join('/');
}

const MAX_LADO_PX = 2560;

export async function compressImage(file: File, quality: number = 0.9): Promise<Blob> {
  let bitmap = await createImageBitmap(file);
  try {
    const mayor = Math.max(bitmap.width, bitmap.height);
    const escala = mayor > MAX_LADO_PX ? MAX_LADO_PX / mayor : 1;
    const ancho = Math.max(1, Math.round(bitmap.width * escala));
    const alto = Math.max(1, Math.round(bitmap.height * escala));
    const canvas = document.createElement('canvas');
    canvas.width = ancho;
    canvas.height = alto;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('No se pudo crear el contexto del canvas');
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(bitmap, 0, 0, ancho, alto);
    bitmap.close();
    bitmap = null as unknown as ImageBitmap;

    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, 'image/jpeg', quality)
    );
    canvas.width = 0;
    canvas.height = 0;
    if (!blob || (escala === 1 && blob.size >= file.size)) return file;
    return blob;
  } finally {
    bitmap?.close?.();
  }
}

export function getThumbnailUrl(url: string): string {
  if (esUrlFotoSupabase(url)) return miniaturaSupabase(url);
  if (!url || !/^https?:\/\//.test(url)) return url;
  const optimizada = getOptimizedImageUrl(url);
  const match = optimizada.match(CLOUDINARY_UPLOAD_URL_RE);
  if (!match) return optimizada;
  const [, prefix, rest] = match;
  if (rest.includes('w_480')) return optimizada;
  return `${prefix}${rest.replace('q_auto,f_auto', 'c_limit,w_480,q_auto,f_auto')}`;
}
