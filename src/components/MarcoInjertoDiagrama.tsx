import type { EstadoCelda, MarcoInjerto } from '../types/breeding';
import { contarMarco } from '../utils/breedingFlow';

interface Props {
  marco: MarcoInjerto;
  /** Si se pasa, las celdas se pueden tocar para marcarlas como aceptadas o rechazadas. */
  onChange?: (estados: EstadoCelda[]) => void;
}

const SIGUIENTE: Record<EstadoCelda, EstadoCelda> = {
  pendiente: 'aceptada',
  aceptada: 'rechazada',
  rechazada: 'pendiente',
};

const ESTILO: Record<EstadoCelda, string> = {
  pendiente: 'border-line bg-ink/60 text-husk/60',
  aceptada: 'border-sage/60 bg-sage/25 text-sage',
  rechazada: 'border-coral/60 bg-coral/20 text-coral',
};

const SIMBOLO: Record<EstadoCelda, string> = { pendiente: '', aceptada: '✓', rechazada: '✕' };

/** Marco técnico dibujado: una barra por fila y una celda (portacúpula) por círculo. */
export default function MarcoInjertoDiagrama({ marco, onChange }: Props) {
  const { aceptadas, rechazadas, pendientes } = contarMarco(marco);
  const editable = Boolean(onChange);

  const tocar = (i: number) => {
    if (!onChange) return;
    const next = [...marco.estados];
    next[i] = SIGUIENTE[next[i]];
    onChange(next);
  };

  const rellenar = (e: EstadoCelda) => onChange?.(marco.estados.map(() => e));

  return (
    <div>
      <div className="space-y-2 rounded-xl border border-line bg-ink/40 p-3">
        {Array.from({ length: marco.barras }, (_, b) => (
          <div key={b} className="flex items-center gap-2">
            <span className="w-4 shrink-0 text-center font-mono text-[10px] text-husk/70">{b + 1}</span>
            <div className="flex flex-1 flex-wrap items-center gap-1.5 rounded-lg bg-honey/10 px-2 py-1.5">
              {Array.from({ length: marco.celdasPorBarra }, (_, c) => {
                const i = b * marco.celdasPorBarra + c;
                const estado = marco.estados[i] ?? 'pendiente';
                const clase = `flex h-8 w-8 items-center justify-center rounded-full border text-sm font-bold ${ESTILO[estado]}`;
                return editable ? (
                  <button
                    key={c}
                    type="button"
                    onClick={() => tocar(i)}
                    aria-label={`Barra ${b + 1}, celda ${c + 1}: ${estado}`}
                    className={`${clase} touch-manipulation active:scale-90`}
                  >
                    {SIMBOLO[estado]}
                  </button>
                ) : (
                  <span key={c} className={clase} aria-label={`Barra ${b + 1}, celda ${c + 1}: ${estado}`}>
                    {SIMBOLO[estado]}
                  </span>
                );
              })}
            </div>
          </div>
        ))}
      </div>

      <p className="mt-2 flex flex-wrap gap-x-3 gap-y-1 font-mono text-[11px] text-husk">
        <span className="text-sage">✓ {aceptadas} aceptadas</span>
        <span className="text-coral">✕ {rechazadas} rechazadas</span>
        {pendientes > 0 && <span>○ {pendientes} sin marcar</span>}
      </p>

      {editable && (
        <div className="mt-2 flex gap-2">
          <button type="button" onClick={() => rellenar('aceptada')} className="flex-1 rounded-lg border border-line px-2 py-1.5 text-xs text-husk hover:bg-ink/50">
            Todas aceptadas
          </button>
          <button type="button" onClick={() => rellenar('pendiente')} className="flex-1 rounded-lg border border-line px-2 py-1.5 text-xs text-husk hover:bg-ink/50">
            Limpiar
          </button>
        </div>
      )}
    </div>
  );
}
