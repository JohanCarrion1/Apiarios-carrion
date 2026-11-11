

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

export type DocumentoTipo = 'DNI' | 'CE' | 'RUC';
export type EnvioMetodo = 'agencia' | 'delivery_huaraz' | 'recojo';

export const ENVIO_LABEL: Record<EnvioMetodo, string> = {
  agencia: 'Envío por agencia',
  delivery_huaraz: 'Delivery en Huaraz',
  recojo: 'Recojo en tienda',
};

export interface PedidoCliente {
  nombre: string;
  telefono: string;
  correo?: string;
  direccion: string;
  documentoTipo?: DocumentoTipo;
  documento?: string;
  razonSocial?: string;
  departamento?: string;
  provincia?: string;
  distrito?: string;
  referencia?: string;
  envioMetodo?: EnvioMetodo;
  agencia?: string;
  agenciaSede?: string;
}

export interface VerificacionComprobante {
  estado: 'ok' | 'revisar' | 'rechazado';
  motivos: string[];
  monto: number | null;
  destinatario: string | null;
  fecha: string | null;
  operacion: string | null;
  duplicado?: boolean;
  verificadoAt?: string;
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
  verificacion?: VerificacionComprobante;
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