

import { useEffect, useState } from 'react';
import { sinUndefined } from './firestoreSafe';
import { ahoraISO, docBorrar, docCrear, docParchear, docsListar, docsSuscribir } from './docsSupabase';
import { supabaseConfigurado } from './supabaseCliente';
import type {
  ContratoPolinizacion,
  PolinizacionEstado,
  PolinizacionInput,
} from '../types/polinizacion';
import { POLINIZACION_ESTADOS, polinizacionTotal } from '../types/polinizacion';

export const POLINIZACION_COLLECTION = 'polinizacion';

function validarDatos(input: PolinizacionInput, userId: string): void {
  if (!userId) throw new Error('No se pudo determinar el usuario de la sesión.');
  if (!input.clienteNombre.trim()) throw new Error('El nombre del cliente es obligatorio.');
  if (!input.cultivo.trim()) throw new Error('El cultivo a polinizar es obligatorio.');
  if (!Number.isFinite(input.cantidadColmenas) || input.cantidadColmenas < 1) {
    throw new Error('La cantidad de colmenas debe ser al menos 1.');
  }
  if (!input.fechaInicio) throw new Error('La fecha de inicio es obligatoria.');
  if (!input.fechaFin) throw new Error('La fecha de fin es obligatoria.');
  if (input.fechaFin < input.fechaInicio) {
    throw new Error('La fecha de fin no puede ser anterior a la fecha de inicio.');
  }
  if (!Number.isFinite(input.precioPorColmena) || input.precioPorColmena < 0) {
    throw new Error('El precio por colmena debe ser un número mayor o igual a 0.');
  }
  if (!POLINIZACION_ESTADOS.includes(input.estado)) {
    throw new Error(`Estado inválido: ${JSON.stringify(input.estado)}`);
  }
}

function buildData(input: PolinizacionInput, userId: string): Omit<ContratoPolinizacion, 'id' | 'createdAt' | 'updatedAt' | 'saved'> {
  validarDatos(input, userId);
  const cantidad = Number(input.cantidadColmenas) || 0;
  const precio = Number(input.precioPorColmena) || 0;
  return {
    userId,
    cliente: {
      nombre: input.clienteNombre.trim(),
      telefono: input.clienteTelefono.trim(),
    },
    cultivo: input.cultivo.trim(),
    cantidadColmenas: cantidad,
    colmenasAsignadas: Array.from(new Set((input.colmenasAsignadas || []).map((c) => c.trim()).filter(Boolean))),
    fechaInicio: input.fechaInicio,
    fechaFin: input.fechaFin,
    ubicacion: input.ubicacion.trim(),
    precioPorColmena: precio,
    total: polinizacionTotal(cantidad, precio),
    estado: input.estado,
    notas: input.notas.trim(),
  };
}

export async function nextPolinizacionId(userId: string): Promise<string> {
  if (!supabaseConfigurado) return 'POL-001';
  const lista = await docsListar(POLINIZACION_COLLECTION, userId);
  let max = 0;
  for (const s of lista) {
    const m = /^POL-(\d+)$/.exec(s.id);
    if (m) max = Math.max(max, Number(m[1]));
  }
  return `POL-${String(max + 1).padStart(3, '0')}`;
}

export async function savePolinizacion(
  userId: string,
  input: PolinizacionInput,
  id?: string
): Promise<ContratoPolinizacion> {
  const data = buildData(input, userId);
  if (id) {
    await docParchear(POLINIZACION_COLLECTION, id, { ...sinUndefined(data), id } as Record<string, unknown>);
    return { id, ...data, saved: true };
  }
  let finalId = await nextPolinizacionId(userId);
  for (let i = 0; i < 6; i += 1) {
    const ahora = ahoraISO();
    if (await docCrear(POLINIZACION_COLLECTION, finalId, userId, { id: finalId, ...sinUndefined(data), createdAt: ahora, updatedAt: ahora })) {
      return { id: finalId, ...data, saved: true };
    }
    finalId = `POL-${String(Number(finalId.slice(4)) + 1).padStart(3, '0')}`;
  }
  throw new Error('No se pudo asignar un número libre al contrato. Intenta de nuevo.');
}

export async function updatePolinizacionEstado(id: string, estado: PolinizacionEstado): Promise<void> {
  await docParchear(POLINIZACION_COLLECTION, id, { estado });
}

export async function deletePolinizacion(id: string): Promise<void> {
  await docBorrar(POLINIZACION_COLLECTION, id);
}

export function usePolinizacion(
  userId?: string
): { contratos: ContratoPolinizacion[]; loading: boolean; error: string | null } {
  const [contratos, setContratos] = useState<ContratoPolinizacion[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!supabaseConfigurado) {
      setLoading(false);
      setError('Supabase no está disponible.');
      return;
    }
    if (!userId) {
      setContratos([]);
      setLoading(false);
      setError(null);
      return;
    }
    return docsSuscribir<Partial<ContratoPolinizacion>>(
      POLINIZACION_COLLECTION,
      userId,
      (lista) => {
        const out: ContratoPolinizacion[] = [];
        for (const data of lista) {
          if (!data.cliente || typeof data.cliente.nombre !== 'string') continue;
          out.push({ ...(data as ContratoPolinizacion), id: data.id, saved: true });
        }
        out.sort((a, b) => (a.id < b.id ? -1 : 1));
        setContratos(out);
        setLoading(false);
        setError(null);
      },
      (err) => {
        console.error('[POLINIZACION] Error escuchando:', err);
        setLoading(false);
        setError(err.message);
      }
    );
  }, [userId]);

  return { contratos, loading, error };
}
