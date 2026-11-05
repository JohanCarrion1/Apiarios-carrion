import { supabase } from './supabaseCliente';

export const BUCKET_FOTOS = 'fotos';
const LADO_MINIATURA = 480;

const baseUrl = (): string => {
  const url = (import.meta.env.VITE_SUPABASE_URL as string | undefined) || '';
  return `${url.replace(/\/+$/, '')}/storage/v1/object/public/${BUCKET_FOTOS}/`;
};

export const esUrlFotoSupabase = (url: string): boolean => !!url && url.startsWith(baseUrl());

export const miniaturaSupabase = (url: string): string =>
  esUrlFotoSupabase(url) && /\.jpg$/i.test(url) && !/-thumb\.jpg$/i.test(url) ? url.replace(/\.jpg$/i, '-thumb.jpg') : url;

export async function crearMiniatura(blob: Blob): Promise<Blob> {
  const bitmap = await createImageBitmap(blob);
  try {
    const mayor = Math.max(bitmap.width, bitmap.height);
    const escala = mayor > LADO_MINIATURA ? LADO_MINIATURA / mayor : 1;
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(bitmap.width * escala));
    canvas.height = Math.max(1, Math.round(bitmap.height * escala));
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('No se pudo crear la miniatura');
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const salida = await new Promise<Blob | null>((r) => canvas.toBlob(r, 'image/jpeg', 0.8));
    canvas.width = 0;
    canvas.height = 0;
    if (!salida) throw new Error('No se pudo crear la miniatura');
    return salida;
  } finally {
    bitmap.close();
  }
}

const idUnico = (): string =>
  (typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`);

export async function subirFotoSupabase(original: Blob, carpeta: string, dueno: string, nombre: string = idUnico()): Promise<string> {
  if (!supabase) throw new Error('Supabase no está configurado.');
  const ruta = `${dueno}/${carpeta}/${nombre}.jpg`;
  const miniatura = await crearMiniatura(original);
  const opts = { contentType: 'image/jpeg', upsert: true, cacheControl: '31536000' };
  const a = await supabase.storage.from(BUCKET_FOTOS).upload(ruta, original, opts);
  if (a.error) throw new Error(`No se pudo subir la foto: ${a.error.message}`);
  const b = await supabase.storage.from(BUCKET_FOTOS).upload(ruta.replace(/\.jpg$/, '-thumb.jpg'), miniatura, opts);
  if (b.error) throw new Error(`No se pudo subir la miniatura: ${b.error.message}`);
  return supabase.storage.from(BUCKET_FOTOS).getPublicUrl(ruta).data.publicUrl;
}
