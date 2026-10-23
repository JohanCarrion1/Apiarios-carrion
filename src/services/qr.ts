// ============================================================
// QR de colmenas, núcleos y fecundadores: el QR lleva un enlace a la unidad
// ============================================================
//
// El QR NO guarda datos de la colmena: solo apunta a ella (`?u=<id>&c=<código>`
// para colmenas/núcleos y `?f=<id>&c=<código>` para fecundadores). Al escanearlo,
// la app busca esa unidad en los datos del usuario (los mismos que se
// sincronizan con Firestore), así la ficha siempre está al día.

import type { Hive } from '../types/hive';

/** Mínimo que un QR necesita de una entidad: id, código y (opcional) nombre. */
export interface QrEntidad {
  id: string;
  code: string;
  name?: string;
}

export type TipoUnidad = 'colmena' | 'nucleo' | 'fecundador';

export interface UnidadQR {
  tipo: TipoUnidad;
  unidad: QrEntidad;
}

/** Enlace que se imprime en el QR. Abierto con la cámara del celular, entra a la app. */
export function enlaceUnidad(hive: Pick<Hive, 'id' | 'code'>, origen?: string): string {
  const base = origen ?? (typeof window !== 'undefined' ? window.location.origin : '');
  return `${base}/dashboard?u=${encodeURIComponent(hive.id)}&c=${encodeURIComponent(hive.code)}`;
}

/** Enlace de un fecundador (baby nuc). Usa el parámetro `f` para no confundirlo
 *  con las colmenas/núcleos (`u`), que son tipos de entidad distintos. */
export function enlaceFecundador(fecundador: QrEntidad, origen?: string): string {
  const base = origen ?? (typeof window !== 'undefined' ? window.location.origin : '');
  return `${base}/dashboard?f=${encodeURIComponent(fecundador.id)}&c=${encodeURIComponent(fecundador.code)}`;
}

/** Enlace correcto según el tipo de unidad, para generar QRs por lotes. */
export function enlaceDeEntidad(entidad: QrEntidad, tipo: TipoUnidad, origen?: string): string {
  return tipo === 'fecundador' ? enlaceFecundador(entidad, origen) : enlaceUnidad(entidad, origen);
}

/** Saca `{id, code, fecundador}` de lo que lea el escáner: enlace de la app o un código suelto ("C-45"). */
export function parsearQR(texto: string): { id?: string; code?: string; fecundador?: boolean } | null {
  const t = (texto ?? '').trim();
  if (!t) return null;
  try {
    const u = new URL(t);
    const f = u.searchParams.get('f') ?? undefined;
    const id = f ?? (u.searchParams.get('u') ?? undefined);
    const code = u.searchParams.get('c') ?? undefined;
    if (id || code) {
      const out: { id?: string; code?: string; fecundador?: boolean } = {};
      if (id) out.id = id;
      if (code) out.code = code;
      if (f) out.fecundador = true;
      return out;
    }
    return null;
  } catch {
    // no es URL: se toma como código suelto
  }
  return /^[\w\-. ]{1,40}$/.test(t) ? { code: t } : null;
}

const norm = (s: string) => s.trim().toUpperCase();

/** Busca en las colmenas, núcleos y fecundadores del usuario; primero por id,
 *  luego por código. Los fecundadores son opcionales para no romper usos previos. */
export function resolverUnidad(
  texto: string,
  hives: Hive[],
  nuclei: Hive[],
  fecundadores: QrEntidad[] = []
): UnidadQR | null {
  const p = parsearQR(texto);
  if (!p) return null;
  const buscar = (lista: QrEntidad[], tipo: TipoUnidad): UnidadQR | null => {
    const porId = p.id ? lista.find((e) => e.id === p.id) : undefined;
    return porId ? { tipo, unidad: porId } : null;
  };
  const porId =
    buscar(hives, 'colmena') ?? buscar(nuclei, 'nucleo') ?? buscar(fecundadores, 'fecundador');
  if (porId) return porId;
  if (p.code) {
    const c = norm(p.code);
    const h = hives.find((x) => norm(x.code) === c);
    if (h) return { tipo: 'colmena', unidad: h };
    const n = nuclei.find((x) => norm(x.code) === c);
    if (n) return { tipo: 'nucleo', unidad: n };
    const f = fecundadores.find((x) => norm(x.code) === c);
    if (f) return { tipo: 'fecundador', unidad: f };
  }
  return null;
}