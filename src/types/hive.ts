import type { PhotoData } from '../services/photos';

export type HiveStatus = 'saludable' | 'revision' | 'alerta' | 'sin_reina';

export type QueenMarkColor = 'verde' | 'amarillo' | 'azul' | 'rojo' | 'blanco' | 'sin_marca';

export type EntityType = 'colmena' | 'nucleo';

export type QueenInfoOrigin = 'criada' | 'comprada' | 'desconocido';

export type BroodPattern = 'uniforme' | 'fallada' | 'zanganera';

export interface QueenInfo {
  origin?: QueenInfoOrigin;
  introducedAt?: string;
  mark?: string;
}

export interface Hive {
  id: string;
  code: string;
  name?: string;
  location?: string;
  queenYear?: number;
  queenMarkColor?: QueenMarkColor;
  status: HiveStatus;
  hasQueen?: boolean;
  queenInfo?: QueenInfo;
  notes?: string;
  entityType?: EntityType;
  fotos?: PhotoData[];
  hiveType?: string;
  colonyOrigin?: string;
  installedAt?: string;
  entranceFacing?: string;
  createdAt: string;
  updatedAt: string;
  apiario?: string;
  apiario_original?: string;
  transferida?: boolean;
  fecha_transferencia?: string;
  motivo_transferencia?: string;
  equipamiento?: Equipamiento;
}

export interface Equipamiento {
  alzas: number;
  rejillaExcluidora: boolean;
  alimentador: boolean;
  trampaPolen: boolean;
  mallaPropoleo: boolean;
  colectorApitoxina: boolean;
}

export const EMPTY_EQUIPAMIENTO: Equipamiento = {
  alzas: 0,
  rejillaExcluidora: false,
  alimentador: false,
  trampaPolen: false,
  mallaPropoleo: false,
  colectorApitoxina: false,
};

export const getEquipamiento = (hive: Hive): Equipamiento => ({
  ...EMPTY_EQUIPAMIENTO,
  ...(hive.equipamiento || {}),
});

export const getEntityType = (hive: Hive): EntityType => {
  return hive.entityType || 'colmena';
};

export const isNucleus = (hive: Hive): boolean => {
  return getEntityType(hive) === 'nucleo';
};

export const hiveHasQueen = (hive: Hive): boolean => hive.hasQueen !== false;

export const QUEEN_INFO_ORIGIN_LABELS: Record<QueenInfoOrigin, string> = {
  criada: 'Criada propia',
  comprada: 'Comprada',
  desconocido: 'Desconocido',
};

export interface Inspection {
  id: string;
  hiveId: string;
  entityType?: EntityType;
  date: string;
  queenSeen: boolean;
  brood: number;
  honey: number;
  varroa: number;
  calm: 1 | 2 | 3;
  note: string;
  fotos?: PhotoData[];
  photos?: string[];
  framesMounted?: number;
  framesWorked?: number;
  framesWithBees?: number;
  broodPattern?: BroodPattern;
  hasSupers?: boolean;
  aiAnalysis?: import('./aiAnalysis').AnalisisFotos;
  honeyArc?: boolean;
}

export interface Treatment {
  id: string;
  hiveId: string;
  product: string;
  dose?: string;
  startDate: string;
  endDate?: string;
  waitingDays: number;
  notes?: string;
  createdAt: string;
}

export interface TreatmentDraft {
  hiveId: string;
  product: string;
  dose?: string;
  startDate: string;
  endDate?: string;
  waitingDays: number;
  notes?: string;
}

export interface Task {
  id: string;
  title: string;
  description?: string;
  hiveId?: string;
  colmenaId?: string;
  dueDate: string;
  priority: 'alta' | 'media' | 'baja';
  tipo?: 'simple' | 'recurrente';
  recurrencia?: number;
  asignado?: string;
  estado?: 'pendiente' | 'completada';
  completed: boolean;
  completedAt?: string;
  createdAt?: string;
}

export interface User {
  email: string;
  name?: string;
}

export const HIVE_STATUS_LABELS: Record<HiveStatus, string> = {
  saludable: 'Saludable',
  revision: 'Revisión',
  alerta: 'Alerta',
  sin_reina: 'Sin reina',
};

export const QUEEN_MARK_COLORS: Record<QueenMarkColor, string> = {
  verde: 'Verde',
  amarillo: 'Amarillo',
  azul: 'Azul',
  rojo: 'Rojo',
  blanco: 'Blanco',
  sin_marca: 'Sin marca',
};

export const STATUS_COLORS: Record<HiveStatus, string> = {
  saludable: '#93cc68',
  revision: '#ffa90a',
  alerta: '#f4552b',
  sin_reina: '#c987c3',
};

export const ENTITY_BORDER_COLORS: Record<'colmena' | 'nucleo' | 'fecundador', string> = {
  colmena: '#E9B44C',
  nucleo: '#C98A4B',
  fecundador: '#B794D9',
};

export const STATUS_HALO_COLORS: Record<HiveStatus, string> = {
  saludable: 'transparent',
  revision: '#F5A623',
  alerta: '#E2694A',
  sin_reina: '#B794D9',
};

export const STATUS_META = STATUS_COLORS;
export const STATUS_ORDER: HiveStatus[] = ['saludable', 'revision', 'alerta', 'sin_reina'];
