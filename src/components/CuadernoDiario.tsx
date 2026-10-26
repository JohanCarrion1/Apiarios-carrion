import { useMemo, useState } from 'react';
import { format, isSameMonth } from 'date-fns';
import { es } from 'date-fns/locale';
import type { CuadernoEntry } from '../types/breeding';
import { IconSearch, IconTrash } from '../ui';

/** Categorías de las notas libres del diario. */
const CATEGORIAS = [
  { id: 'observacion', label: 'Observación', color: 'text-honey' },
  { id: 'clima', label: 'Clima', color: 'text-sky-300' },
  { id: 'floracion', label: 'Floración', color: 'text-sage' },
  { id: 'compra', label: 'Compra / gasto', color: 'text-amber-200' },
  { id: 'visita', label: 'Visita', color: 'text-fuchsia-300' },
  { id: 'idea', label: 'Idea', color: 'text-cream' },
] as const;

const catDe = (id?: string) => CATEGORIAS.find((c) => c.id === id);

interface Colonia { id: string; code: string; name?: string }

interface Props {
  entries: CuadernoEntry[];
  colonias: Colonia[];
  onAdd: (e: { text: string; categoria: string; colonyId?: string; date: string }) => void;
  onDelete: (id: string) => void;
}

type Vista = 'todo' | 'notas' | 'auto';

/**
 * Diario de campo: lo que NO vive en Colmenas. Notas libres del apicultor (clima, floración,
 * compras, visitas, ideas) más el registro automático de cría y traslados. Las inspecciones
 * se ven en cada colmena, aquí no se repiten.
 */
export default function CuadernoDiario({ entries, colonias, onAdd, onDelete }: Props) {
  const hoy = format(new Date(), 'yyyy-MM-dd');
  const [texto, setTexto] = useState('');
  const [categoria, setCategoria] = useState<string>('observacion');
  const [colonyId, setColonyId] = useState('');
  const [fecha, setFecha] = useState(hoy);
  const [vista, setVista] = useState<Vista>('todo');
  const [busca, setBusca] = useState('');
  const [borrar, setBorrar] = useState<string | null>(null);

  const esNota = (e: CuadernoEntry) => e.type === 'general';
  const codigo = (id?: string) => colonias.find((c) => c.id === id)?.code;

  const lista = useMemo(() => {
    const q = busca.trim().toLowerCase();
    return entries
      .filter((e) => e.type !== 'inspection')
      .filter((e) => (vista === 'todo' ? true : vista === 'notas' ? esNota(e) : !esNota(e)))
      .filter((e) => !q || e.text.toLowerCase().includes(q) || (codigo(e.colonyId) ?? '').toLowerCase().includes(q))
      .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [entries, vista, busca, colonias]);

  const grupos = useMemo(() => {
    const m = new Map<string, CuadernoEntry[]>();
    lista.forEach((e) => {
      const k = format(new Date(e.date), 'yyyy-MM-dd');
      m.set(k, [...(m.get(k) ?? []), e]);
    });
    return [...m.entries()];
  }, [lista]);

  const propias = entries.filter((e) => e.type === 'general');
  const automaticas = entries.filter((e) => e.type === 'breeding');
  const esteMes = propias.filter((e) => isSameMonth(new Date(e.date), new Date())).length;

  const guardar = () => {
    const t = texto.trim();
    if (!t) return;
    // Mediodía local: evita que la zona horaria mueva la nota al día anterior.
    onAdd({ text: t, categoria, colonyId: colonyId || undefined, date: new Date(`${fecha}T12:00:00`).toISOString() });
    setTexto('');
    setColonyId('');
    setFecha(hoy);
  };

  const etiquetaDia = (k: string) => {
    if (k === hoy) return 'Hoy';
    return format(new Date(`${k}T12:00:00`), "EEEE d 'de' MMMM", { locale: es });
  };

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-3 gap-3">
        {[
          { v: propias.length, l: 'Mis notas' },
          { v: esteMes, l: 'Este mes' },
          { v: automaticas.length, l: 'Automáticas' },
        ].map((s) => (
          <div key={s.l} className="card p-3 text-center">
            <p className="font-display text-2xl font-bold text-honey">{s.v}</p>
            <p className="font-mono text-[10px] uppercase tracking-wider text-husk">{s.l}</p>
          </div>
        ))}
      </div>

      <div className="card space-y-3 p-4">
        <p className="font-mono text-[10px] uppercase tracking-widest text-husk">Nueva nota</p>
        <div className="flex flex-wrap gap-1.5">
          {CATEGORIAS.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => setCategoria(c.id)}
              className={`rounded-full border px-3 py-1 text-xs font-semibold transition-colors ${
                categoria === c.id ? 'border-honey bg-honey/15 text-honey' : 'border-line text-husk hover:text-cream'
              }`}
            >
              {c.label}
            </button>
          ))}
        </div>
        <textarea
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
          rows={3}
          placeholder="Qué pasó hoy en el apiario…"
          className="w-full resize-none rounded-xl border border-line bg-ink px-3 py-2 text-sm text-cream placeholder:text-husk/60 focus:border-honey focus:outline-none"
        />
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={colonyId}
            onChange={(e) => setColonyId(e.target.value)}
            className="min-w-0 flex-1 rounded-xl border border-line bg-ink px-3 py-2 text-sm text-cream"
          >
            <option value="">Todo el apiario</option>
            {colonias.map((c) => (
              <option key={c.id} value={c.id}>{c.code}{c.name ? ` · ${c.name}` : ''}</option>
            ))}
          </select>
          <input
            type="date"
            value={fecha}
            max={hoy}
            onChange={(e) => setFecha(e.target.value || hoy)}
            className="rounded-xl border border-line bg-ink px-3 py-2 text-sm text-cream"
          />
          <button
            type="button"
            onClick={guardar}
            disabled={!texto.trim()}
            className="rounded-xl bg-honey px-4 py-2 text-sm font-semibold text-ink transition-colors hover:bg-honeysoft disabled:opacity-40"
          >
            Guardar nota
          </button>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <div className="flex gap-1.5">
          {([['todo', 'Todo'], ['notas', 'Mis notas'], ['auto', 'Automático']] as const).map(([id, l]) => (
            <button
              key={id}
              type="button"
              onClick={() => setVista(id)}
              className={`rounded-full border px-3 py-1 text-xs font-semibold ${
                vista === id ? 'border-honey bg-honey/15 text-honey' : 'border-line text-husk hover:text-cream'
              }`}
            >
              {l}
            </button>
          ))}
        </div>
        <label className="relative ml-auto min-w-[9rem] flex-1">
          <IconSearch className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-husk" />
          <input
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
            placeholder="Buscar…"
            className="w-full rounded-xl border border-line bg-ink py-2 pl-9 pr-3 text-sm text-cream placeholder:text-husk/60 focus:border-honey focus:outline-none"
          />
        </label>
      </div>

      {grupos.length === 0 ? (
        <div className="card p-8 text-center">
          <p className="font-display text-lg font-bold text-cream">
            {entries.length === 0 ? 'Tu diario está vacío' : 'Sin resultados'}
          </p>
          <p className="mt-1 text-sm text-husk">
            {entries.length === 0
              ? 'Anota arriba lo que veas en el apiario. La cría de reinas y los traslados se agregan solos.'
              : 'Prueba con otro filtro o búsqueda.'}
          </p>
        </div>
      ) : (
        grupos.map(([dia, items]) => (
          <section key={dia}>
            <h3 className="mb-2 font-mono text-[11px] font-semibold uppercase tracking-widest text-husk">{etiquetaDia(dia)}</h3>
            <div className="card divide-y divide-line">
              {items.map((e) => {
                const cat = catDe(e.categoria);
                const nota = esNota(e);
                const cod = codigo(e.colonyId);
                return (
                  <article key={e.id} className="flex gap-3 p-3.5">
                    <span className={`w-1 shrink-0 self-stretch rounded-full ${nota ? 'bg-honey' : 'bg-husk/40'}`} />
                    <div className="min-w-0 flex-1">
                      <div className="mb-1 flex flex-wrap items-center gap-2">
                        <span className={`font-mono text-[10px] font-semibold uppercase tracking-wider ${nota ? cat?.color ?? 'text-honey' : 'text-husk'}`}>
                          {nota ? cat?.label ?? 'Nota' : 'Automático'}
                        </span>
                        {cod && (
                          <span className="rounded-md border border-line bg-ink px-1.5 py-0.5 font-mono text-[10px] font-semibold text-cream">{cod}</span>
                        )}
                      </div>
                      <p className="whitespace-pre-wrap break-words text-sm text-cream/95">{e.text}</p>
                    </div>
                    {nota &&
                      (borrar === e.id ? (
                        <div className="flex shrink-0 items-start gap-1.5">
                          <button type="button" onClick={() => { onDelete(e.id); setBorrar(null); }} className="rounded-lg bg-red-500/80 px-2 py-1 text-xs font-semibold text-white">Borrar</button>
                          <button type="button" onClick={() => setBorrar(null)} className="rounded-lg border border-line px-2 py-1 text-xs text-husk">No</button>
                        </div>
                      ) : (
                        <button type="button" aria-label="Eliminar nota" onClick={() => setBorrar(e.id)} className="h-8 w-8 shrink-0 self-start rounded-lg text-husk hover:text-red-300">
                          <IconTrash className="mx-auto h-4 w-4" />
                        </button>
                      ))}
                  </article>
                );
              })}
            </div>
          </section>
        ))
      )}
    </div>
  );
}
