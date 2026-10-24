

import { useEffect, useState } from 'react';
import {
  collection,
  doc,
  getDocs,
  runTransaction,
  onSnapshot,
  query,
  where,
  serverTimestamp,
  type QuerySnapshot,
} from 'firebase/firestore';
import { ref, uploadBytes, getDownloadURL } from 'firebase/storage';
import { db, storage } from './firebase';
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

/** Ruta del QR de Yape (imagen en /public/yape-qr.png). */
export const YAPE_QR_IMAGE = '/yape-qr.png';

/** Tamaño máximo del comprobante (2 MB). */
export const COMPROBANTE_MAX_MB = 2;
export const COMPROBANTE_ACEPTADOS: string[] = ['image/jpeg', 'image/png', 'image/webp'];

export const ESTADOS_ADMIN: PedidoEstado[] = ['pendiente_pago', 'pagado', 'rechazado', 'completado'];

/** Nombre del archivo original (sin ruta). */
const nombreArchivo = (file: File): string => file.name.split('/').pop() || file.name;

/** ¿El archivo es una imagen aceptada y no excede el tamaño máximo? */
export function comprobanteValido(file: File): string | null {
  if (!COMPROBANTE_ACEPTADOS.includes(file.type)) {
    return 'El comprobante debe ser una imagen JPG, PNG o WebP.';
  }
  if (file.size > COMPROBANTE_MAX_MB * 1024 * 1024) {
    return `El comprobante supera los ${COMPROBANTE_MAX_MB} MB.`;
  }
  return null;
}

async function getDocsAll(): Promise<QuerySnapshot> {
  return getDocs(collection(db!, PEDIDOS_COLLECTION));
}

async function maxPedidoNumero(): Promise<number | null> {
  try {
    const snap = await getDocsAll();
    let max = 0;
    snap.forEach((q) => {
      const m = /^PED-(\d+)$/.exec(q.id);
      if (m) max = Math.max(max, Number(m[1]));
    });
    return max;
  } catch (error) {
    console.warn('[PEDIDOS] No se pudo leer la colección para numerar:', error);
    return null;
  }
}

function numeroPorTiempo(): string {
  return `PED-${String(Date.now()).slice(-9)}`;
}

export async function nextPedidoNumero(): Promise<string> {
  if (!db) return numeroPorTiempo();

  const max = await maxPedidoNumero();
  if (max === null) return numeroPorTiempo();
  return `PED-${String(max + 1).padStart(3, '0')}`;
}

/** Sube el comprobante de pago a Storage y devuelve sus datos + URL pública. */
export async function subirComprobante(file: File, pedidoNumero: string): Promise<ComprobantePago> {
  if (!storage) throw new Error('Firebase Storage no está disponible.');
  const ts = Date.now();

  const ext = file.type === 'image/png' ? 'png' : file.type === 'image/webp' ? 'webp' : 'jpg';
  const path = `comprobantes/${pedidoNumero}/${ts}.${ext}`;
  const storageRef = ref(storage, path);
  await uploadBytes(storageRef, file, { contentType: file.type || 'image/jpeg' });
  const url = await getDownloadURL(storageRef);
  return {
    url,
    nombre: nombreArchivo(file),
    mime: file.type || 'image/jpeg',
    tamaño: file.size,
    subidoAt: new Date().toISOString(),
  };
}

export interface NuevoPedidoInput {
  clienteUid: string;
  clienteEmail?: string;
  cliente: PedidoCliente;
  productos: PedidoProducto[];
  total: number;
  /** Obligatorio para Yape; no se usa con Mercado Pago. */
  comprobantePago?: ComprobantePago;
  /** Por defecto 'yape' (compatibilidad con el flujo anterior). */
  metodoPago?: MetodoPago;
}

/** Valida los datos ANTES de enviarlos a Firestore (reglas de la colección). */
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
    },
    productos: (input.productos || []).map((p) => ({
      ...p,
      nombre: sanitizeText(p.nombre, 160),
    })),
  };
}

export async function crearPedido(input: NuevoPedidoInput, numeroFijo?: string): Promise<Pedido> {
  if (!db) throw new Error('Firestore no está disponible.');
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
    // Firestore no admite `undefined`: el comprobante solo se incluye si existe.
    ...(limpio.comprobantePago ? { comprobantePago: limpio.comprobantePago } : {}),
    metodoPago: limpio.metodoPago ?? 'yape',
    estado: 'pendiente_pago',
    historial: [{ estado: 'pendiente_pago', at: ahora, actor: limpio.clienteUid }],
    fechaCreacion: ahora,
  };

  validarDatos(data);

  const pedidoRef = doc(db, PEDIDOS_COLLECTION, numero);

  const intentos = [numero];
  for (let i = 0; i < 3; i++) intentos.push(numeroPorTiempo());

  for (const candidato of intentos) {
    const candidatoRef = doc(db, PEDIDOS_COLLECTION, candidato);
    try {
      await runTransaction(db, async (tx) => {
        const snap = await tx.get(candidatoRef);
        if (snap.exists()) throw new Error('__PEDIDO_EXISTE__');
        tx.set(candidatoRef, {
          ...(candidato === numero ? data : { ...data, numero: candidato }),
          updatedAt: serverTimestamp(),
        });
      });
      console.log(`[PEDIDOS] Pedido creado: ${candidato}`);
      return candidato === numero ? { ...data, saved: true } : { ...data, numero: candidato, saved: true };
    } catch (error) {
      const esChoque = error instanceof Error && error.message === '__PEDIDO_EXISTE__';
      const yaExiste = (error as { code?: string })?.code === 'already-exists';
      if (!esChoque && !yaExiste) throw error;
      if (candidato === intentos[intentos.length - 1]) {
        throw new Error('No se pudo asignar un número de pedido libre. Intenta de nuevo.');
      }
    }
  }

  throw new Error('No se pudo registrar el pedido. Intenta de nuevo.');
}

/** Unidades realmente descontadas del inventario por un pedido. */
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
  if (!db) throw new Error('Firestore no está disponible.');
  const ref = doc(db, PEDIDOS_COLLECTION, numero);
  const ahora = new Date().toISOString();
  const firestore = db;
  /** Stock final por producto tras la transacción (para reflejarlo en el catálogo local). */
  const stockFinal: Record<string, number> = {};

  await runTransaction(firestore, async (tx) => {
    const snap = await tx.get(ref);
    const cur = snap.data() as (Partial<Pedido> & { stockMovimientos?: StockMovimiento[] }) | undefined;
    const historial: { estado: PedidoEstado; descripcion?: string; at: string; actor: string }[] =
      Array.isArray(cur?.historial) ? cur!.historial! : [];

    const movPrevios: StockMovimiento[] = Array.isArray(cur?.stockMovimientos) ? cur!.stockMovimientos! : [];
    const descontar = (opts.estado === 'pagado' || opts.estado === 'completado') && movPrevios.length === 0;
    const devolver = (opts.estado === 'rechazado' || opts.estado === 'pendiente_pago') && movPrevios.length > 0;
    let movNuevos: StockMovimiento[] | null = null;
    const escrituras: { id: string; stock: number }[] = [];

    if (descontar) {
      const lineas = Array.isArray(cur?.productos) ? cur!.productos! : [];
      const porId = new Map<string, number>();
      for (const l of lineas) porId.set(l.id, (porId.get(l.id) ?? 0) + (Number(l.cantidad) || 0));
      const lecturas = await Promise.all(
        [...porId.keys()].map(async (id) => ({ id, snap: await tx.get(doc(firestore, 'products', id)) }))
      );
      movNuevos = [];
      for (const { id, snap: ps } of lecturas) {
        if (!ps.exists()) continue;
        const prod = ps.data() as { stock?: number; categoria?: string };
        if (prod.categoria === POR_ENCARGO_MACRO) continue; // material vivo: por encargo, sin stock
        const actual = Number(prod.stock) || 0;
        const quitar = Math.min(actual, porId.get(id) ?? 0);
        if (quitar <= 0) continue;
        movNuevos.push({ id, cantidad: quitar });
        escrituras.push({ id, stock: actual - quitar });
      }
    } else if (devolver) {
      const lecturas = await Promise.all(
        movPrevios.map(async (m) => ({ m, snap: await tx.get(doc(firestore, 'products', m.id)) }))
      );
      for (const { m, snap: ps } of lecturas) {
        if (!ps.exists()) continue;
        escrituras.push({ id: m.id, stock: (Number((ps.data() as { stock?: number }).stock) || 0) + m.cantidad });
      }
    }

    for (const e of escrituras) {
      tx.update(doc(firestore, 'products', e.id), { stock: e.stock, updatedAt: serverTimestamp() });
      stockFinal[e.id] = e.stock;
    }

    tx.update(ref, {
      estado: opts.estado,
      motivoRechazo:
        opts.estado === 'rechazado' ? opts.descripcion?.trim() || 'Sin motivo especificado' : null,
      historial: [
        ...historial,
        { estado: opts.estado, descripcion: opts.descripcion?.trim() || undefined, at: ahora, actor: opts.actor },
      ],
      ...(movNuevos ? { stockMovimientos: movNuevos } : {}),
      ...(devolver ? { stockMovimientos: [] } : {}),
      updatedAt: serverTimestamp(),
    } as Partial<Pedido>);
  });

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
    if (!db || !user) {
      setPedidos([]);
      setLoading(false);
      return;
    }

    setPedidos([]);
    setError(null);
    setLoading(true);

    const base = collection(db, PEDIDOS_COLLECTION);
    const q = isAdmin ? base : query(base, where('clienteUid', '==', user.uid));

    const unsub = onSnapshot(
      q,
      (snap) => {
        const list: Pedido[] = [];
        snap.forEach((d) => {
          const data = d.data() as Partial<Pedido>;
          if (data && data.numero && Array.isArray(data.productos) && data.clienteUid) {
            if (!PEDIDO_ESTADOS.includes(data.estado as PedidoEstado)) return;

            list.push({
              ...(data as Pedido),
              historial: Array.isArray(data.historial) ? data.historial : [],
              motivoRechazo: typeof data.motivoRechazo === 'string' ? data.motivoRechazo : undefined,
              comprobantePago: (data.comprobantePago ?? {}) as Pedido['comprobantePago'],
              cliente: (data.cliente ?? { nombre: '', email: '' }) as Pedido['cliente'],
              total: Number.isFinite(data.total) ? Number(data.total) : 0,
              saved: true,
            });
          }
        });
        list.sort((a, b) => numeroPedido(b.numero) - numeroPedido(a.numero));
        setPedidos(list);
        setLoading(false);
        setError(null);
      },
      (err) => {
        console.error('[PEDIDOS] Error escuchando:', err);
        setPedidos([]);
        setLoading(false);
        setError((err as Error)?.message || String(err));
      }
    );
    return unsub;
  }, [user?.uid, isAdmin, enabled]);

  return { pedidos, loading, error };
}