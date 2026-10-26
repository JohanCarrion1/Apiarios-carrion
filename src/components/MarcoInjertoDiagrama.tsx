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
const X0 = 18;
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
  // El marco Langstroth tiene medida fija: siempre se dibuja del mismo alto (el de 3 barras,
  // el máximo) y las barras que haya se reparten simétricamente dentro.
  const alto = TOPE + 3 * altoFila + 26;
  const paso = (alto - TOPE - 26) / marco.barras;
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
              <stop offset="0" stopColor="#ecd3a3" />
              <stop offset="0.5" stopColor="#ddba85" />
              <stop offset="1" stopColor="#caa266" />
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

          {/* Bastidor Langstroth: costados delgados */}
          <rect x="4" y="24" width="7" height={alto - 36} fill="url(#mj-madera)" />
          <rect x={ANCHO - 11} y="24" width="7" height={alto - 36} fill="url(#mj-madera)" />
          <line x1="11" y1="24" x2="11" y2={alto - 12} stroke="#caa266" strokeWidth="1" opacity="0.9" />
          <line x1={ANCHO - 11} y1="24" x2={ANCHO - 11} y2={alto - 12} stroke="#caa266" strokeWidth="1" opacity="0.9" />
          {/* Barra superior gruesa, con orejitas en los extremos que apoyan en la caja */}
          <rect x="0" y="2" width={ANCHO} height="22" rx="3" fill="url(#mj-madera)" />
          <rect x="0" y="2" width={ANCHO} height="3" rx="1.5" fill="#f4e0b8" opacity="0.8" />
          <line x1="12" y1="24.5" x2={ANCHO - 12} y2="24.5" stroke="#a9855a" strokeWidth="0.8" opacity="0.5" />
          {/* Barra inferior delgada */}
          <rect x="2" y={alto - 12} width={ANCHO - 4} height="10" rx="3" fill="url(#mj-madera)" />
          {[0, 1, 2, 3, 4, 5, 6, 7].map((k) => (
            <line key={k} x1={20 + k * 44} y1="9" x2={46 + k * 44} y2="9" stroke="#b28d5c" strokeWidth="0.6" opacity="0.5" />
          ))}
          <circle cx="8" cy="14" r="1.5" fill="#8a5f2e" />
          <circle cx={ANCHO - 8} cy="14" r="1.5" fill="#8a5f2e" />
          {Array.from({ length: marco.barras }, (_, b) => {
            const yBarra = TOPE + b * paso + (paso - altoFila) / 2;
            return (
              <g key={b}>
                <rect x={X0 - 10} y={yBarra} width={X1 - X0 + 20} height="9" rx="2" fill="url(#mj-madera)" />
                <rect x={X0 - 10} y={yBarra} width={X1 - X0 + 20} height="2" rx="1" fill="#f4e0b8" opacity="0.8" />
                {Array.from({ length: marco.celdasPorBarra }, (_, c) => {
                  const i = b * marco.celdasPorBarra + c;
                  const estado = marco.estados[i] ?? 'pendiente';
                  const cx = X0 + pitch * (c + 0.5);
                  const rechazada = estado === 'rechazada';
                  const y0 = yBarra + 9;
                  const aleta = { w: W, h: W * 0.15 };
                  const cuerpo = { w: W * 0.8, h: W * 0.62 };
                  const anillo = { w: W * 0.94, h: W * 0.1 };
                  const cuello = { w: W * 0.62, h: W * 0.46 };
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
                      <rect x={cx - cuerpo.w / 2} y={yCuerpo - 1} width={cuerpo.w} height={cuerpo.h + 1} rx={W * 0.07} fill="url(#mj-amarillo)" stroke="#a37d0a" strokeWidth="0.45" />
                      <rect x={cx - cuerpo.w * 0.3} y={yCuerpo + 1} width={cuerpo.w * 0.12} height={cuerpo.h - 3} rx={cuerpo.w * 0.06} fill="#fffbe0" opacity="0.5" />
                      <rect x={cx + cuerpo.w * 0.28} y={yCuerpo + 1} width={cuerpo.w * 0.18} height={cuerpo.h - 2} fill="#7a5a00" opacity="0.18" />
                      <rect x={cx - aleta.w / 2} y={y0} width={aleta.w} height={aleta.h} rx={aleta.h * 0.45} fill="url(#mj-amarillo)" stroke="#a37d0a" strokeWidth="0.5" />
                      <ellipse cx={cx} cy={y0 + 0.4} rx={aleta.w / 2 - 0.4} ry={W * 0.045} fill="#fff3a8" opacity="0.9" />
                      <rect x={cx - anillo.w / 2} y={yAnillo - 0.5} width={anillo.w} height={anillo.h} rx={anillo.h * 0.4} fill="url(#mj-amarillo)" stroke="#a37d0a" strokeWidth="0.45" />
                      <line x1={cx - anillo.w / 2 + 0.8} y1={yAnillo + anillo.h * 0.55} x2={cx + anillo.w / 2 - 0.8} y2={yAnillo + anillo.h * 0.55} stroke="#8a6a08" strokeWidth="0.35" opacity="0.7" />
                      <rect x={cx - cuello.w / 2} y={yCuello} width={cuello.w} height={cuello.h} rx={W * 0.05} fill="url(#mj-amarillo)" stroke="#a37d0a" strokeWidth="0.45" />
                      <rect x={cx - cuello.w * 0.32} y={yCuello + 1} width={cuello.w * 0.13} height={cuello.h - 3} rx={cuello.w * 0.06} fill="#fffbe0" opacity="0.5" />
                      <rect x={cx + cuello.w * 0.2} y={yCuello + 1} width={cuello.w * 0.2} height={cuello.h - 2} fill="#7a5a00" opacity="0.18" />
                      <rect x={cx - cuello.w * 0.56} y={yCopa - W * 0.07} width={cuello.w * 1.12} height={W * 0.09} rx={W * 0.03} fill="#d9ae1c" stroke="#a37d0a" strokeWidth="0.4" />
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
