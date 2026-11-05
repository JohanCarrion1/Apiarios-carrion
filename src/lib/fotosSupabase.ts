import { supabase } from './supabaseCliente';

export const BUCKET_FOTOS = 'fotos';
const LADO_MINIATURA = 480;

const baseUrl = (): string => {
  const url = (import.meta.env.VITE_SUPABASE_URL as string | undefined) || '';
  return `${url.replace(/\/+$/, '')}/storage/v1/object/public/${BUCKET_FOTOS}/`;
};

export const esUrlFotoSupabase = (url: string): boolean => !!url && url.startsWith(baseUrl());

export const miniaturaSupabase = (url: string): string =>
  esUrlFotoSupabase(url) && /\.(jpg|webp)$/i.test(url) && !/-thumb\.(jpg|webp)$/i.test(url)
    ? url.replace(/\.(jpg|webp)$/i, '-thumb.$1')
    : url;

const MAX_LADO_PX = 2560;

async function codificar(blob: Blob, ladoMax: number, calidad: number, preferirWebp: boolean): Promise<{ blob: Blob; ext: 'webp' | 'jpg' }> {
  const bitmap = await createImageBitmap(blob);
  try {
    const mayor = Math.max(bitmap.width, bitmap.height);
    const escala = mayor > ladoMax ? ladoMax / mayor : 1;
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(bitmap.width * escala));
    canvas.height = Math.max(1, Math.round(bitmap.height * escala));
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('No se pudo procesar la imagen');
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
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
  } finally {
    bitmap.close();
  }
}

const idUnico = (): string =>
  (typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`);

export async function subirFotoSupabase(original: Blob, carpeta: string, dueno: string, nombre: string = idUnico()): Promise<string> {
  if (!supabase) throw new Error('Supabase no está configurado.');
  const principal = await codificar(original, MAX_LADO_PX, 0.8, true);
  const miniatura = await codificar(original, LADO_MINIATURA, 0.75, principal.ext === 'webp');
  if (miniatura.ext !== principal.ext) throw new Error('No se pudo crear la miniatura');
  const ruta = `${dueno}/${carpeta}/${nombre}.${principal.ext}`;
  const tipo = principal.ext === 'webp' ? 'image/webp' : 'image/jpeg';
  const opts = { contentType: tipo, upsert: true, cacheControl: '31536000' };
  const a = await supabase.storage.from(BUCKET_FOTOS).upload(ruta, principal.blob, opts);
  if (a.error) throw new Error(`No se pudo subir la foto: ${a.error.message}`);
  const b = await supabase.storage.from(BUCKET_FOTOS).upload(ruta.replace(/\.(jpg|webp)$/, '-thumb.$1'), miniatura.blob, opts);
  if (b.error) throw new Error(`No se pudo subir la miniatura: ${b.error.message}`);
  return supabase.storage.from(BUCKET_FOTOS).getPublicUrl(ruta).data.publicUrl;
}
