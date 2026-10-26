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
// Marco Langstroth profundo (≈48 × 23 cm con orejitas): más ancho que alto. Medida fija siempre.
const ALTO = 215;
const OREJA = 13; // lo que sobresale la barra superior a cada lado
const LADO = 7; // grosor de los costados
const X0 = OREJA + LADO + 10;
const X1 = ANCHO - (OREJA + LADO + 10);
const TOPE = 22; // donde acaba la barra superior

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
  const W = Math.max(7, Math.min(13.5, pitch * 0.86));
  const altoCelda = W * 2.72; // portacúpula + copa + realera más larga
  const altoFila = 9 + altoCelda + 14; // barra + celda + marcador
  // El marco tiene medida fija: con 1, 2 o 3 barras no cambia de tamaño, solo se reparte el espacio.
  const alto = ALTO;
  const paso = (ALTO - TOPE - 12) / marco.barras;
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
            <linearGradient id="mj-madera-v2" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0" stopColor="#caa266" />
              <stop offset="0.45" stopColor="#ecd3a3" />
              <stop offset="1" stopColor="#c19a5e" />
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

          {/* Bastidor Langstroth: costados delgados entre las orejitas, barra superior con orejitas y barra inferior fina */}
          <rect x={OREJA} y="16" width={LADO} height={alto - 16 - 3} fill="url(#mj-madera-v2)" />
          <rect x={ANCHO - OREJA - LADO} y="16" width={LADO} height={alto - 16 - 3} fill="url(#mj-madera-v2)" />
          <line x1={OREJA + LADO * 0.35} y1="18" x2={OREJA + LADO * 0.35} y2={alto - 6} stroke="#b88f55" strokeWidth="0.5" opacity="0.6" />
          <line x1={ANCHO - OREJA - LADO * 0.35} y1="18" x2={ANCHO - OREJA - LADO * 0.35} y2={alto - 6} stroke="#b88f55" strokeWidth="0.5" opacity="0.6" />
          <rect x={OREJA} y={alto - 10} width={ANCHO - 2 * OREJA} height="7" rx="1.2" fill="url(#mj-madera)" />
          <rect x={OREJA} y={alto - 10} width={ANCHO - 2 * OREJA} height="1.6" rx="0.8" fill="#f4e0b8" opacity="0.7" />
          <rect x="0" y="3" width={ANCHO} height="15" rx="2" fill="url(#mj-madera)" />
          <rect x="0" y="3" width={ANCHO} height="2.2" rx="1" fill="#f4e0b8" opacity="0.8" />
          <rect x="0" y="16" width={ANCHO} height="2" rx="1" fill="#a9855a" opacity="0.35" />
          <line x1={OREJA} y1="3" x2={OREJA} y2="18" stroke="#a9855a" strokeWidth="0.7" opacity="0.55" />
          <line x1={ANCHO - OREJA} y1="3" x2={ANCHO - OREJA} y2="18" stroke="#a9855a" strokeWidth="0.7" opacity="0.55" />
          {[0, 1, 2, 3, 4, 5, 6].map((k) => (
            <line key={k} x1={OREJA + 14 + k * 44} y1="10.5" x2={OREJA + 36 + k * 44} y2="10.5" stroke="#b28d5c" strokeWidth="0.5" opacity="0.45" />
          ))}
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
                  const aleta = { w: W, h: W * 0.12 };
                  const cuerpo = { w: W * 0.8, h: W * 0.5 };
                  const anillo = { w: W * 0.94, h: W * 0.08 };
                  const cuello = { w: W * 0.62, h: W * 0.32 };
                  const yCuerpo = y0 + aleta.h;
                  const yAnillo = yCuerpo + cuerpo.h;
                  const yCuello = yAnillo + anillo.h;
                  const yCopa = yCuello + cuello.h;
                  const wCopa = W * 0.64;
                  const altoCopa = W * 0.3;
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
                      <rect x={cx - cuerpo.w * 0.3} y={yCuerpo + 1} width={cuerpo.w * 0.12} height={Math.max(1, cuerpo.h - 3)} rx={cuerpo.w * 0.06} fill="#fffbe0" opacity="0.5" />
                      <rect x={cx + cuerpo.w * 0.28} y={yCuerpo + 1} width={cuerpo.w * 0.18} height={cuerpo.h - 2} fill="#7a5a00" opacity="0.18" />
                      <rect x={cx - aleta.w / 2} y={y0} width={aleta.w} height={aleta.h} rx={aleta.h * 0.45} fill="url(#mj-amarillo)" stroke="#a37d0a" strokeWidth="0.5" />
                      <ellipse cx={cx} cy={y0 + 0.4} rx={aleta.w / 2 - 0.4} ry={W * 0.045} fill="#fff3a8" opacity="0.9" />
                      <rect x={cx - anillo.w / 2} y={yAnillo - 0.5} width={anillo.w} height={anillo.h} rx={anillo.h * 0.4} fill="url(#mj-amarillo)" stroke="#a37d0a" strokeWidth="0.45" />
                      <line x1={cx - anillo.w / 2 + 0.8} y1={yAnillo + anillo.h * 0.55} x2={cx + anillo.w / 2 - 0.8} y2={yAnillo + anillo.h * 0.55} stroke="#8a6a08" strokeWidth="0.35" opacity="0.7" />
                      <rect x={cx - cuello.w / 2} y={yCuello} width={cuello.w} height={cuello.h} rx={W * 0.05} fill="url(#mj-amarillo)" stroke="#a37d0a" strokeWidth="0.45" />
                      <rect x={cx - cuello.w * 0.32} y={yCuello + 1} width={cuello.w * 0.13} height={Math.max(1, cuello.h - 3)} rx={cuello.w * 0.06} fill="#fffbe0" opacity="0.5" />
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
                          <circle cx={cx} cy={y0 + altoCelda + 7} r="5.5" fill={estado === 'aceptada' ? '#93cc68' : '#f4552b'} />
                          <text x={cx} y={y0 + altoCelda + 10.2} textAnchor="middle" fontSize="8" fontWeight="800" fill="#10100a">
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
