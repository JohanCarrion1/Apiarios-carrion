

export type PolinizacionEstado = 'pendiente' | 'activo' | 'completado' | 'cancelado';

export const POLINIZACION_ESTADOS: PolinizacionEstado[] = [
  'pendiente',
  'activo',
  'completado',
  'cancelado',
];

export const POLINIZACION_ESTADO_LABELS: Record<PolinizacionEstado, string> = {
  pendiente: 'Pendiente',
  activo: 'Activo',
  completado: 'Completado',
  cancelado: 'Cancelado',
};

export const POLINIZACION_ESTADO_COLORS: Record<PolinizacionEstado, string> = {
  pendiente: '#ffa90a',
  activo: '#93cc68',
  completado: '#8fa3bf',
  cancelado: '#f4552b',
};

export const CULTIVOS_POLINIZACION = [
  'Palto',
  'Arándano',
  'Manzana',
  'Pera',
  'Cítricos',
  'Kiwi',
  'Almendra',
  'Otros',
] as const;

export interface ClientePolinizacion {
  nombre: string;
  telefono: string;
}

export interface ContratoPolinizacion {
  id: string;
  userId: string;
  cliente: ClientePolinizacion;
  cultivo: string;
  cantidadColmenas: number;
  colmenasAsignadas: string[];
  fechaInicio: string;
  fechaFin: string;
  ubicacion: string;
  precioPorColmena: number;
  total: number;
  estado: PolinizacionEstado;
  notas: string;
  createdAt?: unknown;
  updatedAt?: unknown;
  saved?: boolean;
}

export interface PolinizacionInput {
  clienteNombre: string;
  clienteTelefono: string;
  cultivo: string;
  cantidadColmenas: number;
  colmenasAsignadas: string[];
  fechaInicio: string;
  fechaFin: string;
  ubicacion: string;
  precioPorColmena: number;
  estado: PolinizacionEstado;
  notas: string;
}

export const polinizacionTotal = (cantidad: number, precio: number): number => {
  const c = Number(cantidad);
  const p = Number(precio);
  if (!Number.isFinite(c) || !Number.isFinite(p)) return 0;
  return Math.round(c * p * 100) / 100;
};

export const formatSolesPolinizacion = (n: number): string =>
  new Intl.NumberFormat('es-PE', {
    style: 'currency',
    currency: 'PEN',
    minimumFractionDigits: n % 1 === 0 ? 0 : 2,
  }).format(Number(n) || 0);