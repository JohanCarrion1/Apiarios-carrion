import { auth } from './authSupabaseShim';
import { subirFotoSupabase, miniaturaSupabase, esUrlFotoSupabase, rutaFotoSupabase, esRutaCatalogo } from './fotosSupabase';

export const CARPETA_INSPECCIONES = 'inspections';
export const CARPETA_PRODUCTOS = 'productos';

export const MAX_FOTO_MB = 100;

const esUrlCloudinaryAntigua = (url: string): boolean =>
  url.trim().toLowerCase().startsWith('https://res.cloudinary.com/');

export function normalizeProductImageUrl(url: string | null | undefined): string {
  const raw = (url || '').trim();
  if (!raw) return '';
  if (raw.startsWith('data:')) return raw;
  if (raw.startsWith('/')) return raw;
  const ruta = rutaFotoSupabase(raw);
  if (ruta) return esRutaCatalogo(ruta) ? raw : '';
  if (esUrlCloudinaryAntigua(raw)) return getOptimizedImageUrl(raw);
  if (!/^https?:\/\//i.test(raw)) return '';
  console.warn(
    `[FOTOS] Se ignora la imagen externa "${raw.slice(0, 80)}" y se usa el placeholder local.`
  );
  return '';
}

export function productImageSrc(url: string | null | undefined): string {
  const normalizada = normalizeProductImageUrl(url);
  const ruta = rutaFotoSupabase(normalizada);
  return ruta ? `/api/catalog-image?path=${encodeURIComponent(ruta)}` : normalizada;
}

const assertUploadable = (file: File): void => {
  if (!file || !file.type.startsWith('image/')) {
    throw new Error('Solo se permiten archivos de imagen.');
  }
  if (file.size > MAX_FOTO_MB * 1024 * 1024) {
    throw new Error(`La imagen "${file.name}" es demasiado grande (máximo ${MAX_FOTO_MB}MB).`);
  }
};

const limpiarSegmento = (t: string): string =>
  t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().replace(/[^A-Za-z0-9_-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40);

const fechaLocal = (d: Date = new Date()): string =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

export const carpetaFoto = (folder: string, unidad?: string): string =>
  [limpiarSegmento(folder), limpiarSegmento(unidad ?? ''), fechaLocal()].filter(Boolean).join('/');

export interface UploadOptions {
  unidad?: string;
}

export async function uploadImage(
  file: File,
  folder: string = CARPETA_INSPECCIONES,
  opciones: UploadOptions = {}
): Promise<string> {
  assertUploadable(file);

  const uid = auth?.currentUser?.uid;
  if (!uid) throw new Error('Inicia sesión para subir fotos.');
  return subirFotoSupabase(file, carpetaFoto(folder, opciones.unidad), uid);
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
