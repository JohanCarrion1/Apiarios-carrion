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
const X0 = 40;
const X1 = ANCHO - 18;
const TOPE = 34;

/** Etapa de la celda real según los días desde el injerto (largo en múltiplos del ancho de la celda). */
export function etapaCelda(dias: number): { nombre: string; largo: number; operculada: boolean; lista: boolean } {
  const d = Math.max(0, dias);
  if (d < 1) return { nombre: 'Copa con larva', largo: 0, operculada: false, lista: false };
  if (d < 5) return { nombre: 'Celda en construcción', largo: 0.5 + d * 0.15, operculada: false, lista: false };
  if (d < 10) return { nombre: 'Celda operculada', largo: Math.min(1.4, 0.9 + (d - 5) * 0.1), operculada: true, lista: false };
  return { nombre: 'Celda lista para enjaular', largo: 1.45, operculada: true, lista: true };
}

/** Marco técnico dibujado: marco de madera con barras y portacúpulas amarillos; las celdas crecen con los días. */
export default function MarcoInjertoDiagrama({ marco, dias = 0, onChange }: Props) {
  const { aceptadas, rechazadas, pendientes } = contarMarco(marco);
  const editable = Boolean(onChange);
  const etapa = etapaCelda(dias);

  const pitch = (X1 - X0) / marco.celdasPorBarra;
  const W = Math.max(8, Math.min(24, pitch * 0.86));
  const altoFila = 18 + W * 3.25 + 22;
  const alto = TOPE + marco.barras * altoFila + 26;
  const anchoMin = Math.max(330, marco.celdasPorBarra * 31);

  const tocar = (i: number) => {
    if (!onChange) return;
    const next = [...marco.estados];
    next[i] = SIGUIENTE[next[i]];
    onChange(next);
  };
  const rellenar = (e: EstadoCelda) => onChange?.(marco.estados.map(() => e));

  return (
    <div>
      <div className="overflow-x-auto rounded-xl border border-line bg-ink/40">
        <svg
          viewBox={`0 0 ${ANCHO} ${alto}`}
          style={{ minWidth: anchoMin }}
          className="block w-full select-none"
          role="img"
          aria-label={`Marco técnico de ${marco.barras} barras con ${marco.celdasPorBarra} portacúpulas cada una`}
        >
          <defs>
            <linearGradient id="mj-madera" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#d2a063" />
              <stop offset="0.5" stopColor="#b98443" />
              <stop offset="1" stopColor="#8f6130" />
            </linearGradient>
            <linearGradient id="mj-madera-v" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0" stopColor="#a8773a" />
              <stop offset="0.5" stopColor="#cf9c5d" />
              <stop offset="1" stopColor="#99682f" />
            </linearGradient>
            <linearGradient id="mj-amarillo" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0" stopColor="#c9a017" />
              <stop offset="0.3" stopColor="#ffe680" />
              <stop offset="0.7" stopColor="#f4c82e" />
              <stop offset="1" stopColor="#b98f0e" />
            </linearGradient>
            <linearGradient id="mj-realera" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0" stopColor="#b98a3a" />
              <stop offset="0.35" stopColor="#f0cf7e" />
              <stop offset="1" stopColor="#b2802f" />
            </linearGradient>
            <linearGradient id="mj-cera" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0" stopColor="#8a5a1c" />
              <stop offset="0.4" stopColor="#d9a24a" />
              <stop offset="1" stopColor="#9c6a22" />
            </linearGradient>
          </defs>

          <rect x="2" y="14" width={ANCHO - 4} height={alto - 28} rx="3" fill="none" stroke="url(#mj-madera)" strokeWidth="9" />
          <rect x="2" y="14" width="26" height={alto - 28} fill="url(#mj-madera-v)" />
          <rect x="0" y="2" width={ANCHO} height="22" rx="3" fill="url(#mj-madera)" />
          <rect x="0" y="2" width={ANCHO} height="3" rx="1.5" fill="#e2b87c" opacity="0.7" />
          <rect x="0" y={alto - 22} width={ANCHO} height="18" rx="3" fill="url(#mj-madera)" />
          {[0, 1, 2, 3, 4, 5, 6, 7].map((k) => (
            <line key={k} x1={20 + k * 44} y1="9" x2={46 + k * 44} y2="9" stroke="#7a4f22" strokeWidth="0.6" opacity="0.45" />
          ))}
          <circle cx="14" cy="13" r="2" fill="#5a3a18" />
          <circle cx={ANCHO - 14} cy="13" r="2" fill="#5a3a18" />

          {Array.from({ length: marco.barras }, (_, b) => {
            const yBarra = TOPE + b * altoFila;
            return (
              <g key={b}>
                <rect x={X0 - 10} y={yBarra} width={X1 - X0 + 20} height="9" rx="2" fill="url(#mj-madera)" />
                <rect x={X0 - 10} y={yBarra} width={X1 - X0 + 20} height="2" rx="1" fill="#e2b87c" opacity="0.6" />
                <text x="15" y={yBarra + 9} textAnchor="middle" fontSize="13" fontWeight="800" fill="#2a1a08" fontFamily="monospace">
                  {b + 1}
                </text>
                {Array.from({ length: marco.celdasPorBarra }, (_, c) => {
                  const i = b * marco.celdasPorBarra + c;
                  const estado = marco.estados[i] ?? 'pendiente';
                  const cx = X0 + pitch * (c + 0.5);
                  const rechazada = estado === 'rechazada';
                  const y0 = yBarra + 9;
                  const aleta = { w: W, h: W * 0.2 };
                  const cuerpo = { w: W * 0.86, h: W * 0.58 };
                  const anillo = { w: W * 0.9, h: W * 0.07 };
                  const cuello = { w: W * 0.6, h: W * 0.36 };
                  const yCuerpo = y0 + aleta.h;
                  const yAnillo = yCuerpo + cuerpo.h;
                  const yCuello = yAnillo + anillo.h;
                  const yCopa = yCuello + cuello.h;
                  const wCopa = W * 0.64;
                  const altoCopa = W * 0.34;
                  const yTopeR = yCopa + altoCopa;
                  const largoR = rechazada ? 0 : W * etapa.largo * 0.95;
                  const anchoR = W * (0.55 + 0.32 * Math.min(1, etapa.largo / 1.3));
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
                      <rect x={cx - pitch / 2} y={yBarra} width={pitch} height={altoFila - 4} fill="transparent" />
                      <rect x={cx - W * 0.2} y={yBarra + 7} width={W * 0.4} height="4" fill="#6d4720" />
                      <rect x={cx - aleta.w / 2} y={y0} width={aleta.w} height={aleta.h} rx={aleta.h / 2} fill="url(#mj-amarillo)" stroke="#a37d0a" strokeWidth="0.5" />
                      <rect x={cx - cuerpo.w / 2} y={yCuerpo} width={cuerpo.w} height={cuerpo.h} fill="url(#mj-amarillo)" />
                      <rect x={cx - anillo.w / 2} y={yAnillo} width={anillo.w} height={anillo.h} rx="0.8" fill="#d9ae1c" stroke="#a37d0a" strokeWidth="0.4" />
                      <rect x={cx - cuello.w / 2} y={yCuello} width={cuello.w} height={cuello.h} fill="url(#mj-amarillo)" />
                      <path
                        d={`M${cx - wCopa / 2} ${yCopa} L${cx - wCopa * 0.42} ${yTopeR - 1} Q${cx} ${yTopeR + 1.5} ${cx + wCopa * 0.42} ${yTopeR - 1} L${cx + wCopa / 2} ${yCopa} Z`}
                        fill={rechazada ? '#6b6254' : '#7a4e17'}
                        stroke="#4d300c"
                        strokeWidth="0.5"
                      />
                      <ellipse cx={cx} cy={yCopa} rx={wCopa / 2} ry={W * 0.06} fill={rechazada ? '#4a443a' : '#a8742a'} stroke="#4d300c" strokeWidth="0.4" />
                      {!rechazada && largoR === 0 && <ellipse cx={cx} cy={yCopa} rx={wCopa * 0.22} ry={W * 0.035} fill="#fff1c2" />}
                      {!rechazada && largoR > 0 && (
                        <>
                          <path
                            d={`M${cx - wCopa * 0.42} ${yTopeR - 1} C${cx - anchoR * 0.62} ${yTopeR + largoR * 0.3} ${cx - anchoR * 0.55} ${yTopeR + largoR * 0.78} ${cx} ${yTopeR + largoR} C${cx + anchoR * 0.55} ${yTopeR + largoR * 0.78} ${cx + anchoR * 0.62} ${yTopeR + largoR * 0.3} ${cx + wCopa * 0.42} ${yTopeR - 1} Q${cx} ${yTopeR + 1.5} ${cx - wCopa * 0.42} ${yTopeR - 1} Z`}
                            fill="url(#mj-realera)"
                            stroke={estado === 'aceptada' ? '#93cc68' : '#8a5a1c'}
                            strokeWidth={estado === 'aceptada' ? 1.6 : 0.7}
                          />
                          {etapa.operculada ? (
                            <>
                              <path d={`M${cx - anchoR * 0.46} ${yTopeR + largoR * 0.4} Q${cx} ${yTopeR + largoR * 0.5} ${cx + anchoR * 0.46} ${yTopeR + largoR * 0.4}`} fill="none" stroke="#7a4e17" strokeWidth="0.7" opacity="0.8" />
                              <path d={`M${cx - anchoR * 0.5} ${yTopeR + largoR * 0.62} Q${cx} ${yTopeR + largoR * 0.74} ${cx + anchoR * 0.5} ${yTopeR + largoR * 0.62}`} fill="none" stroke="#7a4e17" strokeWidth="0.7" opacity="0.8" />
                              <path d={`M${cx - anchoR * 0.3} ${yTopeR + largoR * 0.86} Q${cx} ${yTopeR + largoR * 0.96} ${cx + anchoR * 0.3} ${yTopeR + largoR * 0.86}`} fill="none" stroke="#7a4e17" strokeWidth="0.6" opacity="0.7" />
                              <ellipse cx={cx - anchoR * 0.2} cy={yTopeR + largoR * 0.3} rx={anchoR * 0.1} ry={largoR * 0.14} fill="#fff1c2" opacity="0.45" />
                            </>
                          ) : (
                            <ellipse cx={cx} cy={yTopeR + 1} rx={wCopa * 0.3} ry={W * 0.05} fill="#fff1c2" />
                          )}
                        </>
                      )}
                      {estado !== 'pendiente' && (
                        <g>
                          <circle cx={cx} cy={y0 + W * 3.25 + 10} r="6" fill={estado === 'aceptada' ? '#93cc68' : '#f4552b'} />
                          <text x={cx} y={y0 + W * 3.25 + 13.4} textAnchor="middle" fontSize="9" fontWeight="800" fill="#10100a">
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
      </div>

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
