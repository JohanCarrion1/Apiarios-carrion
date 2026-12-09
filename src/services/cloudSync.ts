

import { auth } from '../lib/authSupabaseShim';
import { supabase } from '../lib/supabaseCliente';
import * as sb from './supabaseRemote';
import {
  setSyncHandler,
  SYNC_ENTITIES,
  StoreSyncEvent,
  setHydrationInProgress,
  wasWrittenDuringHydration,
  loadApiaries,
  saveApiaries,
  loadHives,
  loadNuclei,
  loadInspections,
  loadTasks,
  loadHarvests,
  loadBreedingLots,
  loadQueens,
  loadQueenHistory,
  loadFecundadores,
  loadCuadernoEntries,
  loadCuadernoInspections,
  loadEvents,
  loadEventTemplates,
  loadRecurringTasks,
  loadFloweringEntries,
  loadTreatments,
  loadInventory,
  loadNotifications,
  loadSettings,
  loadData,
  saveData,
  trySaveData,
  loadHydratedAt,
  saveHydratedAt,
  HYDRATION_TTL_MS,
} from '../utils/storage';
import { getAll as getLocalProducts, saveAll as saveLocalProducts, hasUnsyncedChanges, hayCambiosEnVuelo, refreshFromCloud } from '../lib/productsService';
import { pullProductsFromCloud, pushProductsToCloud } from './productsSync';
import { STORE_SEED_PRODUCTS } from '../utils/storeSeed';
import { normalizeStoreProduct } from '../types/store';
import { prepararChatsParaNube, conservarFotosLocales } from '../lib/chatSync';
import { sinUndefined, marcarPendiente, limpiarPendiente, hayPendiente, listarPendientes } from '../lib/sinUndefined';
import { recorrerAdjuntosInspeccion, subirAdjuntosInspeccion, retirarAdjuntosLocales } from './inspectionPhotoStorage';

const APIARIOS_COLLECTION = 'apiarios';
const APIARIO_DATA_COLLECTION = 'apiarioData';
const USER_DATA_COLLECTION = 'userData';

const APIARY_ENTITIES = [
  'hives',
  'nuclei',
  'inspections',
  'tasks',
  'harvests',
  'breeding',
  'queens',
  'queenHistory',
  'fecundadores',
  'cuadernoEntries',
  'cuadernoInspections',
  'events',
  'recurringTasks',
  'flowering',
  'eventTemplates',
  'treatments',
] as const;

type ApiaryEntity = (typeof APIARY_ENTITIES)[number];

const USER_ARRAY_ENTITIES = new Set(['inventory', 'transferHistory', 'notifications', 'finanzas', 'cart']);
const USER_DOC_ENTITIES = new Set(['settings', 'harvestUnit', 'annualGoal', 'basePrice', 'conversacionesIA', 'preferencias']);

const suffixFor = (userId: string, apiaryId: string): string => `_${userId}_${apiaryId}`;

const canSync = (userId?: string): boolean => {
  return !!userId && userId !== 'anonymous' && auth.currentUser?.uid === userId;
};

const saveToLocal = (
  entity: ApiaryEntity,
  items: unknown[],
  userId: string,
  apiaryId?: string
): void => {
  void saveData(entity, items, { userId, apiaryId, sync: false });
};

const loadFromLocal = (
  entity: ApiaryEntity,
  userId: string,
  apiaryId: string
): unknown[] => {
  const suffix = suffixFor(userId, apiaryId);
  switch (entity) {
    case 'hives':
      return loadHives(suffix);
    case 'nuclei':
      return loadNuclei(suffix);
    case 'inspections':
      return loadInspections(suffix);
    case 'tasks':
      return loadTasks(suffix);
    case 'harvests':
      return loadHarvests(suffix);
    case 'breeding':
      return loadBreedingLots(userId, apiaryId);
    case 'queens':
      return loadQueens(userId, apiaryId);
    case 'queenHistory':
      return loadQueenHistory(userId, apiaryId);
    case 'fecundadores':
      return loadFecundadores(userId, apiaryId);
    case 'cuadernoEntries':
      return loadCuadernoEntries(userId, apiaryId);
    case 'cuadernoInspections':
      return loadCuadernoInspections(suffix);
    case 'events':
      return loadEvents(suffix);
    case 'recurringTasks':
      return loadRecurringTasks(suffix);
    case 'flowering':
      return loadFloweringEntries(suffix);
    case 'eventTemplates':
      return loadEventTemplates(suffix);
    case 'treatments':
      return loadTreatments(userId, apiaryId);
  }
};

const upsertApiaryEntity = async (
  userId: string,
  apiaryId: string,
  entity: ApiaryEntity,
  items: unknown[]
): Promise<void> => {
  if (!canSync(userId)) return;
  const conFotos = entity === 'inspections' || entity === 'fecundadores';
  const subidas = conFotos ? await subirAdjuntosInspeccion(entity, items, userId) : new Map<string, string>();
  if (!canSync(userId)) throw new Error('Cambió la sesión durante la sincronización.');
  const reemplazar = (refs: string[]) => refs.map((ref) => subidas.get(ref) ?? ref);
  const enviar = conFotos && subidas.size ? recorrerAdjuntosInspeccion(entity, items, reemplazar) : items;
  await sb.sbGuardarEntidad(userId, apiaryId, entity, sinUndefined(enviar) as unknown[]);

  if (conFotos && subidas.size && canSync(userId)) {
    const actuales = loadFromLocal(entity, userId, apiaryId);
    const actualizados = recorrerAdjuntosInspeccion(entity, actuales, reemplazar);
    const guardados = JSON.stringify(actualizados) === JSON.stringify(actuales) ||
      trySaveData(entity, actualizados, { userId, apiaryId, sync: false });
    if (guardados) {
      void retirarAdjuntosLocales(subidas.keys(), userId).catch(() => undefined);
      notifyHydrated(userId);
    }
  }
};

const deleteApiaryEntities = async (apiaryId: string): Promise<void> => {
  const uid = auth.currentUser?.uid;
  if (uid) await sb.sbBorrarEntidadesApiario(uid, apiaryId).catch(() => undefined);
};

export const updateColonyStatus = async (
  userId: string,
  apiaryId: string,
  entity: 'hives' | 'nuclei' | 'fecundadores',
  hiveId: string,
  status: string,
  hasQueen?: boolean,
  field: string = 'status'
): Promise<void> => {
  if (!canSync(userId)) return;
  const parche: Record<string, unknown> = { [field]: status };
  if (hasQueen !== undefined) parche.hasQueen = hasQueen;
  const ok = await sb.sbParchearItem(userId, apiaryId, entity, hiveId, parche);
  if (!ok) console.warn(`[SYNC] ${hiveId} no está en ${entity} de ${apiaryId}; el estado viajará en el próximo volcado.`);
};

const reconcileUserApiaries = async (userId: string, list: any[]): Promise<void> => {
  if (!canSync(userId)) return;
  const items = Array.isArray(list) ? list : [];
  await sb.sbGuardarApiarios(userId, items);
  const remotos = await sb.sbListarApiarios(userId);
  const ids = items.map((a) => a && a.id).filter(Boolean);
  await Promise.all(
    remotos
      .map((a) => String(a.id))
      .filter((id) => !ids.includes(id))
      .map(async (id) => {
        await sb.sbBorrarApiario(userId, id).catch(() => undefined);
        await sb.sbBorrarEntidadesApiario(userId, id).catch(() => undefined);
      })
  );
};

const updateUserDataDoc = async (
  userId: string,
  partial: Record<string, unknown>
): Promise<void> => {
  if (!canSync(userId)) return;
  await sb.sbGuardarUserData(userId, sinUndefined(partial) as Record<string, unknown>);
};

const upsertApiariosLocal = (list: any[], userId: string): void => {
  saveApiaries(list, userId);
};

export const handleSyncEvent = async (evt: StoreSyncEvent): Promise<void> => {
  if (!canSync(evt.userId)) return;
  const { entity, userId, apiaryId, items, removed } = evt;

  if (entity === 'apiaries') {
    await reconcileUserApiaries(userId, items as any[]);
    return;
  }

  if (USER_ARRAY_ENTITIES.has(entity)) {
    await updateUserDataDoc(userId, { [entity]: removed ? [] : items });
    return;
  }

  if (USER_DOC_ENTITIES.has(entity)) {
    let valor: unknown = removed ? null : (items[0] ?? null);

    if (entity === 'conversacionesIA' && valor) valor = prepararChatsParaNube(valor);
    await updateUserDataDoc(userId, { [entity]: valor });
    return;
  }

  if (!apiaryId) return;
  const ent = entity as ApiaryEntity;
  if ((APIARY_ENTITIES as readonly string[]).includes(ent)) {
    if (removed) {
      try {
        await sb.sbBorrarEntidad(userId, apiaryId, ent);
      } catch {
      }
    } else {
      await upsertApiaryEntity(userId, apiaryId, ent, items);
    }
  }
};

export const hydrateEntity = async (
  userId: string,
  apiaryId: string,
  entity: ApiaryEntity
): Promise<void> => {
  if (!enLinea()) return;
  if (hayPendiente(userId, apiaryId, entity)) {
    await encolarSync({ entity, userId, apiaryId, items: loadFromLocal(entity, userId, apiaryId) });
    return;
  }

  const remote = { items: await sb.sbLeerEntidad(userId, apiaryId, entity) };
  if (hayPendiente(userId, apiaryId, entity)) return;
  if (remote && Array.isArray(remote.items)) {
    const localActual = loadFromLocal(entity, userId, apiaryId);
    if (Array.isArray(localActual) && localActual.length > 0 && (remote.items.length === 0 || (localActual.length >= 10 && remote.items.length < localActual.length / 2))) {
      try {
        await upsertApiaryEntity(userId, apiaryId, entity, localActual);
      } catch (error) {
        console.warn(`[SYNC] No se pudo resubir ${entity}/${apiaryId}:`, error);
      }
      return;
    }
    if (!wasWrittenDuringHydration(entity, { userId, apiaryId })) {
      saveToLocal(entity, remote.items as unknown[], userId, apiaryId);
    }
  } else {
    const local = loadFromLocal(entity, userId, apiaryId);
    if (Array.isArray(local) && local.length > 0) {
      await upsertApiaryEntity(userId, apiaryId, entity, local);
    }
  }
};

const entityPromises = new Map<string, Promise<void>>();

export const clearHydrationCache = (): void => {
  entityPromises.clear();
  hydrationPromises.clear();
};

export const getEntityHydrationPromise = (
  userId: string,
  apiaryId: string,
  entity: ApiaryEntity
): Promise<void> => {
  const prefijoActivo = `${userId}|`;
  for (const key of Array.from(entityPromises.keys())) {
    if (!key.startsWith(prefijoActivo)) entityPromises.delete(key);
  }
  const key = `${userId}|${apiaryId}|${entity}`;
  let p = entityPromises.get(key);
  if (!p) {
    p = hydrateEntity(userId, apiaryId, entity).catch((error) => {
      console.warn(`[SYNC] Hidratación incompleta de ${entity}/${apiaryId}:`, error);
    });
    entityPromises.set(key, p);
  }
  return p;
};

const hydrateApiaryEntities = async (userId: string, apiaryId: string): Promise<void> => {
  await Promise.all(APIARY_ENTITIES.map((entity) => getEntityHydrationPromise(userId, apiaryId, entity)));
};

const hydrateUserFields = async (
  userId: string,
  data: Record<string, unknown> | undefined
): Promise<void> => {
  const push: Record<string, unknown> = {};
  const remote = (key: string): unknown => data?.[key];

  const settings = remote('settings');
  if (
    settings &&
    typeof settings === 'object' &&
    !Array.isArray(settings) &&
    Object.keys(settings as object).length > 0
  ) {
    saveData('settings', settings, { userId, sync: false });
  } else {
    const local = loadSettings();
    if (local && Object.keys(local).length > 0) push.settings = local;
  }

  const notifications = remote('notifications');
  if (Array.isArray(notifications)) {
    saveData('notifications', notifications, { userId, sync: false });
  } else {
    const local = loadNotifications();
    if (local.length > 0) push.notifications = local;
  }

  const inventory = remote('inventory');
  if (Array.isArray(inventory)) {
    saveData('inventory', inventory, { userId, sync: false });
  } else {
    const local = loadInventory(userId);
    if (local.length > 0) push.inventory = local;
  }

  const finanzas = remote('finanzas');
  if (Array.isArray(finanzas) && finanzas.length > 0) {
    if (!wasWrittenDuringHydration('finanzas', { userId })) {
      saveData('finanzas', finanzas, { userId, sync: false });
    }
  } else {
    const local = loadData('finanzas', [] as unknown[], { userId });
    if (local.length > 0) push.finanzas = local;
  }

  const transferHistory = remote('transferHistory');
  if (Array.isArray(transferHistory)) {
    saveData('transferHistory', transferHistory, { userId, sync: false });
  } else {
    const local = loadData('transferHistory', [] as unknown[], { userId });
    if (local.length > 0) push.transferHistory = local;
  }

  const cart = remote('cart');
  if (Array.isArray(cart) && cart.length > 0) {
    if (!wasWrittenDuringHydration('cart', { userId })) saveData('cart', cart, { userId, sync: false });
  } else {
    const local = loadData('cart', [] as unknown[], { userId });
    if (local.length > 0) push.cart = local;
  }

  const prefs = remote('preferencias');
  if (prefs && typeof prefs === 'object' && !Array.isArray(prefs) && Object.keys(prefs as object).length > 0) {
    const local = loadData<Record<string, unknown>>('preferencias', {}, { userId });
    saveData('preferencias', { ...(local || {}), ...(prefs as object) }, { userId, sync: false, force: true });
    const faltantes = Object.keys(local || {}).filter((k) => !(k in (prefs as object)));
    if (faltantes.length > 0) push.preferencias = { ...(local || {}), ...(prefs as object) };
  } else {
    const local = loadData<Record<string, unknown>>('preferencias', {}, { userId });
    if (local && Object.keys(local).length > 0) push.preferencias = local;
  }

  const unit = remote('harvestUnit');
  if (typeof unit === 'string' && unit.length > 0) {
    saveData('harvestUnit', unit, { userId, sync: false });
  } else {
    const local = loadData<string | null>('harvestUnit', null, { userId });
    if (local) push.harvestUnit = local;
  }

  const goal = remote('annualGoal');
  if (typeof goal === 'number' && isFinite(goal)) {
    saveData('annualGoal', goal, { userId, sync: false });
  } else {
    const local = loadData<number | null>('annualGoal', null, { userId });
    if (typeof local === 'number' && isFinite(local)) push.annualGoal = local;
  }

  const price = remote('basePrice');
  if (typeof price === 'number' && isFinite(price)) {
    saveData('basePrice', price, { userId, sync: false });
  } else {
    const local = loadData<number | null>('basePrice', null, { userId });
    if (typeof local === 'number' && isFinite(local)) push.basePrice = local;
  }

  const chat = remote('conversacionesIA');
  if (
    chat &&
    typeof chat === 'object' &&
    !Array.isArray(chat) &&
    Array.isArray((chat as { conversaciones?: unknown }).conversaciones)
  ) {
    if (!wasWrittenDuringHydration('conversacionesIA', { userId })) {
      const localPrevio = loadData<unknown>('conversacionesIA', null, { userId });
      saveData('conversacionesIA', conservarFotosLocales(chat, localPrevio), { userId, sync: false });
    }
  } else {
    const local = loadData<{ conversaciones?: unknown[] } | null>('conversacionesIA', null, { userId });
    if (local && Array.isArray(local.conversaciones) && local.conversaciones.length > 0) {
      push.conversacionesIA = prepararChatsParaNube(local);
    }
  }

  if (Object.keys(push).length > 0) {
    await updateUserDataDoc(userId, push);
    console.log(`🛰️ [SYNC] Campos de usuario migrados al servidor: ${Object.keys(push).join(', ')}`);
  }
};

const userFieldsPromises = new Map<string, Promise<void>>();

const applyUserFields = (userId: string): Promise<void> => {
  const cached = userFieldsPromises.get(userId);
  if (cached) return cached;
  const p = (async () => {
    const etiquetaPerf = `[PERF] userData (${userId})`;
    console.time(etiquetaPerf);
    try {
      await hydrateUserFields(userId, await sb.sbLeerUserData(userId));
    } finally {
      console.timeEnd(etiquetaPerf);
    }
  })().catch((error) => {
    userFieldsPromises.delete(userId);
    throw error;
  });
  userFieldsPromises.set(userId, p);
  return p;
};

export const getUserFieldsPromise = (userId: string): Promise<void> => {
  if (!canSync(userId)) return Promise.resolve();
  return applyUserFields(userId).catch(() => undefined);
};

const hasLocalData = (userId: string): boolean => {
  const apiaries = (loadApiaries(userId) as any[]).filter((a) => a && a.id);
  if (apiaries.length === 0) return false;
  return apiaries.some(
    (a) => (loadData('hives', [] as any[], { userId, apiaryId: String(a.id) }) as any[]).length > 0
  );
};

const hydrateUserData = async (userId: string, opts: { force?: boolean } = {}): Promise<void> => {
  if (!canSync(userId) || !enLinea()) return;

  if (!opts.force && hasLocalData(userId) && Date.now() - loadHydratedAt(userId) < HYDRATION_TTL_MS) {
    console.log('[SYNC] Hidratación omitida: caché local fresca (<5 min)');
    return;
  }

  const etiquetaPerf = `[PERF] Hidratación de datos (${userId})`;
  console.time(etiquetaPerf);

  setHydrationInProgress(true);
  try {
    const localApiaries = (loadApiaries(userId) as any[]).filter((a) => a && a.id);
    const localIds = Array.from(new Set(localApiaries.map((a) => String(a.id))));

    const [, , remoteApiariosLista] = await Promise.all([

      getUserFieldsPromise(userId),

      hydrateProducts().catch(() => undefined),
      sb.sbListarApiarios(userId),
      Promise.all(localIds.map((apiaryId) => hydrateApiaryEntities(userId, apiaryId))),
    ]);

    const remoteApiaries = (remoteApiariosLista as any[]).filter((a) => a && a.id);
    const remoteIds = new Set(remoteApiaries.map((a: any) => a.id));
    const onlyLocal = localApiaries.filter((a: any) => !remoteIds.has(a.id));

    const newIds = remoteApiaries
      .map((a: any) => String(a.id))
      .filter((id) => !localIds.includes(id));

    await Promise.all([
      remoteApiaries.length > 0
        ? Promise.resolve(upsertApiariosLocal(remoteApiaries, userId))
        : onlyLocal.length > 0
          ?
            reconcileUserApiaries(userId, onlyLocal).then(() => {
              console.log(`🛰️ [SYNC] Migrados ${onlyLocal.length} apiarios del usuario ${userId}`);
            })
          : Promise.resolve(),
      Promise.all(newIds.map((apiaryId) => hydrateApiaryEntities(userId, apiaryId))),
    ]);

    saveHydratedAt(userId);
  } finally {
    setHydrationInProgress(false);
    console.timeEnd(etiquetaPerf);
  }
};

const hydrateProducts = async (): Promise<void> => {
  if (hasUnsyncedChanges() || hayCambiosEnVuelo()) {
    await refreshFromCloud();
    return;
  }
  const remoto = await pullProductsFromCloud();

  if (remoto) {
    await refreshFromCloud();
    return;
  }

  const local = getLocalProducts();
  if (local.length === 0) return;

  const esSoloSemilla =
    local.length === STORE_SEED_PRODUCTS.length &&
    local.every((p, i) => p.id === STORE_SEED_PRODUCTS[i].id);
  if (esSoloSemilla) {
    console.log(
      '🌱 [SYNC] Catálogo vacío en la nube y local sin editar: no se siembran las semillas.'
    );
    return;
  }

  const subidos = await pushProductsToCloud(local);
  if (subidos > 0) {
    console.log(`🛰️ [SYNC] Catálogo local subido a la nube: ${subidos} productos`);
  }
};

const hydrationPromises = new Map<string, Promise<void>>();

const hydratedListeners = new Set<(userId: string) => void>();

export const onCloudHydrated = (listener: (userId: string) => void): (() => void) => {
  hydratedListeners.add(listener);
  return () => {
    hydratedListeners.delete(listener);
  };
};

const notifyHydrated = (userId: string): void => {
  hydratedListeners.forEach((listener) => {
    try {
      listener(userId);
    } catch {
    }
  });
};

export const getHydrationPromise = (userId: string, force = false): Promise<void> => {
  if (force) hydrationPromises.delete(userId);
  if (!hydrationPromises.has(userId)) {
    const p = hydrateUserData(userId, { force })
      .catch((error) => {
        console.warn('[SYNC] Hidratación incompleta (se usa caché local):', error);
      })
      .finally(() => {
        notifyHydrated(userId);
      });

    hydrationPromises.set(userId, p);
  }
  return hydrationPromises.get(userId)!;
};

export const rehydrateUserData = (userId: string): void => {
  hydrationPromises.delete(userId);
  userFieldsPromises.delete(userId);

  const prefijo = `${userId}|`;
  for (const key of Array.from(entityPromises.keys())) {
    if (key.startsWith(prefijo)) entityPromises.delete(key);
  }
  void getHydrationPromise(userId, true);
};

export interface ColonySummary {
  hives: number;
  nuclei: number;
  inspections: number;
  fecundadores: number;
  tasks: number;
}

export interface AdminUserSummary {
  userId: string;
  email: string;
  displayName?: string;
  photoURL?: string;
  apiaries: {
    id: string;
    name: string;
    location?: string;
    summary: ColonySummary;
  }[];
  totals: ColonySummary;
}

export const fetchAllColoniesSummary = async (): Promise<AdminUserSummary[]> => {
  if (!supabase || !canSync(auth.currentUser?.uid)) return [];
  const [conteos, apiarios, perfiles] = await Promise.all([
    supabase.rpc('admin_resumen_colonias'),
    supabase.from('app_docs').select('user_id,data').eq('collection', 'apiarios'),
    supabase.from('app_docs').select('id,data').eq('collection', 'users'),
  ]);
  if (conteos.error) throw new Error(conteos.error.message);
  if (apiarios.error) throw new Error(apiarios.error.message);

  const zero = (): ColonySummary => ({ hives: 0, nuclei: 0, inspections: 0, fecundadores: 0, tasks: 0 });
  const addTo = (a: ColonySummary, b: ColonySummary): ColonySummary => ({
    hives: a.hives + b.hives,
    nuclei: a.nuclei + b.nuclei,
    inspections: a.inspections + b.inspections,
    fecundadores: a.fecundadores + b.fecundadores,
    tasks: a.tasks + b.tasks,
  });

  const porApiario = new Map<string, ColonySummary>();
  for (const c of (conteos.data ?? []) as Array<{ user_id: string; apiary_id: string; entity: keyof ColonySummary; n: number }>) {
    const clave = `${c.user_id}|${c.apiary_id}`;
    const resumen = porApiario.get(clave) ?? zero();
    resumen[c.entity] = c.n;
    porApiario.set(clave, resumen);
  }
  const perfilDe = new Map<string, any>((perfiles.data ?? []).map((r) => [r.id as string, r.data]));

  const byUser = new Map<string, any[]>();
  for (const fila of apiarios.data ?? []) {
    const a = fila.data as any;
    if (!a || !a.id) continue;
    const lista = byUser.get(fila.user_id as string) || [];
    lista.push(a);
    byUser.set(fila.user_id as string, lista);
  }

  const result: AdminUserSummary[] = [];
  for (const [userId, userApiaries] of byUser.entries()) {
    const profile = perfilDe.get(userId) || null;
    let totals = zero();
    const apiaryList: AdminUserSummary['apiaries'] = [];
    for (const apiary of userApiaries) {
      const summary = porApiario.get(`${userId}|${apiary.id}`) ?? zero();
      totals = addTo(totals, summary);
      apiaryList.push({ id: apiary.id, name: apiary.name || 'Sin nombre', location: apiary.location || '', summary });
    }
    result.push({
      userId,
      email: profile?.email || userId,
      displayName: profile?.displayName || '',
      photoURL: profile?.photoURL || '',
      apiaries: apiaryList,
      totals,
    });
  }

  return result.sort((a, b) => a.email.localeCompare(b.email));
};

export type UnidadFotoTipo = 'colmena' | 'nucleo' | 'fecundador';

export interface InspectionPhotoItem {
  id: string;
  fecha: string;
  unidadId: string;
  unidadTipo: UnidadFotoTipo;
  unidadNombre: string;
  photoUrl: string;
  esUrl: boolean;
}

interface FotoCruda {
  id: string;
  fecha: string;
  unidadId: string;
  unidadTipo: UnidadFotoTipo;
  unidadNombre: string;
  fotos: Array<{ url: string; esUrl: boolean }>;
}

const extraerFotosInspeccion = (ins: any): Array<{ url: string; esUrl: boolean }> => {
  const out: Array<{ url: string; esUrl: boolean }> = [];
  for (const url of (ins?.photos as unknown[]) ?? []) {
    if (typeof url === 'string' && url) out.push({ url, esUrl: true });
  }
  for (const foto of (ins?.fotos as unknown[]) ?? []) {
    const data = typeof foto === 'string' ? foto : (foto as any)?.data;
    if (typeof data === 'string' && data) {
      out.push({ url: data, esUrl: !data.startsWith('data:') });
    }
  }
  return out;
};

export async function getRecentInspectionPhotos(
  userId: string,
  limite = 15
): Promise<InspectionPhotoItem[]> {
  if (!userId) return [];
  const apiaries = (loadApiaries(userId) as any[]).filter((a) => a && a.id);
  const crudas: FotoCruda[] = [];

  for (const apiary of apiaries) {
    const apiaryId = String(apiary.id);
    const suffix = suffixFor(userId, apiaryId);
    const hives = loadHives(suffix) as any[];
    const nuclei = loadNuclei(suffix) as any[];
    const fecundadores = loadFecundadores(userId, apiaryId) as any[];

    const porId = new Map<string, { code: string; tipo: UnidadFotoTipo }>();
    hives.forEach((h) => porId.set(h.id, { code: h.code, tipo: 'colmena' }));
    nuclei.forEach((h) => porId.set(h.id, { code: h.code, tipo: 'nucleo' }));

    for (const ins of loadInspections(suffix) as any[]) {
      const fotos = extraerFotosInspeccion(ins);
      if (fotos.length === 0) continue;
      const info = porId.get(ins.hiveId);
      const tipo: UnidadFotoTipo = info?.tipo ?? (ins.entityType === 'nucleo' ? 'nucleo' : 'colmena');
      crudas.push({
        id: String(ins.id ?? `${apiaryId}-${ins.hiveId}-${ins.date}`),
        fecha: String(ins.date ?? ''),
        unidadId: String(ins.hiveId ?? ''),
        unidadTipo: tipo,
        unidadNombre: info?.code ?? String(ins.hiveId ?? ''),
        fotos,
      });
    }

    for (const f of fecundadores) {
      for (const entrada of (f?.historial as any[]) ?? []) {
        const urls = ((entrada?.photos as unknown[]) ?? []).filter(
          (u): u is string => typeof u === 'string' && !!u
        );
        if (urls.length === 0) continue;
        crudas.push({
          id: String(entrada.id ?? `${apiaryId}-${f.id}-${entrada.fecha}`),
          fecha: String(entrada.fecha ?? ''),
          unidadId: String(f.id ?? ''),
          unidadTipo: 'fecundador',
          unidadNombre: f.code ?? '',
          fotos: urls.map((url) => ({ url, esUrl: true })),
        });
      }
    }
  }

  const ordenadas = crudas
    .sort((a, b) => (a.fecha < b.fecha ? 1 : a.fecha > b.fecha ? -1 : 0))
    .slice(0, limite);

  return ordenadas.flatMap((insp) =>
    insp.fotos.map((foto) => ({
      id: insp.id,
      fecha: insp.fecha,
      unidadId: insp.unidadId,
      unidadTipo: insp.unidadTipo,
      unidadNombre: insp.unidadNombre,
      photoUrl: foto.url,
      esUrl: foto.esUrl,
    }))
  );
}

let realtimeUserId: string | null = null;
const realtimeUnsubs: Array<() => void> = [];
const apiaryEntityUnsubs = new Map<string, Array<() => void>>();

const aplicarEntidadRemota = (userId: string, apiaryId: string, entity: ApiaryEntity, items: unknown[]): void => {
  if (hayPendiente(userId, apiaryId, entity)) return;
  if (wasWrittenDuringHydration(entity, { userId, apiaryId })) return;
  const local = loadFromLocal(entity, userId, apiaryId);
  if (Array.isArray(local) && local.length === items.length && JSON.stringify(local) === JSON.stringify(items)) return;
  if (Array.isArray(local) && local.length > 0 && (items.length === 0 || (local.length >= 10 && items.length < local.length / 2))) {
    console.warn('[SYNC] La nube llegó vacía para ' + entity + '/' + apiaryId + '; se conserva lo local y se vuelve a subir');
    void upsertApiaryEntity(userId, apiaryId, entity, local).catch(() => {});
    return;
  }
  saveToLocal(entity, items, userId, apiaryId);
  console.log('🛰️ [SYNC] ' + entity + '/' + apiaryId + ' actualizado en tiempo real (' + items.length + ' registros)');
  notifyHydrated(userId);
};

const desactivarTiempoReal = (): void => {
  realtimeUnsubs.forEach((u) => u());
  realtimeUnsubs.length = 0;
  realtimeUserId = null;
};

const activarTiempoReal = (userId: string): void => {
  if (!canSync(userId)) return;
  if (realtimeUserId === userId) return;
  desactivarTiempoReal();
  realtimeUserId = userId;
  realtimeUnsubs.push(
    sb.sbEscuchar(userId, {
      onEntidad: (apiaryId, entity, items) => {
        if ((APIARY_ENTITIES as readonly string[]).includes(entity)) {
          aplicarEntidadRemota(userId, apiaryId, entity as ApiaryEntity, items);
        }
      },
      onApiarios: () => {
        void hydrateUserData(userId).catch(() => undefined);
      },
    })
  );
};

let registered = false;

const retryQueue = new Map<string, { evt: StoreSyncEvent; attempt: number }>();
const enCurso = new Set<string>();
let retryTimer: ReturnType<typeof setTimeout> | null = null;
const MAX_RETRIES = 4;

const enLinea = () => typeof navigator === 'undefined' || navigator.onLine !== false;
const retryKey = (evt: StoreSyncEvent): string => `${evt.entity}|${evt.userId}|${evt.apiaryId || ''}`;
const esEntidadApiario = (evt: StoreSyncEvent): evt is StoreSyncEvent & { apiaryId: string; entity: ApiaryEntity } =>
  !!evt.apiaryId && (APIARY_ENTITIES as readonly string[]).includes(evt.entity);

const enviarPendiente = async (key: string): Promise<void> => {
  if (!enLinea() || enCurso.has(key)) return;
  const pendiente = retryQueue.get(key);
  if (!pendiente || !canSync(pendiente.evt.userId)) return;

  enCurso.add(key);
  const { evt } = pendiente;
  const local = esEntidadApiario(evt);
  try {
    const envio = local && !evt.removed ? { ...evt, items: loadFromLocal(evt.entity, evt.userId, evt.apiaryId) } : evt;
    await handleSyncEvent(envio);
    if (retryQueue.get(key) === pendiente && canSync(evt.userId)) {
      if (esEntidadApiario(evt)) limpiarPendiente(evt.userId, evt.apiaryId, evt.entity);
      retryQueue.delete(key);
    }
  } catch (error) {
    if (retryQueue.get(key) === pendiente) {
      pendiente.attempt++;
      if (pendiente.attempt > MAX_RETRIES) retryQueue.delete(key);
      else if (!retryTimer && enLinea()) {
        const delay = 1000 * 2 ** (pendiente.attempt - 1);
        retryTimer = setTimeout(() => {
          retryTimer = null;
          void Promise.all(Array.from(retryQueue.keys(), enviarPendiente));
        }, delay);
      }
    }
    console.warn(`[SYNC] Sigue pendiente ${evt.entity}:`, error);
  } finally {
    enCurso.delete(key);
    if (retryQueue.has(key) && retryQueue.get(key) !== pendiente) void enviarPendiente(key);
  }
};

const encolarSync = (evt: StoreSyncEvent): Promise<void> => {
  if (esEntidadApiario(evt)) marcarPendiente(evt.userId, evt.apiaryId, evt.entity);
  const key = retryKey(evt);
  retryQueue.set(key, { evt, attempt: 0 });
  return enviarPendiente(key);
};

const restaurarPendientes = (userId: string) => {
  for (const pendiente of listarPendientes(userId)) {
    const [apiaryId, entity] = pendiente.split('|');
    const evt = { apiaryId, entity, userId, items: [] };
    const key = retryKey(evt);
    if (esEntidadApiario(evt) && !retryQueue.has(key)) retryQueue.set(key, { evt, attempt: 0 });
  }
};

const flushRetries = async (): Promise<void> => {
  const uid = auth.currentUser?.uid;
  if (!uid || !enLinea()) return;
  restaurarPendientes(uid);
  await Promise.all(Array.from(retryQueue.keys(), enviarPendiente));
};

export const enableCloudSync = (): void => {
  if (registered) return;
  registered = true;
  setSyncHandler(encolarSync);
  auth.onAuthStateChanged((user) => {
    if (user?.uid) {
      activarTiempoReal(user.uid);
      void flushRetries();
    } else {
      desactivarTiempoReal();
    }
  });
  if (typeof window !== 'undefined') {
    window.addEventListener('online', () => {
      if (retryTimer) { clearTimeout(retryTimer); retryTimer = null; }
      void flushRetries();
    });
  }
};

enableCloudSync();

export const leerLocalParaMigrar = (
  userId: string,
  apiaryIds: string[]
): { user: Record<string, unknown>; apiarios: Array<{ apiary_id: string; entity: string; items: unknown[] }> } => {
  const user: Record<string, unknown> = {};
  for (const key of [...USER_ARRAY_ENTITIES, ...USER_DOC_ENTITIES]) {
    try {
      const v = loadData<unknown>(key, null, { userId });
      if (v !== null && v !== undefined) user[key] = v;
    } catch {
    }
  }
  const apiarios: Array<{ apiary_id: string; entity: string; items: unknown[] }> = [];
  for (const apiaryId of apiaryIds) {
    for (const entity of APIARY_ENTITIES) {
      try {
        const items = loadFromLocal(entity, userId, apiaryId);
        if (Array.isArray(items)) apiarios.push({ apiary_id: apiaryId, entity, items });
      } catch {
      }
    }
  }
  return { user, apiarios };
};

export {
  TRAPBOXES_COLLECTION,
  addTrapBox,
  updateTrapBox,
  deleteTrapBox,
  getTrapBoxesByApiary,
  renewTrapBait,
  nextTrapBoxId,
  useTrapBoxes,
} from '../lib/trapBoxService';