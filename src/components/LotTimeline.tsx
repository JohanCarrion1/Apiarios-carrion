import { useEffect, useRef } from 'react';
import { addDays, format, isValid, parseISO } from 'date-fns';
import { es } from 'date-fns/locale';
import type { BreedingLot, BreedingStatus } from '../types/breeding';

type Estado = 'hecho' | 'actual' | 'pendiente' | 'perdido';

export interface NodoLinea {
  clave: string;
  titulo: string;
  estado: Estado;
  fecha?: string;
  estimada?: boolean;
  detalle?: string;
}

const ORDEN: BreedingStatus[] = ['enRealeras', 'enjauladas', 'nacidas', 'fecundando', 'aceptadas'];

const corta = (iso?: string): string => {
  if (!iso) return '';
  const d = parseISO(iso);
  return isValid(d) ? format(d, 'd MMM', { locale: es }) : '';
};

export function nodosDelLote(lot: BreedingLot): NodoLinea[] {
  const r = lot.registros || {};
  const idx = Math.max(0, ORDEN.indexOf(lot.estado));
  const perdido = lot.estado === 'perdidas';
  const inicio = parseISO(lot.fechaInicio);

  const base: Array<Omit<NodoLinea, 'estado'> & { hecho: boolean }> = [
    { clave: 'injerto', titulo: 'Injerto', hecho: true, fecha: lot.fechaInicio, detalle: `${lot.cantidadPortacupulas} celdas` },
    {
      clave: 'aceptacion',
      titulo: 'Aceptación',
      hecho: !!lot.acceptance || idx >= 1,
      fecha: lot.acceptance?.registeredAt ?? (isValid(inicio) ? addDays(inicio, 2).toISOString() : undefined),
      estimada: !lot.acceptance,
      detalle: lot.acceptance ? `${lot.acceptance.acceptedCount}/${lot.acceptance.totalCount}` : undefined,
    },
    {
      clave: 'enjaulado',
      titulo: 'Enjaulado',
      hecho: !!r.enjauladas || idx >= 1,
      fecha: r.enjauladas?.fecha ?? lot.fechaEnjauladoEstimada,
      estimada: !r.enjauladas,
      detalle: r.enjauladas ? `${r.enjauladas.cantidad} celdas` : undefined,
    },
    {
      clave: 'nacimiento',
      titulo: 'Nacimiento',
      hecho: !!r.nacidas || idx >= 2,
      fecha: r.nacidas?.fecha ?? lot.fechaNacimientoEstimada,
      estimada: !r.nacidas,
      detalle: r.nacidas ? `${r.nacidas.cantidad} reinas` : undefined,
    },
    {
      clave: 'fecundacion',
      titulo: 'Fecundación',
      hecho: !!r.fecundando || idx >= 3,
      fecha: r.fecundando?.fecha,
      estimada: false,
      detalle: r.fecundando ? `${r.fecundando.cantidad} reinas` : undefined,
    },
    {
      clave: 'postura',
      titulo: 'Postura',
      hecho: !!r.aceptadas || idx >= 4,
      fecha: r.aceptadas?.fecha,
      estimada: false,
      detalle: r.aceptadas ? `${r.aceptadas.cantidad} reinas` : undefined,
    },
  ];
  let actualAsignado = false;
  return base.map((n) => {
    let estado: Estado;
    if (n.hecho) estado = 'hecho';
    else if (perdido && !actualAsignado) { estado = 'perdido'; actualAsignado = true; }
    else if (!actualAsignado && !perdido) { estado = 'actual'; actualAsignado = true; }
    else estado = 'pendiente';
    const { hecho: _h, ...resto } = n;
    return { ...resto, estado };
  });
}

export default function LotTimeline({ lot }: { lot: BreedingLot }) {
  const nodos = nodosDelLote(lot);
  const actualRef = useRef<HTMLLIElement>(null);
  const contRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const c = contRef.current;
    const a = actualRef.current;
    if (!c || !a || c.scrollWidth <= c.clientWidth) return;
    c.scrollLeft = Math.max(0, a.offsetLeft - c.clientWidth / 2 + a.clientWidth / 2);
  }, [lot.id, lot.estado]);

  return (
    <div className="mt-4 border-t border-line pt-3" onClick={(e) => e.stopPropagation()}>
      <p className="mb-2 font-mono text-[10px] uppercase tracking-widest text-husk">Línea de tiempo</p>
      <div ref={contRef} className="-mx-1 overflow-x-auto px-1 pb-1">
        <ol className="flex min-w-max">
          {nodos.map((n, i) => {
            const primero = i === 0;
            const ultimo = i === nodos.length - 1;
            const sigHecho = nodos[i + 1]?.estado === 'hecho' || nodos[i + 1]?.estado === 'actual';
            const lineaDer = n.estado === 'hecho' && sigHecho;
            const lineaIzq = !primero && (nodos[i - 1].estado === 'hecho') && (n.estado === 'hecho' || n.estado === 'actual');
            const fecha = corta(n.fecha);
            return (
              <li key={n.clave} ref={n.estado === 'actual' || (n.estado === 'perdido') ? actualRef : undefined} className="relative flex w-[92px] shrink-0 flex-col items-center text-center">
                {!primero && (
                  <span aria-hidden className={`absolute left-0 top-[9px] h-0 w-1/2 border-t-2 ${lineaIzq ? 'border-honey' : 'border-dashed border-line'}`} />
                )}
                {!ultimo && (
                  <span aria-hidden className={`absolute right-0 top-[9px] h-0 w-1/2 border-t-2 ${lineaDer ? 'border-honey' : 'border-dashed border-line'}`} />
                )}
                <span
                  aria-hidden
                  className={`relative z-[1] flex h-5 w-5 items-center justify-center rounded-full text-[10px] font-bold ${
                    n.estado === 'hecho'
                      ? 'bg-honey text-ink'
                      : n.estado === 'actual'
                      ? 'border-2 border-honey bg-ink ring-4 ring-honey/25'
                      : n.estado === 'perdido'
                      ? 'bg-coral text-ink'
                      : 'border-2 border-line bg-ink'
                  }`}
                >
                  {n.estado === 'hecho' ? '✓' : n.estado === 'perdido' ? '✕' : n.estado === 'actual' ? <span className="h-1.5 w-1.5 rounded-full bg-honey" /> : null}
                </span>
                <p className={`mt-1.5 text-xs leading-tight ${n.estado === 'hecho' ? 'font-semibold text-cream' : n.estado === 'actual' ? 'font-bold text-honey' : n.estado === 'perdido' ? 'font-bold text-coral' : 'text-husk'}`}>
                  {n.titulo}
                </p>
                {n.detalle && n.estado === 'hecho' && <p className="mt-0.5 text-[10px] leading-tight text-cream/80">{n.detalle}</p>}
                {fecha && (
                  <p className="mt-0.5 font-mono text-[10px] leading-tight text-husk">
                    {n.estimada && n.estado !== 'hecho' ? '~ ' : ''}{fecha}
                  </p>
                )}
              </li>
            );
          })}
        </ol>
      </div>
    </div>
  );
}
