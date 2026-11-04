import type { RealtimeChannel } from '@supabase/supabase-js';
import { supabase } from '../lib/supabaseCliente';

const cliente = () => {
  if (!supabase) throw new Error('Supabase no está configurado');
  return supabase;
};

export const sbLeerUserData = async (userId: string): Promise<Record<string, unknown> | undefined> => {
  const { data, error } = await cliente().from('user_data').select('key,value').eq('user_id', userId);
  if (error) throw new Error(error.message);
  if (!data || data.length === 0) return undefined;
  const salida: Record<string, unknown> = {};
  for (const r of data) salida[r.key as string] = r.value;
  return salida;
};

export const sbGuardarUserData = async (userId: string, parcial: Record<string, unknown>): Promise<void> => {
  const filas: Array<{ user_id: string; key: string; value: unknown }> = [];
  const borrar: string[] = [];
  for (const [key, value] of Object.entries(parcial)) {
    if (value === null || value === undefined) borrar.push(key);
    else filas.push({ user_id: userId, key, value });
  }
  if (filas.length > 0) {
    const { error } = await cliente().from('user_data').upsert(filas, { onConflict: 'user_id,key' });
    if (error) throw new Error(error.message);
  }
  if (borrar.length > 0) {
    const { error } = await cliente().from('user_data').delete().eq('user_id', userId).in('key', borrar);
    if (error) throw new Error(error.message);
  }
};

export const sbLeerEntidad = async (userId: string, apiaryId: string, entity: string): Promise<unknown[] | undefined> => {
  const { data, error } = await cliente()
    .from('apiario_data')
    .select('items')
    .eq('user_id', userId)
    .eq('apiary_id', apiaryId)
    .eq('entity', entity)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return data && Array.isArray(data.items) ? (data.items as unknown[]) : undefined;
};

export const sbGuardarEntidad = async (userId: string, apiaryId: string, entity: string, items: unknown[]): Promise<void> => {
  const { error } = await cliente()
    .from('apiario_data')
    .upsert({ user_id: userId, apiary_id: apiaryId, entity, items }, { onConflict: 'user_id,apiary_id,entity' });
  if (error) throw new Error(error.message);
};

export const sbBorrarEntidad = async (userId: string, apiaryId: string, entity: string): Promise<void> => {
  const { error } = await cliente().from('apiario_data').delete().eq('user_id', userId).eq('apiary_id', apiaryId).eq('entity', entity);
  if (error) throw new Error(error.message);
};

export const sbBorrarEntidadesApiario = async (userId: string, apiaryId: string): Promise<void> => {
  const { error } = await cliente().from('apiario_data').delete().eq('user_id', userId).eq('apiary_id', apiaryId);
  if (error) throw new Error(error.message);
};

export const sbListarApiarios = async (userId: string): Promise<any[]> => {
  const { data, error } = await cliente().from('app_docs').select('id,data').eq('collection', 'apiarios').eq('user_id', userId);
  if (error) throw new Error(error.message);
  return (data ?? []).map((r) => ({ ...(r.data as object), id: (r.data as { id?: string })?.id ?? r.id }));
};

export const sbGuardarApiarios = async (userId: string, lista: any[]): Promise<void> => {
  const filas = lista
    .filter((a) => a && a.id)
    .map((a) => ({ collection: 'apiarios', id: String(a.id), user_id: userId, data: { ...a, userId } }));
  if (filas.length === 0) return;
  const { error } = await cliente().from('app_docs').upsert(filas, { onConflict: 'collection,id' });
  if (error) throw new Error(error.message);
};

export const sbBorrarApiario = async (userId: string, apiaryId: string): Promise<void> => {
  const { error } = await cliente().from('app_docs').delete().eq('collection', 'apiarios').eq('id', apiaryId).eq('user_id', userId);
  if (error) throw new Error(error.message);
};

export const sbParchearItem = async (
  userId: string,
  apiaryId: string,
  entity: string,
  itemId: string,
  parche: Record<string, unknown>
): Promise<boolean> => {
  const items = await sbLeerEntidad(userId, apiaryId, entity);
  if (!Array.isArray(items)) return false;
  const i = items.findIndex((it) => it && (it as { id?: string }).id === itemId);
  if (i === -1) return false;
  const nuevo = items.slice();
  nuevo[i] = { ...(items[i] as object), ...parche, updatedAt: new Date().toISOString() };
  await sbGuardarEntidad(userId, apiaryId, entity, nuevo);
  return true;
};

export interface OyentesSb {
  onEntidad: (apiaryId: string, entity: string, items: unknown[]) => void;
  onApiarios: () => void;
}

export const sbEscuchar = (userId: string, oyentes: OyentesSb): (() => void) => {
  const c = cliente();
  const canal: RealtimeChannel = c
    .channel(`datos-${userId}`)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'apiario_data', filter: `user_id=eq.${userId}` }, (payload) => {
      const fila = payload.new as { apiary_id?: string; entity?: string; items?: unknown };
      if (!fila || !fila.apiary_id || !fila.entity) return;
      if (Array.isArray(fila.items)) {
        oyentes.onEntidad(fila.apiary_id, fila.entity, fila.items);
      } else {
        void sbLeerEntidad(userId, fila.apiary_id, fila.entity).then((items) => {
          if (items) oyentes.onEntidad(fila.apiary_id as string, fila.entity as string, items);
        });
      }
    })
    .on('postgres_changes', { event: '*', schema: 'public', table: 'app_docs', filter: `user_id=eq.${userId}` }, (payload) => {
      const fila = (payload.new && Object.keys(payload.new).length ? payload.new : payload.old) as { collection?: string };
      if (fila?.collection === 'apiarios') oyentes.onApiarios();
    })
    .subscribe();
  return () => {
    void c.removeChannel(canal);
  };
};
