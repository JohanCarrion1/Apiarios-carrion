const KEY = 'panal_crumbs';
const MAX_CRUMBS = 40;
const PASOS_INCONCLUSOS = ['insp:guardar', 'insp:guardado', 'ia:inicio', 'ia:fin', 'ia:aplicado'];

interface Crumb {
  paso: string;
  t: number;
}

const leer = (): Crumb[] => {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return [];
    const arr = JSON.parse(raw);
    return Array.isArray(arr) ? arr.slice(-MAX_CRUMBS) : [];
  } catch {
    return [];
  }
};

const escribir = (crumbs: Crumb[]): void => {
  try {
    localStorage.setItem(KEY, JSON.stringify(crumbs.slice(-MAX_CRUMBS)));
  } catch {
    /* noop */
  }
};

export function crumb(paso: string): void {
  escribir([...leer(), { paso, t: Date.now() }]);
}

export function crumbInicio(): void {
  escribir([{ paso: 'insp:guardar', t: Date.now() }]);
}

export function crumbFin(): void {
  try {
    localStorage.removeItem(KEY);
  } catch {
    /* noop */
  }
}

export function congelamientoPendiente(): string | null {
  const crumbs = leer();
  if (crumbs.length === 0) return null;
  const ultimo = crumbs[crumbs.length - 1];
  return PASOS_INCONCLUSOS.includes(ultimo.paso) ? ultimo.paso : null;
}
