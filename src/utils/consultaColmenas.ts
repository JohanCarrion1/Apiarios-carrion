import { subDays } from 'date-fns';
import type { CuadernoEntry } from '../types/breeding';
import type { Hive, Inspection, Treatment } from '../types/hive';
import { QUEEN_CHANGE_REASON_LABELS, type QueenChange } from '../types/queen';
import { filaCSV } from './csv';
import { aISOLocal, fechaLocal } from './fechaLocal';
import { safeHarvestDate } from './treatments';

export interface CosechaColonia {
  id: string;
  hiveId: string;
  date: string;
  honeyKg: number;
  notes?: string;
}

export const periodosColonia = [
  { dias: 30, etiqueta: 'Últimos 30 días' },
  { dias: 90, etiqueta: 'Últimos 90 días' },
  { dias: 180, etiqueta: 'Últimos 180 días' },
  { dias: 0, etiqueta: 'Todo el historial' },
] as const;

export const formatoMedida = new Intl.NumberFormat('es-PE', { maximumFractionDigits: 2 });

export function fechaVisibleColonia(fecha: string): string {
  const valor = fechaLocal(fecha);
  return Number.isFinite(valor.getTime()) ? valor.toLocaleDateString('es-PE') : '—';
}

export function enPeriodoColonia(fecha: string, dias: number, hoy: string): boolean {
  if (!Number.isFinite(fechaLocal(fecha).getTime())) return false;
  if (dias === 0) return true;
  const dia = aISOLocal(fechaLocal(fecha));
  return dia >= aISOLocal(subDays(fechaLocal(hoy), dias - 1)) && dia <= hoy;
}

export const metricasColonia = {
  brood: { etiqueta: 'Cría', unidad: 'cuadros' },
  honey: { etiqueta: 'Reservas de miel', unidad: 'cuadros' },
  varroa: { etiqueta: 'Varroa', unidad: '%' },
  framesWithBees: { etiqueta: 'Cuadros con abejas', unidad: 'cuadros' },
} as const;
export type MetricaColonia = keyof typeof metricasColonia;

export function formatoMedicionColonia(valor: number, metrica: MetricaColonia): string {
  const unidad = metricasColonia[metrica].unidad;
  return `${formatoMedida.format(valor)} ${unidad === 'cuadros' && valor === 1 ? 'cuadro' : unidad}`;
}

export function valorMedido(valor?: number): number | null {
  return typeof valor === 'number' && Number.isFinite(valor) && valor >= 0 ? valor : null;
}

export function resumenColonias(colonias: Hive[], inspecciones: Inspection[], cosechas: CosechaColonia[], dias: number, hoy: string) {
  const resumen = new Map(colonias.map((colonia) => [colonia.id, {
    colonia,
    inspecciones: [] as Inspection[],
    mielKg: null as number | null,
  }]));
  for (const inspeccion of inspecciones) {
    if (enPeriodoColonia(inspeccion.date, dias, hoy)) resumen.get(inspeccion.hiveId)?.inspecciones.push(inspeccion);
  }
  for (const cosecha of cosechas) {
    const fila = resumen.get(cosecha.hiveId);
    const mielKg = valorMedido(cosecha.honeyKg);
    if (!fila || mielKg === null || !enPeriodoColonia(cosecha.date, dias, hoy)) continue;
    fila.mielKg = (fila.mielKg ?? 0) + mielKg;
  }
  return Array.from(resumen.values(), (fila) => ({
    ...fila,
    inspecciones: fila.inspecciones.sort((a, b) => fechaLocal(a.date).getTime() - fechaLocal(b.date).getTime()),
  }));
}

export function serieMediciones(resumen: ReturnType<typeof resumenColonias>, metrica: MetricaColonia) {
  const puntos = new Map<number, Record<string, number>>();
  resumen.forEach(({ inspecciones }, indice) => {
    for (const inspeccion of inspecciones) {
      const valor = valorMedido(inspeccion[metrica]);
      if (valor === null) continue;
      const dia = fechaLocal(aISOLocal(fechaLocal(inspeccion.date))).getTime();
      const punto = puntos.get(dia) ?? { dia };
      punto[`colonia${indice}`] = valor;
      puntos.set(dia, punto);
    }
  });
  return Array.from(puntos.values()).sort((a, b) => a.dia - b.dia);
}

export const categoriasFicha = {
  inspeccion: 'Inspecciones',
  tratamiento: 'Tratamientos',
  cosecha: 'Cosechas',
  reina: 'Cambios de reina',
  nota: 'Notas de campo',
} as const;
export type CategoriaFicha = keyof typeof categoriasFicha;

interface EntradaFicha {
  id: string;
  fecha: string;
  categoria: CategoriaFicha;
  titulo: string;
  datos: string[];
  nota?: string;
}

export function historialColonia(
  id: string, inspecciones: Inspection[], tratamientos: Treatment[],
  cosechas: CosechaColonia[], cambios: QueenChange[], notas: CuadernoEntry[],
): EntradaFicha[] {
  const historial: EntradaFicha[] = [];
  for (const i of inspecciones) {
    if (i.hiveId !== id) continue;
    const datos: string[] = [];
    for (const [key, metrica] of Object.entries(metricasColonia)) {
      const valor = valorMedido(i[key as MetricaColonia]);
      if (valor !== null) datos.push(`${metrica.etiqueta} · ${formatoMedicionColonia(valor, key as MetricaColonia)}`);
    }
    if (typeof i.queenSeen === 'boolean') datos.push(i.queenSeen ? 'Reina vista' : 'Reina no observada');
    historial.push({ id: i.id, fecha: i.date, categoria: 'inspeccion', titulo: 'Inspección', datos, nota: i.note });
  }
  for (const t of tratamientos) {
    if (t.hiveId !== id) continue;
    const datos = t.dose ? [`Dosis registrada · ${t.dose}`] : [];
    if (t.endDate) datos.push(`Fin del tratamiento · ${fechaVisibleColonia(t.endDate)}`);
    if (valorMedido(t.waitingDays) !== null) {
      const fin = safeHarvestDate(t);
      if (Number.isFinite(fin.getTime())) {
        datos.push(`Fin de la espera registrada · ${fechaVisibleColonia(aISOLocal(fin))}`);
      }
    }
    historial.push({ id: t.id, fecha: t.startDate, categoria: 'tratamiento', titulo: t.product || 'Tratamiento', datos, nota: t.notes });
  }
  for (const c of cosechas) {
    if (c.hiveId !== id) continue;
    const miel = valorMedido(c.honeyKg);
    historial.push({
      id: c.id, fecha: c.date, categoria: 'cosecha', titulo: 'Cosecha',
      datos: miel === null ? [] : [`${formatoMedida.format(miel)} kg de miel`], nota: c.notes,
    });
  }
  for (const r of cambios) {
    if (r.hiveId !== id) continue;
    historial.push({ id: r.id, fecha: r.fecha, categoria: 'reina', titulo: QUEEN_CHANGE_REASON_LABELS[r.razon] ?? 'Cambio de reina', datos: [], nota: r.nota });
  }
  for (const n of notas) {
    if (n.colonyId !== id) continue;
    historial.push({ id: n.id, fecha: n.date, categoria: 'nota', titulo: n.categoria || 'Nota de campo', datos: [], nota: n.text });
  }
  return historial.filter(({ fecha }) => Number.isFinite(fechaLocal(fecha).getTime()))
    .sort((a, b) => fechaLocal(b.fecha).getTime() - fechaLocal(a.fecha).getTime());
}

export function descargarConsultaCSV(archivo: string, filas: (readonly (string | number | null | undefined)[])[]): void {
  const blob = new Blob(['\uFEFF', filas.map(filaCSV).join('\r\n')], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const enlace = document.createElement('a');
  enlace.href = url;
  enlace.download = archivo;
  enlace.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
