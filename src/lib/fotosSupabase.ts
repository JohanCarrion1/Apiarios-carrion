import { supabase } from './supabaseCliente';

export const BUCKET_FOTOS = 'fotos';
const LADO_MINIATURA = 480;

const baseUrl = () => (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.replace(/\/+$/, '');

export const esRutaCatalogo = (ruta: string) => ruta.split('/')[1] === 'productos';

export function rutaFotoSupabase(valor?: string): string | null {
  const base = baseUrl();
  if (!valor || !base || /%2f|%5c|\\/i.test(valor)) return null;
  try {
    const url = new URL(valor);
    if (url.origin !== new URL(base).origin || url.username || url.password || url.search || url.hash) return null;
    const match = /^\/storage\/v1\/object\/(?:public|authenticated)\/fotos\/(.+)$/.exec(url.pathname);
    if (!match) return null;
    const ruta = decodeURIComponent(match[1]);
    return /^[a-zA-Z0-9_-]+(?:\/[a-zA-Z0-9_-]+)+\.(?:jpe?g|webp|png)$/i.test(ruta) ? ruta : null;
  } catch {
    return null;
  }
}

export const esUrlFotoSupabase = (url: string): boolean => rutaFotoSupabase(url) !== null;

export async function descargarFotoSupabase(ruta: string, signal?: AbortSignal): Promise<Blob> {
  if (!supabase) throw new Error('Supabase no está configurado.');
  const { data, error } = await supabase.storage.from(BUCKET_FOTOS).download(ruta, {}, { signal, cache: 'no-store' });
  if (error) throw error;
  return data;
}

export const miniaturaSupabase = (url: string): string =>
  esUrlFotoSupabase(url) && /\.(jpg|webp)$/i.test(url) && !/-thumb\.(jpg|webp)$/i.test(url)
    ? url.replace(/\.(jpg|webp)$/i, '-thumb.$1')
    : url;

const MAX_LADO_PX = 2560;

interface Fuente {
  img: CanvasImageSource;
  ancho: number;
  alto: number;
  cerrar: () => void;
}

const MSG_NO_LEGIBLE =
  'No se pudo leer la imagen. Si viene de la cámara en formato HEIC/HEIF, cambia la cámara a JPG o toma una captura de pantalla de la foto.';

async function decodificar(blob: Blob): Promise<Fuente> {
  try {
    const bmp = await createImageBitmap(blob, { imageOrientation: 'from-image' });
    return { img: bmp, ancho: bmp.width, alto: bmp.height, cerrar: () => bmp.close() };
  } catch {
    // sigue con el respaldo
  }
  const url = URL.createObjectURL(blob);
  try {
    const el = new Image();
    el.decoding = 'async';
    el.src = url;
    await el.decode();
    if (!el.naturalWidth || !el.naturalHeight) throw new Error('vacía');
    return { img: el, ancho: el.naturalWidth, alto: el.naturalHeight, cerrar: () => URL.revokeObjectURL(url) };
  } catch {
    URL.revokeObjectURL(url);
    throw new Error(MSG_NO_LEGIBLE);
  }
}

async function codificar(fuente: Fuente, ladoMax: number, calidad: number, preferirWebp: boolean): Promise<{ blob: Blob; ext: 'webp' | 'jpg' }> {
  const mayor = Math.max(fuente.ancho, fuente.alto);
  const escala = mayor > ladoMax ? ladoMax / mayor : 1;
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(fuente.ancho * escala));
  canvas.height = Math.max(1, Math.round(fuente.alto * escala));
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('No se pudo procesar la imagen');
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(fuente.img, 0, 0, canvas.width, canvas.height);
  const hacer = (tipo: string, q: number) => new Promise<Blob | null>((r) => canvas.toBlob(r, tipo, q));
  let salida: Blob | null = null;
  let ext: 'webp' | 'jpg' = 'jpg';
  if (preferirWebp) {
    const w = await hacer('image/webp', calidad);
    if (w && w.type === 'image/webp') {
      salida = w;
      ext = 'webp';
    }
  }
  if (!salida) salida = await hacer('image/jpeg', Math.min(0.9, calidad + 0.08));
  canvas.width = 0;
  canvas.height = 0;
  if (!salida) throw new Error('No se pudo procesar la imagen');
  return { blob: salida, ext };
}

const idUnico = (): string =>
  (typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`);

export interface FotoPreparada {
  principal: { blob: Blob; ext: 'webp' | 'jpg' };
  miniatura: { blob: Blob; ext: 'webp' | 'jpg' };
}

export async function prepararFotoSupabase(original: Blob): Promise<FotoPreparada> {
  let principal: { blob: Blob; ext: 'webp' | 'jpg' };
  let miniatura: { blob: Blob; ext: 'webp' | 'jpg' };
  try {
    const fuente = await decodificar(original);
    try {
      principal = await codificar(fuente, MAX_LADO_PX, 0.8, true);
      miniatura = await codificar(fuente, LADO_MINIATURA, 0.75, principal.ext === 'webp');
      if (miniatura.ext !== principal.ext) miniatura = { blob: principal.blob, ext: principal.ext };
    } finally {
      fuente.cerrar();
    }
  } catch (e) {
    const tipo = original.type;
    if (tipo !== 'image/jpeg' && tipo !== 'image/webp') throw e;
    const ext = tipo === 'image/webp' ? 'webp' : 'jpg';
    principal = { blob: original, ext };
    miniatura = { blob: original, ext };
  }
  return { principal, miniatura };
}

export async function subirFotoPreparada(
  { principal, miniatura }: FotoPreparada,
  carpeta: string,
  dueno: string,
  nombre = idUnico(),
): Promise<string> {
  if (!supabase) throw new Error('Supabase no está configurado.');
  const ruta = `${dueno}/${carpeta}/${nombre}.${principal.ext}`;
  const tipo = principal.ext === 'webp' ? 'image/webp' : 'image/jpeg';
  const publica = esRutaCatalogo(ruta);
  const opts = { contentType: tipo, upsert: true, cacheControl: publica ? '3600' : '0' };
  const a = await supabase.storage.from(BUCKET_FOTOS).upload(ruta, principal.blob, opts);
  if (a.error) throw new Error(`No se pudo subir la foto: ${a.error.message}`);
  const b = await supabase.storage.from(BUCKET_FOTOS).upload(ruta.replace(/\.(jpg|webp)$/, '-thumb.$1'), miniatura.blob, opts);
  if (b.error) throw new Error(`No se pudo subir la miniatura: ${b.error.message}`);
  return publica
    ? supabase.storage.from(BUCKET_FOTOS).getPublicUrl(ruta).data.publicUrl
    : `${baseUrl()}/storage/v1/object/authenticated/${BUCKET_FOTOS}/${ruta}`;
}


export async function subirFotoSupabase(original: Blob, carpeta: string, dueno: string, nombre?: string): Promise<string> {
  return subirFotoPreparada(await prepararFotoSupabase(original), carpeta, dueno, nombre);
}
