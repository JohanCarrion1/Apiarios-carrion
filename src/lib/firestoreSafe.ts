

/** Copia profunda sin `undefined` (los NaN/Infinity pasan a null). */
export function sinUndefined<T>(valor: T): T {
  if (valor === undefined || valor === null) return valor;
  return JSON.parse(JSON.stringify(valor)) as T;
}

const claveStorage = (userId: string) => `sync_pendiente_v1_${userId}`;
const idEntidad = (apiaryId: string, entity: string) => `${apiaryId}|${entity}`;

const leer = (userId: string): string[] => {
  try {
    const raw = window.localStorage.getItem(claveStorage(userId));
    const lista = raw ? (JSON.parse(raw) as unknown) : [];
    return Array.isArray(lista) ? (lista as string[]) : [];
  } catch {
    return [];
  }
};

const guardar = (userId: string, lista: string[]): void => {
  try {
    if (lista.length) window.localStorage.setItem(claveStorage(userId), JSON.stringify(lista));
    else window.localStorage.removeItem(claveStorage(userId));
  } catch {
    /* sin localStorage no hay marca: se comporta como antes */
  }
};

export function marcarPendiente(userId: string, apiaryId: string, entity: string): void {
  const id = idEntidad(apiaryId, entity);
  const lista = leer(userId);
  if (!lista.includes(id)) guardar(userId, [...lista, id]);
}

export function limpiarPendiente(userId: string, apiaryId: string, entity: string): void {
  const id = idEntidad(apiaryId, entity);
  const lista = leer(userId);
  if (lista.includes(id)) guardar(userId, lista.filter((x) => x !== id));
}

export function hayPendiente(userId: string, apiaryId: string, entity: string): boolean {
  return leer(userId).includes(idEntidad(apiaryId, entity));
}
