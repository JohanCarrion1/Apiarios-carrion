import type { EstadoCelda, MarcoInjerto } from '../types/breeding';
import { contarMarco } from '../utils/breedingFlow';

interface Props {
  marco: MarcoInjerto;
  /** Días desde el injerto: las celdas reales crecen (copa → abierta → operculada → lista). */
  dias?: number;
  /** Si se pasa, las celdas se pueden tocar para marcarlas como aceptadas o rechazadas. */
  onChange?: (estados: EstadoCelda[]) => void;
}

const SIGUIENTE: Record<EstadoCelda, EstadoCelda> = {
  pendiente: 'aceptada',
  aceptada: 'rechazada',
  rechazada: 'pendiente',
};

const ANCHO = 360;
const X0 = 34;
const X1 = ANCHO - 14;
const LARGO_MAX = 30;
const ALTO_FILA = 62;
const TOPE = 12;

/** Etapa de la celda real según los días desde el injerto. */
export function etapaCelda(dias: number): { nombre: string; largo: number; operculada: boolean; lista: boolean } {
  const d = Math.max(0, dias);
  const largo = Math.min(LARGO_MAX, 3 + d * 2.8);
  if (d < 1) return { nombre: 'Copa con larva', largo: 0, operculada: false, lista: false };
  if (d < 5) return { nombre: 'Celda en construcción', largo, operculada: false, lista: false };
  if (d < 10) return { nombre: 'Celda operculada', largo, operculada: true, lista: false };
  return { nombre: 'Celda lista para enjaular', largo: LARGO_MAX, operculada: true, lista: true };
}

/** Marco técnico dibujado: barras de madera con portacúpulas; las celdas crecen con los días. */
export default function MarcoInjertoDiagrama({ marco, dias = 0, onChange }: Props) {
  const { aceptadas, rechazadas, pendientes } = contarMarco(marco);
  const editable = Boolean(onChange);
  const etapa = etapaCelda(dias);

  const alto = TOPE * 2 + marco.barras * ALTO_FILA;
  const pitch = (X1 - X0) / marco.celdasPorBarra;
  const r = Math.max(3.2, Math.min(9, pitch * 0.38));

  const tocar = (i: number) => {
    if (!onChange) return;
    const next = [...marco.estados];
    next[i] = SIGUIENTE[next[i]];
    onChange(next);
  };
  const rellenar = (e: EstadoCelda) => onChange?.(marco.estados.map(() => e));

  return (
    <div>
      <svg
        viewBox={`0 0 ${ANCHO} ${alto}`}
        className="w-full select-none rounded-xl border border-line bg-ink/40"
        role="img"
        aria-label={`Marco técnico de ${marco.barras} barras con ${marco.celdasPorBarra} portacúpulas cada una`}
      >
        <defs>
          <linearGradient id="madera" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#c58f4e" />
            <stop offset="1" stopColor="#8a5c2c" />
          </linearGradient>
          <linearGradient id="cera" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0" stopColor="#f1d27f" />
            <stop offset="0.5" stopColor="#e2b84f" />
            <stop offset="1" stopColor="#c99a33" />
          </linearGradient>
        </defs>

        <rect x="4" y="3" width={ANCHO - 8} height={alto - 6} rx="5" fill="none" stroke="url(#madera)" strokeWidth="6" />
        <rect x="4" y="3" width="22" height={alto - 6} rx="4" fill="url(#madera)" opacity="0.85" />

        {Array.from({ length: marco.barras }, (_, b) => {
          const yBarra = TOPE + b * ALTO_FILA + 4;
          return (
            <g key={b}>
              <rect x={X0 - 6} y={yBarra} width={X1 - X0 + 12} height="7" rx="2" fill="url(#madera)" />
              <text x="15" y={yBarra + 6} textAnchor="middle" fontSize="11" fontWeight="700" fill="#2a1a08" fontFamily="monospace">
                {b + 1}
              </text>
              {Array.from({ length: marco.celdasPorBarra }, (_, c) => {
                const i = b * marco.celdasPorBarra + c;
                const estado = marco.estados[i] ?? 'pendiente';
                const cx = X0 + pitch * (c + 0.5);
                const yCopa = yBarra + 7;
                const rechazada = estado === 'rechazada';
                const largo = rechazada ? 0 : etapa.largo;
                const yFin = yCopa + 5 + largo;
                const aria = `Barra ${b + 1}, celda ${c + 1}: ${estado}`;
                return (
                  <g
                    key={c}
                    role={editable ? 'button' : undefined}
                    tabIndex={editable ? 0 : undefined}
                    aria-label={aria}
                    onClick={editable ? () => tocar(i) : undefined}
                    onKeyDown={
                      editable
                        ? (e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              tocar(i);
                            }
                          }
                        : undefined
                    }
                    style={editable ? { cursor: 'pointer', touchAction: 'manipulation' } : undefined}
                  >
                    <rect x={cx - pitch / 2} y={yBarra} width={pitch} height={ALTO_FILA - 6} fill="transparent" />
                    <rect x={cx - r * 0.55} y={yBarra + 6} width={r * 1.1} height="3" fill="#6d4720" />
                    <path
                      d={`M${cx - r} ${yCopa + 3} h${r * 2} l${-r * 0.25} ${5} h${-r * 1.5} Z`}
                      fill={rechazada ? '#6b6254' : '#e8dcc0'}
                      stroke="#8a7a58"
                      strokeWidth="0.6"
                    />
                    {!rechazada && largo > 0 && (
                      <path
                        d={`M${cx - r * 0.78} ${yCopa + 8} L${cx - r * 0.62} ${yFin - r * 0.6} Q${cx} ${yFin + r * 0.5} ${cx + r * 0.62} ${yFin - r * 0.6} L${cx + r * 0.78} ${yCopa + 8} Z`}
                        fill="url(#cera)"
                        stroke={estado === 'aceptada' ? '#93cc68' : '#a67a22'}
                        strokeWidth={estado === 'aceptada' ? 1.4 : 0.7}
                      />
                    )}
                    {!rechazada && largo > 0 && etapa.operculada && (
                      <path
                        d={`M${cx - r * 0.6} ${yFin - r * 0.9} Q${cx} ${yFin + r * 0.2} ${cx + r * 0.6} ${yFin - r * 0.9}`}
                        fill="none"
                        stroke="#8a5f14"
                        strokeWidth="1.1"
                      />
                    )}
                    {!rechazada && !etapa.operculada && (
                      <ellipse cx={cx} cy={yCopa + 4} rx={r * 0.55} ry="1.6" fill="#fff4cf" />
                    )}
                    {estado !== 'pendiente' && (
                      <g>
                        <circle cx={cx} cy={yCopa + 8 + LARGO_MAX + 9} r="5.2" fill={estado === 'aceptada' ? '#93cc68' : '#f4552b'} />
                        <text x={cx} y={yCopa + 8 + LARGO_MAX + 12.4} textAnchor="middle" fontSize="8.5" fontWeight="800" fill="#10100a">
                          {estado === 'aceptada' ? '✓' : '✕'}
                        </text>
                      </g>
                    )}
                  </g>
                );
              })}
            </g>
          );
        })}
      </svg>

      <p className="mt-1 text-[11px] text-husk">
        Día {Math.max(0, Math.floor(dias))} del injerto · {etapa.nombre}
      </p>

      <p className="mt-1 flex flex-wrap gap-x-3 gap-y-1 font-mono text-[11px] text-husk">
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
