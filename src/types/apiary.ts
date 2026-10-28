

import type { PhotoData } from '../services/photos';

export type HiveType = 'langstroth' | 'layens' | 'dadant' | 'otros';

export interface HiveTypeOption {
  value: HiveType;
  label: string;
  description: string;
}

export const HIVE_TYPE_OPTIONS: HiveTypeOption[] = [
  {
    value: 'langstroth',
    label: 'Langstroth',
    description: 'Estándar de cuadros móviles · el más común',
  },
  {
    value: 'layens',
    label: 'Layens',
    description: 'Horizontal, ideal para climas fríos',
  },
  {
    value: 'dadant',
    label: 'Dadant',
    description: 'Cuadros grandes, muy bueno para la cría',
  },
  {
    value: 'otros',
    label: 'Otros',
    description: 'Otro modelo o colmenar mixto',
  },
];

export const DEFAULT_HIVE_TYPE: HiveType = 'langstroth';

export function apiaryHiveTypes(a?: { hiveType?: string; hiveTypes?: string[] } | null): string[] {
  if (!a) return [];
  const lista = Array.isArray(a.hiveTypes) && a.hiveTypes.length > 0 ? a.hiveTypes : a.hiveType ? [a.hiveType] : [];
  return Array.from(new Set(lista));
}

export function hiveTypeLabel(value?: HiveType | string): string {
  return HIVE_TYPE_OPTIONS.find((o) => o.value === value)?.label ?? '—';
}

export interface ApiaryCoordinates {
  lat: number;
  lng: number;
  address?: string;
}

export interface Apiary {
  id: string;
  userId: string;
  name: string;
  location?: string;
  address?: string;
  coordinates?: ApiaryCoordinates;
  altitud?: number;
  hiveType?: HiveType;
  hiveTypes?: HiveType[];
  fotos?: PhotoData[];
  createdAt: string;
  updatedAt: string;
}
