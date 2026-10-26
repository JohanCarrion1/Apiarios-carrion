import type { BreedingLot, BreedingStatus, EstadoCelda, EtapaRegistro, MarcoInjerto } from '../types/breeding';

export type PasoId = 'aceptacion' | 'enjauladas' | 'nacidas' | 'fecundando' | 'aceptadas';

export interface Paso {
  id: PasoId;
  /** Texto del botón principal. */
  boton: string;
  /** Pregunta del formulario. */
  pregunta: string;
  /** Tope del conteo (lo que quedó vivo en la etapa anterior). */
  max: number;
  /** Explica de dónde sale el tope. */
  maxDe: string;
  /** Estado al que pasa el lote (undefined: se queda donde está). */
  destino?: BreedingStatus;
}

export const MAX_BARRAS = 8;
export const MAX_CELDAS_POR_BARRA = 30;
export const CELDAS_POR_BARRA_PREDETERMINADO = 15;

/** Marco nuevo con todas las celdas sin marcar. */
export function crearMarco(barras: number, celdasPorBarra: number): MarcoInjerto {
  const b = Math.min(MAX_BARRAS, Math.max(1, Math.round(barras) || 1));
  const c = Math.min(MAX_CELDAS_POR_BARRA, Math.max(1, Math.round(celdasPorBarra) || 1));
  return { barras: b, celdasPorBarra: c, estados: Array.from({ length: b * c }, (): EstadoCelda => 'pendiente') };
}

export const totalMarco = (m: MarcoInjerto): number => m.barras * m.celdasPorBarra;

export function contarMarco(m: MarcoInjerto) {
  const aceptadas = m.estados.filter((e) => e === 'aceptada').length;
  const rechazadas = m.estados.filter((e) => e === 'rechazada').length;
  return { aceptadas, rechazadas, pendientes: totalMarco(m) - aceptadas - rechazadas };
}

const entero = (n: unknown, def = 0) => (typeof n === 'number' && Number.isFinite(n) ? Math.max(0, Math.round(n)) : def);

/** Cuántas unidades llegaron a la etapa anterior (tope de la siguiente). */
export function cantidadPrevia(lot: BreedingLot, etapa: 'enjauladas' | 'nacidas' | 'fecundando' | 'aceptadas'): number {
  const r = lot.registros || {};
  const total = entero(lot.cantidadPortacupulas);
  const acept = lot.acceptance ? entero(lot.acceptance.acceptedCount) : total;
  const enj = r.enjauladas ? entero(r.enjauladas.cantidad) : acept;
  const nac = r.nacidas ? entero(r.nacidas.cantidad) : enj;
  const fec = r.fecundando ? entero(r.fecundando.cantidad) : nac;
  switch (etapa) {
    case 'enjauladas': return acept;
    case 'nacidas': return enj;
    case 'fecundando': return nac;
    case 'aceptadas': return fec;
  }
}

/** Siguiente registro obligatorio del lote (null si el ciclo terminó o el lote se perdió). */
export function pasoSiguiente(lot: BreedingLot): Paso | null {
  switch (lot.estado) {
    case 'enRealeras':
      if (!lot.acceptance) {
        return { id: 'aceptacion', boton: 'Registrar aceptación', pregunta: '¿Cuántas celdas fueron aceptadas?', max: entero(lot.cantidadPortacupulas), maxDe: 'portacúpulas injertadas' };
      }
      return { id: 'enjauladas', boton: 'Registrar enjaulado', pregunta: '¿Cuántas celdas enjaulaste?', max: cantidadPrevia(lot, 'enjauladas'), maxDe: 'celdas aceptadas', destino: 'enjauladas' };
    case 'enjauladas':
      return { id: 'nacidas', boton: 'Registrar nacimiento', pregunta: '¿Cuántas reinas nacieron?', max: cantidadPrevia(lot, 'nacidas'), maxDe: 'celdas enjauladas', destino: 'nacidas' };
    case 'nacidas':
      return { id: 'fecundando', boton: 'Registrar fecundación', pregunta: '¿Cuántas reinas pusiste a fecundar?', max: cantidadPrevia(lot, 'fecundando'), maxDe: 'reinas nacidas', destino: 'fecundando' };
    case 'fecundando':
      return { id: 'aceptadas', boton: 'Registrar postura', pregunta: '¿Cuántas reinas ya están en postura?', max: cantidadPrevia(lot, 'aceptadas'), maxDe: 'reinas en fecundación', destino: 'aceptadas' };
    default:
      return null;
  }
}

/** Paso para EDITAR el conteo de aceptación ya registrado (no cambia el estado). */
export function pasoEditarAceptacion(lot: BreedingLot): Paso {
  return { id: 'aceptacion', boton: 'Editar conteo', pregunta: '¿Cuántas celdas fueron aceptadas?', max: entero(lot.cantidadPortacupulas), maxDe: 'portacúpulas injertadas' };
}

const ETIQUETA: Record<PasoId, string> = {
  aceptacion: 'celdas aceptadas',
  enjauladas: 'celdas enjauladas',
  nacidas: 'reinas nacidas',
  fecundando: 'reinas en fecundación',
  aceptadas: 'reinas en postura',
};

/** Resultado de registrar un paso: el lote nuevo y un texto para el cuaderno. */
export interface ResultadoRegistro {
  lot: BreedingLot;
  textoCuaderno: string;
  perdido: boolean;
}

export function registrarPaso(
  lot: BreedingLot,
  paso: Paso,
  cantidad: number,
  fechaISO: string,
  notas?: string,
  estadosMarco?: EstadoCelda[],
): ResultadoRegistro {
  const n = Math.min(Math.max(0, Math.round(cantidad)), paso.max);
  const codigo = lot.id.slice(-6).toUpperCase();
  const nota = notas?.trim() || undefined;
  const historial = [...(lot.estadoHistorial || [])];
  let next: BreedingLot = { ...lot };
  let perdido = false;

  if (paso.id === 'aceptacion') {
    if (estadosMarco && lot.marco && estadosMarco.length === totalMarco(lot.marco)) {
      next.marco = { ...lot.marco, estados: estadosMarco };
    }
    const total = entero(lot.cantidadPortacupulas);
    const porcentaje = total > 0 ? Math.round((n / total) * 100) : 0;
    next.acceptance = { acceptedCount: n, totalCount: total, percentage: porcentaje, notes: nota, registeredAt: fechaISO };
    historial.push({ estado: 'aceptacion', fecha: fechaISO, descripcion: `Aceptadas: ${n}/${total} celdas (${porcentaje}%)` });
    if (n === 0) {
      perdido = true;
      next.estado = 'perdidas';
      historial.push({ estado: 'perdidas', fecha: fechaISO, descripcion: 'Ninguna celda fue aceptada' });
    }
    return {
      lot: { ...next, estadoHistorial: historial },
      textoCuaderno: `Lote ${codigo}: aceptación de ${n}/${total} celdas (${porcentaje}%)`,
      perdido,
    };
  }

  const etapa = paso.id;
  const registro: EtapaRegistro = { cantidad: n, fecha: fechaISO, ...(nota ? { notas: nota } : {}) };
  next.registros = { ...(lot.registros || {}), [etapa]: registro };
  const desc = `${n} de ${paso.max} ${paso.maxDe.startsWith('celdas') ? 'celdas' : 'reinas'}`;
  if (n === 0) {
    perdido = true;
    next.estado = 'perdidas';
    historial.push({ estado: 'perdidas', fecha: fechaISO, descripcion: `Ninguna llegó a ${ETIQUETA[etapa]}` });
  } else {
    next.estado = paso.destino ?? lot.estado;
    historial.push({ estado: next.estado, fecha: fechaISO, descripcion: desc });
  }
  return {
    lot: { ...next, estadoHistorial: historial },
    textoCuaderno: `Lote ${codigo}: ${n} ${ETIQUETA[etapa]} (de ${paso.max})`,
    perdido,
  };
}

export interface FilaEmbudo {
  clave: string;
  etiqueta: string;
  cantidad: number;
  fecha?: string;
}

/** Embudo real del lote: lo que se fue registrando etapa por etapa. */
export function embudo(lot: BreedingLot): FilaEmbudo[] {
  const filas: FilaEmbudo[] = [
    { clave: 'injerto', etiqueta: 'Injertadas', cantidad: entero(lot.cantidadPortacupulas), fecha: lot.fechaInicio },
  ];
  if (lot.acceptance) filas.push({ clave: 'aceptacion', etiqueta: 'Aceptadas', cantidad: entero(lot.acceptance.acceptedCount), fecha: lot.acceptance.registeredAt });
  const r = lot.registros || {};
  if (r.enjauladas) filas.push({ clave: 'enjauladas', etiqueta: 'Enjauladas', cantidad: entero(r.enjauladas.cantidad), fecha: r.enjauladas.fecha });
  if (r.nacidas) filas.push({ clave: 'nacidas', etiqueta: 'Nacidas', cantidad: entero(r.nacidas.cantidad), fecha: r.nacidas.fecha });
  if (r.fecundando) filas.push({ clave: 'fecundando', etiqueta: 'En fecundación', cantidad: entero(r.fecundando.cantidad), fecha: r.fecundando.fecha });
  if (r.aceptadas) filas.push({ clave: 'aceptadas', etiqueta: 'En postura', cantidad: entero(r.aceptadas.cantidad), fecha: r.aceptadas.fecha });
  return filas;
}
