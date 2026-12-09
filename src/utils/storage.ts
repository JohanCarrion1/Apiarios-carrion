

import { auth } from '../lib/authSupabaseShim';
import { ADMIN_EMAILS } from '../config';
import { sortByEntityCode } from './entityCode';

export const STORAGE_VERSION = 'panal_v1';

const isDev = typeof import.meta !== 'undefined' && import.meta.env?.DEV === true;

const sessionReadKeys = new Set<string>();

let hydrationInProgress = false;

const writesDuringHydration = new Set<string>();

export const setHydrationInProgress = (value: boolean): void => {
  hydrationInProgress = value;
  if (!value) writesDuringHydration.clear();
};

export const wasWrittenDuringHydration = (key: string, opts: DataOpts = {}): boolean =>
  writesDuringHydration.has(
    entityKey(key, { userId: opts.userId, apiaryId: opts.apiaryId, suffix: opts.suffix })
  );

export const HYDRATION_TTL_MS = 5 * 60 * 1000;

const hydrationStampKey = (userId: string): string =>
  `${STORAGE_VERSION}_user_${userId}_hydratedAt`;

export const loadHydratedAt = (userId: string): number => {
  try {
    const raw = localStorage.getItem(hydrationStampKey(userId));
    if (raw == null) return 0;
    const n = Number(raw);
    return Number.isFinite(n) ? n : 0;
  } catch {
    return 0;
  }
};

export const saveHydratedAt = (userId: string, ts: number = Date.now()): void => {
  try {
    localStorage.setItem(hydrationStampKey(userId), String(ts));
  } catch {
  }
};

export const getCurrentUserId = (): string => {
  if (auth && auth.currentUser) {
    return auth.currentUser.uid;
  }
  return 'anonymous';
};

const safeParse = (raw: string | null): unknown => {
  if (raw == null || raw === '') return undefined;
  try {
    return JSON.parse(raw);
  } catch {
    return undefined;
  }
};

const isEmptyValue = (value: unknown): boolean => {
  if (Array.isArray(value)) return value.length === 0;
  if (value && typeof value === 'object') return Object.keys(value as object).length === 0;
  return value === null || value === undefined || value === '';
};

const countRecords = (value: unknown): number => {
  if (Array.isArray(value)) return value.length;
  if (value && typeof value === 'object') return Object.keys(value as object).length;
  return 1;
};

const stampNow = (): string => {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}_${p(d.getHours())}-${p(d.getMinutes())}-${p(d.getSeconds())}`;
};

const stampToLabel = (stamp: string): string => {
  const [datePart, timePart] = stamp.split('_');
  const d = (datePart || '').split('-');
  const t = (timePart || '').split('-');
  if (d.length !== 3) return stamp;
  const date = `${d[2]}/${d[1]}/${d[0]}`;
  const time = t.length === 3 ? `${t[0]}:${t[1]}:${t[2]}` : '';
  return time ? `${date} ${time}` : date;
};

export const getUserKey = (key: string, userId?: string): string => {
  const uid = userId || getCurrentUserId();
  return `${STORAGE_VERSION}_user_${uid}_${key}`;
};

export const buildEntityKey = (entity: string, scope = '', userId?: string): string => {
  const uid = userId || getCurrentUserId();
  let scoped = scope || '';
  if (scoped.startsWith(`_${uid}`)) {
    scoped = scoped.slice(`_${uid}`.length);
  }
  if (scoped && !scoped.startsWith('_')) {
    scoped = `_${scoped}`;
  }
  return `${STORAGE_VERSION}_user_${uid}_${entity}${scoped}`;
};

export interface EntityKeyOpts {
  userId?: string;
  apiaryId?: string;
  suffix?: string;
}

export const entityKey = (entity: string, opts: EntityKeyOpts = {}): string => {
  const uid = opts.userId || getCurrentUserId();
  const scope = opts.apiaryId ? `_${opts.apiaryId}` : (opts.suffix || '');
  return buildEntityKey(entity, scope, uid);
};

const backupPrefixFor = (storageKey: string): string => {
  const marker = '_user_';
  const idx = storageKey.indexOf(marker);
  if (idx === -1) return `${STORAGE_VERSION}_backup_${storageKey}`;
  const uid = storageKey.slice(idx + marker.length).split('_')[0] || '?';
  const afterUser = storageKey.slice(idx + marker.length + (uid || '').length + 1);
  return `${STORAGE_VERSION}_user_${uid}_backup_${afterUser}`;
};

const DIAS_RESPALDO = 7;

const pruneBackups = (storageKey: string): void => {
  const prefix = backupPrefixFor(storageKey);
  const keys = Object.keys(localStorage)
    .filter((k) => k.startsWith(`${prefix}_`))
    .sort()
    .reverse();
  const conservar = new Set<string>(keys.slice(0, 3));
  const dias = new Set<string>();
  for (const k of keys) {
    const dia = k.slice(prefix.length + 1, prefix.length + 11);
    if (!dias.has(dia) && dias.size < DIAS_RESPALDO) {
      dias.add(dia);
      conservar.add(k);
    }
  }
  keys.forEach((k) => {
    if (conservar.has(k)) return;
    try {
      localStorage.removeItem(k);
    } catch {
    }
  });
};

const createBackup = (storageKey: string, previousRaw: string): void => {
  const previo = safeParse(previousRaw);
  if (previo === undefined || isEmptyValue(previo)) return;
  const prefix = backupPrefixFor(storageKey);
  try {
    localStorage.setItem(`${prefix}_${stampNow()}`, previousRaw);
  } catch {
  }
  try {
    localStorage.setItem(`${prefix}`, previousRaw);
  } catch {
  }
  pruneBackups(storageKey);
};

const listBackups = (storageKey: string): { key: string; stamp: string; raw: string }[] => {
  const prefix = backupPrefixFor(storageKey);
  return Object.keys(localStorage)
    .filter((k) => k.startsWith(`${prefix}_`))
    .sort()
    .reverse()
    .map((k) => ({ key: k, stamp: k.slice(prefix.length + 1), raw: localStorage.getItem(k) || '' }))
    .filter((b) => b.raw !== '');
};

const latestValidBackup = (
  storageKey: string
): { key: string; stamp: string; raw: string } | null => {
  for (const backup of listBackups(storageKey)) {
    if (safeParse(backup.raw) !== undefined) {
      return backup;
    }
  }
  return null;
};

export interface RecuperacionResultado {
  restauradas: { entidad: string; registros: number; antes: number; fecha: string }[];
  revisadas: number;
}

const SELLO_RE = /^(.*)_(\d{4}-\d{2}-\d{2}_\d{2}-\d{2}-\d{2})$/;

export const recuperarDesdeRespaldos = (userId: string, soloSimular = false): RecuperacionResultado => {
  const prefijo = `${STORAGE_VERSION}_user_${userId}_backup_`;
  const mejores = new Map<string, { entidadClave: string; stamp: string; raw: string; n: number }>();
  let revisadas = 0;
  for (const k of Object.keys(localStorage)) {
    if (!k.startsWith(prefijo)) continue;
    const resto = k.slice(prefijo.length);
    const m = SELLO_RE.exec(resto);
    const claveEntidad = m ? m[1] : resto;
    const stamp = m ? m[2] : '';
    const raw = localStorage.getItem(k) || '';
    const parsed = safeParse(raw);
    if (parsed === undefined || isEmptyValue(parsed)) continue;
    revisadas += 1;
    const n = countRecords(parsed);
    const prev = mejores.get(claveEntidad);
    if (!prev || n > prev.n || (n === prev.n && stamp > prev.stamp)) {
      mejores.set(claveEntidad, { entidadClave: claveEntidad, stamp, raw, n });
    }
  }
  const restauradas: RecuperacionResultado['restauradas'] = [];
  for (const [claveEntidad, b] of mejores) {
    const storageKey = `${STORAGE_VERSION}_user_${userId}_${claveEntidad}`;
    const actual = safeParse(localStorage.getItem(storageKey));
    const antes = actual === undefined || isEmptyValue(actual) ? 0 : countRecords(actual);
    if (b.n <= antes) continue;
    const entidad = [...SYNC_ENTITIES].sort((a, c) => c.length - a.length)
      .find((e) => claveEntidad === e || claveEntidad.startsWith(`${e}_`));
    restauradas.push({ entidad: claveEntidad, registros: b.n, antes, fecha: b.stamp ? stampToLabel(b.stamp) : 'respaldo' });
    if (soloSimular) continue;
    const parsed = JSON.parse(b.raw);
    if (entidad) {
      const apiaryId = claveEntidad.length > entidad.length ? claveEntidad.slice(entidad.length + 1) : undefined;
      saveData(entidad, parsed, { userId, apiaryId, force: true });
    } else {
      writeToKey(storageKey, parsed, claveEntidad, true);
    }
  }
  return { restauradas, revisadas };
};

export const DATA_RESTORED_EVENT = 'panal:data-restored';

export interface DataRestoredInfo {
  entity: string;
  storageKey: string;
  date: string;
}

const notifyRestored = (info: DataRestoredInfo): void => {
  try {
    const evt = typeof window !== 'undefined'
      ? new CustomEvent<DataRestoredInfo>(DATA_RESTORED_EVENT, { detail: info })
      : null;
    if (evt) window.dispatchEvent(evt);
  } catch {
  }
};

export const onDataRestored = (listener: (info: DataRestoredInfo) => void): (() => void) => {
  if (typeof window === 'undefined') return () => undefined;
  const handler = (e: Event) => listener((e as CustomEvent<DataRestoredInfo>).detail);
  window.addEventListener(DATA_RESTORED_EVENT, handler);
  return () => window.removeEventListener(DATA_RESTORED_EVENT, handler);
};

export const SYNC_ENTITIES = new Set([
  'apiaries',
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
  'inventory',
  'transferHistory',
  'notifications',
  'settings',
  'harvestUnit',
  'annualGoal',
  'basePrice',
  'events',
  'recurringTasks',
  'flowering',
  'eventTemplates',
  'treatments',
  'conversacionesIA',
  'finanzas',
  'cart',
  'preferencias',
]);

export interface StoreSyncEvent {
  entity: string;
  userId: string;
  apiaryId?: string;
  items: unknown[];
  removed?: boolean;
}

export type StoreSyncHandler = (evt: StoreSyncEvent) => void | Promise<void>;

let syncHandler: StoreSyncHandler | null = null;

export const setSyncHandler = (handler: StoreSyncHandler | null): void => {
  syncHandler = handler;
};

const deriveSyncScope = (
  key: string,
  opts: DataOpts
): { userId: string; apiaryId?: string } => {
  let apiaryId = opts.apiaryId || undefined;
  if (!apiaryId && opts.suffix) {
    let s = opts.suffix;
    const uid = opts.userId || getCurrentUserId();
    if (s.startsWith(`_${uid}`)) s = s.slice(`_${uid}`.length);
    if (s.startsWith('_')) s = s.slice(1);
    if (s && s !== uid) apiaryId = s;
  }
  return { userId: opts.userId || getCurrentUserId(), apiaryId };
};

const notifySync = (
  key: string,
  items: unknown[],
  opts: DataOpts,
  removed = false
): void => {
  if (!syncHandler || !SYNC_ENTITIES.has(key)) return;
  const { userId, apiaryId } = deriveSyncScope(key, opts);
  if (userId === 'anonymous') return;
  try {
    const result = syncHandler({ entity: key, userId, apiaryId, items, removed });
    if (result && typeof (result as Promise<void>).catch === 'function') {
      (result as Promise<void>).catch((error) => {
        console.error(`[STORAGE] Error sincronizando "${key}" con la nube:`, error);
      });
    }
  } catch (error) {
    console.error('[STORAGE] Error notificando sincronización:', error);
  }
};

const readFromKey = <T>(storageKey: string, fallback: T, entity: string): T => {
  const raw = localStorage.getItem(storageKey);
  if (raw == null) {
    return fallback;
  }
  const parsed = safeParse(raw);
  if (parsed !== undefined) {
    sessionReadKeys.add(storageKey);
    return parsed as T;
  }
  const backup = latestValidBackup(storageKey);
  if (backup) {
    const restored = safeParse(backup.raw);
    if (restored !== undefined) {
      try {
        localStorage.setItem(storageKey, backup.raw);
      } catch {
      }
      sessionReadKeys.add(storageKey);
      console.warn(
        `[STORAGE] ⚠️ Datos corruptos en '${storageKey}' restaurados desde backup '${backup.stamp}'`
      );
      notifyRestored({ entity, storageKey, date: stampToLabel(backup.stamp) });
      return restored as T;
    }
  }
  sessionReadKeys.add(storageKey);
  return fallback;
};

export interface DataOpts {
  suffix?: string;
  userId?: string;
  apiaryId?: string;
  force?: boolean;

  sync?: boolean;
}

export const loadData = <T>(key: string, fallback: T, opts: DataOpts = {}): T => {
  const storageKey = entityKey(key, {
    userId: opts.userId,
    apiaryId: opts.apiaryId,
    suffix: opts.suffix,
  });
  return readFromKey<T>(storageKey, fallback, key);
};

const ENTIDADES_SIN_BLINDAJE = new Set(['cart', 'notifications', 'favorites', 'reminders']);

const writeToKey = <T>(storageKey: string, data: T, entity: string, force = false): boolean => {
  const newRaw = JSON.stringify(data);

  if (!force && !sessionReadKeys.has(storageKey)) {
    const existingRaw = localStorage.getItem(storageKey);
    const existing = safeParse(existingRaw);
    const protegida =
      (existing !== undefined && !isEmptyValue(existing) && isEmptyValue(data)) ||
      (hydrationInProgress && existing === undefined && isEmptyValue(data));
    if (protegida) {
      console.warn(
        `[STORAGE] ⛔ Escritura vacía bloqueada sobre '${storageKey}'` +
          `${hydrationInProgress && existing === undefined ? ' (hidratación en curso)' : ''}` +
          ` (se preservan los datos del usuario)`
      );
      return false;
    }
  }

  if (!force) {
    const previo = safeParse(localStorage.getItem(storageKey));
    if (Array.isArray(previo) && Array.isArray(data)) {
      const n = previo.length;
      const m = data.length;
      const sospechoso = !ENTIDADES_SIN_BLINDAJE.has(entity) && ((m === 0 && n >= 4) || (n >= 10 && m < n / 2));
      if (sospechoso) {
        console.warn(
          `[STORAGE] ⛔ Borrado masivo bloqueado en '${storageKey}' (${n} → ${m} registros); se conservan los datos`
        );
        return false;
      }
    }
  }

  const previousRaw = localStorage.getItem(storageKey);
  if (previousRaw === newRaw) {
    sessionReadKeys.add(storageKey);
    if (isDev) {
      console.log(`[STORAGE] skip ${entity}: sin cambios`);
    }
    return false;
  }

  if (previousRaw != null) {
    createBackup(storageKey, previousRaw);
  }

  try {
    localStorage.setItem(storageKey, newRaw);
    sessionReadKeys.add(storageKey);

    if (hydrationInProgress) writesDuringHydration.add(storageKey);
    if (isDev) {
      console.log(`[STORAGE] save ${entity}${storageKey.includes(`_backup_`) ? '' : ''}: ${countRecords(data)} registros`);
    } else {
      console.log(`[STORAGE] save ${entity}: ${countRecords(data)} registros`);
    }
    return true;
  } catch (error) {
    console.error(`❌ [STORAGE] Error al guardar ${entity}:`, error);
    return false;
  }
};

export const trySaveData = <T>(key: string, data: T, opts: DataOpts = {}): boolean => {
  const storageKey = entityKey(key, {
    userId: opts.userId,
    apiaryId: opts.apiaryId,
    suffix: opts.suffix,
  });
  const ok = writeToKey(storageKey, data, key, opts.force);
  if (ok && opts.sync !== false) {
    notifySync(key, Array.isArray(data) ? data : [data], opts);
  }
  return ok;
};

export const saveData = <T>(key: string, data: T, opts: DataOpts = {}): void => {
  trySaveData(key, data, opts);
};

export const saveToStorage = <T>(key: string, data: T, suffix: string = ''): void =>
  saveData(key, data, { suffix });

export const loadFromStorage = <T>(key: string, defaultValue: T, suffix: string = ''): T =>
  loadData(key, defaultValue, { suffix });

export const removeFromStorage = (key: string, suffix: string = ''): void => {
  const storageKey = entityKey(key, { suffix });
  const keys = [storageKey, ...listBackups(storageKey).map((b) => b.key)];
  keys.forEach((k) => {
    try {
      localStorage.removeItem(k);
    } catch {
    }
  });
  notifySync(key, [], { suffix }, true);
};

export const saveHives = (hives: any[], suffix: string = '') => saveData('hives', hives, { suffix });
export const loadHives = (suffix: string = ''): any[] =>
  sortByEntityCode(loadData('hives', [] as any[], { suffix }));

export const saveNuclei = (nuclei: any[], suffix: string = '') => saveData('nuclei', nuclei, { suffix });
export const loadNuclei = (suffix: string = ''): any[] =>
  sortByEntityCode(loadData('nuclei', [] as any[], { suffix }));

export const saveInspections = (inspections: any[], suffix: string = '') => saveData('inspections', inspections, { suffix });
export const loadInspections = (suffix: string = '') => loadData('inspections', [] as any[], { suffix });

export const saveCuadernoInspections = (inspections: any[], suffix: string = '') => saveData('cuadernoInspections', inspections, { suffix });
export const loadCuadernoInspections = (suffix: string = '') => loadData('cuadernoInspections', [] as any[], { suffix });

export const saveTasks = (tasks: any[], suffix: string = '') => saveData('tasks', tasks, { suffix });
export const loadTasks = (suffix: string = '') => loadData('tasks', [] as any[], { suffix });

export const saveHarvests = (harvests: any[], suffix: string = '') => saveData('harvests', harvests, { suffix });
export const loadHarvests = (suffix: string = '') => loadData('harvests', [] as any[], { suffix });

export const saveEvents = (events: any[], suffix: string = '') => saveData('events', events, { suffix });
export const loadEvents = (suffix: string = ''): any[] => loadData('events', [] as any[], { suffix });

export const saveEventTemplates = (templates: any[], suffix: string = '') => saveData('eventTemplates', templates, { suffix });
export const loadEventTemplates = (suffix: string = ''): any[] => loadData('eventTemplates', [] as any[], { suffix });

export const saveRecurringTasks = (tasks: any[], suffix: string = '') => saveData('recurringTasks', tasks, { suffix });
export const loadRecurringTasks = (suffix: string = ''): any[] => loadData('recurringTasks', [] as any[], { suffix });

export const saveFloweringEntries = (entries: any[], suffix: string = '') => saveData('flowering', entries, { suffix });
export const loadFloweringEntries = (suffix: string = ''): any[] => loadData('flowering', [] as any[], { suffix });

export const saveTreatments = (treatments: any[], userId: string, apiaryId: string): void =>
  saveData('treatments', treatments, { userId, apiaryId });
export const loadTreatments = (userId: string, apiaryId: string): any[] =>
  loadData('treatments', [] as any[], { userId, apiaryId });

const LEGACY_CALENDAR_ENTITIES = ['events', 'recurringTasks', 'flowering', 'eventTemplates'] as const;

export const migrateLegacyCalendarScope = (userId: string, apiaryId: string): void => {
  const markerKey = `${STORAGE_VERSION}_user_${userId}_calendarMigrated`;
  if (localStorage.getItem(markerKey) === '1') return;

  let migratedAny = false;
  for (const entity of LEGACY_CALENDAR_ENTITIES) {
    const legacyKey = entityKey(entity, { userId });
    const legacyRaw = localStorage.getItem(legacyKey);
    if (!legacyRaw) continue;

    const legacy = safeParse(legacyRaw);
    if (!Array.isArray(legacy) || legacy.length === 0) continue;

    const scopedKey = entityKey(entity, { userId, apiaryId });
    if (localStorage.getItem(scopedKey) != null) continue;

    localStorage.setItem(scopedKey, legacyRaw);
    sessionReadKeys.add(scopedKey);
    migratedAny = true;
    console.log(
      `[STORAGE] 📦 Calendario migrado al apiario ${apiaryId}: ${legacy.length} registro(s) de '${entity}'`
    );
  }

  try {
    localStorage.setItem(markerKey, '1');
  } catch {
  }
  if (!migratedAny) {
    console.log('[STORAGE] Calendario: no había datos heredados que migrar');
  }
};

export const saveReminders = (reminders: any[]) => saveData('reminders', reminders);
export const loadReminders = () => loadData('reminders', [] as any[]);

export const saveNotifications = (notifications: any[]) => saveData('notifications', notifications.slice(0, 50));
export const loadNotifications = () => loadData('notifications', [] as any[]);

export const saveFavorites = (favorites: string[]) => saveData('favorites', favorites);
export const loadFavorites = () => loadData('favorites', [] as string[]);

export const saveTags = (tags: Record<string, string[]>) => saveData('tags', tags);
export const loadTags = () => loadData('tags', {} as Record<string, string[]>);

export const saveHarvestUnit = (unit: string) => saveData('harvestUnit', unit);
export const loadHarvestUnit = () => loadData('harvestUnit', 'kg' as string);

export const saveAnnualGoal = (goal: number) => saveData('annualGoal', goal);
export const loadAnnualGoal = () => loadData('annualGoal', 100 as number);

export const saveBasePrice = (price: number) => saveData('basePrice', price);
export const loadBasePrice = () => loadData('basePrice', 25 as number);

export const saveConversacionesIA = (estado: unknown, userId?: string): void =>
  saveData('conversacionesIA', estado, { userId });
export const loadConversacionesIA = <T>(fallback: T, userId?: string): T =>
  loadData('conversacionesIA', fallback, { userId });

export const saveLastSelection = (selection: string) => saveData('lastSelection', selection);
export const loadLastSelection = () => loadData('lastSelection', '' as string);

export const saveWeatherCache = (cache: any, userId?: string) =>
  saveData('weatherCache', cache, { userId: userId || getCurrentUserId() });
export const loadWeatherCache = (userId?: string): any =>
  loadData('weatherCache', null, { userId: userId || getCurrentUserId() });

export const loadStoreProducts = (userId?: string): any[] =>
  loadData('products', [] as any[], { userId: userId || getCurrentUserId() });
export const saveStoreProducts = (products: any[], userId?: string): void =>
  saveData('products', products, { userId: userId || getCurrentUserId() });

export const loadStoreCart = (userId?: string): any[] =>
  loadData('cart', [] as any[], { userId: userId || getCurrentUserId() });
export const saveStoreCart = (cart: any[], userId?: string): void =>
  saveData('cart', cart, { userId: userId || getCurrentUserId() });

export const loadReinaCloseMigrated = (userId?: string): boolean =>
  loadData('reinaCloseMigrated', false as boolean, { userId: userId || getCurrentUserId() });
export const saveReinaCloseMigrated = (userId?: string): void =>
  saveData('reinaCloseMigrated', true, { userId: userId || getCurrentUserId() });

export const loadNucleo4ImageMigrated = (userId?: string): boolean =>
  loadData('nucleo4ImageMigrated', false as boolean, { userId: userId || getCurrentUserId() });
export const saveNucleo4ImageMigrated = (userId?: string): void =>
  saveData('nucleo4ImageMigrated', true, { userId: userId || getCurrentUserId() });

export const loadToolImagesMigrated = (userId?: string): boolean =>
  loadData('toolImagesMigrated', false as boolean, { userId: userId || getCurrentUserId() });
export const saveToolImagesMigrated = (userId?: string): void =>
  saveData('toolImagesMigrated', true, { userId: userId || getCurrentUserId() });

export const loadMielPanalImageMigrated = (userId?: string): boolean =>
  loadData('mielPanalImageMigrated', false as boolean, { userId: userId || getCurrentUserId() });
export const saveMielPanalImageMigrated = (userId?: string): void =>
  saveData('mielPanalImageMigrated', true, { userId: userId || getCurrentUserId() });

export const loadMielPanalBraveMigrated = (userId?: string): boolean =>
  loadData('mielPanalBraveMigrated', false as boolean, { userId: userId || getCurrentUserId() });
export const saveMielPanalBraveMigrated = (userId?: string): void =>
  saveData('mielPanalBraveMigrated', true, { userId: userId || getCurrentUserId() });

export const loadMielPanalDirectMigrated = (userId?: string): boolean =>
  loadData('mielPanalDirectMigrated', false as boolean, { userId: userId || getCurrentUserId() });
export const saveMielPanalDirectMigrated = (userId?: string): void =>
  saveData('mielPanalDirectMigrated', true, { userId: userId || getCurrentUserId() });

export const loadMielPanalCloudinaryMigrated = (userId?: string): boolean =>
  loadData('mielPanalCloudinaryMigrated', false as boolean, { userId: userId || getCurrentUserId() });
export const saveMielPanalCloudinaryMigrated = (userId?: string): void =>
  saveData('mielPanalCloudinaryMigrated', true, { userId: userId || getCurrentUserId() });

export const loadMielPanalImgurMigrated = (userId?: string): boolean =>
  loadData('mielPanalImgurMigrated', false as boolean, { userId: userId || getCurrentUserId() });
export const saveMielPanalImgurMigrated = (userId?: string): void =>
  saveData('mielPanalImgurMigrated', true, { userId: userId || getCurrentUserId() });

export const PRODUCTS_STORAGE_KEY = 'panal_v1_admin_products';
export const ADMIN_PRODUCTS_KEY = PRODUCTS_STORAGE_KEY;
export const ADMIN_ORDERS_KEY = 'panal_v1_admin_orders';
const ADMIN_FINAL_CATALOG_FLAG = 'panal_v1_finalCatalog_migrated';

export const PRODUCTS_UPDATED_EVENT = 'products-updated';

const notifyProductsUpdated = (products: any[]): void => {
  try {
    if (typeof window === 'undefined') return;
    const evt = new CustomEvent<{ products: any[] }>(PRODUCTS_UPDATED_EVENT, {
      detail: { products },
    });
    window.dispatchEvent(evt);
  } catch {
  }
};

export const onProductsUpdated = (listener: (products: any[]) => void): (() => void) => {
  if (typeof window === 'undefined') return () => undefined;
  const handler = (e: Event) => {
    const detail = (e as CustomEvent<{ products?: any[] }>).detail;
    if (Array.isArray(detail?.products)) listener(detail.products);
  };
  window.addEventListener(PRODUCTS_UPDATED_EVENT, handler);
  return () => window.removeEventListener(PRODUCTS_UPDATED_EVENT, handler);
};

export const getProductsStorageSizeMB = (products: any[]): number => {
  try {
    return new Blob([JSON.stringify(products)]).size / (1024 * 1024);
  } catch {
    return 0;
  }
};

export const loadAdminProducts = (): any[] => {
  const raw = localStorage.getItem(ADMIN_PRODUCTS_KEY);
  const parsed = raw ? safeParse(raw) : undefined;
  return Array.isArray(parsed) ? (parsed as any[]) : [];
};

export const saveAdminProducts = (products: any[]): void => {
  const newRaw = JSON.stringify(products);
  const prev = localStorage.getItem(ADMIN_PRODUCTS_KEY);
  if (prev != null && prev !== newRaw) createBackup(ADMIN_PRODUCTS_KEY, prev);

  const sizeMB = getProductsStorageSizeMB(products);
  console.log(`📊 Tamaño de localStorage (${ADMIN_PRODUCTS_KEY}): ${sizeMB.toFixed(2)} MB / ${products.length} productos`);
  if (sizeMB > 8) {
    console.warn(
      `⚠️ El catálogo excede 8MB (${sizeMB.toFixed(2)} MB). Considera subir las fotos en vez de guardarlas como Base64.`
    );
  }

  try {
    localStorage.setItem(ADMIN_PRODUCTS_KEY, newRaw);
    notifyProductsUpdated(products);
  } catch (error) {
    console.error('❌ localStorage lleno al guardar el catálogo admin:', error);
  }
};

export const loadAdminOrders = (): any[] => {
  const raw = localStorage.getItem(ADMIN_ORDERS_KEY);
  const parsed = raw ? safeParse(raw) : undefined;
  return Array.isArray(parsed) ? (parsed as any[]) : [];
};

export const saveAdminOrders = (orders: any[]): void => {
  const prev = localStorage.getItem(ADMIN_ORDERS_KEY);
  if (prev != null && prev !== JSON.stringify(orders)) createBackup(ADMIN_ORDERS_KEY, prev);
  try {
    localStorage.setItem(ADMIN_ORDERS_KEY, JSON.stringify(orders));
  } catch (error) {
    console.error('[STORAGE] Error al guardar los pedidos admin:', error);
  }
};

export const migrateCatalogToAdmin = (): void => {
  try {
    if (localStorage.getItem(ADMIN_FINAL_CATALOG_FLAG) === '1') return;
    if (loadAdminProducts().length > 0) {
      localStorage.setItem(ADMIN_FINAL_CATALOG_FLAG, '1');
      return;
    }
    let source: any[] = [];
    const adminUser = ADMIN_EMAILS[0] || 'admin';
    const adminKey = entityKey('products', { userId: adminUser });
    const stored = localStorage.getItem(adminKey);
    if (stored == null) {
      const keys = Object.keys(localStorage).filter((k) => k.startsWith(`${STORAGE_VERSION}_user_`) && k.endsWith('_products'));
      if (keys.length > 0) {
        const first = localStorage.getItem(keys[0]);
        if (first) source = safeParse(first) as any[];
      }
    } else {
      source = safeParse(stored) as any[];
    }
    if (Array.isArray(source) && source.length > 0) {
      saveAdminProducts(source);
    }
    localStorage.setItem(ADMIN_FINAL_CATALOG_FLAG, '1');
  } catch (error) {
    console.error('[STORAGE] Error al migrar el catálogo al panel admin:', error);
  }
};

export const getApiariesKey = (userId: string): string => entityKey('apiaries', { userId });
export const loadApiaries = (userId?: string): any[] =>
  loadData('apiaries', [] as any[], { userId: userId || getCurrentUserId() });
export const saveApiaries = (apiaries: any[], userId?: string): void =>
  saveData('apiaries', apiaries, { userId: userId || getCurrentUserId() });

export const loadActiveApiaryId = (userId?: string): string | null => {
  const uid = userId || getCurrentUserId();
  const raw = localStorage.getItem(`${STORAGE_VERSION}_activeApiary_${uid}`);
  if (raw != null) return safeParse(raw) as string | null;
  const legacy = localStorage.getItem('lastActiveApiarioId');
  return legacy || null;
};
export const saveActiveApiaryId = (apiaryId: string | null, userId?: string): void => {
  const uid = userId || getCurrentUserId();
  const key = `${STORAGE_VERSION}_activeApiary_${uid}`;
  try {
    const previousRaw = localStorage.getItem(key);
    if (previousRaw != null && previousRaw !== JSON.stringify(apiaryId)) {
      createBackup(key, previousRaw);
    }
    localStorage.setItem(key, JSON.stringify(apiaryId));
  } catch (error) {
    console.error('[STORAGE] Error guardando apiario activo:', error);
  }
};
export const saveLastActiveApiarioId = saveActiveApiaryId;

export const getLastActiveApiaryKey = (userId: string): string =>
  `${STORAGE_VERSION}_user_${userId}_lastActiveApiaryId`;

export const loadLastActiveApiaryId = (userId?: string): string | null => {
  const uid = userId || getCurrentUserId();
  const raw = localStorage.getItem(getLastActiveApiaryKey(uid));
  if (raw != null) {
    const parsed = safeParse(raw);
    if (typeof parsed === 'string' && parsed) return parsed;
  }
  return loadActiveApiaryId(uid);
};

export const saveLastActiveApiaryId = (apiaryId: string | null, userId?: string): void => {
  const uid = userId || getCurrentUserId();
  const key = getLastActiveApiaryKey(uid);
  try {
    const previousRaw = localStorage.getItem(key);
    if (previousRaw != null && previousRaw !== JSON.stringify(apiaryId)) {
      createBackup(key, previousRaw);
    }
    localStorage.setItem(key, JSON.stringify(apiaryId));
  } catch (error) {
    console.error('[STORAGE] Error guardando apiario activo:', error);
  }
};

export const LAST_VIEW_STORE = 'tienda';
export const getLastViewKey = (userId: string): string =>
  `${STORAGE_VERSION}_user_${userId}_lastView`;

export const loadLastView = (userId?: string): string | null => {
  const uid = userId || getCurrentUserId();
  const raw = localStorage.getItem(getLastViewKey(uid));
  if (raw != null) {
    const parsed = safeParse(raw);
    if (typeof parsed === 'string' && parsed) return parsed;
  }
  return null;
};

export const saveLastView = (view: string, userId?: string): void => {
  const uid = userId || getCurrentUserId();
  const key = getLastViewKey(uid);
  try {
    const previousRaw = localStorage.getItem(key);
    if (previousRaw != null && previousRaw !== JSON.stringify(view)) {
      createBackup(key, previousRaw);
    }
    localStorage.setItem(key, JSON.stringify(view));
  } catch (error) {
    console.error('[STORAGE] Error guardando vista activa:', error);
  }
};

export const saveLanguage = (language: string): void => {
  localStorage.setItem('language', language);
  console.log(`💾 [STORAGE] Guardado: language (compartido)`);
};
export const loadLanguage = (): string => {
  const item = localStorage.getItem('language');
  return item || 'es';
};

export const saveSettings = (settings: any, opts: DataOpts = {}): void => {
  saveData('settings', settings, opts);
};
export const loadSettings = (): any => {
  const uid = getCurrentUserId();
  const versionedRaw = localStorage.getItem(entityKey('settings', { userId: uid }));
  if (versionedRaw != null) {
    const parsed = safeParse(versionedRaw);
    if (parsed !== undefined) return parsed;
  }
  const legacyRaw = localStorage.getItem('settings');
  if (legacyRaw != null) {
    const parsed = safeParse(legacyRaw);
    if (parsed !== undefined) return parsed;
  }
  return {};
};

export const getBreedingLotsKey = (userId: string, apiaryId: string): string =>
  entityKey('breeding', { userId, apiaryId });
export const loadBreedingLots = (userId: string, apiaryId: string): any[] =>
  loadData('breeding', [] as any[], { userId, apiaryId });
export const saveBreedingLots = (lots: any[], userId: string, apiaryId: string): void =>
  saveData('breeding', lots, { userId, apiaryId });

export const getFecundadoresKey = (userId: string, apiaryId: string): string =>
  entityKey('fecundadores', { userId, apiaryId });
export const loadFecundadores = (userId: string, apiaryId: string): any[] =>
  sortByEntityCode(loadData('fecundadores', [] as any[], { userId, apiaryId }));
export const saveFecundadores = (fecundadores: any[], userId: string, apiaryId: string): void =>
  saveData('fecundadores', fecundadores, { userId, apiaryId });

export const getQueensKey = (userId: string, apiaryId: string): string =>
  entityKey('queens', { userId, apiaryId });
export const loadQueens = (userId: string, apiaryId: string): any[] =>
  loadData('queens', [] as any[], { userId, apiaryId });
export const saveQueens = (queens: any[], userId: string, apiaryId: string): void =>
  saveData('queens', queens, { userId, apiaryId });

export const getQueenHistoryKey = (userId: string, apiaryId: string): string =>
  entityKey('queenHistory', { userId, apiaryId });
export const loadQueenHistory = (userId: string, apiaryId: string): any[] =>
  loadData('queenHistory', [] as any[], { userId, apiaryId });
export const saveQueenHistory = (entries: any[], userId: string, apiaryId: string): void =>
  saveData('queenHistory', entries, { userId, apiaryId });

export const getCuadernoEntriesKey = (userId: string, apiaryId: string): string =>
  entityKey('cuadernoEntries', { userId, apiaryId });
export const loadCuadernoEntries = (userId: string, apiaryId: string): any[] =>
  loadData('cuadernoEntries', [] as any[], { userId, apiaryId });
export const saveCuadernoEntries = (entries: any[], userId: string, apiaryId: string): void =>
  saveData('cuadernoEntries', entries, { userId, apiaryId });

export const getInventoryKey = (userId: string): string => entityKey('inventory', { userId });
export const loadInventory = (userId: string): any[] =>
  loadData('inventory', [] as any[], { userId });
export const saveInventory = (items: any[], userId: string): void =>
  saveData('inventory', items, { userId });

export const getTransferHistoryKey = (userId: string): string =>
  entityKey('transferHistory', { userId });

const LEGACY_ENTITY_MAP: Record<string, string> = {
  hives: 'hives',
  colmenas: 'hives',
  nuclei: 'nuclei',
  nucleos: 'nuclei',
  inspections: 'inspections',
  inspecciones: 'inspections',
  tasks: 'tasks',
  tareas: 'tasks',
  harvests: 'harvests',
  cosechas: 'harvests',
  queens: 'queens',
  reinas: 'queens',
  breeding: 'breeding',
  breedingLots: 'breeding',
  fecundadores: 'fecundadores',
  fecundador: 'fecundadores',
  queenHistory: 'queenHistory',
  cuadernoEntries: 'cuadernoEntries',
  inventory: 'inventory',
  apiarios: 'apiaries',
  apiaries: 'apiaries',
  activeApiary: 'activeApiary',
  events: 'events',
  eventTemplates: 'eventTemplates',
  event_templates: 'eventTemplates',
  recurringTasks: 'recurringTasks',
  recurring_tasks: 'recurringTasks',
  flowering: 'flowering',
  notifications: 'notifications',
  reminders: 'reminders',
  favorites: 'favorites',
  tags: 'tags',
  harvestUnit: 'harvestUnit',
  harvest_unit: 'harvestUnit',
  annualGoal: 'annualGoal',
  annual_goal: 'annualGoal',
  basePrice: 'basePrice',
  base_price: 'basePrice',
  lastSelection: 'lastSelection',
  weatherCache: 'weatherCache',
  weather_cache: 'weatherCache',
  settings: 'settings',
  transferHistory: 'transferHistory',
};

const APIARY_ENTITIES = new Set([
  'hives', 'colmenas', 'nuclei', 'nucleos', 'inspections', 'inspecciones',
  'tasks', 'tareas', 'harvests', 'cosechas', 'queens', 'reinas',
  'breedingLots', 'fecundadores', 'queenHistory', 'cuadernoEntries',
]);

const URL_SAFE_WORDS = new Set([
  'hives', 'nuclei', 'inspections', 'tasks', 'harvests', 'queens',
  'apiarios', 'apiaries', 'activeApiary', 'inventory', 'transferHistory',
  'weatherCache', 'settings',
]);

const BARE_GLOBAL_KEYS: { legacy: string; entity: string }[] = [
  { legacy: 'hives', entity: 'hives' },
  { legacy: 'nuclei', entity: 'nuclei' },
  { legacy: 'inspections', entity: 'inspections' },
  { legacy: 'tasks', entity: 'tasks' },
  { legacy: 'harvests', entity: 'harvests' },
  { legacy: 'colmenas', entity: 'hives' },
  { legacy: 'nucleos', entity: 'nuclei' },
  { legacy: 'inspecciones', entity: 'inspections' },
  { legacy: 'tareas', entity: 'tasks' },
  { legacy: 'cosechas', entity: 'harvests' },
  { legacy: 'reinas', entity: 'queens' },
  { legacy: 'settings', entity: 'settings' },
  { legacy: 'lastSelection', entity: 'lastSelection' },
  { legacy: 'weather_cache', entity: 'weatherCache' },
  { legacy: 'panal_events', entity: 'events' },
  { legacy: 'panal_event_templates', entity: 'eventTemplates' },
  { legacy: 'panal_recurring_tasks', entity: 'recurringTasks' },
  { legacy: 'panal_flowering', entity: 'flowering' },
  { legacy: 'panal_notifications', entity: 'notifications' },
  { legacy: 'panal_reminders', entity: 'reminders' },
  { legacy: 'panal_harvests', entity: 'harvests' },
  { legacy: 'panal_harvest_unit', entity: 'harvestUnit' },
  { legacy: 'panal_annual_goal', entity: 'annualGoal' },
  { legacy: 'panal_base_price', entity: 'basePrice' },
  { legacy: 'hive_favorites', entity: 'favorites' },
  { legacy: 'hive_tags', entity: 'tags' },
];

const parseLegacyKey = (
  key: string,
  fallbackUserId: string
): { userId: string; entity: string; apiaryId?: string } | null => {
  const mApiary = key.match(/^user_([^_]+)_apiary_(.+)_([A-Za-z]+)$/);
  if (mApiary && LEGACY_ENTITY_MAP[mApiary[3]]) {
    if (!APIARY_ENTITIES.has(mApiary[3]) && mApiary[3] !== 'queens') {
    }
    const apiaryId = APIARY_ENTITIES.has(mApiary[3]) ? mApiary[2] : undefined;
    return { userId: mApiary[1], entity: LEGACY_ENTITY_MAP[mApiary[3]], apiaryId };
  }

  const mUserEntity = key.match(/^user_([^_]+)_([A-Za-z]+)$/);
  if (mUserEntity && LEGACY_ENTITY_MAP[mUserEntity[2]]) {
    return { userId: mUserEntity[1], entity: LEGACY_ENTITY_MAP[mUserEntity[2]] };
  }

  const mEntityApiary = key.match(/^([A-Za-z]+)_([^_]+)_([^_]+)$/);
  if (mEntityApiary && URL_SAFE_WORDS.has(mEntityApiary[1]) && APIARY_ENTITIES.has(mEntityApiary[1])) {
    return { userId: mEntityApiary[2], entity: LEGACY_ENTITY_MAP[mEntityApiary[1]], apiaryId: mEntityApiary[3] };
  }

  const mEntityUid = key.match(/^([A-Za-z]+)_([^_]+)$/);
  if (mEntityUid && URL_SAFE_WORDS.has(mEntityUid[1])) {
    return { userId: mEntityUid[2], entity: LEGACY_ENTITY_MAP[mEntityUid[1]] };
  }

  const mPanal = key.match(/^panal_([a-z_]+)(?:_([^_]+))?$/);
  if (mPanal && LEGACY_ENTITY_MAP[mPanal[1]]) {
    return { userId: mPanal[2] || fallbackUserId, entity: LEGACY_ENTITY_MAP[mPanal[1]] };
  }

  const bare = BARE_GLOBAL_KEYS.find((b) => b.legacy === key);
  if (bare) {
    return { userId: fallbackUserId, entity: bare.entity };
  }

  return null;
};

export const runMigrations = (userId?: string): void => {
  const fallbackUserId = userId || getCurrentUserId();
  console.log('🔄 [MIGRATION] Iniciando migración de claves legado → versionadas...');

  const keys = Object.keys(localStorage);
  let migrated = 0;

  keys.forEach((legacyKey) => {
    if (legacyKey.startsWith(`${STORAGE_VERSION}_`)) return;
    if (legacyKey.startsWith('migration_completed_')) return;
    if (legacyKey === 'language' || legacyKey === 'lastActiveApiarioId') return;
    if (legacyKey === 'settings' && userId) {
    }

    const parsed = parseLegacyKey(legacyKey, fallbackUserId);
    if (!parsed) return;

    const entity = parsed.entity;
    const targetKey = `${STORAGE_VERSION}_user_${parsed.userId}_${entity}${
      parsed.apiaryId ? `_${parsed.apiaryId}` : ''
    }`;

    const raw = localStorage.getItem(legacyKey);
    if (raw == null || raw === '') return;
    const parsedRaw = safeParse(raw);
    if (parsedRaw === undefined) return;

    const existingTarget = localStorage.getItem(targetKey);
    if (existingTarget != null && safeParse(existingTarget) !== undefined && !isEmptyValue(safeParse(existingTarget))) {
      return;
    }

    try {
      localStorage.setItem(targetKey, raw);
      migrated++;
      const n = countRecords(parsedRaw);
      console.log(`[MIGRATION] Migrados ${n} registros de '${legacyKey}' a '${targetKey}'`);
    } catch (error) {
      console.error(`[MIGRATION] Error migrando '${legacyKey}':`, error);
    }
  });

  if (migrated > 0) {
    console.log(`✅ [MIGRATION] Migración completada: ${migrated} claves migradas`);
  } else {
    console.log('✅ [MIGRATION] Sin claves legado pendientes');
  }
};

export const migrateOldData = (): void => {
  runMigrations();
};

const removeKeyAndBackups = (storageKey: string): void => {
  const keys = [storageKey, ...listBackups(storageKey).map((b) => b.key)];
  keys.forEach((k) => {
    try {
      localStorage.removeItem(k);
    } catch {
    }
  });
};

export const removeApiaryData = (userId: string, apiaryId: string): void => {
  ['hives', 'nuclei', 'inspections', 'tasks', 'harvests'].forEach((entity) => {
    removeFromStorage(entity, `_${userId}_${apiaryId}`);
    try {
      localStorage.removeItem(`${entity}_${userId}_${apiaryId}`);
    } catch {}
  });
  ['breeding', 'queens', 'queenHistory', 'cuadernoEntries'].forEach((entity) => {
    const k = entityKey(entity, { userId, apiaryId });
    removeKeyAndBackups(k);
    const legacyMaps: Record<string, string> = {
      breeding: 'breedingLots', queens: 'queens', queenHistory: 'queenHistory', cuadernoEntries: 'cuadernoEntries',
    };
    try {
      localStorage.removeItem(`user_${userId}_apiary_${apiaryId}_${legacyMaps[entity]}`);
    } catch {}
  });

  const fecundadoresKey = entityKey('fecundadores', { userId, apiaryId });
  removeKeyAndBackups(fecundadoresKey);
  try {
    localStorage.removeItem(`user_${userId}_apiary_${apiaryId}_fecundadores`);
  } catch {}
};

export const clearUserData = (): void => {
  const uid = getCurrentUserId();
  console.log(`🗑️ [STORAGE] Limpiando todos los datos del usuario: ${uid}`);

  const userPrefix = `${STORAGE_VERSION}_user_${uid}`;
  Object.keys(localStorage).forEach((key) => {
    if (key.startsWith(`${userPrefix}_`) || key.startsWith(`${userPrefix}`) && key.length > userPrefix.length) {
      removeKeyAndBackups(key);
    } else if (
      key.includes(`_${uid}_`) ||
      key.endsWith(`_${uid}`) ||
      key.startsWith(`user_${uid}_`) ||
      key.startsWith(`panal_events_${uid}`) ||
      key.startsWith(`panal_harvests_${uid}`) ||
      key.startsWith(`migration_completed_${uid}`)
    ) {
      removeKeyAndBackups(key);
    }
  });

  console.log('✅ [STORAGE] Datos del usuario limpiados');
};

export interface ExportPayload {
  app: 'panal';
  version: 1;
  exportedAt: string;
  user: string;
  data: Record<string, string>;
}

export const exportUserData = (): ExportPayload => {
  const uid = getCurrentUserId();
  const data: Record<string, string> = {};

  Object.keys(localStorage).forEach((key) => {
    const raw = localStorage.getItem(key);
    if (raw == null) return;
    const own =
      key.startsWith(`${STORAGE_VERSION}_user_${uid}_`) ||
      key === `${STORAGE_VERSION}_activeApiary_${uid}` ||
      key.includes(`_${uid}_`) ||
      key.endsWith(`_${uid}`) ||
      key.startsWith(`user_${uid}_`);
    const shared = key === 'settings' || key === 'language' || key === 'lastActiveApiarioId';
    if (own || shared) {
      data[key] = raw;
    }
  });

  return {
    app: 'panal',
    version: 1,
    exportedAt: new Date().toISOString(),
    user: uid,
    data,
  };
};

const isPanalBackup = (payload: unknown): payload is ExportPayload => {
  return (
    payload != null &&
    typeof payload === 'object' &&
    (payload as ExportPayload).app === 'panal' &&
    (payload as ExportPayload).data != null &&
    typeof (payload as ExportPayload).data === 'object'
  );
};

export const importUserData = (
  payload: unknown
): { applied: number; keys: string[]; errors: string[] } => {
  const errors: string[] = [];
  const applied: string[] = [];

  if (isPanalBackup(payload)) {
    Object.entries(payload.data).forEach(([key, value]) => {
      if (typeof value !== 'string') {
        errors.push(`Clave '${key}' con valor no válido`);
        return;
      }
      try {
        const parsed = JSON.parse(value);
        writeToKey(key, parsed, key, true);
        if (!key.endsWith(`__backup`)) {
        }
        applied.push(key);
      } catch (error) {
        errors.push(`Clave '${key}' con JSON inválido`);
      }
    });
    return { applied: applied.length, keys: applied, errors };
  }

  if (payload != null && typeof payload === 'object') {
    const legacy = payload as Record<string, unknown>;
    const hasAny = ['hives', 'inspections', 'tasks', 'events', 'settings'].some((k) => legacy[k] !== undefined);
    if (hasAny) {
      if (legacy.hives !== undefined) { saveData('hives', legacy.hives, { force: true }); applied.push('hives'); }
      if (legacy.nuclei !== undefined) { saveData('nuclei', legacy.nuclei, { force: true }); applied.push('nuclei'); }
      if (legacy.inspections !== undefined) { saveData('inspections', legacy.inspections, { force: true }); applied.push('inspections'); }
      if (legacy.tasks !== undefined) { saveData('tasks', legacy.tasks, { force: true }); applied.push('tasks'); }
      if (legacy.harvests !== undefined) { saveData('harvests', legacy.harvests, { force: true }); applied.push('harvests'); }
      if (legacy.events !== undefined) { saveData('events', legacy.events, { force: true }); applied.push('events'); }
      if (legacy.settings !== undefined) { saveSettings(legacy.settings); applied.push('settings'); }
      return { applied: applied.length, keys: applied, errors };
    }
  }

  throw new Error('Estructura de backup no válida');
};
export interface Preferencias {
  language?: 'es' | 'en';
  iaProveedor?: string;
  iaAvisoAceptado?: boolean;
}

export const loadPreferencias = (userId?: string): Preferencias => {
  const v = loadData<unknown>('preferencias', {}, { userId: userId || getCurrentUserId() });
  return v && typeof v === 'object' && !Array.isArray(v) ? (v as Preferencias) : {};
};

export const savePreferencia = <K extends keyof Preferencias>(clave: K, valor: Preferencias[K], userId?: string): void => {
  const uid = userId || getCurrentUserId();
  if (!uid || uid === 'anonymous') return;
  const actual = loadPreferencias(uid);
  if (actual[clave] === valor) return;
  saveData('preferencias', { ...actual, [clave]: valor }, { userId: uid, force: true });
};
