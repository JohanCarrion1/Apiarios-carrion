

export type CotizacionEstado = 'pendiente' | 'enviada' | 'aprobada';

export const COTIZACION_ESTADOS: CotizacionEstado[] = ['pendiente', 'enviada', 'aprobada'];

export interface CotizacionProducto {
  id: string;
  nombre: string;
  unidad: string;
  precio: number;
  consultarPrecio?: boolean;
  cantidad: number;
  subtotal: number;
}

export interface CotizacionHistorialEntry {
  estado: CotizacionEstado;
  adminEmail: string;
  ts: string;
}

export interface Cotizacion {
  numero: string;
  fecha: string;
  validezDias: number;
  clienteNombre?: string;
  clienteTelefono?: string;
  notas?: string;
  productos: CotizacionProducto[];
  total: number;
  estado: CotizacionEstado;
  adminEmail: string;
  historial?: CotizacionHistorialEntry[];
  saved?: boolean;
}

export const cotizacionSubtotal = (p: Pick<CotizacionProducto, 'precio' | 'consultarPrecio' | 'cantidad'>): number =>
  p.consultarPrecio ? 0 : (p.precio || 0) * p.cantidad;

export const cotizacionTotal = (lineas: Pick<CotizacionProducto, 'precio' | 'consultarPrecio' | 'cantidad'>[]): number =>
  lineas.reduce((sum, l) => sum + cotizacionSubtotal(l), 0);

export const formatearFechaCorta = (iso: string): string => {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('es-PE', { day: '2-digit', month: '2-digit', year: 'numeric' });
};