// ============================================================
// FINANZAS — libro de caja digital (para todos los usuarios)
// ============================================================
//
// - Dos cifras grandes: Ingresos totales (verde) y Egresos totales (rojo) del
//   año elegido, más el balance.
// - Gráfico de barras que compara ingresos y egresos mes a mes. Tocar un mes
//   filtra la lista de movimientos de ese mes.
// - "Registrar gasto" y "Registrar ingreso" abren un formulario rápido.
// - Los pedidos de la tienda marcados como "Pagado" crean su ingreso solos
//   (ver `registrarEstadoPedido` en services/finanzas.ts).

import { memo, useEffect, useMemo, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowLeft, ArrowDownCircle, ArrowUpCircle, ChevronLeft, ChevronRight, Copy, Download, Pencil, Search, Trash2, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useScrollToTopOnMount } from '../hooks/useScrollToTopOnMount';
import { useScrollLock } from '../hooks/useScrollLock';
import { useDebouncedValue } from '../hooks/useDebouncedValue';
import { saveUltimaVista } from '../utils/lastView';
import { formatSoles } from '../types/store';
import { modalVariants, backdropVariants } from '../lib/motion';
import { onFirestoreHydrated } from '../services/firestoreSync';
import { SelectionBackdrop } from './StoreFx';
import LivingHive from './LivingHive';
import {
  CATEGORIAS_EGRESO,
  CATEGORIAS_INGRESO,
  MESES_CORTOS,
  MESES_LARGOS,
  METODOS_PAGO,
  acumuladoPorMes,
  aniosDisponibles,
  crearMovimiento,
  delAnio,
  filtrarMovimientos,
  hoyISO,
  loadFinanzas,
  mesDe,
  movimientosACSV,
  ordenarRecientes,
  porCategoria,
  porMetodo,
  porMes,
  redondear,
  resumenAnual,
  saveFinanzas,
  totales,
  validarBorrador,
  type BorradorMovimiento,
  type MetodoPago,
  type Movimiento,
  type TipoMovimiento,
} from '../services/finanzas';

const inputCls =
  'w-full rounded-xl border border-line bg-ink px-4 py-2.5 text-sm text-cream placeholder:text-husk/50 focus:border-honey/70 focus:outline-none';

const fmtFecha = (iso: string): string => {
  const [y, m, d] = iso.split('-').map(Number);
  if (!y || !m || !d) return iso;
  return `${String(d).padStart(2, '0')} ${MESES_CORTOS[m - 1]} ${y}`;
};

// Iconos a nivel de módulo: referencia estable para que el `memo` de <Kpi>
// pueda saltarse re-renders (un JSX inline sería un objeto nuevo cada vez).
const ICONO_INGRESO = <ArrowUpCircle className="h-3.5 w-3.5 text-sage" />;
const ICONO_EGRESO = <ArrowDownCircle className="h-3.5 w-3.5 text-coral" />;

// ---------- Formulario (crear / editar) ----------

function FormularioMovimiento({
  abierto,
  tipo,
  editando,
  onCerrar,
  onGuardar,
}: {
  abierto: boolean;
  tipo: TipoMovimiento;
  editando: Movimiento | null;
  onCerrar: () => void;
  onGuardar: (m: Movimiento) => void;
}) {
  useScrollLock(abierto);
  const categorias = tipo === 'ingreso' ? CATEGORIAS_INGRESO : CATEGORIAS_EGRESO;
  const [borrador, setBorrador] = useState<BorradorMovimiento>(() => vacio(tipo));
  const [error, setError] = useState<string | null>(null);

  function vacio(t: TipoMovimiento): BorradorMovimiento {
    return {
      tipo: t,
      fecha: hoyISO(),
      monto: '',
      categoria: (t === 'ingreso' ? CATEGORIAS_INGRESO : CATEGORIAS_EGRESO)[0],
      descripcion: '',
      metodoPago: 'efectivo',
    };
  }

  // Cada vez que se abre, parte de cero (o de lo que se edita).
  useEffect(() => {
    if (!abierto) return;
    setError(null);
    setBorrador(
      editando
        ? {
            tipo: editando.tipo,
            fecha: editando.fecha,
            monto: String(editando.monto),
            categoria: editando.categoria,
            descripcion: editando.descripcion,
            metodoPago: editando.metodoPago,
          }
        : vacio(tipo)
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [abierto, editando, tipo]);

  const enviar = (e: FormEvent) => {
    e.preventDefault();
    const err = validarBorrador(borrador);
    if (err) {
      setError(err);
      return;
    }
    onGuardar(crearMovimiento(borrador, editando ?? undefined));
  };

  const esIngreso = borrador.tipo === 'ingreso';

  return (
    <AnimatePresence>
      {abierto && (
        <>
          <motion.div
            className="fixed inset-0 z-[60] bg-black/75 backdrop-blur-sm"
            initial="hidden"
            animate="visible"
            exit="hidden"
            variants={backdropVariants}
            onClick={onCerrar}
          />
          <motion.div
            className="pointer-events-none fixed inset-0 z-[70] flex items-center justify-center p-4"
            initial="hidden"
            animate="visible"
            exit="hidden"
            variants={modalVariants}
          >
            <form
              onSubmit={enviar}
              className="card pointer-events-auto flex max-h-[88dvh] w-full max-w-md flex-col overflow-hidden shadow-2xl"
              aria-label={esIngreso ? 'Registrar ingreso' : 'Registrar gasto'}
            >
              <div className="flex items-center justify-between border-b border-line px-5 py-4">
                <h3 className="font-display text-xl font-bold text-cream">
                  {editando ? 'Editar' : 'Registrar'} {esIngreso ? 'ingreso' : 'gasto'}
                </h3>
                <button
                  type="button"
                  onClick={onCerrar}
                  aria-label="Cerrar"
                  className="flex h-9 w-9 items-center justify-center rounded-lg border border-line text-husk hover:border-honey/60 hover:text-honey"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="space-y-4 overflow-y-auto overscroll-contain px-5 py-4">
                <div className="grid grid-cols-2 gap-3">
                  <label className="block">
                    <span className="mb-1 block text-xs font-semibold text-husk">Fecha</span>
                    <input
                      type="date"
                      value={borrador.fecha}
                      onChange={(e) => setBorrador({ ...borrador, fecha: e.target.value })}
                      className={inputCls}
                      required
                    />
                  </label>
                  <label className="block">
                    <span className="mb-1 block text-xs font-semibold text-husk">Monto (S/)</span>
                    <input
                      type="text"
                      inputMode="decimal"
                      placeholder="0.00"
                      value={borrador.monto}
                      onChange={(e) => setBorrador({ ...borrador, monto: e.target.value })}
                      className={inputCls}
                      autoFocus
                      required
                    />
                  </label>
                </div>

                <label className="block">
                  <span className="mb-1 block text-xs font-semibold text-husk">Categoría</span>
                  <select
                    value={borrador.categoria}
                    onChange={(e) => setBorrador({ ...borrador, categoria: e.target.value })}
                    className={inputCls}
                  >
                    {categorias.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                    {/* Categoría heredada (p. ej. de un ingreso de pedido) que no está en la lista. */}
                    {!(categorias as readonly string[]).includes(borrador.categoria) && (
                      <option value={borrador.categoria}>{borrador.categoria}</option>
                    )}
                  </select>
                </label>

                <label className="block">
                  <span className="mb-1 block text-xs font-semibold text-husk">Descripción corta</span>
                  <input
                    type="text"
                    maxLength={140}
                    placeholder={esIngreso ? 'Ej. 2 kg de miel a un vecino' : 'Ej. 10 láminas de cera'}
                    value={borrador.descripcion}
                    onChange={(e) => setBorrador({ ...borrador, descripcion: e.target.value })}
                    className={inputCls}
                  />
                </label>

                <fieldset>
                  <legend className="mb-1 block text-xs font-semibold text-husk">Método de pago</legend>
                  <div className="grid grid-cols-3 gap-2">
                    {METODOS_PAGO.map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => setBorrador({ ...borrador, metodoPago: m.id as MetodoPago })}
                        aria-pressed={borrador.metodoPago === m.id}
                        className={`rounded-xl border px-2 py-2.5 text-sm font-semibold transition-colors ${
                          borrador.metodoPago === m.id
                            ? 'border-honey bg-honey text-ink'
                            : 'border-line bg-ink text-husk hover:border-honey/50 hover:text-cream'
                        }`}
                      >
                        {m.label}
                      </button>
                    ))}
                  </div>
                </fieldset>

                {error && (
                  <p role="alert" className="rounded-lg border border-coral/40 bg-coral/10 px-3 py-2 text-sm text-coral">
                    {error}
                  </p>
                )}
              </div>

              <div className="border-t border-line bg-pane/70 px-5 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
                <button
                  type="submit"
                  className={`w-full rounded-xl px-4 py-3 text-sm font-bold transition-colors ${
                    esIngreso
                      ? 'bg-sage text-ink hover:bg-sage/90'
                      : 'bg-coral text-ink hover:bg-coral/90'
                  }`}
                >
                  {editando ? 'Guardar cambios' : esIngreso ? 'Registrar ingreso' : 'Registrar gasto'}
                </button>
              </div>
            </form>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}

// ---------- Gráfico de barras ingresos vs egresos por mes ----------

// memo: el padre re-renderiza en cada tecla/filtro; estos solo dependen de
// props memoizadas, así que se saltan el re-render cuando nada cambió.
const GraficoMensual = memo(function GraficoMensual({
  puntos,
  mesActivo,
  onMes,
}: {
  puntos: ReturnType<typeof porMes>;
  mesActivo: number | null;
  onMes: (mes: number | null) => void;
}) {
  const max = Math.max(1, ...puntos.flatMap((p) => [p.ingresos, p.egresos]));
  const hayDatos = puntos.some((p) => p.ingresos > 0 || p.egresos > 0);

  return (
    <div>
      <div className="mb-3 flex items-center justify-between gap-3">
        <h2 className="font-display text-base font-bold text-cream">Ingresos vs egresos por mes</h2>
        <div className="flex items-center gap-3 text-[11px] text-husk">
          <span className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm bg-sage" /> Ingresos
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm bg-coral" /> Egresos
          </span>
        </div>
      </div>

      {!hayDatos ? (
        <p className="rounded-xl border border-dashed border-line px-4 py-8 text-center text-sm text-husk">
          Aún no hay movimientos en este año. Registra tu primer gasto o ingreso para ver el gráfico.
        </p>
      ) : (
        <div className="grid grid-cols-12 items-end gap-1 sm:gap-2" role="img" aria-label="Gráfico de ingresos y egresos por mes">
          {puntos.map((p) => {
            const activo = mesActivo === p.mes;
            const hI = Math.max(p.ingresos > 0 ? 4 : 0, Math.round((p.ingresos / max) * 140));
            const hE = Math.max(p.egresos > 0 ? 4 : 0, Math.round((p.egresos / max) * 140));
            return (
              <button
                key={p.mes}
                type="button"
                onClick={() => onMes(activo ? null : p.mes)}
                aria-pressed={activo}
                aria-label={`${MESES_LARGOS[p.mes]}: ingresos ${formatSoles(p.ingresos)}, egresos ${formatSoles(p.egresos)}`}
                className={`group flex min-w-0 flex-col items-center gap-1.5 rounded-lg px-0.5 pb-1 pt-2 transition-colors ${
                  activo ? 'bg-honey/10 ring-1 ring-honey/40' : 'hover:bg-ink/50'
                }`}
              >
                <div className="flex h-[140px] w-full items-end justify-center gap-[2px] sm:gap-1">
                  <div className="w-1/2 max-w-[14px] rounded-t bg-sage" style={{ height: hI }} />
                  <div className="w-1/2 max-w-[14px] rounded-t bg-coral" style={{ height: hE }} />
                </div>
                <span className={`font-mono text-[9px] uppercase sm:text-[10px] ${activo ? 'text-honey' : 'text-husk'}`}>
                  {MESES_CORTOS[p.mes]}
                </span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
});

// ---------- Piezas de análisis ----------

const Kpi = memo(function Kpi({
  etiqueta,
  valor,
  nota,
  color,
  icono,
  badge,
  tono,
}: {
  etiqueta: string;
  valor: string;
  nota?: string;
  color: string;
  icono?: React.ReactNode;
  /** Variación vs el año anterior, como texto plano (seguro para memo). */
  badge?: string | null;
  tono?: 'bueno' | 'malo';
}) {
  return (
    <div className="card min-w-0 p-4 sm:p-5">
      <p className="flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-widest text-husk">
        {icono} {etiqueta}
      </p>
      <p className={`mt-2 break-words font-display text-2xl font-black sm:text-3xl xl:text-4xl ${color}`}>{valor}</p>
      {badge && (
        <p
          className={`mt-1.5 inline-block rounded-full px-2 py-0.5 font-mono text-[10px] font-bold ${
            tono === 'malo' ? 'bg-coral/15 text-coral' : 'bg-sage/15 text-sage'
          }`}
        >
          {badge}
        </p>
      )}
      {nota && <p className="mt-1 text-[11px] leading-snug text-husk">{nota}</p>}
    </div>
  );
});

const ListaBarras = memo(function ListaBarras({
  titulo,
  filas,
  color,
  vacio,
}: {
  titulo: string;
  filas: { clave: string; total: number }[];
  color: string;
  vacio: string;
}) {
  const max = Math.max(1, ...filas.map((f) => f.total));
  const suma = filas.reduce((a, f) => a + f.total, 0) || 1;
  return (
    <div className="card min-w-0 p-4 sm:p-5">
      <h3 className="mb-3 font-mono !text-[10px] !font-normal uppercase tracking-widest text-husk">{titulo}</h3>
      {filas.length === 0 ? (
        <p className="text-xs text-husk/70">{vacio}</p>
      ) : (
        <ul className="space-y-2.5">
          {filas.map((f) => (
            <li key={f.clave} className="text-sm">
              <div className="flex items-baseline justify-between gap-3">
                <span className="min-w-0 truncate text-cream">{f.clave}</span>
                <span className="shrink-0 font-mono text-xs text-husk">
                  {formatSoles(f.total)} · {Math.round((f.total / suma) * 100)}%
                </span>
              </div>
              <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-ink">
                <div className={`h-full rounded-full ${color}`} style={{ width: `${Math.max(3, (f.total / max) * 100)}%` }} />
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
});

/** Línea del balance acumulado durante el año. */
const LineaAcumulada = memo(function LineaAcumulada({ valores }: { valores: number[] }) {
  const min = Math.min(0, ...valores);
  const max = Math.max(0, ...valores);
  const rango = max - min || 1;
  const W = 600;
  const H = 120;
  const x = (i: number) => (i / 11) * W;
  const y = (v: number) => H - ((v - min) / rango) * H;
  const d = valores.map((v, i) => `${i === 0 ? 'M' : 'L'}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(' ');
  const cero = y(0);
  const final = valores[11] ?? 0;
  return (
    <div className="card min-w-0 p-4 sm:p-5">
      <div className="mb-2 flex items-baseline justify-between gap-3">
        <h3 className="font-mono !text-[10px] !font-normal uppercase tracking-widest text-husk">Balance acumulado</h3>
        <span className={`font-display text-sm font-bold ${final >= 0 ? 'text-sage' : 'text-coral'}`}>{formatSoles(final)}</span>
      </div>
      <svg viewBox={`0 -6 ${W} ${H + 12}`} className="h-28 w-full" preserveAspectRatio="none" role="img" aria-label="Balance acumulado por mes">
        <line x1="0" x2={W} y1={cero} y2={cero} stroke="currentColor" className="text-line" strokeDasharray="4 4" />
        <path d={d} fill="none" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" className={final >= 0 ? 'stroke-sage' : 'stroke-coral'} vectorEffect="non-scaling-stroke" />
      </svg>
      <div className="mt-1 flex justify-between font-mono text-[9px] uppercase text-husk">
        <span>{MESES_CORTOS[0]}</span>
        <span>{MESES_CORTOS[5]}</span>
        <span>{MESES_CORTOS[11]}</span>
      </div>
    </div>
  );
});

// ---------- Pantalla ----------

export default function Finanzas() {
  useScrollToTopOnMount();
  const { user } = useAuth();
  const navigate = useNavigate();
  const uid = user?.uid ?? '';

  const [movs, setMovs] = useState<Movimiento[]>(() => (uid ? loadFinanzas(uid) : []));
  const [anio, setAnio] = useState<number>(() => new Date().getFullYear());
  const [mes, setMes] = useState<number | null>(null);
  const [filtro, setFiltro] = useState<'todos' | TipoMovimiento>('todos');
  const [form, setForm] = useState<{ tipo: TipoMovimiento; editando: Movimiento | null } | null>(null);
  const [aBorrar, setABorrar] = useState<string | null>(null);
  const [texto, setTexto] = useState('');
  const [metodo, setMetodo] = useState<MetodoPago | 'todos'>('todos');
  const [categoria, setCategoria] = useState('todas');
  const [orden, setOrden] = useState<'recientes' | 'antiguos' | 'mayor'>('recientes');

  // La caja de búsqueda sigue reactiva en el momento; solo el filtrado usa el
  // valor diferido (misma convención que HivesSection/Store/Fecundadores).
  const textoBusq = useDebouncedValue(texto, 150);

  // Recarga si Firestore entrega datos nuevos (otro dispositivo, un pedido
  // marcado como pagado, la hidratación inicial…).
  useEffect(() => {
    if (!uid) return;
    setMovs(loadFinanzas(uid));
    return onFirestoreHydrated((u) => {
      if (u === uid) setMovs(loadFinanzas(uid));
    });
  }, [uid]);

  const persistir = (siguiente: Movimiento[]) => {
    setMovs(siguiente);
    if (uid) saveFinanzas(siguiente, uid);
  };

  const guardar = (m: Movimiento) => {
    const existe = movs.some((x) => x.id === m.id);
    persistir(existe ? movs.map((x) => (x.id === m.id ? m : x)) : [m, ...movs]);
    // Si se registró en otro año/mes, se salta a verlo para que no "desaparezca".
    setAnio(Number(m.fecha.slice(0, 4)));
    setMes((prev) => (prev === null ? null : Number(m.fecha.slice(5, 7)) - 1));
    setForm(null);
  };

  const eliminar = (id: string) => {
    persistir(movs.filter((m) => m.id !== id));
    setABorrar(null);
  };

  // Duplica un movimiento como nuevo — con la fecha de hoy y sin el vínculo al
  // pedido de origen (para que la automatización "pedido pagado" siga siendo
  // idempotente). Es la forma rápida de repetir un gasto o ingreso recurrente.
  const duplicar = (m: Movimiento) => {
    guardar(
      crearMovimiento({
        tipo: m.tipo,
        fecha: hoyISO(),
        monto: m.monto,
        categoria: m.categoria,
        descripcion: m.descripcion,
        metodoPago: m.metodoPago,
      })
    );
  };

  const anios = useMemo(() => aniosDisponibles(movs), [movs]);
  const delAnioSel = useMemo(() => delAnio(movs, anio), [movs, anio]);
  const tot = useMemo(() => totales(delAnioSel), [delAnioSel]);
  // Totales del año anterior (si hubo movimientos) para las variaciones %.
  const totPrev = useMemo(() => {
    const previos = delAnio(movs, anio - 1);
    return previos.length > 0 ? totales(previos) : null;
  }, [movs, anio]);
  const puntos = useMemo(() => porMes(movs, anio), [movs, anio]);
  const visibles = useMemo(() => {
    let l = delAnioSel;
    if (mes !== null) l = l.filter((m) => mesDe(m) === mes);
    if (filtro !== 'todos') l = l.filter((m) => m.tipo === filtro);
    l = filtrarMovimientos(l, { texto: textoBusq, metodo, categoria });
    if (orden === 'mayor') return [...l].sort((a, b) => b.monto - a.monto);
    const recientes = ordenarRecientes(l);
    return orden === 'antiguos' ? recientes.reverse() : recientes;
  }, [delAnioSel, mes, filtro, textoBusq, metodo, categoria, orden]);
  const resumen = useMemo(() => resumenAnual(delAnioSel, puntos), [delAnioSel, puntos]);
  const acumulado = useMemo(() => acumuladoPorMes(puntos), [puntos]);
  const categoriasUsadas = useMemo(
    () => [...new Set(delAnioSel.map((m) => m.categoria))].sort((x, y) => x.localeCompare(y)),
    [delAnioSel]
  );
  const hayFiltros = texto.trim() !== '' || metodo !== 'todos' || categoria !== 'todas';
  const exportarCSV = () => {
    const blob = new Blob([movimientosACSV(visibles)], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `finanzas-${anio}${mes !== null ? `-${String(mes + 1).padStart(2, '0')}` : ''}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  const totMes = useMemo(
    () => (mes === null ? null : totales(delAnioSel.filter((m) => mesDe(m) === mes))),
    [delAnioSel, mes]
  );
  const gastosPorCat = useMemo(
    () => porCategoria(delAnioSel, 'egreso').map((c) => ({ clave: c.categoria, total: c.total })),
    [delAnioSel]
  );
  const ingresosPorCat = useMemo(
    () => porCategoria(delAnioSel, 'ingreso').map((c) => ({ clave: c.categoria, total: c.total })),
    [delAnioSel]
  );
  const gastoPorMetodo = useMemo(
    () => porMetodo(delAnioSel, 'egreso').map((c) => ({ clave: METODOS_PAGO.find((x) => x.id === c.metodo)?.label ?? c.metodo, total: c.total })),
    [delAnioSel]
  );
  const ingresoPorMetodo = useMemo(
    () => porMetodo(delAnioSel, 'ingreso').map((c) => ({ clave: METODOS_PAGO.find((x) => x.id === c.metodo)?.label ?? c.metodo, total: c.total })),
    [delAnioSel]
  );

  const volver = () => {
    saveUltimaVista('/seleccionar', uid);
    navigate('/seleccionar');
  };

  const balancePositivo = tot.balance >= 0;

  // Variaciones vs el año anterior — solo si ese año tuvo movimientos.
  const pct = (ahora: number, antes: number): number | null =>
    antes > 0 ? Math.round(((ahora - antes) / antes) * 100) : null;
  const pIngresos = totPrev ? pct(tot.ingresos, totPrev.ingresos) : null;
  const pEgresos = totPrev ? pct(tot.egresos, totPrev.egresos) : null;
  const difBalance = totPrev ? redondear(tot.balance - totPrev.balance) : null;
  const fmtDelta = (p: number | null): string | null =>
    p === null ? null : `${p >= 0 ? '▲' : '▼'} ${Math.abs(p)}% vs ${anio - 1}`;
  const badgeIngresos = fmtDelta(pIngresos);
  const badgeEgresos = fmtDelta(pEgresos);
  const badgeBalance =
    difBalance === null || difBalance === 0
      ? null
      : `${difBalance > 0 ? '▲' : '▼'} ${formatSoles(Math.abs(difBalance))} vs ${anio - 1}`;

  return (
    <div className="relative min-h-screen bg-ink">
      <SelectionBackdrop fixed />
      <LivingHive bees={false} />

      <div className="relative z-10 w-full px-4 pb-28 pt-6 sm:px-6 lg:px-12 xl:px-16">
        {/* Cabecera */}
        <header className="mb-5 flex items-center gap-3">
          <button
            onClick={volver}
            aria-label="Volver"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-line bg-ink text-husk transition-colors hover:border-honey/60 hover:text-honey"
          >
            <ArrowLeft className="h-5 w-5" />
          </button>
          <h1 className="flex min-w-0 flex-1 items-center gap-2 font-display text-2xl font-black tracking-tight text-cream sm:text-3xl">
            <span aria-hidden>💰</span> Finanzas
          </h1>
        </header>

        {/* Año */}
        <div className="mb-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-1.5">
            <button
              onClick={() => {
                const i = anios.indexOf(anio);
                if (i < anios.length - 1) {
                  setAnio(anios[i + 1]);
                  setMes(null);
                }
              }}
              disabled={anios.indexOf(anio) >= anios.length - 1}
              aria-label="Año anterior"
              className="flex h-9 w-9 items-center justify-center rounded-lg border border-line bg-ink text-husk hover:border-honey/50 hover:text-honey disabled:opacity-40"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <span className="min-w-[4.5rem] text-center font-display text-lg font-bold text-cream">{anio}</span>
            <button
              onClick={() => {
                const i = anios.indexOf(anio);
                if (i > 0) {
                  setAnio(anios[i - 1]);
                  setMes(null);
                }
              }}
              disabled={anios.indexOf(anio) <= 0}
              aria-label="Año siguiente"
              className="flex h-9 w-9 items-center justify-center rounded-lg border border-line bg-ink text-husk hover:border-honey/50 hover:text-honey disabled:opacity-40"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
          <p className="text-xs text-husk">Resumen del año</p>
        </div>

        {/* Cifras grandes */}
        <section className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4" aria-label="Totales del año">
          <Kpi
            etiqueta="Ingresos totales"
            valor={formatSoles(tot.ingresos)}
            color="text-sage"
            icono={ICONO_INGRESO}
            badge={badgeIngresos}
            tono={pIngresos !== null && pIngresos < 0 ? 'malo' : 'bueno'}
          />
          <Kpi
            etiqueta="Egresos totales"
            valor={formatSoles(tot.egresos)}
            color="text-coral"
            icono={ICONO_EGRESO}
            badge={badgeEgresos}
            tono={pEgresos !== null && pEgresos > 0 ? 'malo' : 'bueno'}
          />
          <Kpi
            etiqueta={balancePositivo ? 'Ganancia del año' : 'Pérdida del año'}
            valor={formatSoles(tot.balance)}
            color={balancePositivo ? 'text-sage' : 'text-coral'}
            badge={badgeBalance}
            tono={difBalance !== null && difBalance < 0 ? 'malo' : 'bueno'}
            nota={
              resumen.cantidad === 0
                ? 'Registra movimientos para ver si el negocio es rentable.'
                : balancePositivo
                  ? 'Tus ingresos superan tus gastos.'
                  : 'Tus gastos superan tus ingresos.'
            }
          />
          <Kpi
            etiqueta="Margen"
            valor={resumen.margen === null ? '—' : `${resumen.margen}%`}
            color={resumen.margen === null ? 'text-husk' : resumen.margen >= 0 ? 'text-honey' : 'text-coral'}
            nota={`${resumen.cantidad} movimiento${resumen.cantidad === 1 ? '' : 's'} en ${anio}`}
          />
        </section>

        {/* Botones de registro */}
        <div className="mt-4 grid grid-cols-2 gap-3 lg:max-w-xl">
          <button
            onClick={() => setForm({ tipo: 'egreso', editando: null })}
            className="flex items-center justify-center gap-2 rounded-xl bg-coral px-4 py-3 text-sm font-bold text-ink shadow-lg shadow-coral/20 transition-colors hover:bg-coral/90"
          >
            <ArrowDownCircle className="h-4 w-4" /> Registrar gasto
          </button>
          <button
            onClick={() => setForm({ tipo: 'ingreso', editando: null })}
            className="flex items-center justify-center gap-2 rounded-xl bg-sage px-4 py-3 text-sm font-bold text-ink shadow-lg shadow-sage/20 transition-colors hover:bg-sage/90"
          >
            <ArrowUpCircle className="h-4 w-4" /> Registrar ingreso
          </button>
        </div>

        <div className="mt-4 grid gap-4 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)] lg:items-start lg:gap-6 xl:gap-8">
          {/* Análisis */}
          <div className="min-w-0 space-y-4">
            <section className="card p-4 sm:p-5">
              <GraficoMensual puntos={puntos} mesActivo={mes} onMes={setMes} />
            </section>

            {resumen.cantidad > 0 && (
              <section className="grid gap-3 sm:grid-cols-3" aria-label="Datos destacados">
                <div className="card p-4">
                  <p className="font-mono text-[10px] uppercase tracking-widest text-husk">Mejor mes</p>
                  <p className="mt-1 font-display text-lg font-bold text-cream">
                    {resumen.mejorMes === null ? '—' : MESES_LARGOS[resumen.mejorMes]}
                  </p>
                  <p className="text-[11px] text-husk">Mayor ganancia del año</p>
                </div>
                <div className="card p-4">
                  <p className="font-mono text-[10px] uppercase tracking-widest text-husk">Mes con más gasto</p>
                  <p className="mt-1 font-display text-lg font-bold text-cream">
                    {resumen.mesMasCaro === null ? '—' : MESES_LARGOS[resumen.mesMasCaro]}
                  </p>
                  <p className="text-[11px] text-husk">Promedio: {formatSoles(resumen.gastoPromedioMensual)} / mes</p>
                </div>
                <div className="card p-4">
                  <p className="font-mono text-[10px] uppercase tracking-widest text-husk">Mayor gasto</p>
                  <p className="mt-1 font-display text-lg font-bold text-coral">
                    {resumen.mayorGasto ? formatSoles(resumen.mayorGasto.monto) : '—'}
                  </p>
                  <p className="truncate text-[11px] text-husk">
                    {resumen.mayorGasto ? resumen.mayorGasto.descripcion || resumen.mayorGasto.categoria : 'Sin gastos aún'}
                  </p>
                </div>
              </section>
            )}

            <LineaAcumulada valores={acumulado} />

            <div className="grid gap-4 md:grid-cols-2">
              <ListaBarras titulo={`En qué gastas más (${anio})`} filas={gastosPorCat} color="bg-coral" vacio="Aún no registraste gastos." />
              <ListaBarras titulo={`De dónde vienen tus ingresos (${anio})`} filas={ingresosPorCat} color="bg-sage" vacio="Aún no registraste ingresos." />
              <ListaBarras titulo="Gastos por método de pago" filas={gastoPorMetodo} color="bg-coral/80" vacio="Sin gastos." />
              <ListaBarras titulo="Ingresos por método de pago" filas={ingresoPorMetodo} color="bg-sage/80" vacio="Sin ingresos." />
            </div>
          </div>

          {/* Movimientos: a la derecha en pantallas anchas */}
          <section className="min-w-0 lg:sticky lg:top-6" aria-label="Movimientos">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-display text-base font-bold text-cream">
                Movimientos{mes !== null ? ` de ${MESES_LARGOS[mes]}` : ''}
              </h2>
              <div className="flex flex-wrap gap-1.5">
                {(['todos', 'ingreso', 'egreso'] as const).map((f) => (
                  <button
                    key={f}
                    onClick={() => setFiltro(f)}
                    aria-pressed={filtro === f}
                    className={`rounded-full border px-3 py-1 text-xs font-semibold transition-colors ${
                      filtro === f
                        ? 'border-honey bg-honey text-ink'
                        : 'border-line bg-pane text-husk hover:border-honey/50 hover:text-cream'
                    }`}
                  >
                    {f === 'todos' ? 'Todos' : f === 'ingreso' ? 'Ingresos' : 'Egresos'}
                  </button>
                ))}
                {mes !== null && (
                  <button
                    onClick={() => setMes(null)}
                    className="rounded-full border border-line bg-pane px-3 py-1 text-xs font-semibold text-husk hover:border-honey/50 hover:text-cream"
                  >
                    Ver todo el año
                  </button>
                )}
              </div>
            </div>

            {/* Búsqueda y filtros */}
            <div className="mb-3 grid grid-cols-2 gap-2">
              <div className="relative col-span-2">
                <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-husk/60" />
                <input
                  value={texto}
                  onChange={(e) => setTexto(e.target.value)}
                  placeholder="Buscar por descripción o categoría…"
                  className={`${inputCls} pl-10`}
                  aria-label="Buscar movimientos"
                />
              </div>
              <select
                value={categoria}
                onChange={(e) => setCategoria(e.target.value)}
                aria-label="Filtrar por categoría"
                className={inputCls}
              >
                <option value="todas">Todas las categorías</option>
                {categoriasUsadas.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
              <select
                value={metodo}
                onChange={(e) => setMetodo(e.target.value as MetodoPago | 'todos')}
                aria-label="Filtrar por método de pago"
                className={inputCls}
              >
                <option value="todos">Todos los métodos</option>
                {METODOS_PAGO.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-xs text-husk">
              <span>
                {visibles.length} resultado{visibles.length === 1 ? '' : 's'}
                {hayFiltros && (
                  <button
                    onClick={() => {
                      setTexto('');
                      setMetodo('todos');
                      setCategoria('todas');
                    }}
                    className="ml-2 font-semibold text-honey hover:underline"
                  >
                    Limpiar filtros
                  </button>
                )}
              </span>
              <div className="flex items-center gap-1.5">
                <select
                  value={orden}
                  onChange={(e) => setOrden(e.target.value as 'recientes' | 'antiguos' | 'mayor')}
                  aria-label="Ordenar movimientos"
                  className="rounded-lg border border-line bg-pane px-2 py-1.5 font-semibold text-husk transition-colors hover:border-honey/50 focus:border-honey/70 focus:outline-none"
                >
                  <option value="recientes">Más recientes</option>
                  <option value="antiguos">Más antiguos</option>
                  <option value="mayor">Mayor monto</option>
                </select>
                <button
                  onClick={exportarCSV}
                  disabled={visibles.length === 0}
                  className="flex items-center gap-1.5 rounded-lg border border-line bg-pane px-3 py-1.5 font-semibold text-husk transition-colors hover:border-honey/50 hover:text-cream disabled:opacity-40"
                >
                  <Download className="h-3.5 w-3.5" /> Exportar CSV
                </button>
              </div>
            </div>

            {totMes && (
              <p className="mb-3 text-xs text-husk">
                {MESES_LARGOS[mes!]}: ingresos <b className="text-sage">{formatSoles(totMes.ingresos)}</b> · egresos{' '}
                <b className="text-coral">{formatSoles(totMes.egresos)}</b> · balance{' '}
                <b className={totMes.balance >= 0 ? 'text-sage' : 'text-coral'}>{formatSoles(totMes.balance)}</b>
              </p>
            )}

            {visibles.length === 0 ? (
              <p className="card px-4 py-8 text-center text-sm text-husk">
                {movs.length === 0
                  ? 'Todavía no registraste movimientos. Empieza con "Registrar gasto" o "Registrar ingreso".'
                  : 'No hay movimientos con este filtro.'}
              </p>
            ) : (
              <ul className="space-y-2 lg:max-h-[calc(100dvh-16rem)] lg:overflow-y-auto lg:pr-1">
                {visibles.map((m) => {
                  const esIngreso = m.tipo === 'ingreso';
                  const auto = m.origen?.tipo === 'pedido';
                  return (
                    <li key={m.id} className="card flex items-center gap-3 px-3.5 py-3">
                      <span
                        className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${
                          esIngreso ? 'bg-sage/15 text-sage' : 'bg-coral/15 text-coral'
                        }`}
                        aria-hidden
                      >
                        {esIngreso ? <ArrowUpCircle className="h-5 w-5" /> : <ArrowDownCircle className="h-5 w-5" />}
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold text-cream">{m.descripcion || m.categoria}</p>
                        <p className="truncate text-[11px] text-husk">
                          {fmtFecha(m.fecha)} · {m.categoria} · {METODOS_PAGO.find((x) => x.id === m.metodoPago)?.label}
                          {auto && <span className="ml-1.5 rounded bg-honey/15 px-1.5 py-0.5 text-honey">automático</span>}
                        </p>
                      </div>
                      <p className={`shrink-0 font-display text-sm font-bold sm:text-base ${esIngreso ? 'text-sage' : 'text-coral'}`}>
                        {esIngreso ? '+' : '−'}
                        {formatSoles(m.monto)}
                      </p>
                      <div className="flex shrink-0 gap-1">
                        <button
                          onClick={() => duplicar(m)}
                          aria-label="Duplicar movimiento con la fecha de hoy"
                          title="Duplicar con la fecha de hoy"
                          className="flex h-8 w-8 items-center justify-center rounded-lg text-husk hover:bg-ink hover:text-honey"
                        >
                          <Copy className="h-4 w-4" />
                        </button>
                        <button
                          onClick={() => setForm({ tipo: m.tipo, editando: m })}
                          aria-label="Editar movimiento"
                          className="flex h-8 w-8 items-center justify-center rounded-lg text-husk hover:bg-ink hover:text-honey"
                        >
                          <Pencil className="h-4 w-4" />
                        </button>
                        {aBorrar === m.id ? (
                          <button
                            onClick={() => eliminar(m.id)}
                            className="rounded-lg bg-coral/15 px-2 text-[11px] font-bold text-coral hover:bg-coral/25"
                          >
                            ¿Borrar?
                          </button>
                        ) : (
                          <button
                            onClick={() => setABorrar(m.id)}
                            aria-label="Eliminar movimiento"
                            className="flex h-8 w-8 items-center justify-center rounded-lg text-husk hover:bg-coral/10 hover:text-coral"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        </div>
      </div>

      <FormularioMovimiento
        abierto={form !== null}
        tipo={form?.tipo ?? 'egreso'}
        editando={form?.editando ?? null}
        onCerrar={() => setForm(null)}
        onGuardar={guardar}
      />
    </div>
  );
}
