

import type { PhotoData } from '../services/photos';

export type FecundadorQueenState = 'celda_real' | 'virgen' | 'fecundada' | 'en_puesta' | 'huerfano';

export type FecundadorEstado = 'activo' | 'promovido';

export type FecundadorHistorialTipo =
  | 'creado'
  | FecundadorQueenState
  | 'promovido'
  | 'reina_asignada'
  | 'eliminado'
  | 'inspeccion';

export interface FecundadorHistorialEntry {
  id: string;
  fecha: string;
  tipo: FecundadorHistorialTipo;
  descripcion?: string;
  photos?: string[];
  aiAnalysis?: import('./aiAnalysis').AnalisisFotos;
}

export interface FecundadorPromotion {
  nucleoId: string;
  nucleoCode: string;
  fecha: string;
}

export interface Fecundador {
  id: string;
  code: string;
  name?: string;
  location?: string;
  hiveType?: string;
  breedingLotId?: string;
  queenState: FecundadorQueenState;
  fechaHuerfano?: string;
  fechaCelda?: string;
  fechaNacimiento?: string;
  fechaFecundacion?: string;
  fechaPuesta?: string;
  notes?: string;
  estado: FecundadorEstado;
  promotion?: FecundadorPromotion;
  proximaRevision?: string;
  fotos?: PhotoData[];
  photos?: string[];
  historial: FecundadorHistorialEntry[];
  createdAt: string;
  updatedAt: string;
  apiario?: string;
  apiario_original?: string;
  transferida?: boolean;
  fecha_transferencia?: string;
  motivo_transferencia?: string;
}

export const FECUNDADOR_STATE_ORDER: FecundadorQueenState[] = [
  'celda_real',
  'virgen',
  'fecundada',
  'en_puesta',
];

export const FECUNDADOR_STATE_SELECTABLE: FecundadorQueenState[] = [...FECUNDADOR_STATE_ORDER, 'huerfano'];

export const FECUNDADOR_STATE_LABELS: Record<FecundadorQueenState, string> = {
  celda_real: 'Celda real',
  virgen: 'Virgen',
  fecundada: 'Fecundada',
  en_puesta: 'En puesta',
  huerfano: 'Huérfano',
};

export const FECUNDADOR_STATE_COLORS: Record<FecundadorQueenState, string> = {
  celda_real: '#ffa90a',
  virgen: '#6fa8dc',
  fecundada: '#c987c3',
  en_puesta: '#93cc68',
  huerfano: '#f4552b',
};

export const fecundadorStateIndex = (state: FecundadorQueenState): number =>
  FECUNDADOR_STATE_ORDER.indexOf(state);

export const nextFecundadorState = (state: FecundadorQueenState): FecundadorQueenState | null => {
  if (state === 'huerfano') return 'celda_real';
  const idx = fecundadorStateIndex(state);
  if (idx < 0 || idx >= FECUNDADOR_STATE_ORDER.length - 1) return null;
  return FECUNDADOR_STATE_ORDER[idx + 1];
};

export const fecundadorStateDateField: Record<FecundadorQueenState, keyof Fecundador> = {
  celda_real: 'fechaCelda',
  virgen: 'fechaNacimiento',
  fecundada: 'fechaFecundacion',
  en_puesta: 'fechaPuesta',
  huerfano: 'fechaHuerfano',
};