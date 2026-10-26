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
                <text x="15" y={yBarra + 9} textAnchor="middle" fontSize="13" fontWeight="800" fill="#e2b87c" fontFamily="monospace">
                  {b + 1}
                </text>
                {Array.from({ length: marco.celdasPorBarra }, (_, c) => {
                  const i = b * marco.celdasPorBarra + c;
                  const estado = marco.estados[i] ?? 'pendiente';
                  const cx = X0 + pitch * (c + 0.5);
                  const rechazada = estado === 'rechazada';
                  const y0 = yBarra + 9;
                  // Celda real colgante, como en la foto: portacúpula arriba y celda de cera que crece hacia abajo.
                  const cw = (t: number) => W * t;
                  const Lcopa = W * 2.2;
                  const LtotalMax = W * 3.05;
                  const Lcelda = rechazada
                    ? W * 0.9
                    : Math.max(0, Math.min(etapa.largo * W * 1.15, LtotalMax - Lcopa));
                  const yRim = y0 + Lcopa;
                  const wMid = W * 0.44;
                  // Copa en forma de campana (portacúpula amarillo con la boca hacia abajo)
                  const pathCopa = [
                    `M${cx - cw(0.26)} ${y0}`,
                    `C${cx - cw(0.42)} ${y0 + Lcopa * 0.3} ${cx - cw(0.46)} ${y0 + Lcopa * 0.55} ${cx - cw(0.40)} ${y0 + Lcopa * 0.8}`,
                    `C${cx - cw(0.36)} ${y0 + Lcopa * 0.95} ${cx - cw(0.33)} ${y0 + Lcopa} ${cx - cw(0.30)} ${y0 + Lcopa}`,
                    `L${cx + cw(0.30)} ${y0 + Lcopa}`,
                    `C${cx + cw(0.33)} ${y0 + Lcopa} ${cx + cw(0.36)} ${y0 + Lcopa * 0.95} ${cx + cw(0.40)} ${y0 + Lcopa * 0.8}`,
                    `C${cx + cw(0.46)} ${y0 + Lcopa * 0.55} ${cx + cw(0.42)} ${y0 + Lcopa * 0.3} ${cx + cw(0.26)} ${y0}`,
                    'Z',
                  ].join(' ');
                  // Celda de cera tipo cacahuete que cuelga de la boca de la copa
                  const pathCelda = Lcelda <= 0.5 ? '' : [
                    `M${cx - cw(0.24)} ${yRim}`,
                    `C${cx - wMid} ${yRim + Lcelda * 0.3} ${cx - wMid * 0.95} ${yRim + Lcelda * 0.7} ${cx - wMid * 0.55} ${yRim + Lcelda}`,
                    `Q${cx} ${yRim + Lcelda * 1.15} ${cx + wMid * 0.55} ${yRim + Lcelda}`,
                    `C${cx + wMid * 0.95} ${yRim + Lcelda * 0.7} ${cx + wMid} ${yRim + Lcelda * 0.3} ${cx + cw(0.24)} ${yRim}`,
                    'Z',
                  ].join(' ');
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
                      <path d={pathCopa} fill={rechazada ? '#6b6254' : 'url(#mj-amarillo)'} stroke="#a37d0a" strokeWidth="0.5" />
                      <ellipse cx={cx} cy={yRim} rx={cw(0.3)} ry={W * 0.055} fill={rechazada ? '#4a443a' : '#a8742a'} stroke="#4d300c" strokeWidth="0.4" />
                      {pathCelda && (
                        <>
                          <path d={pathCelda} fill={rechazada ? '#57503f' : 'url(#mj-realera)'} stroke={estado === 'aceptada' ? '#93cc68' : '#8a5a1c'} strokeWidth={estado === 'aceptada' ? 1.6 : 0.7} />
                          <circle cx={cx - wMid * 0.45} cy={yRim + Lcelda * 0.3} r={W * 0.045} fill="#fff1c2" opacity="0.35" />
                          <circle cx={cx + wMid * 0.4} cy={yRim + Lcelda * 0.55} r={W * 0.04} fill="#5c3a10" opacity="0.5" />
                          <circle cx={cx - wMid * 0.3} cy={yRim + Lcelda * 0.75} r={W * 0.045} fill="#fff1c2" opacity="0.25" />
                          {etapa.operculada ? (
                            <>
                              <path d={`M${cx - wMid * 0.7} ${yRim + Lcelda * 0.5} Q${cx} ${yRim + Lcelda * 0.62} ${cx + wMid * 0.7} ${yRim + Lcelda * 0.5}`} fill="none" stroke="#5c3a10" strokeWidth="0.6" opacity="0.8" />
                              <path d={`M${cx - wMid * 0.6} ${yRim + Lcelda * 0.72} Q${cx} ${yRim + Lcelda * 0.84} ${cx + wMid * 0.6} ${yRim + Lcelda * 0.72}`} fill="none" stroke="#5c3a10" strokeWidth="0.6" opacity="0.7" />
                              <ellipse cx={cx + wMid * 0.25} cy={yRim + Lcelda * 0.4} rx={wMid * 0.16} ry={Lcelda * 0.1} fill="#fff1c2" opacity="0.4" />
                            </>
                          ) : (
                            <ellipse cx={cx} cy={yRim + Lcelda} rx={wMid * 0.5} ry={W * 0.05} fill="#4d300c" />
                          )}
                        </>
                      )}
                      {!rechazada && !pathCelda && <ellipse cx={cx} cy={yRim} rx={W * 0.18} ry={W * 0.03} fill="#fff1c2" />}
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
