import { useMemo, useState } from 'react';
import { ClipboardList, Crown, Download, Droplet, FileText, Shield } from 'lucide-react';
import type { CuadernoEntry } from '../types/breeding';
import { getEntityType, HIVE_STATUS_LABELS, type Hive, type Inspection, type Treatment } from '../types/hive';
import type { QueenChange } from '../types/queen';
import { sortByEntityCode } from '../utils/entityCode';
import { aISOLocal, fechaLocal, hoyLocal } from '../utils/fechaLocal';
import {
  categoriasFicha, descargarConsultaCSV, enPeriodoColonia, fechaVisibleColonia, historialColonia,
  periodosColonia, type CategoriaFicha, type CosechaColonia,
} from '../utils/consultaColmenas';

interface Props {
  colonias: Hive[];
  inspecciones: Inspection[];
  tratamientos: Treatment[];
  cosechas: CosechaColonia[];
  cambios: QueenChange[];
  notas: CuadernoEntry[];
  coloniaInicial?: string;
  onInspeccionar: (colonia: Hive) => void;
}

const estilos = {
  inspeccion: { Icono: ClipboardList, tono: 'text-honey bg-honey/10' },
  tratamiento: { Icono: Shield, tono: 'text-coral bg-coral/10' },
  cosecha: { Icono: Droplet, tono: 'text-sage bg-sage/10' },
  reina: { Icono: Crown, tono: 'text-honeysoft bg-honey/10' },
  nota: { Icono: FileText, tono: 'text-sky-300 bg-sky-400/10' },
} as const;
const categorias = Object.keys(categoriasFicha) as CategoriaFicha[];
const LOTE = 20;

export default function FichaColonia({ colonias, inspecciones, tratamientos, cosechas, cambios, notas, coloniaInicial, onInspeccionar }: Props) {
  const ordenadas = useMemo(() => sortByEntityCode(colonias), [colonias]);
  const [id, setId] = useState(coloniaInicial ?? '');
  const [categoria, setCategoria] = useState<CategoriaFicha | 'todas'>('todas');
  const [dias, setDias] = useState(0);
  const [limite, setLimite] = useState(LOTE);
  const colonia = ordenadas.find((h) => h.id === id) ?? ordenadas[0];
  const hoy = hoyLocal();
  const historial = useMemo(() => colonia ? historialColonia(colonia.id, inspecciones, tratamientos, cosechas, cambios, notas) : [],
    [colonia, inspecciones, tratamientos, cosechas, cambios, notas]);

  if (!colonia) {
    return <p className="card p-6 text-sm text-husk">Agrega una colmena o un núcleo para consultar su ficha.</p>;
  }

  const periodo = historial.filter((evento) => enPeriodoColonia(evento.fecha, dias, hoy));
  const visibles = categoria === 'todas' ? periodo : periodo.filter((evento) => evento.categoria === categoria);
  const exportar = () => {
    const codigo = colonia.code.replace(/[^a-z0-9_-]/gi, '-') || 'colonia';
    descargarConsultaCSV(`ficha-${codigo}-${hoy}.csv`, [
      ['Colonia', 'Fecha', 'Categoría', 'Registro', 'Datos', 'Notas'],
      ...visibles.map((evento) => [
        colonia.code, aISOLocal(fechaLocal(evento.fecha)), categoriasFicha[evento.categoria],
        evento.titulo, evento.datos.join(' · '), evento.nota,
      ]),
    ]);
  };

  return (
    <div className="mx-auto max-w-5xl space-y-4">
      <div className="card p-4 sm:p-6">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <label className="flex min-w-0 flex-auto flex-col gap-1.5 text-xs text-husk sm:max-w-sm">
            Colonia
            <select aria-label="Colonia" value={colonia.id} onChange={(e) => { setId(e.target.value); setLimite(LOTE); }}
              className="w-full rounded-lg border border-line bg-ink px-3 py-2.5 text-sm text-cream">
              {ordenadas.map((h) => <option key={h.id} value={h.id}>{h.code}{h.name ? ` · ${h.name}` : ''}</option>)}
            </select>
          </label>
          <button type="button" onClick={() => onInspeccionar(colonia)}
            className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-honey px-3.5 py-2 text-sm font-semibold text-ink hover:bg-honeysoft">
            <ClipboardList size={16} aria-hidden="true" /> Registrar inspección
          </button>
        </div>
        <div className="mt-4 flex flex-wrap items-baseline justify-between gap-2 border-t border-line pt-4">
          <div>
            <h3 className="font-display text-2xl font-bold text-cream">{colonia.code}{colonia.name ? ` · ${colonia.name}` : ''}</h3>
            <p className="mt-1 text-sm text-husk">{getEntityType(colonia) === 'nucleo' ? 'Núcleo' : 'Colmena'}{colonia.location ? ` · ${colonia.location}` : ''}</p>
          </div>
          <p className="rounded-full border border-honey/30 px-2.5 py-1 text-xs font-semibold text-honey">{HIVE_STATUS_LABELS[colonia.status]}</p>
        </div>
      </div>

      <section className="card p-4 sm:p-6" aria-labelledby="historial-de-colonia">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h3 id="historial-de-colonia" className="font-display text-xl font-bold text-cream">Historial</h3>
            <p className="text-xs text-husk" aria-live="polite">{visibles.length} {visibles.length === 1 ? 'registro' : 'registros'}</p>
          </div>
          <div className="flex flex-wrap items-end gap-2.5">
            <label className="flex flex-col gap-1 text-xs text-husk">
              Período
              <select value={dias} onChange={(e) => { setDias(Number(e.target.value)); setLimite(LOTE); }} className="rounded-lg border border-line bg-ink px-2.5 py-2 text-sm text-cream">
                {periodosColonia.map((p) => <option key={p.dias} value={p.dias}>{p.etiqueta}</option>)}
              </select>
            </label>
            <button type="button" onClick={exportar} disabled={!visibles.length}
              className="inline-flex min-h-9 items-center gap-2 rounded-lg border border-line px-3 py-2 text-sm text-cream hover:border-honey/60 disabled:opacity-45">
              <Download size={15} aria-hidden="true" /> Exportar CSV
            </button>
          </div>
        </div>
        <div className="my-4 flex flex-wrap gap-2" role="group" aria-label="Filtrar historial">
          {(['todas', ...categorias] as const).map((c) => (
            <button type="button" key={c} aria-pressed={categoria === c}
              onClick={() => { setCategoria(c); setLimite(LOTE); }}
              className={`rounded-full border px-3 py-1.5 text-xs font-medium ${categoria === c ? 'border-honey/50 bg-honey/10 text-honey' : 'border-line text-husk hover:text-cream'}`}>
              {c === 'todas' ? 'Todos' : categoriasFicha[c]}
            </button>
          ))}
        </div>

        {visibles.length ? (
          <ol className="space-y-2">
            {visibles.slice(0, limite).map((evento) => {
              const { Icono, tono } = estilos[evento.categoria];
              return (
                <li key={`${evento.categoria}-${evento.id}`} className="flex items-start gap-3 rounded-xl border border-line bg-ink/35 p-3 sm:p-4">
                  <div className={`grid size-9 shrink-0 place-items-center rounded-lg ${tono}`}><Icono size={17} aria-hidden="true" /></div>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-0.5">
                      <p className="break-words font-semibold text-cream">{evento.titulo}</p>
                      <time dateTime={aISOLocal(fechaLocal(evento.fecha))} className="text-xs tabular-nums text-husk">{fechaVisibleColonia(evento.fecha)}</time>
                    </div>
                    {evento.datos.length > 0 && (
                      <ul className="mt-2 flex flex-wrap gap-1.5">
                        {evento.datos.map((dato) => <li key={dato} className="rounded-md bg-pane2 px-2 py-1 text-xs text-cream/90">{dato}</li>)}
                      </ul>
                    )}
                    {evento.nota && <p className="mt-2 whitespace-pre-wrap break-words text-sm text-husk">{evento.nota}</p>}
                  </div>
                </li>
              );
            })}
          </ol>
        ) : <p className="rounded-xl border border-dashed border-line p-5 text-sm text-husk">Esta colonia no tiene registros para los filtros seleccionados.</p>}
        {visibles.length > limite && (
          <button type="button" onClick={() => setLimite(limite + LOTE)} className="mt-4 text-sm font-semibold text-honey hover:underline">
            Mostrar más registros
          </button>
        )}
      </section>
    </div>
  );
}
