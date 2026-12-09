import { differenceInCalendarDays } from 'date-fns';
import type { Hive, Inspection, Task } from '../types/hive';
import { aISOLocal, fechaLocal } from './fechaLocal';
import { reservaMielBaja } from './colonyHealth';

export type EstadoRevision = 'prioritaria' | 'vencida' | 'sin_registro' | 'al_dia';

export const ESTADO_REVISION: Record<EstadoRevision, string> = {
  prioritaria: 'Prioritaria',
  vencida: 'Vencida',
  sin_registro: 'Sin inspección',
  al_dia: 'Al día',
};

export interface RevisionColonia {
  colonia: Hive;
  estado: EstadoRevision;
  motivos: string[];
  ultima?: Inspection;
  anterior?: Inspection;
  dias?: number;
  visita?: Task;
}

const orden: EstadoRevision[] = ['prioritaria', 'vencida', 'sin_registro', 'al_dia'];
const porCodigo = new Intl.Collator('es', { numeric: true, sensitivity: 'base' });
const fechaTarea = (t: Task) => t.dueDate || '9999-12-31';
export const esTareaInspeccion = (t: Task) => t.id.startsWith('plan-inspeccion:');
const coloniaTarea = (t: Task) => t.hiveId || t.colmenaId;

export function planInspecciones(
  colonias: Hive[],
  inspecciones: Inspection[],
  tareas: Task[],
  intervalo: number,
  hoy: Date,
): RevisionColonia[] {
  const historial = new Map<string, { dato: Inspection; fecha: Date }[]>();
  for (const dato of inspecciones) {
    const fecha = fechaLocal(dato.date);
    if (!Number.isFinite(fecha.getTime()) || differenceInCalendarDays(hoy, fecha) < 0) continue;
    const recientes = historial.get(dato.hiveId) ?? [];
    recientes.push({ dato, fecha });
    recientes.sort((a, b) => b.fecha.getTime() - a.fecha.getTime());
    if (recientes.length > 2) recientes.pop();
    historial.set(dato.hiveId, recientes);
  }

  const visitas = new Map<string, Task>();
  for (const tarea of tareas) {
    if (tarea.completed || !esTareaInspeccion(tarea)) continue;
    const id = coloniaTarea(tarea);
    if (!id) continue;
    const previa = visitas.get(id);
    if (!previa || fechaTarea(tarea) < fechaTarea(previa)) visitas.set(id, tarea);
  }

  return colonias.map((colonia): RevisionColonia => {
    const [ultima, anterior] = historial.get(colonia.id) ?? [];
    const dias = ultima ? differenceInCalendarDays(hoy, ultima.fecha) : undefined;
    const motivos: string[] = [];
    if (colonia.status === 'sin_reina') motivos.push('Estado sin reina');
    if (colonia.status === 'alerta') motivos.push('Estado en alerta');
    if (colonia.status === 'revision') motivos.push('Marcada para revisión');
    if (ultima?.dato.varroa >= 3) motivos.push('Varroa de 3 % o más en la última inspección');
    if (ultima && typeof ultima.dato.honey === 'number' && reservaMielBaja(ultima.dato.honey, ultima.dato.honeyArc)) {
      motivos.push('Reserva baja de miel en la última inspección');
    }

    let estado: EstadoRevision = 'al_dia';
    if (motivos.length > 0) estado = 'prioritaria';
    else if (dias === undefined) estado = 'sin_registro';
    else if (dias >= intervalo) estado = 'vencida';
    return { colonia, estado, motivos, ultima: ultima?.dato, anterior: anterior?.dato, dias, visita: visitas.get(colonia.id) };
  }).sort((a, b) => orden.indexOf(a.estado) - orden.indexOf(b.estado) ||
    (b.dias ?? -1) - (a.dias ?? -1) || porCodigo.compare(a.colonia.code, b.colonia.code));
}

export function agregarVisitas(
  tareas: Task[],
  revisiones: RevisionColonia[],
  fecha: string,
  ahora: Date,
): Task[] {
  const dia = fechaLocal(fecha);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha) || !Number.isFinite(dia.getTime()) ||
      aISOLocal(dia) !== fecha || fecha < aISOLocal(ahora)) return tareas;

  const ids = new Set(tareas.map((t) => t.id));
  const pendientes = new Set(tareas.filter((t) => esTareaInspeccion(t) && !t.completed).map(coloniaTarea));
  const nuevas: Task[] = [];
  for (const { colonia, estado, motivos } of revisiones) {
    const id = `plan-inspeccion:${colonia.id}:${fecha}`;
    if (ids.has(id) || pendientes.has(colonia.id)) continue;
    ids.add(id);
    pendientes.add(colonia.id);
    nuevas.push({
      id,
      title: `Inspeccionar ${colonia.entityType === 'nucleo' ? 'núcleo' : 'colmena'} ${colonia.code}`,
      description: motivos.join('. ') || ESTADO_REVISION[estado],
      dueDate: fecha,
      priority: estado === 'prioritaria' ? 'alta' : estado === 'al_dia' ? 'baja' : 'media',
      tipo: 'simple',
      hiveId: colonia.id,
      colmenaId: colonia.id,
      estado: 'pendiente',
      completed: false,
      createdAt: ahora.toISOString(),
    });
  }
  return nuevas.length ? [...nuevas, ...tareas] : tareas;
}

export function completarVisitas(tareas: Task[], coloniaId: string, ahora: Date): Task[] {
  const hoy = aISOLocal(ahora);
  return tareas.map((t) => esTareaInspeccion(t) && !t.completed && coloniaTarea(t) === coloniaId && t.dueDate <= hoy
    ? { ...t, estado: 'completada', completed: true, completedAt: ahora.toISOString() }
    : t);
}
