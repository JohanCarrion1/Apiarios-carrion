

import { useEffect, useState } from 'react';
import { docsSuscribir, ErrorDocs } from './docsSupabase';
import { supabase, supabaseConfigurado } from './supabaseCliente';
import { auth } from './authSupabaseShim';
import { sanitizeText } from '../utils/sanitize';
import { isEmailAdmin } from './adminAccess';
import { useAuth } from '../context/AuthContext';
import { POR_ENCARGO_MACRO } from '../types/store';
import { PEDIDO_ESTADOS, type MetodoPago, type Pedido, type PedidoCliente, type PedidoEstado, type PedidoProducto, type ComprobantePago } from '../types/pedidos';

export const PEDIDOS_COLLECTION = 'pedidos';

export const numeroPedido = (numero: string): number => {
  const m = /^PED-(\d+)$/.exec(numero || '');
  return m ? Number(m[1]) : 0;
};

export const YAPE_QR_IMAGE = '/yape-qr.png';

const BUCKET_COMPROBANTES = 'comprobantes';
const prefijoPrivado = `/storage/v1/object/authenticated/${BUCKET_COMPROBANTES}/`;
const prefijoAnterior = '/storage/v1/object/public/fotos/';
const extensionesImagen = new Map([['image/jpeg', 'jpg'], ['image/png', 'png'], ['image/webp', 'webp']]);
const urlSupabase = () => new URL(import.meta.env.VITE_SUPABASE_URL as string).origin;

export const COMPROBANTE_MAX_MB = 2;
export const COMPROBANTE_ACEPTADOS = Array.from(extensionesImagen.keys());

export const ESTADOS_ADMIN: PedidoEstado[] = ['pendiente_pago', 'pagado', 'rechazado', 'completado'];

const nombreArchivo = (file: File): string => file.name.split('/').pop() || file.name;

export function comprobanteValido(file: File): string | null {
  if (!COMPROBANTE_ACEPTADOS.includes(file.type)) {
    return 'El comprobante debe ser una imagen JPG, PNG o WebP.';
  }
  if (file.size > COMPROBANTE_MAX_MB * 1024 * 1024) {
    return `El comprobante supera los ${COMPROBANTE_MAX_MB} MB.`;
  }
  return null;
}

function numeroPorTiempo(): string {
  return `PED-${String(Date.now()).slice(-9)}`;
}

export async function nextPedidoNumero(): Promise<string> {
  if (!supabase) return numeroPorTiempo();
  const { data, error } = await supabase.rpc('pedido_siguiente_numero');
  if (error || typeof data !== 'string') return numeroPorTiempo();
  return data;
}

export async function subirComprobante(file: File): Promise<ComprobantePago> {
  const uid = auth.currentUser?.uid;
  if (!supabase || !uid) throw new Error('Inicia sesión para subir el comprobante.');
  const errorArchivo = comprobanteValido(file);
  if (errorArchivo) throw new Error(errorArchivo);

  const ruta = `${uid}/${crypto.randomUUID()}.${extensionesImagen.get(file.type)}`;
  const { error } = await supabase.storage.from(BUCKET_COMPROBANTES).upload(ruta, file, {
    contentType: file.type,
    cacheControl: '0',
    upsert: false,
  });
  if (error) throw new Error('No se pudo subir el comprobante privado. Intenta de nuevo.');
  const url = `${urlSupabase()}${prefijoPrivado}${ruta}`;
  return {
    url,
    nombre: nombreArchivo(file),
    mime: file.type || 'image/jpeg',
    tamaño: file.size,
    subidoAt: new Date().toISOString(),
  };
}

export async function abrirComprobante(pedido: Pedido): Promise<Blob> {
  const valor = pedido.comprobantePago?.url;
  if (!supabase || !valor || /%2f|%5c|\\/i.test(valor)) throw new Error('Comprobante no disponible.');
  const url = new URL(valor);
  if (url.origin !== urlSupabase() || url.search || url.hash || url.username || url.password) {
    throw new Error('Comprobante no disponible.');
  }

  const privado = `${prefijoPrivado}${pedido.clienteUid}/`;
  if (url.pathname.startsWith(privado) && /^[a-f0-9-]+\.(?:jpg|png|webp)$/i.test(url.pathname.slice(privado.length))) {
    const { data, error } = await supabase.storage.from(BUCKET_COMPROBANTES).download(url.pathname.slice(prefijoPrivado.length));
    if (error) throw new Error('No se pudo abrir el comprobante.');
    return data;
  }

  const anterior = `${prefijoAnterior}${pedido.clienteUid}/comprobantes/`;
  if (url.pathname.startsWith(anterior) && /^PED-\d+\/\d{4}-\d{2}-\d{2}\/[a-z0-9-]+\.(?:jpg|webp)$/i.test(url.pathname.slice(anterior.length))) {
    const { data, error } = await supabase.storage.from('fotos').download(url.pathname.slice(prefijoAnterior.length), {}, { cache: 'no-store' });
    if (!error) return data;
  }
  throw new Error('Comprobante no disponible.');
}

export interface NuevoPedidoInput {
  clienteUid: string;
  clienteEmail?: string;
  cliente: PedidoCliente;
  productos: PedidoProducto[];
  total: number;
  comprobantePago?: ComprobantePago;
  metodoPago?: MetodoPago;
}

function validarDatos(data: Pedido): void {
  if (!data.numero) throw new Error('El pedido no tiene número.');
  if (!data.clienteUid) throw new Error('No se pudo identificar al cliente.');
  if (typeof data.total !== 'number' || !Number.isFinite(data.total) || data.total < 0) {
    throw new Error(`Total inválido (esperaba un número >= 0): ${JSON.stringify(data.total)}`);
  }
  if (!Array.isArray(data.productos) || data.productos.length === 0) {
    throw new Error('El pedido no tiene productos.');
  }
  data.productos.forEach((p, i) => {
    if (typeof p.id !== 'string' || typeof p.nombre !== 'string' || p.nombre === '') {
      throw new Error(`Producto ${i + 1} inválido (id/nombre requeridos).`);
    }
    if (typeof p.precio !== 'number' || typeof p.cantidad !== 'number' || typeof p.subtotal !== 'number') {
      throw new Error(`Producto ${i + 1} inválido (precio, cantidad y subtotal deben ser números).`);
    }
  });
  if (!data.cliente?.nombre?.trim() || !data.cliente?.telefono?.trim() || !data.cliente?.direccion?.trim()) {
    throw new Error('El cliente debe indicar nombre, teléfono y dirección.');
  }
  if (data.metodoPago === 'yape' && !data.comprobantePago?.url) {
    throw new Error('El pedido requiere el comprobante de pago subido.');
  }
}

function limpiarPedido(input: NuevoPedidoInput): NuevoPedidoInput {
  return {
    ...input,
    clienteEmail: (input.clienteEmail || '').trim() || undefined,
    cliente: {
      ...input.cliente,
      nombre: sanitizeText(input.cliente?.nombre, 120),
      telefono: sanitizeText(input.cliente?.telefono, 30),
      direccion: sanitizeText(input.cliente?.direccion, 240),
      ...(input.cliente?.documento ? { documento: sanitizeText(input.cliente.documento, 20) } : {}),
      ...(input.cliente?.razonSocial ? { razonSocial: sanitizeText(input.cliente.razonSocial, 120) } : {}),
      ...(input.cliente?.provincia ? { provincia: sanitizeText(input.cliente.provincia, 60) } : {}),
      ...(input.cliente?.distrito ? { distrito: sanitizeText(input.cliente.distrito, 60) } : {}),
      ...(input.cliente?.referencia ? { referencia: sanitizeText(input.cliente.referencia, 140) } : {}),
      ...(input.cliente?.agenciaSede ? { agenciaSede: sanitizeText(input.cliente.agenciaSede, 120) } : {}),
    },
    productos: (input.productos || []).map((p) => ({
      ...p,
      nombre: sanitizeText(p.nombre, 160),
    })),
  };
}

export async function crearPedido(input: NuevoPedidoInput, numeroFijo?: string): Promise<Pedido> {
  if (!supabase) throw new Error('Supabase no está disponible.');
  const limpio = limpiarPedido(input);
  const numero = numeroFijo || (await nextPedidoNumero());
  const ahora = new Date().toISOString();
  const data: Pedido = {
    numero,
    clienteUid: limpio.clienteUid,
    clienteEmail: limpio.clienteEmail,
    cliente: limpio.cliente,
    productos: limpio.productos,
    total: Number(limpio.total) || 0,
    ...(limpio.comprobantePago ? { comprobantePago: limpio.comprobantePago } : {}),
    metodoPago: limpio.metodoPago ?? 'yape',
    estado: 'pendiente_pago',
    historial: [{ estado: 'pendiente_pago', at: ahora, actor: limpio.clienteUid }],
    fechaCreacion: ahora,
  };

  validarDatos(data);

  const { data: creado, error } = await supabase.rpc('pedido_crear', {
    p: JSON.parse(JSON.stringify(data)),
    p_numero: numero,
  });
  if (error) throw new ErrorDocs(error.message, error.code === '42501' ? 'permission-denied' : error.code || 'error');
  const final = creado as Pedido;
  console.log(`[PEDIDOS] Pedido creado: ${final.numero}`);
  return { ...final, saved: true };
}

interface StockMovimiento {
  id: string;
  cantidad: number;
}

export interface ActualizarPedidoOpts {
  estado: PedidoEstado;
  descripcion?: string;
  actor: string;
}

export async function actualizarEstadoPedido(numero: string, opts: ActualizarPedidoOpts): Promise<void> {
  if (!supabase) throw new Error('Supabase no está disponible.');
  const { data, error } = await supabase.rpc('pedido_estado', {
    p_numero: numero,
    p_estado: opts.estado,
    p_desc: opts.descripcion?.trim() || null,
    p_actor: opts.actor,
  });
  if (error) throw new ErrorDocs(error.message, error.code === '42501' ? 'permission-denied' : error.code || 'error');

  const stockFinal = (data ?? {}) as Record<string, number>;
  const ids = Object.keys(stockFinal);
  if (ids.length > 0) {
    try {
      const productsService = await import('./productsService');
      for (const id of ids) productsService.update(id, { stock: stockFinal[id] });
    } catch (e) {
      console.warn('[PEDIDOS] No se pudo reflejar el stock en el catálogo local:', e);
    }
  }
}

export interface UsePedidosOpts {
  enabled?: boolean;
}

export function usePedidos(opts: UsePedidosOpts = {}): {
  pedidos: Pedido[];
  loading: boolean;
  error: string | null;
} {
  const enabled = opts.enabled !== false;
  const [pedidos, setPedidos] = useState<Pedido[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const { user } = useAuth();
  const isAdmin = isEmailAdmin(user?.email);

  useEffect(() => {
    if (!enabled) {
      setPedidos([]);
      setError(null);
      setLoading(false);
      return;
    }
    if (!supabaseConfigurado || !user) {
      setPedidos([]);
      setLoading(false);
      return;
    }

    setPedidos([]);
    setError(null);
    setLoading(true);

    return docsSuscribir<Partial<Pedido>>(
      PEDIDOS_COLLECTION,
      isAdmin ? undefined : user.uid,
      (lista) => {
        const out: Pedido[] = [];
        for (const data of lista) {
          if (data && data.numero && Array.isArray(data.productos) && data.clienteUid) {
            if (!PEDIDO_ESTADOS.includes(data.estado as PedidoEstado)) continue;
            out.push({
              ...(data as Pedido),
              historial: Array.isArray(data.historial) ? data.historial : [],
              motivoRechazo: typeof data.motivoRechazo === 'string' ? data.motivoRechazo : undefined,
              comprobantePago: (data.comprobantePago ?? {}) as Pedido['comprobantePago'],
              cliente: (data.cliente ?? { nombre: '', email: '' }) as Pedido['cliente'],
              total: Number.isFinite(data.total) ? Number(data.total) : 0,
              saved: true,
            });
          }
        }
        out.sort((a, b) => numeroPedido(b.numero) - numeroPedido(a.numero));
        setPedidos(out);
        setLoading(false);
        setError(null);
      },
      (err) => {
        console.error('[PEDIDOS] Error escuchando:', err);
        setPedidos([]);
        setLoading(false);
        setError(err.message);
      }
    );
  }, [user?.uid, isAdmin, enabled]);

  return { pedidos, loading, error };
}