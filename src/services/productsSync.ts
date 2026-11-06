import { docsIds, docsListar, docBorrar, ErrorDocs } from '../lib/docsSupabase';
import { supabase, supabaseConfigurado } from '../lib/supabaseCliente';
import { esUrlFotoSupabase } from '../lib/fotosSupabase';
import type { StoreProduct } from '../types/store';

export const PRODUCTS_COLLECTION = 'products';

const BATCH_LIMIT = 200;

const canRead = (): boolean => supabaseConfigurado;

const canWrite = async (): Promise<boolean> => {
  if (!supabase) return false;
  const { data } = await supabase.auth.getSession();
  return !!data.session;
};

export async function pullProductsFromFirestore(): Promise<StoreProduct[] | null> {
  if (!canRead()) return null;
  const lista = (await docsListar<StoreProduct>(PRODUCTS_COLLECTION))
    .filter((p): p is StoreProduct & { id: string } => Boolean(p) && typeof p.id === 'string' && p.id.length > 0);
  return lista.length > 0 ? lista : null;
}

export async function pushProductsToFirestore(products: StoreProduct[]): Promise<number> {
  if (!(await canWrite())) {
    console.warn('[PRODUCTS SYNC] Sin sesión, no se sube el catálogo (se queda solo en la caché local).');
    return 0;
  }
  const validos = products
    .filter((p) => p && typeof p.id === 'string' && p.id.length > 0)
    .map((p) => JSON.parse(JSON.stringify(p)) as StoreProduct);
  if (validos.length === 0) return 0;

  for (let i = 0; i < validos.length; i += BATCH_LIMIT) {
    const filas = validos.slice(i, i + BATCH_LIMIT).map((p) => ({
      collection: PRODUCTS_COLLECTION,
      id: p.id,
      user_id: null,
      data: { ...p, updatedAt: new Date().toISOString() },
    }));
    const { error } = await supabase!.from('app_docs').upsert(filas, { onConflict: 'collection,id' });
    if (error) {
      throw new ErrorDocs(error.message, error.code === '42501' || /row-level security/i.test(error.message) ? 'permission-denied' : error.code || 'error');
    }
  }
  return validos.length;
}

export async function deleteProductFromFirestore(id: string): Promise<void> {
  if (!(await canWrite()) || !id) return;
  await docBorrar(PRODUCTS_COLLECTION, id);
}

export async function listarHuerfanosFirestore(currentIds: string[]): Promise<{ id: string; nombre: string }[]> {
  if (!(await canWrite())) return [];
  const keep = new Set(currentIds);
  const todos = await docsListar<{ nombre?: string }>(PRODUCTS_COLLECTION);
  return todos.filter((d) => !keep.has(d.id)).map((d) => ({ id: d.id, nombre: String(d.nombre || d.id) }));
}

export async function pruneProductsFromFirestore(currentIds: string[]): Promise<number> {
  if (!(await canWrite())) return 0;
  const keep = new Set(currentIds);
  const sobrantes = (await docsIds(PRODUCTS_COLLECTION)).filter((id) => !keep.has(id));
  for (const id of sobrantes) await docBorrar(PRODUCTS_COLLECTION, id);
  return sobrantes.length;
}

export function esImagenProductoValida(url: unknown): url is string {
  if (typeof url !== 'string') return false;
  const u = url.trim();
  if (u === '' || u.startsWith('data:')) return true;
  return /^https?:\/\/res\.cloudinary\.com\//i.test(u) || esUrlFotoSupabase(u);
}