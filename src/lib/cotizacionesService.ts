

import { useEffect, useState } from 'react';
import { ahoraISO, docBorrar, docCrear, docLeer, docParchear, docsIds, docsSuscribir } from './docsSupabase';
import { supabase, supabaseConfigurado } from './supabaseCliente';
import type {
  Cotizacion,
  CotizacionEstado,
  CotizacionProducto,
  CotizacionHistorialEntry,
} from '../types/cotizaciones';
import { cotizacionTotal, COTIZACION_ESTADOS } from '../types/cotizaciones';

export const COTIZACIONES_COLLECTION = 'cotizaciones';

const MAX_INTENTOS_NUMERO = 8;

export interface AdminActor {
  uid: string;
  email: string | null;
}

export async function nextCotizacionNumero(): Promise<string> {
  if (!supabaseConfigurado) return 'COT-001';
  const ids = await docsIds(COTIZACIONES_COLLECTION);
  let max = 0;
  for (const id of ids) {
    const m = /^COT-(\d+)$/.exec(id);
    if (m) max = Math.max(max, Number(m[1]));
  }
  return `COT-${String(max + 1).padStart(3, '0')}`;
}

export interface CotizacionInput {
  numero: string;
  clienteNombre?: string;
  clienteTelefono?: string;
  notas?: string;
  validezDias: number;
  productos: CotizacionProducto[];
  adminEmail: string;
}

function validarDatos(data: Cotizacion, numero: string): void {
  if (!numero) throw new Error('La cotización no tiene número.');
  if (typeof data.total !== 'number' || !Number.isFinite(data.total) || data.total < 0) {
    throw new Error(`Total inválido (esperaba un número >= 0): ${JSON.stringify(data.total)}`);
  }
  if (typeof data.adminEmail !== 'string' || data.adminEmail === '') {
    throw new Error('No se pudo determinar el adminEmail de la cotización.');
  }
  if (!['pendiente', 'enviada', 'aprobada'].includes(data.estado)) {
    throw new Error(`Estado inválido: ${JSON.stringify(data.estado)}`);
  }
  if (!Array.isArray(data.productos) || data.productos.length === 0) {
    throw new Error('La cotización no tiene productos.');
  }
  data.productos.forEach((p, i) => {
    if (typeof p.id !== 'string' || typeof p.nombre !== 'string' || p.nombre === '') {
      throw new Error(`Producto ${i + 1} inválido (id/nombre requeridos).`);
    }
    if (typeof p.precio !== 'number' || typeof p.cantidad !== 'number' || typeof p.subtotal !== 'number') {
      throw new Error(`Producto ${i + 1} inválido (precio, cantidad y subtotal deben ser números).`);
    }
  });
}

export async function saveCotizacion(input: CotizacionInput): Promise<Cotizacion> {
  if (!supabase) throw new Error('Supabase no está disponible.');
  const { data: sesion } = await supabase.auth.getSession();
  const uid = sesion.session?.user.id ?? null;

  const numeroInicial = String(input.numero || '').trim() || 'COT-001';
  const m = /^COT-(\d+)$/.exec(numeroInicial);
  if (!m) throw new Error(`Número de cotización inválido: ${numeroInicial}`);
  let correlativo = Number(m[1]);

  const adminEmail = (input.adminEmail || '').trim();
  const base = {
    fecha: new Date().toISOString(),
    validezDias: Number(input.validezDias) || 0,
    clienteNombre: (input.clienteNombre || '').trim(),
    clienteTelefono: (input.clienteTelefono || '').trim(),
    notas: (input.notas || '').trim(),
    productos: input.productos,
    total: Number(cotizacionTotal(input.productos)) || 0,
    estado: 'pendiente' as CotizacionEstado,
    adminEmail,
  };

  for (let intento = 0; intento < MAX_INTENTOS_NUMERO; intento += 1) {
    const numero = `COT-${String(correlativo).padStart(3, '0')}`;
    const data: Cotizacion = { ...base, numero };
    validarDatos(data, numero);

    const creada = await docCrear(COTIZACIONES_COLLECTION, numero, uid, { ...data, historial: [], updatedAt: ahoraISO() });
    const ocupado = !creada;

    if (!ocupado) {
      if (import.meta.env.DEV) {
        console.log(`[COTIZACIONES] Guardada ${numero} con ${data.productos.length} producto(s).`);
      }
      return { ...data, saved: true };
    }
    correlativo += 1;
  }

  throw new Error(
    `No se pudo reservar un número de cotización libre tras ${MAX_INTENTOS_NUMERO} intentos. Intenta de nuevo.`
  );
}

export async function deleteCotizacion(numero: string): Promise<void> {
  await docBorrar(COTIZACIONES_COLLECTION, numero);
}

export async function updateCotizacionEstado(
  numero: string,
  estado: CotizacionEstado,
  adminEmail: string = ''
): Promise<CotizacionHistorialEntry> {
  if (!COTIZACION_ESTADOS.includes(estado)) {
    throw new Error(`Estado inválido: ${JSON.stringify(estado)}`);
  }
  const entrada: CotizacionHistorialEntry = {
    estado,
    adminEmail: (adminEmail || '').trim(),
    ts: new Date().toISOString(),
  };
  const data = await docLeer<Partial<Cotizacion>>(COTIZACIONES_COLLECTION, numero);
  if (!data) throw new Error(`La cotización ${numero} ya no existe.`);
  const previo = Array.isArray(data.historial) ? data.historial : [];
  const historial: CotizacionHistorialEntry[] =
    previo.length === 0 && data.estado
      ? [{ estado: data.estado, adminEmail: data.adminEmail || '', ts: data.fecha || entrada.ts }]
      : [...previo];
  historial.push(entrada);
  await docParchear(COTIZACIONES_COLLECTION, numero, { estado, historial });
  return entrada;
}

export function useCotizaciones(): { cotizaciones: Cotizacion[]; loading: boolean; error: string | null } {
  const [cotizaciones, setCotizaciones] = useState<Cotizacion[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!supabaseConfigurado) {
      setLoading(false);
      setError('Supabase no está disponible.');
      return;
    }
    return docsSuscribir<Partial<Cotizacion>>(
      COTIZACIONES_COLLECTION,
      undefined,
      (lista) => {
        const out: Cotizacion[] = [];
        for (const data of lista) {
          if (data && data.numero && Array.isArray(data.productos)) out.push({ ...(data as Cotizacion), saved: true });
        }
        out.sort((a, b) => (a.numero < b.numero ? -1 : 1));
        setCotizaciones(out);
        setLoading(false);
        setError(null);
      },
      (err) => {
        console.error('[COTIZACIONES] Error escuchando:', err);
        setLoading(false);
        setError(err.message);
      }
    );
  }, []);

  return { cotizaciones, loading, error };
}
