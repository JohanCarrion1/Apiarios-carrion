// Re-exportar tipos desde types/hive
export type { Hive, Inspection, Task, HiveStatus, QueenMarkColor, User } from './types/hive';
export { HIVE_STATUS_LABELS, QUEEN_MARK_COLORS, STATUS_COLORS, STATUS_META, STATUS_ORDER } from './types/hive';

export const uid = () => Math.random().toString(36).slice(2, 10);

/** Id de colmena/núcleo/fecundador. Va dentro del QR, así que tiene que ser único
 *  de verdad: UUID (con respaldo aleatorio largo si el navegador no lo ofrece). */
export const uidEntidad = (): string =>
  typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
    ? crypto.randomUUID()
    : uid() + uid() + uid();

export interface Toast {
  id: string;
  title: string;
  desc?: string;
  type?: 'success' | 'error';
}

// Constante eliminada - los datos del apiario ahora vienen del apiario activo del usuario

export const MONTHS = ["Ene", "Feb", "Mar", "Abr", "May", "Jun", "Jul", "Ago", "Sep", "Oct", "Nov", "Dic"];
