import { supabase } from './supabaseCliente';

const cliente = () => {
  if (!supabase) throw new Error('Supabase no está configurado.');
  return supabase;
};

export class ErrorDocs extends Error {
  code: string;
  constructor(mensaje: string, code = 'error') {
    super(mensaje);
    this.code = code;
  }
}

const aError = (e: { message: string; code?: string }): ErrorDocs =>
  new ErrorDocs(e.message, e.code === '42501' || /row-level security/i.test(e.message) ? 'permission-denied' : e.code || 'error');

export const ahoraISO = (): string => new Date().toISOString();

export async function docsListar<T = Record<string, unknown>>(coleccion: string, userId?: string): Promise<Array<T & { id: string }>> {
  let q = cliente().from('app_docs').select('id,data').eq('collection', coleccion);
  if (userId) q = q.eq('user_id', userId);
  const { data, error } = await q;
  if (error) throw aError(error);
  return (data ?? []).map((r) => ({ ...(r.data as T), id: (r.data as { id?: string })?.id ?? (r.id as string) }));
}

export async function docLeer<T = Record<string, unknown>>(coleccion: string, id: string): Promise<T | null> {
  const { data, error } = await cliente().from('app_docs').select('data').eq('collection', coleccion).eq('id', id).maybeSingle();
  if (error) throw aError(error);
  return data ? (data.data as T) : null;
}

export async function docCrear(coleccion: string, id: string, userId: string | null, data: unknown): Promise<boolean> {
  const { error } = await cliente().from('app_docs').insert({ collection: coleccion, id, user_id: userId, data });
  if (!error) return true;
  if (error.code === '23505') return false;
  throw aError(error);
}

export async function docGuardar(coleccion: string, id: string, userId: string | null, data: unknown): Promise<void> {
  const { error } = await cliente().from('app_docs').upsert({ collection: coleccion, id, user_id: userId, data }, { onConflict: 'collection,id' });
  if (error) throw aError(error);
}

export async function docParchear(coleccion: string, id: string, parche: Record<string, unknown>): Promise<void> {
  const actual = await docLeer<Record<string, unknown>>(coleccion, id);
  if (!actual) throw new ErrorDocs(`${id} ya no existe.`, 'not-found');
  const { error } = await cliente().from('app_docs').update({ data: { ...actual, ...parche, updatedAt: ahoraISO() } }).eq('collection', coleccion).eq('id', id);
  if (error) throw aError(error);
}

export async function docBorrar(coleccion: string, id: string): Promise<void> {
  const { error } = await cliente().from('app_docs').delete().eq('collection', coleccion).eq('id', id);
  if (error) throw aError(error);
}

export async function docsIds(coleccion: string): Promise<string[]> {
  const { data, error } = await cliente().from('app_docs').select('id').eq('collection', coleccion);
  if (error) throw aError(error);
  return (data ?? []).map((r) => r.id as string);
}

export function docsSuscribir<T = Record<string, unknown>>(
  coleccion: string,
  userId: string | undefined,
  alCambiar: (lista: Array<T & { id: string }>) => void,
  alFallar: (e: Error) => void
): () => void {
  let vivo = true;
  let pendiente = false;
  const cargar = () => {
    if (pendiente) return;
    pendiente = true;
    setTimeout(() => {
      pendiente = false;
      docsListar<T>(coleccion, userId)
        .then((l) => {
          if (vivo) alCambiar(l);
        })
        .catch((e) => {
          if (vivo) alFallar(e as Error);
        });
    }, 150);
  };
  cargar();
  const c = cliente();
  const canal = c
    .channel(`docs-${coleccion}-${userId ?? 'todos'}-${Math.random().toString(36).slice(2, 8)}`)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'app_docs', filter: `collection=eq.${coleccion}` }, () => cargar())
    .subscribe();
  return () => {
    vivo = false;
    void c.removeChannel(canal);
  };
}
