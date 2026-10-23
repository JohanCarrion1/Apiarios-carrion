// ============================================================
// Módulo financiero (libro de caja): lógica pura, sin React.
// ============================================================
//
// Un movimiento es un ingreso o un egreso. Se guardan como una lista por
// usuario (entidad `finanzas`, que vive en `userData/{uid}` de Firestore y en
// localStorage con la clave versionada estándar).
//
// La automatización "pedido pagado → ingreso" es idempotente: cada ingreso
// automático lleva `origen = { tipo: 'pedido', id: 'PED-001' }` y solo puede
// existir uno por pedido, así que marcar el estado dos veces no duplica nada.

import { loadData, saveData } from '../utils/storage';

export type TipoMovimiento = 'ingreso' | 'egreso';
export type MetodoPago = 'yape' | 'efectivo' | 'transferencia';

export interface Movimiento {
  id: string;
  tipo: TipoMovimiento;
  /** Fecha del movimiento, `YYYY-MM-DD`. */
  fecha: string;
  /** Monto en soles, siempre positivo. */
  monto: number;
  categoria: string;
  descripcion: string;
  metodoPago: MetodoPago;
  /** Presente en los ingresos creados automáticamente desde un pedido. */
  origen?: { tipo: 'pedido'; id: string };
  /** ISO de creación (orden estable dentro del mismo día). */
  creado: string;
}

export const CATEGORIAS_EGRESO = [
  'Insumos',
  'Madera',
  'Cera',
  'Alimentación/Azúcar',
  'Transporte/Gasolina',
  'Herramientas',
  'Otros',
] as const;

export const CATEGORIAS_INGRESO = [
  'Venta de miel',
  'Venta de núcleos',
  'Venta de reinas',
  'Venta de subproductos',
  'Pedido de la tienda',
  'Otros',
] as const;

export const METODOS_PAGO: { id: MetodoPago; label: string }[] = [
  { id: 'yape', label: 'Yape' },
  { id: 'efectivo', label: 'Efectivo' },
  { id: 'transferencia', label: 'Transferencia' },
];

export const CATEGORIA_PEDIDO = 'Pedido de la tienda';

export const MESES_CORTOS = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];
export const MESES_LARGOS = [
  'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
  'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre',
];

// ---------- Persistencia ----------

export const loadFinanzas = (userId: string): Movimiento[] => {
  const raw = loadData<unknown>('finanzas', [] as unknown[], { userId });
  return Array.isArray(raw) ? (raw.filter(esMovimiento) as Movimiento[]) : [];
};

export const saveFinanzas = (movs: Movimiento[], userId: string): void =>
  saveData('finanzas', movs, { userId });

// ---------- Validación ----------

export function esMovimiento(x: unknown): x is Movimiento {
  if (!x || typeof x !== 'object') return false;
  const m = x as Partial<Movimiento>;
  return (
    typeof m.id === 'string' &&
    (m.tipo === 'ingreso' || m.tipo === 'egreso') &&
    typeof m.fecha === 'string' &&
    typeof m.monto === 'number' &&
    Number.isFinite(m.monto)
  );
}

/** Fecha local de hoy como `YYYY-MM-DD` (no UTC: en Perú sería "mañana" de noche). */
export const hoyISO = (d: Date = new Date()): string => {
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${mm}-${dd}`;
};

const FECHA_RE = /^\d{4}-\d{2}-\d{2}$/;

export interface BorradorMovimiento {
  tipo: TipoMovimiento;
  fecha: string;
  monto: string | number;
  categoria: string;
  descripcion: string;
  metodoPago: MetodoPago;
}

/** Acepta "12.50" y "12,50". Devuelve NaN si no es un número válido. */
export const parseMonto = (v: string | number): number => {
  if (typeof v === 'number') return v;
  const n = Number(String(v).trim().replace(',', '.'));
  return n;
};

export function validarBorrador(b: BorradorMovimiento): string | null {
  const monto = parseMonto(b.monto);
  if (!Number.isFinite(monto) || monto <= 0) return 'Escribe un monto mayor a 0.';
  if (monto > 10_000_000) return 'El monto es demasiado grande.';
  if (!FECHA_RE.test(b.fecha) || Number.isNaN(new Date(`${b.fecha}T00:00:00`).getTime())) {
    return 'Elige una fecha válida.';
  }
  if (!b.categoria) return 'Elige una categoría.';
  return null;
}

const nuevoId = () => `fin_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;

/** Redondea a céntimos: evita 0.1 + 0.2 = 0.30000000000000004 en los totales. */
export const redondear = (n: number): number => Math.round(n * 100) / 100;

export function crearMovimiento(b: BorradorMovimiento, base?: Partial<Movimiento>): Movimiento {
  return {
    id: base?.id ?? nuevoId(),
    tipo: b.tipo,
    fecha: b.fecha,
    monto: redondear(parseMonto(b.monto)),
    categoria: b.categoria,
    descripcion: b.descripcion.trim().slice(0, 140),
    metodoPago: b.metodoPago,
    origen: base?.origen,
    creado: base?.creado ?? new Date().toISOString(),
  };
}

// ---------- Cálculos ----------

export interface Totales {
  ingresos: number;
  egresos: number;
  balance: number;
}

export function totales(movs: Movimiento[]): Totales {
  let ingresos = 0;
  let egresos = 0;
  for (const m of movs) {
    if (m.tipo === 'ingreso') ingresos += m.monto;
    else egresos += m.monto;
  }
  ingresos = redondear(ingresos);
  egresos = redondear(egresos);
  return { ingresos, egresos, balance: redondear(ingresos - egresos) };
}

export const anioDe = (m: Movimiento): number => Number(m.fecha.slice(0, 4));
export const mesDe = (m: Movimiento): number => Number(m.fecha.slice(5, 7)) - 1;

export const delAnio = (movs: Movimiento[], anio: number): Movimiento[] =>
  movs.filter((m) => anioDe(m) === anio);

export interface PuntoMes {
  mes: number;
  ingresos: number;
  egresos: number;
}

/** Los 12 meses del año con sus ingresos y egresos (los meses vacíos van en 0). */
export function porMes(movs: Movimiento[], anio: number): PuntoMes[] {
  const puntos: PuntoMes[] = Array.from({ length: 12 }, (_, mes) => ({ mes, ingresos: 0, egresos: 0 }));
  for (const m of movs) {
    if (anioDe(m) !== anio) continue;
    const i = mesDe(m);
    if (i < 0 || i > 11) continue;
    if (m.tipo === 'ingreso') puntos[i].ingresos += m.monto;
    else puntos[i].egresos += m.monto;
  }
  return puntos.map((p) => ({ ...p, ingresos: redondear(p.ingresos), egresos: redondear(p.egresos) }));
}

/** Años con datos, más el actual, del más reciente al más antiguo. */
export function aniosDisponibles(movs: Movimiento[], hoy: Date = new Date()): number[] {
  const set = new Set<number>([hoy.getFullYear()]);
  for (const m of movs) {
    const a = anioDe(m);
    if (Number.isFinite(a)) set.add(a);
  }
  return [...set].sort((a, b) => b - a);
}

/** Más recientes primero (por fecha y, dentro del día, por creación). */
export const ordenarRecientes = (movs: Movimiento[]): Movimiento[] =>
  [...movs].sort((a, b) => (a.fecha === b.fecha ? b.creado.localeCompare(a.creado) : b.fecha.localeCompare(a.fecha)));

/** Gasto por categoría de un conjunto de movimientos, de mayor a menor. */
export function porCategoria(movs: Movimiento[], tipo: TipoMovimiento): { categoria: string; total: number }[] {
  const acc = new Map<string, number>();
  for (const m of movs) {
    if (m.tipo !== tipo) continue;
    acc.set(m.categoria, (acc.get(m.categoria) ?? 0) + m.monto);
  }
  return [...acc.entries()]
    .map(([categoria, total]) => ({ categoria, total: redondear(total) }))
    .sort((a, b) => b.total - a.total);
}

// ---------- Automatización: pedido pagado → ingreso ----------

export interface PedidoMinimo {
  numero: string;
  total: number;
  cliente?: { nombre?: string } | null;
}

/** Quita de la lista el ingreso automático de ese pedido (si existe). */
export const sinIngresoDePedido = (movs: Movimiento[], numero: string): Movimiento[] =>
  movs.filter((m) => !(m.origen?.tipo === 'pedido' && m.origen.id === numero));

/**
 * Devuelve la lista con el ingreso del pedido agregado. Si el pedido ya tenía
 * su ingreso, la lista no cambia (idempotente). Los pedidos de total 0 (todo
 * "precio por consultar") no generan ingreso.
 */
export function conIngresoDePedido(movs: Movimiento[], pedido: PedidoMinimo, hoy: Date = new Date()): Movimiento[] {
  if (!(pedido.total > 0)) return movs;
  if (movs.some((m) => m.origen?.tipo === 'pedido' && m.origen.id === pedido.numero)) return movs;
  const nombre = pedido.cliente?.nombre ? ` — ${pedido.cliente.nombre}` : '';
  const ingreso: Movimiento = {
    id: `fin_ped_${pedido.numero}`,
    tipo: 'ingreso',
    fecha: hoyISO(hoy),
    monto: redondear(pedido.total),
    categoria: CATEGORIA_PEDIDO,
    descripcion: `Pedido ${pedido.numero}${nombre}`.slice(0, 140),
    metodoPago: 'yape',
    origen: { tipo: 'pedido', id: pedido.numero },
    creado: hoy.toISOString(),
  };
  return [ingreso, ...movs];
}

/** Aplica el cambio de estado de un pedido al libro de caja del usuario. */
export function registrarEstadoPedido(userId: string, pedido: PedidoMinimo, estado: string): void {
  const actuales = loadFinanzas(userId);
  let nuevos = actuales;
  if (estado === 'pagado' || estado === 'completado') nuevos = conIngresoDePedido(actuales, pedido);
  else if (estado === 'rechazado' || estado === 'pendiente_pago') nuevos = sinIngresoDePedido(actuales, pedido.numero);
  if (nuevos !== actuales) saveFinanzas(nuevos, userId);
}

// ---------- Análisis extra (pantalla de Finanzas) ----------

/** Total por método de pago de un tipo de movimiento. */
export function porMetodo(movs: Movimiento[], tipo: TipoMovimiento): { metodo: MetodoPago; total: number }[] {
  const acc = new Map<MetodoPago, number>();
  for (const m of movs) {
    if (m.tipo !== tipo) continue;
    acc.set(m.metodoPago, (acc.get(m.metodoPago) ?? 0) + m.monto);
  }
  return [...acc.entries()].map(([metodo, total]) => ({ metodo, total: redondear(total) })).sort((a, b) => b.total - a.total);
}

/** Balance acumulado mes a mes (ingresos − egresos, sumando los meses anteriores). */
export function acumuladoPorMes(puntos: PuntoMes[]): number[] {
  let acc = 0;
  return puntos.map((p) => {
    acc = redondear(acc + p.ingresos - p.egresos);
    return acc;
  });
}

export interface ResumenAnual {
  /** Ganancia / ingresos, en %. `null` si no hubo ingresos. */
  margen: number | null;
  /** Gasto promedio de los meses que tuvieron gastos. */
  gastoPromedioMensual: number;
  /** Mes (0-11) con mayor balance; `null` si no hay movimientos. */
  mejorMes: number | null;
  /** Mes (0-11) con mayor gasto; `null` si no hubo gastos. */
  mesMasCaro: number | null;
  /** Mayor gasto individual. */
  mayorGasto: Movimiento | null;
  cantidad: number;
}

export function resumenAnual(movs: Movimiento[], puntos: PuntoMes[]): ResumenAnual {
  const t = totales(movs);
  const conGasto = puntos.filter((p) => p.egresos > 0);
  const conMov = puntos.filter((p) => p.ingresos > 0 || p.egresos > 0);
  const mejor = conMov.reduce<PuntoMes | null>(
    (b, p) => (b === null || p.ingresos - p.egresos > b.ingresos - b.egresos ? p : b),
    null
  );
  const caro = conGasto.reduce<PuntoMes | null>((b, p) => (b === null || p.egresos > b.egresos ? p : b), null);
  const mayorGasto = movs
    .filter((m) => m.tipo === 'egreso')
    .reduce<Movimiento | null>((b, m) => (b === null || m.monto > b.monto ? m : b), null);
  return {
    margen: t.ingresos > 0 ? Math.round((t.balance / t.ingresos) * 1000) / 10 : null,
    gastoPromedioMensual: conGasto.length ? redondear(t.egresos / conGasto.length) : 0,
    mejorMes: mejor ? mejor.mes : null,
    mesMasCaro: caro ? caro.mes : null,
    mayorGasto,
    cantidad: movs.length,
  };
}

const sinTildes = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

export interface FiltrosMov {
  texto?: string;
  metodo?: MetodoPago | 'todos';
  categoria?: string;
}

/** Filtra por texto (descripción o categoría, sin tildes), método de pago y categoría. */
export function filtrarMovimientos(movs: Movimiento[], f: FiltrosMov): Movimiento[] {
  const q = sinTildes((f.texto ?? '').trim());
  return movs.filter((m) => {
    if (f.metodo && f.metodo !== 'todos' && m.metodoPago !== f.metodo) return false;
    if (f.categoria && f.categoria !== 'todas' && m.categoria !== f.categoria) return false;
    if (q && !sinTildes(`${m.descripcion} ${m.categoria}`).includes(q)) return false;
    return true;
  });
}

const csvCelda = (v: string | number): string => {
  const s = String(v);
  return /[",\n;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

/** CSV (separado por comas, con BOM para que Excel respete las tildes). */
export function movimientosACSV(movs: Movimiento[]): string {
  const cab = ['Fecha', 'Tipo', 'Categoría', 'Descripción', 'Método de pago', 'Monto (S/)'];
  const filas = movs.map((m) =>
    [
      m.fecha,
      m.tipo === 'ingreso' ? 'Ingreso' : 'Egreso',
      m.categoria,
      m.descripcion,
      METODOS_PAGO.find((x) => x.id === m.metodoPago)?.label ?? m.metodoPago,
      (m.tipo === 'ingreso' ? m.monto : -m.monto).toFixed(2),
    ]
      .map(csvCelda)
      .join(',')
  );
  return '﻿' + [cab.join(','), ...filas].join('\r\n');
}
