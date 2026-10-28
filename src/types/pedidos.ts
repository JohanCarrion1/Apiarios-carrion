

export type PedidoEstado = 'pendiente_pago' | 'pagado' | 'rechazado' | 'completado';

export const PEDIDO_ESTADOS: PedidoEstado[] = ['pendiente_pago', 'pagado', 'rechazado', 'completado'];

export const PEDIDO_ESTADO_LABEL: Record<PedidoEstado, string> = {
  pendiente_pago: 'Pendiente de pago',
  pagado: 'Pagado',
  rechazado: 'Rechazado',
  completado: 'Completado',
};

export type MetodoPago = 'yape' | 'mercadopago';

export const METODO_PAGO_LABEL: Record<MetodoPago, string> = {
  yape: 'Yape',
  mercadopago: 'Mercado Pago',
};

export interface PedidoCliente {
  nombre: string;
  telefono: string;
  correo?: string;
  direccion: string;
}

export interface PedidoProducto {
  id: string;
  nombre: string;
  unidad: string;
  precio: number;
  consultarPrecio: boolean;
  cantidad: number;
  subtotal: number;
}

export interface ComprobantePago {
  url: string;
  nombre: string;
  mime: string;
  tamaño: number;
  subidoAt: string;
}

export interface PedidoEstadoEvent {
  estado: PedidoEstado;
  descripcion?: string;
  at: string;
  actor: string;
}

export interface Pedido {
  numero: string;
  clienteUid: string;
  clienteEmail?: string;
  cliente: PedidoCliente;
  productos: PedidoProducto[];
  total: number;
  comprobantePago?: ComprobantePago;
  metodoPago: MetodoPago;
  mpPaymentId?: string;
  mpStatus?: string;
  estado: PedidoEstado;
  motivoRechazo?: string;
  historial: PedidoEstadoEvent[];
  fechaCreacion: string;
  saved?: boolean;
}

export const pedidoSubtotal = (
  p: Pick<PedidoProducto, 'precio' | 'consultarPrecio' | 'cantidad'>
): number => (p.consultarPrecio ? 0 : (p.precio || 0) * p.cantidad);

export const pedidoTotal = (
  lineas: Pick<PedidoProducto, 'precio' | 'consultarPrecio' | 'cantidad'>[]
): number => lineas.reduce((sum, l) => sum + pedidoSubtotal(l), 0);