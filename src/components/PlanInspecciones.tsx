import { useMemo, useState } from 'react';
import { CalendarPlus, ClipboardList, Download, Search } from 'lucide-react';
import type { Hive, Inspection, Task } from '../types/hive';
import { filaCSV } from '../utils/csv';
import { aISOLocal, fechaLocal, hoyLocal } from '../utils/fechaLocal';
import { ESTADO_REVISION, planInspecciones, type EstadoRevision, type RevisionColonia } from '../utils/planInspecciones';

interface Props {
  colonias: Hive[];
  inspecciones: Inspection[];
  tareas: Task[];
  onProgramar: (revisiones: RevisionColonia[], fecha: string) => void;
  onInspeccionar: (colonia: Hive) => void;
}

const tonos: Record<EstadoRevision, string> = {
  prioritaria: 'text-coral',
  vencida: 'text-honey',
  sin_registro: 'text-husk',
  al_dia: 'text-sage',
};

const numero = new Intl.NumberFormat('es-PE', { maximumFractionDigits: 2 });
const mostrarDelta = (actual: number, previo: number) => {
  if (!Number.isFinite(actual) || !Number.isFinite(previo)) return '—';
  const delta = Math.round((actual - previo) * 100) / 100;
  return (delta > 0 ? '+' : '') + numero.format(delta);
};
const fechaVisible = (v: string) => fechaLocal(v).toLocaleDateString('es-PE');

export default function PlanInspecciones({ colonias, inspecciones, tareas, onProgramar, onInspeccionar }: Props) {
  const [intervalo, setIntervalo] = useState(30);
  const [filtro, setFiltro] = useState<'todas' | EstadoRevision>('todas');
  const [consulta, setConsulta] = useState('');
  const [escogidas, setEscogidas] = useState<Set<string>>(new Set());
  const [fecha, setFecha] = useState(hoyLocal);
  const [aviso, setAviso] = useState('');
  const hoy = hoyLocal();
  const plan = useMemo(() => planInspecciones(colonias, inspecciones, tareas, intervalo, fechaLocal(hoy)),
    [colonias, inspecciones, tareas, intervalo, hoy]);
  const texto = consulta.trim().toLocaleLowerCase('es-PE');
  const visibles = plan.filter(({ colonia, estado }) => (filtro === 'todas' || filtro === estado) &&
    `${colonia.code} ${colonia.name ?? ''} ${colonia.location ?? ''}`.toLocaleLowerCase('es-PE').includes(texto));
  const candidatos = visibles.filter((r) => !r.visita);
  const seleccion = candidatos.filter((r) => escogidas.has(r.colonia.id));

  const alternar = (id: string) => setEscogidas((prev) => {
    const next = new Set(prev);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    return next;
  });

  const programar = () => {
    if (!seleccion.length || !fecha || fecha < hoy) return;
    onProgramar(seleccion, fecha);
    setEscogidas(new Set());
    setAviso(`${seleccion.length} ${seleccion.length === 1 ? 'visita programada' : 'visitas programadas'} para el ${fechaVisible(fecha)}.`);
  };

  const exportar = () => {
    const filas = [
      filaCSV(['Código', 'Nombre', 'Tipo', 'Prioridad', 'Motivos', 'Última inspección', 'Días sin inspección', 'Visita programada']),
      ...visibles.map(({ colonia, estado, motivos, ultima, dias, visita }) => filaCSV([
        colonia.code, colonia.name, colonia.entityType === 'nucleo' ? 'Núcleo' : 'Colmena', ESTADO_REVISION[estado],
        motivos.join('. '), ultima ? aISOLocal(fechaLocal(ultima.date)) : '', dias, visita?.dueDate,
      ])),
    ];
    const url = URL.createObjectURL(new Blob(['\uFEFF', filas.join('\r\n')], { type: 'text/csv;charset=utf-8' }));
    const enlace = document.createElement('a');
    enlace.href = url;
    enlace.download = `plan-inspecciones-${hoy}.csv`;
    enlace.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  return (
    <details className="card mb-6 p-4 sm:p-6">
      <summary className="cursor-pointer text-lg font-bold text-cream">
        <ClipboardList className="mr-2 inline-block text-honey" size={20} aria-hidden="true" />
        Planificador de inspecciones
      </summary>
      {!plan.length ? (
        <p className="mt-4 text-sm text-husk">Agrega una colmena o un núcleo para preparar tu primera visita.</p>
      ) : (
        <div className="mt-4 space-y-4">
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {(Object.keys(ESTADO_REVISION) as EstadoRevision[]).map((estado) => (
              <button key={estado} type="button" aria-pressed={filtro === estado}
                onClick={() => setFiltro(filtro === estado ? 'todas' : estado)}
                className={`rounded-xl border px-3 py-2 text-left text-sm ${filtro === estado ? 'border-honey bg-honey/10' : 'border-husk/20'}`}>
                <span className={`block text-xl font-bold ${tonos[estado]}`}>{plan.filter((r) => r.estado === estado).length}</span>
                <span className="text-cream">{ESTADO_REVISION[estado]}</span>
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-end gap-3">
            <label className="flex min-w-40 flex-1 flex-col gap-1 text-sm text-husk">
              <span><Search className="mr-1 inline" size={15} aria-hidden="true" /> Buscar colonia</span>
              <input value={consulta} onChange={(e) => setConsulta(e.target.value)} placeholder="Código, nombre o ubicación"
                className="rounded-lg border border-husk/40 bg-ink px-3 py-2 text-cream" />
            </label>
            <label className="flex flex-col gap-1 text-sm text-husk">
              Marcar vencida a los
              <select value={intervalo} onChange={(e) => setIntervalo(Number(e.target.value))}
                className="rounded-lg border border-husk/40 bg-ink px-3 py-2 text-cream">
                {[14, 30, 45, 60].map((dias) => <option key={dias} value={dias}>{dias} días</option>)}
              </select>
            </label>
            <button type="button" onClick={exportar} disabled={!visibles.length}
              className="inline-flex items-center gap-2 rounded-lg border border-husk/40 px-3 py-2 text-sm text-cream disabled:opacity-50">
              <Download size={16} aria-hidden="true" /> Exportar plan
            </button>
          </div>

          <div className="space-y-2">
            {visibles.length === 0 && <p className="text-sm text-husk">No hay colonias que coincidan con el filtro.</p>}
            {candidatos.length > 0 && (
              <button type="button" onClick={() => setEscogidas(seleccion.length === candidatos.length ? new Set() : new Set(candidatos.map((r) => r.colonia.id)))}
                className="text-sm font-semibold text-honey underline underline-offset-4">
                {seleccion.length === candidatos.length ? 'Quitar selección' : 'Seleccionar colonias visibles'}
              </button>
            )}
            {visibles.map(({ colonia, estado, motivos, ultima, anterior, dias, visita }) => (
              <div key={colonia.id} className="flex flex-wrap items-start gap-3 rounded-xl border border-husk/20 bg-ink/35 p-3">
                <input type="checkbox" aria-label={`Seleccionar ${colonia.code}`} disabled={Boolean(visita)}
                  checked={!visita && escogidas.has(colonia.id)} onChange={() => alternar(colonia.id)}
                  className="mt-1.5 size-4 accent-amber-500 disabled:opacity-40" />
                <div className="min-w-[10rem] flex-1">
                  <p className="font-semibold text-cream">{colonia.code}{colonia.name ? ` · ${colonia.name}` : ''}</p>
                  <p className="text-sm text-husk">
                    {colonia.entityType === 'nucleo' ? 'Núcleo' : 'Colmena'} ·{' '}
                    {ultima ? `Última inspección ${fechaVisible(ultima.date)} (${dias} d)` : 'Sin inspecciones registradas'}
                  </p>
                  {motivos.length > 0 && <p className="mt-1 text-sm text-husk">{motivos.join(' · ')}</p>}
                  {visita && <p className="mt-1 text-sm text-sage">Visita programada para el {fechaVisible(visita.dueDate)}</p>}
                  {ultima && anterior && (
                    <details className="mt-2 text-sm text-husk">
                      <summary className="cursor-pointer text-honey">Comparar últimas dos inspecciones</summary>
                      <p className="mt-1">{fechaVisible(anterior.date)} → {fechaVisible(ultima.date)}</p>
                      <p>Cría {mostrarDelta(ultima.brood, anterior.brood)} cuadros · Miel {mostrarDelta(ultima.honey, anterior.honey)} cuadros · Varroa {mostrarDelta(ultima.varroa, anterior.varroa)} puntos porcentuales</p>
                    </details>
                  )}
                </div>
                <div className="flex flex-col items-end gap-1 text-sm">
                  <span className={`font-semibold ${tonos[estado]}`}>{ESTADO_REVISION[estado]}</span>
                  <button type="button" className="rounded-md px-2 py-1 text-honey hover:bg-honey/10" onClick={() => onInspeccionar(colonia)}>
                    Inspeccionar
                  </button>
                </div>
              </div>
            ))}
          </div>

          <form className="flex flex-wrap items-end gap-3 border-t border-husk/20 pt-3"
            onSubmit={(e) => { e.preventDefault(); programar(); }}>
            <label className="flex flex-col gap-1 text-sm text-husk">
              Fecha de las visitas
              <input type="date" value={fecha} min={hoy} required onChange={(e) => setFecha(e.target.value)}
                className="rounded-lg border border-husk/40 bg-ink px-3 py-2 text-cream" />
            </label>
            <button type="submit" disabled={!seleccion.length || !fecha || fecha < hoy}
              className="inline-flex items-center gap-2 rounded-lg bg-honey px-3 py-2 font-semibold text-ink disabled:opacity-45">
              <CalendarPlus size={18} aria-hidden="true" /> Programar {seleccion.length ? `(${seleccion.length})` : 'visitas'}
            </button>
            <p role="status" className="w-full text-sm text-sage">{aviso}</p>
          </form>
        </div>
      )}
    </details>
  );
}
