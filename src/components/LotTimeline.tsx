import { useState } from 'react';
import { addDays, format, isValid, parseISO } from 'date-fns';
import { es } from 'date-fns/locale';
import type { BreedingLot } from '../types/breeding';

interface Hito {
  clave: string;
  titulo: string;
  detalle?: string;
  fecha?: string;
  pendiente?: boolean;
}

const fechaLarga = (iso?: string): string => {
  if (!iso) return '';
  const d = parseISO(iso);
  if (!isValid(d)) return '';
  const conHora = iso.includes('T') && !/T00:00(:00(\.0+)?)?(Z|[+-]00:?00)?$/.test(iso);
  const dia = format(d, "EEEE | d MMMM yyyy", { locale: es });
  return conHora ? `${dia}, ${format(d, 'h:mm a', { locale: es }).toLowerCase()}` : dia;
};

const plural = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`;

export function hitosDelLote(lot: BreedingLot): Hito[] {
  const out: Hito[] = [];
  out.push({
    clave: 'injerto',
    titulo: 'Injerto de larvas',
    detalle: `${plural(lot.cantidadPortacupulas, 'portacúpula', 'portacúpulas')} con larvas de menos de 24 h · método ${lot.tipo}.`,
    fecha: lot.fechaInicio,
  });
  if (lot.acceptance) {
    const a = lot.acceptance;
    out.push({
      clave: 'aceptacion',
      titulo: 'Aceptación de celdas registrada',
      detalle: `${a.acceptedCount} de ${a.totalCount} celdas aceptadas (${Math.round(a.percentage)}%).${a.notes ? ` ${a.notes}` : ''}`,
      fecha: a.registeredAt,
    });
  }
  const r = lot.registros || {};
  if (r.enjauladas) out.push({ clave: 'enjauladas', titulo: 'Celdas enjauladas', detalle: `${plural(r.enjauladas.cantidad, 'celda enjaulada', 'celdas enjauladas')}.${r.enjauladas.notas ? ` ${r.enjauladas.notas}` : ''}`, fecha: r.enjauladas.fecha });
  if (r.nacidas) out.push({ clave: 'nacidas', titulo: 'Nacimiento de reinas', detalle: `${plural(r.nacidas.cantidad, 'reina nació', 'reinas nacieron')}.${r.nacidas.notas ? ` ${r.nacidas.notas}` : ''}`, fecha: r.nacidas.fecha });
  if (r.fecundando) out.push({ clave: 'fecundando', titulo: 'Reinas en fecundación', detalle: `${plural(r.fecundando.cantidad, 'reina puesta', 'reinas puestas')} a fecundar.${r.fecundando.notas ? ` ${r.fecundando.notas}` : ''}`, fecha: r.fecundando.fecha });
  if (r.aceptadas) out.push({ clave: 'aceptadas', titulo: 'Reinas en postura', detalle: `${plural(r.aceptadas.cantidad, 'reina ya está', 'reinas ya están')} en postura.${r.aceptadas.notas ? ` ${r.aceptadas.notas}` : ''}`, fecha: r.aceptadas.fecha });
  const perdida = (lot.estadoHistorial || []).find((h) => h.estado === 'perdidas');
  if (perdida) out.push({ clave: 'perdidas', titulo: 'Lote marcado como perdido', detalle: perdida.descripcion, fecha: perdida.fecha });

  out.sort((a, b) => (a.fecha || '').localeCompare(b.fecha || ''));

  if (lot.estado !== 'perdidas') {
    let sig: Hito | null = null;
    if (lot.estado === 'enRealeras' && !lot.acceptance) {
      const f = parseISO(lot.fechaInicio);
      sig = { clave: 'sig', titulo: 'Próximo: revisar aceptación', detalle: 'Cuenta cuántas celdas aceptó la colmena criadora.', fecha: isValid(f) ? addDays(f, 2).toISOString() : undefined, pendiente: true };
    } else if (lot.estado === 'enRealeras') {
      sig = { clave: 'sig', titulo: 'Próximo: enjaular las celdas', detalle: 'Día del enjaulado (fecha estimada).', fecha: lot.fechaEnjauladoEstimada, pendiente: true };
    } else if (lot.estado === 'enjauladas') {
      sig = { clave: 'sig', titulo: 'Próximo: nacimiento de reinas', detalle: 'Fecha estimada de nacimiento.', fecha: lot.fechaNacimientoEstimada, pendiente: true };
    } else if (lot.estado === 'nacidas') {
      sig = { clave: 'sig', titulo: 'Próximo: poner a fecundar', detalle: 'Registra cuántas reinas pusiste a fecundar.', pendiente: true };
    } else if (lot.estado === 'fecundando') {
      sig = { clave: 'sig', titulo: 'Próximo: confirmar postura', detalle: 'Registra cuántas reinas ya están en postura.', pendiente: true };
    }
    if (sig) out.push(sig);
  }
  return out.reverse();
}

export default function LotTimeline({ lot }: { lot: BreedingLot }) {
  const [todo, setTodo] = useState(false);
  const hitos = hitosDelLote(lot);
  const hechos = hitos.filter((h) => !h.pendiente);
  const ultimo = hechos[0]?.clave;
  const visibles = todo ? hitos : hitos.slice(0, 3);

  return (
    <div className="mt-4 border-t border-line pt-4" onClick={(e) => e.stopPropagation()}>
      <p className="mb-3 font-mono text-[10px] uppercase tracking-widest text-husk">Línea de tiempo</p>
      <ol>
        {visibles.map((h, i) => {
          const esUltimo = h.clave === ultimo;
          const ultimoDeLista = i === visibles.length - 1;
          return (
            <li key={h.clave} className="relative flex gap-3 pb-5 last:pb-0">
              {!ultimoDeLista && <span aria-hidden className="absolute left-[7px] top-4 bottom-0 border-l border-dashed border-line" />}
              <span
                aria-hidden
                className={`relative mt-1 h-[15px] w-[15px] shrink-0 rounded-full ${
                  esUltimo ? 'bg-honey ring-4 ring-honey/20' : h.pendiente ? 'border-2 border-dashed border-husk/60 bg-transparent' : 'bg-husk/50'
                }`}
              />
              <div className="min-w-0 flex-1">
                <p className={`text-sm leading-snug ${esUltimo ? 'font-bold text-honey' : h.pendiente ? 'font-semibold text-cream/80' : 'font-semibold text-cream/70'}`}>
                  {h.titulo}
                </p>
                {h.detalle && <p className={`mt-0.5 text-xs leading-snug ${esUltimo ? 'text-cream' : 'text-husk'}`}>{h.detalle}</p>}
                {h.fecha && fechaLarga(h.fecha) && (
                  <p className={`mt-1 text-xs ${esUltimo ? 'text-cream' : 'text-husk/80'}`}>
                    {h.pendiente ? 'Estimado · ' : ''}{fechaLarga(h.fecha)}
                  </p>
                )}
              </div>
            </li>
          );
        })}
      </ol>
      {hitos.length > 3 && (
        <button
          type="button"
          onClick={() => setTodo((v) => !v)}
          className="mt-3 text-xs font-semibold text-honey hover:text-honeysoft"
        >
          {todo ? 'Ver menos' : `Ver todo el recorrido (${hitos.length})`}
        </button>
      )}
    </div>
  );
}
