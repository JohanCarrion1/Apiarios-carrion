import { useMemo, useState } from 'react';
import { Download, Search } from 'lucide-react';
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { getEntityType, HIVE_STATUS_LABELS, type Hive, type Inspection } from '../types/hive';
import {
  descargarConsultaCSV, fechaVisibleColonia, formatoMedida, metricasColonia, periodosColonia,
  resumenColonias, serieMediciones, valorMedido, type CosechaColonia, type MetricaColonia,
} from '../utils/consultaColmenas';
import { aISOLocal, fechaLocal, hoyLocal } from '../utils/fechaLocal';
import { sortByEntityCode } from '../utils/entityCode';

interface Props {
  colonias: Hive[];
  inspecciones: Inspection[];
  cosechas: CosechaColonia[];
  onAbrirFicha: (id: string) => void;
}

const colores = ['#ffb229', '#93cc68', '#77b7ed', '#e7a8dc'];
const medidas = Object.keys(metricasColonia) as MetricaColonia[];
const fechaEje = new Intl.DateTimeFormat('es-PE', { day: 'numeric', month: 'short' });
const unidades = { colmena: 'Colmena', nucleo: 'Núcleo' };

export default function ComparadorColonias({ colonias, inspecciones, cosechas, onAbrirFicha }: Props) {
  const ordenadas = useMemo(() => sortByEntityCode(colonias), [colonias]);
  const [seleccion, setSeleccion] = useState<string[] | null>(null);
  const [buscar, setBuscar] = useState('');
  const [dias, setDias] = useState(90);
  const [metrica, setMetrica] = useState<MetricaColonia>('varroa');
  const hoy = hoyLocal();

  const activas = useMemo(() => seleccion === null
    ? ordenadas.slice(0, 2)
    : seleccion.map((id) => ordenadas.find((h) => h.id === id)).filter((h): h is Hive => Boolean(h)), [seleccion, ordenadas]);
  const consulta = buscar.trim().toLocaleLowerCase('es-PE');
  const visibles = ordenadas.filter((h) => `${h.code} ${h.name ?? ''} ${unidades[getEntityType(h)]}`.toLocaleLowerCase('es-PE').includes(consulta));
  const resumen = useMemo(() => resumenColonias(activas, inspecciones, cosechas, dias, hoy), [activas, inspecciones, cosechas, dias, hoy]);
  const serie = useMemo(() => serieMediciones(resumen, metrica), [resumen, metrica]);
  const medida = metricasColonia[metrica];

  const alternar = (id: string) => {
    const actuales = activas.map((h) => h.id);
    if (actuales.includes(id)) setSeleccion(actuales.filter((actual) => actual !== id));
    else if (actuales.length < colores.length) setSeleccion([...actuales, id]);
  };

  const exportar = () => descargarConsultaCSV(`comparacion-colonias-${hoy}.csv`, [
    ['Colonia', 'Nombre', 'Tipo', 'Estado actual', 'Período', 'Última inspección', 'Inspecciones',
      'Cría (cuadros)', 'Reservas de miel (cuadros)', 'Varroa (%)', 'Cuadros con abejas', 'Miel cosechada (kg)'],
    ...resumen.map(({ colonia, inspecciones, mielKg }) => {
      const ultima = inspecciones[inspecciones.length - 1];
      return [
        colonia.code, colonia.name, unidades[getEntityType(colonia)], HIVE_STATUS_LABELS[colonia.status],
        periodosColonia.find((periodo) => periodo.dias === dias)?.etiqueta,
        ultima ? aISOLocal(fechaLocal(ultima.date)) : '', inspecciones.length,
        ...medidas.map((clave) => valorMedido(ultima?.[clave])), mielKg,
      ];
    }),
  ]);

  if (!ordenadas.length) {
    return <p className="card p-6 text-sm text-husk">Agrega una colmena o un núcleo para ver sus mediciones aquí.</p>;
  }

  return (
    <div className="grid min-w-0 gap-5 lg:grid-cols-[16rem_minmax(0,1fr)] xl:grid-cols-[19rem_minmax(0,1fr)]">
      <aside className="card self-start p-4 sm:p-5">
        <div className="mb-3 flex items-baseline justify-between gap-2">
          <h3 className="text-sm font-semibold text-cream">Elegir colonias</h3>
          <span className="text-xs tabular-nums text-husk" aria-live="polite">{activas.length} de 4</span>
        </div>
        <label className="relative block">
          <Search className="pointer-events-none absolute left-3 top-2.5 size-4 text-husk" aria-hidden="true" />
          <input type="search" aria-label="Buscar colonia para comparar" placeholder="Código o nombre"
            value={buscar} onChange={(e) => setBuscar(e.target.value)}
            className="w-full rounded-lg border border-line bg-ink py-2 pl-9 pr-3 text-sm text-cream placeholder:text-husk" />
        </label>
        <div className="mt-3 max-h-56 space-y-1 overflow-y-auto pr-1 lg:max-h-[25rem]">
          {visibles.map((h) => {
            const indice = activas.findIndex((colonia) => colonia.id === h.id);
            return (
              <label key={h.id} className={`flex min-h-11 items-center gap-2.5 rounded-lg border px-2.5 py-2 text-sm ${indice >= 0 ? 'border-honey/30 bg-honey/10' : 'border-transparent hover:bg-ink/45'}`}>
                <input type="checkbox" checked={indice >= 0} onChange={() => alternar(h.id)}
                  disabled={indice < 0 && activas.length === colores.length} className="size-4 shrink-0 accent-amber-500" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold text-cream">{h.code}{h.name ? ` · ${h.name}` : ''}</span>
                  <span className="block text-xs text-husk">{unidades[getEntityType(h)]}</span>
                </span>
                {indice >= 0 && <span aria-hidden="true" className="size-2.5 shrink-0 rounded-full" style={{ backgroundColor: colores[indice] }} />}
              </label>
            );
          })}
          {!visibles.length && <p className="px-1 py-2 text-sm text-husk">No encontramos colonias con ese nombre o código.</p>}
        </div>
        {activas.length > 0 && (
          <button type="button" onClick={() => setSeleccion([])} className="mt-3 text-sm text-honey hover:underline">Limpiar selección</button>
        )}
      </aside>

      <div className="min-w-0 space-y-4">
        <div className="card p-4 sm:p-5">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div className="flex flex-wrap gap-3">
              <label className="flex flex-col gap-1 text-xs text-husk">
                Período
                <select value={dias} onChange={(e) => setDias(Number(e.target.value))} className="rounded-lg border border-line bg-ink px-3 py-2 text-sm text-cream">
                  {periodosColonia.map((p) => <option key={p.dias} value={p.dias}>{p.etiqueta}</option>)}
                </select>
              </label>
              <label className="flex flex-col gap-1 text-xs text-husk">
                Medición del gráfico
                <select value={metrica} onChange={(e) => setMetrica(e.target.value as MetricaColonia)}
                  className="rounded-lg border border-line bg-ink px-3 py-2 text-sm text-cream">
                  {medidas.map((m) => <option key={m} value={m}>{metricasColonia[m].etiqueta}</option>)}
                </select>
              </label>
            </div>
            <button type="button" onClick={exportar} disabled={!resumen.length}
              className="inline-flex min-h-9 items-center gap-2 rounded-lg border border-line px-3 py-2 text-sm font-medium text-cream hover:border-honey/60 disabled:opacity-45">
              <Download size={15} aria-hidden="true" /> Exportar CSV
            </button>
          </div>

          {serie.length ? (
            <figure className="mt-5">
              <figcaption className="mb-3 text-sm font-semibold text-cream">{medida.etiqueta} ({medida.unidad})</figcaption>
              <div className="h-60 w-full min-w-0 sm:h-72" aria-label={`Evolución de ${medida.etiqueta}`}>
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={serie} margin={{ top: 8, right: 15, left: 0, bottom: 5 }}>
                    <CartesianGrid stroke="#3f311e" strokeDasharray="3 5" vertical={false} />
                    <XAxis dataKey="dia" type="number" scale="time" domain={['dataMin', 'dataMax']}
                      tickFormatter={(ts: number) => fechaEje.format(ts)} tick={{ fontSize: 11, fill: '#c8b688' }} minTickGap={30} />
                    <YAxis width={38} domain={[0, 'auto']} allowDecimals={metrica === 'varroa'} tick={{ fontSize: 11, fill: '#c8b688' }} />
                    <Tooltip labelFormatter={(ts) => fechaEje.format(Number(ts))}
                      formatter={(valor: number) => `${formatoMedida.format(valor)} ${medida.unidad}`}
                      contentStyle={{ background: '#20180e', borderColor: '#514022', borderRadius: 8 }} />
                    {resumen.map(({ colonia }, i) => (
                      <Line key={colonia.id} name={colonia.code} dataKey={`colonia${i}`} type="linear" connectNulls
                        stroke={colores[i]} strokeWidth={2.5} strokeDasharray={i % 2 ? '6 4' : undefined} dot={{ r: 3 }} isAnimationActive={false} />
                    ))}
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </figure>
          ) : (
            <div className="mt-4 rounded-xl border border-dashed border-line py-9 text-center text-sm text-husk">
              {activas.length ? 'Sin mediciones de este tipo en el período elegido.' : 'Selecciona hasta cuatro colonias para ver la comparación.'}
            </div>
          )}
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          {resumen.map(({ colonia, inspecciones, mielKg }, i) => {
            const ultima = inspecciones[inspecciones.length - 1];
            return (
              <article key={colonia.id} className="card min-w-0 p-4 sm:p-5" style={{ borderTopColor: colores[i] }}>
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <h3 className="font-display text-xl font-bold text-cream">{colonia.code}{colonia.name ? ` · ${colonia.name}` : ''}</h3>
                    <p className="text-xs text-husk">{unidades[getEntityType(colonia)]} · {HIVE_STATUS_LABELS[colonia.status]}</p>
                  </div>
                  <button type="button" onClick={() => onAbrirFicha(colonia.id)}
                    aria-label={`Abrir ficha de ${colonia.code}`} className="rounded-md px-1 py-1 text-sm text-honey hover:underline">Ver ficha</button>
                </div>
                <p className="mt-3 text-xs text-husk">{ultima ? `Última inspección del período · ${fechaVisibleColonia(ultima.date)}` : 'Sin inspecciones en el período'}</p>
                <dl className="mt-3 grid grid-cols-2 gap-2">
                  {medidas.map((m) => {
                    const valor = valorMedido(ultima?.[m]);
                    return (
                      <div className="rounded-lg bg-ink/55 p-2.5" key={m}>
                        <dt className="text-xs text-husk">{metricasColonia[m].etiqueta}</dt>
                        <dd className="font-semibold text-cream">{valor === null ? '—' : `${formatoMedida.format(valor)} ${metricasColonia[m].unidad}`}</dd>
                      </div>
                    );
                  })}
                </dl>
                <div className="mt-3 flex flex-wrap justify-between gap-2 border-t border-line pt-3 text-xs text-husk">
                  <span>Inspecciones · <strong className="text-cream">{inspecciones.length}</strong></span>
                  <span>Miel cosechada · <strong className="text-cream">{mielKg === null ? '—' : `${formatoMedida.format(mielKg)} kg`}</strong></span>
                </div>
              </article>
            );
          })}
        </div>
      </div>
    </div>
  );
}
