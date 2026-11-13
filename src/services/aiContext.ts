

import type { Hive, Inspection, Task, Treatment } from '../types/hive';
import { HIVE_STATUS_LABELS } from '../types/hive';
import type { Fecundador } from '../types/fecundador';
import { FECUNDADOR_STATE_LABELS } from '../types/fecundador';
import type { BreedingLot, CuadernoEntry } from '../types/breeding';
import { BREEDING_STATUS_LABELS } from '../types/breeding';
import type { Queen } from '../types/queen';
import type { CalendarEvent } from '../types/calendar';
import type { FloweringEntry } from '../types/reminders';
import type { InventoryItem } from '../types/inventory';
import type { Movimiento } from './finanzas';
import type { TrapBox } from '../types/trapBox';
import type { ContratoPolinizacion } from '../types/polinizacion';
import type { TransferRecord } from '../types/transfer';
import { fechaLocal } from '../utils/fechaLocal';

export interface DatosApp {
  apiario: { nombre: string; ubicacion: string; temporada: string; tipos?: string[] };
  hives: Hive[];
  nuclei: Hive[];
  fecundadores: Fecundador[];
  inspections: Inspection[];
  harvests: Array<{ hiveId?: string; date?: string; honeyKg?: number }>;
  tasks?: Task[];
  treatments?: Treatment[];
  breedingLots?: BreedingLot[];
  queens?: Queen[];
  events?: CalendarEvent[];
  floweringEntries?: FloweringEntry[];
  cuadernoEntries?: CuadernoEntry[];
  inventory?: InventoryItem[];
  finanzas?: Movimiento[];
  trapBoxes?: TrapBox[];
  polinizacion?: ContratoPolinizacion[];
  transfers?: TransferRecord[];
  basePrice?: number;
  annualGoal?: number;
  weather?: unknown;
  focoId?: string;
}

const DIA = 86_400_000;
const MAX_CHARS = 20_000;

const dia = (iso?: string): string => {
  if (!iso) return 's/f';
  const s = String(iso);
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  const d = new Date(s);
  if (Number.isNaN(d.getTime())) return s.slice(0, 10);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

const ms = (iso?: string): number => {
  const t = iso ? new Date(iso).getTime() : NaN;
  return Number.isNaN(t) ? 0 : t;
};

const num = (n: unknown): number => (typeof n === 'number' && Number.isFinite(n) ? n : 0);

const textoFotosIA = (i: Inspection): string => {
  const a = i.aiAnalysis;
  if (!a) return '';
  const hall = (a.hallazgos ?? [])
    .slice(0, 3)
    .map((h) => `${h.titulo} (${h.severidad})${h.detalle ? `: ${h.detalle.slice(0, 100)}` : ''}`)
    .join('; ');
  const resumen = (a.resumen || '').replace(/\s+/g, ' ').slice(0, 160);
  return `análisis de fotos (${a.fotos}): ${resumen}${hall ? ` | hallazgos: ${hall}` : ' | sin hallazgos'}`;
};

const lineaInspeccion = (i: Inspection): string => {
  const extra = [
    i.broodPattern ? `postura ${i.broodPattern}` : '',
    typeof i.framesWithBees === 'number'
      ? `cuadros con abejas ${i.framesWithBees}${typeof i.framesMounted === 'number' ? ` de ${i.framesMounted} montados` : ''}`
      : '',
    typeof i.framesWorked === 'number' ? `${i.framesWorked} cuadros trabajados en el año` : '',
    i.hasSupers ? 'con alza' : '',
    i.honeyArc ? 'reserva de miel en arco' : '',
    i.note ? `nota: ${i.note.replace(/\s+/g, ' ').slice(0, 160)}` : '',
    textoFotosIA(i),
  ].filter(Boolean);
  return `${dia(i.date)} cría ${i.brood}, miel ${i.honey}, varroa ${i.varroa}%, reina ${
    i.queenSeen ? 'vista' : 'no vista'
  }, genio ${i.calm}/3${extra.length ? `, ${extra.join(', ')}` : ''}`;
};

export function construirContextoGlobal(d: DatosApp, ahora: Date = new Date()): string {
  const hoy = ahora.getTime();
  const out: string[] = [];

  const unidades: Array<{ h: Hive; tipo: string }> = [
    ...d.hives.map((h) => ({ h, tipo: 'Colmena' })),
    ...d.nuclei.map((h) => ({ h, tipo: 'Núcleo' })),
  ];
  const codigo = new Map<string, string>();
  for (const { h } of unidades) codigo.set(h.id, h.code);
  for (const f of d.fecundadores) codigo.set(f.id, f.code);
  const cod = (id?: string) => (id ? codigo.get(id) ?? (id === 'apiario' ? 'todo el apiario' : id) : 'apiario');

  out.push(
    `DATOS ACTUALES DE LA APP (se actualizan en cada mensaje)`,
    `Hoy: ${dia(ahora.toISOString())}. Apiario: ${d.apiario.nombre || 'sin nombre'}. Ubicación: ${
      d.apiario.ubicacion
    }. Temporada: ${d.apiario.temporada}`
  );
  if (d.apiario.tipos?.length) out.push(`TIPOS DE COLMENA DEL APIARIO: ${d.apiario.tipos.join(' + ')}`);

  const porEstado = new Map<string, number>();
  for (const { h } of unidades) {
    const e = HIVE_STATUS_LABELS[h.status] ?? h.status;
    porEstado.set(e, (porEstado.get(e) ?? 0) + 1);
  }
  const huerfanas = unidades.filter(({ h }) => h.hasQueen === false).map(({ h }) => h.code);
  out.push(
    `Resumen: ${d.hives.length} colmenas, ${d.nuclei.length} núcleos, ${d.fecundadores.length} fecundadores. Estados: ${
      [...porEstado].map(([k, v]) => `${k} ${v}`).join(', ') || 'sin unidades'
    }.${huerfanas.length ? ` Sin reina: ${huerfanas.join(', ')}.` : ''}`
  );

  const insPorUnidad = new Map<string, Inspection[]>();
  for (const i of d.inspections) {
    const l = insPorUnidad.get(i.hiveId) ?? [];
    l.push(i);
    insPorUnidad.set(i.hiveId, l);
  }
  for (const l of insPorUnidad.values()) l.sort((a, b) => ms(b.date) - ms(a.date));

  const MAX_UNIDADES = 70;
  const filas = unidades.slice(0, MAX_UNIDADES).map(({ h, tipo }) => {
    const ins = insPorUnidad.get(h.id) ?? [];
    const u = ins[0];
    const prev = ins[1];
    const reina = [
      h.hasQueen === false ? 'SIN REINA' : 'con reina',
      h.queenYear ? `año ${h.queenYear}` : '',
      h.queenMarkColor && h.queenMarkColor !== 'sin_marca' ? `marca ${h.queenMarkColor}` : '',
      h.queenInfo?.origin && h.queenInfo.origin !== 'desconocido' ? h.queenInfo.origin : '',
    ]
      .filter(Boolean)
      .join(' ');
    const equipo = h.equipamiento && h.equipamiento.alzas ? `, ${h.equipamiento.alzas} alza(s)` : '';
    const tendencia =
      u && prev ? ` (varroa antes ${prev.varroa}% el ${dia(prev.date)})` : '';
    const dias = u ? Math.floor((hoy - ms(u.date)) / DIA) : null;
    return `- ${h.code}${h.name ? ` "${h.name}"` : ''} [${tipo}${h.hiveType ? ` ${h.hiveType}` : ''}, ${
      HIVE_STATUS_LABELS[h.status] ?? h.status
    }, ${reina}${equipo}] ${
      u ? `última inspección ${dias === 0 ? 'HOY' : `hace ${dias} d`}: ${lineaInspeccion(u)}${tendencia}` : 'sin inspecciones registradas'
    }${h.notes ? ` | notas: ${h.notes.replace(/\s+/g, ' ').slice(0, 120)}` : ''}`;
  });
  if (filas.length) {
    out.push(`UNIDADES:\n${filas.join('\n')}`);
    if (unidades.length > MAX_UNIDADES) out.push(`(+${unidades.length - MAX_UNIDADES} unidades más no listadas)`);
  }

  if (d.focoId) {
    const ins = (insPorUnidad.get(d.focoId) ?? []).slice(0, 6);
    if (ins.length) {
      out.push(`HISTORIAL DE ${cod(d.focoId)} (más reciente primero):\n${ins.map((i) => `- ${lineaInspeccion(i)}`).join('\n')}`);
    }
  }

  if (d.fecundadores.length) {
    out.push(
      `FECUNDADORES:\n${d.fecundadores
        .slice(0, 40)
        .map((f) => {
          const fechas = [
            f.fechaCelda ? `celda ${dia(f.fechaCelda)}` : '',
            f.fechaNacimiento ? `nació ${dia(f.fechaNacimiento)}` : '',
            f.fechaFecundacion ? `fecundada ${dia(f.fechaFecundacion)}` : '',
            f.fechaPuesta ? `puesta ${dia(f.fechaPuesta)}` : '',
            f.proximaRevision ? `próxima revisión ${dia(f.proximaRevision)}` : '',
          ].filter(Boolean);
          return `- ${f.code} [${f.estado === 'promovido' ? 'promovido a núcleo' : 'activo'}${f.hiveType ? `, ${f.hiveType}` : ''}] reina: ${
            f.queenState === 'huerfano' ? 'HUÉRFANO (sin reina)' : FECUNDADOR_STATE_LABELS[f.queenState]
          }${fechas.length ? `; ${fechas.join(', ')}` : ''}`;
        })
        .join('\n')}`
    );
  }

  const lotes = d.breedingLots ?? [];
  if (lotes.length) {
    const diaCiclo = (f: string) => Math.max(1, Math.floor((hoy - ms(f)) / DIA) + 1);
    out.push(
      `CRÍA DE REINAS (${lotes.length} lotes). Cronología del ciclo (día 1 = injerto): día 1 injerto, día 3 aceptación, día 5 operculado, día 9 enjaulado, día 10 nacimiento, días 15-17 vuelos nupciales, día 18-23 inicio de postura, día 28 evaluación.\n${lotes
        .slice(0, 12)
        .map((l) => {
          const reg = l.registros ?? {};
          const etapas = [
            l.acceptance
              ? `aceptación ${l.acceptance.acceptedCount}/${l.acceptance.totalCount} (${Math.round(l.acceptance.percentage)}%) registrada el ${dia(l.acceptance.registeredAt)}`
              : 'aceptación SIN REGISTRAR (toca revisarla a partir del día 3)',
            reg.enjauladas
              ? `enjauladas ${reg.enjauladas.cantidad} el ${dia(reg.enjauladas.fecha)}`
              : 'enjaulado SIN REGISTRAR (toca a partir del día 9)',
            reg.nacidas
              ? `nacidas ${reg.nacidas.cantidad} el ${dia(reg.nacidas.fecha)}`
              : 'nacimiento SIN REGISTRAR (toca a partir del día 10)',
            reg.fecundando ? `fecundando ${reg.fecundando.cantidad} el ${dia(reg.fecundando.fecha)}` : '',
            reg.aceptadas ? `aceptadas ${reg.aceptadas.cantidad} el ${dia(reg.aceptadas.fecha)}` : '',
          ]
            .filter(Boolean)
            .join('; ');
          return `- ${l.nombre || l.tipo}, inicio ${dia(l.fechaInicio)} (hoy es el día ${diaCiclo(l.fechaInicio)} del ciclo), ${l.cantidadPortacupulas} celdas, estado ${
            BREEDING_STATUS_LABELS[l.estado] ?? l.estado
          }, enjaulado est. ${dia(l.fechaEnjauladoEstimada)}, nacimiento est. ${dia(
            l.fechaNacimientoEstimada
          )}, donante ${cod(l.coloniaDonante)}. Registros reales: ${etapas}`;
        })
        .join('\n')}`
    );
  }

  const reinas = (d.queens ?? []).filter((q) => q.estado === 'activa');
  if (reinas.length) {
    out.push(
      `REINAS ACTIVAS: ${reinas
        .slice(0, 40)
        .map((q) => `${cod(q.hiveId)} (nacida ${dia(q.fechaNacimiento)}, ${q.origen}${q.lineaGenetica ? `, línea ${q.lineaGenetica}` : ''})`)
        .join('; ')}`
    );
  }

  const trat = [...(d.treatments ?? [])].sort((a, b) => ms(b.startDate) - ms(a.startDate)).slice(0, 12);
  if (trat.length) {
    out.push(
      `TRATAMIENTOS (recientes):\n${trat
        .map((t) => {
          const fin = ms(t.endDate || t.startDate);
          const libre = fin + num(t.waitingDays) * DIA;
          const estado =
            hoy < fin ? 'en curso' : hoy < libre ? `en período de espera hasta ${dia(new Date(libre).toISOString())}` : 'período de espera cumplido';
          return `- ${cod(t.hiveId)}: ${t.product}${t.dose ? ` (${t.dose})` : ''}, ${dia(t.startDate)}→${dia(
            t.endDate || t.startDate
          )}, espera ${t.waitingDays} d → ${estado}`;
        })
        .join('\n')}`
    );
  }

  const anio = ahora.getFullYear();
  const cosechas = d.harvests.map((c) => ({ ...c, t: ms(c.date), kg: num(c.honeyKg) }));
  const kgDe = (a: number) =>
    Math.round(cosechas.filter((c) => c.t && new Date(c.t).getFullYear() === a).reduce((s, c) => s + c.kg, 0) * 100) / 100;
  const porUnidad = new Map<string, number>();
  for (const c of cosechas) {
    if (c.t && new Date(c.t).getFullYear() === anio) {
      const k = cod(c.hiveId);
      porUnidad.set(k, (porUnidad.get(k) ?? 0) + c.kg);
    }
  }
  const top = [...porUnidad].sort((a, b) => b[1] - a[1]).slice(0, 8);
  out.push(
    `PRODUCCIÓN: ${anio}: ${kgDe(anio)} kg; ${anio - 1}: ${kgDe(anio - 1)} kg.${
      d.annualGoal ? ` Meta anual: ${d.annualGoal} kg.` : ''
    }${d.basePrice ? ` Precio base: S/ ${d.basePrice} por kg.` : ''}${
      top.length ? ` Por unidad este año: ${top.map(([k, v]) => `${k} ${Math.round(v * 100) / 100} kg`).join(', ')}.` : ''
    }`
  );
  const ultCosechas = [...cosechas].sort((a, b) => b.t - a.t).slice(0, 8);
  if (ultCosechas.length) {
    out.push(`Últimas cosechas: ${ultCosechas.map((c) => `${dia(c.date)} ${c.kg} kg (${cod(c.hiveId)})`).join('; ')}`);
  }

  const pendientes = (d.tasks ?? []).filter((t) => !t.completed && t.estado !== 'completada');
  if (pendientes.length) {
    pendientes.sort((a, b) => ms(a.dueDate) - ms(b.dueDate));
    out.push(
      `TAREAS PENDIENTES (${pendientes.length}):\n${pendientes
        .slice(0, 15)
        .map((t) => {
          const atrasada = ms(t.dueDate) < hoy - DIA;
          return `- ${t.title} (${cod(t.hiveId || t.colmenaId)}), vence ${dia(t.dueDate)}${atrasada ? ' ATRASADA' : ''}, prioridad ${t.priority}`;
        })
        .join('\n')}`
    );
  }
  const eventos = (d.events ?? [])
    .filter((e) => !e.completed && ms(e.date) >= hoy - DIA && ms(e.date) <= hoy + 21 * DIA)
    .sort((a, b) => ms(a.date) - ms(b.date))
    .slice(0, 12);
  if (eventos.length) {
    out.push(
      `CALENDARIO (próximos 21 días):\n${eventos
        .map((e) => `- ${dia(e.date)}${e.time ? ` ${e.time}` : ''}: ${e.title}${e.hiveId ? ` (${cod(e.hiveId)})` : ''} [${e.priority}]`)
        .join('\n')}`
    );
  }

  const mes = ahora.getMonth() + 1;
  const enMes = (f: FloweringEntry) =>
    f.startMonth <= f.endMonth ? mes >= f.startMonth && mes <= f.endMonth : mes >= f.startMonth || mes <= f.endMonth;
  const flor = (d.floweringEntries ?? []).filter((f) => f.active !== false);
  if (flor.length) {
    const ahoraFlor = flor.filter(enMes).map((f) => f.species);
    out.push(
      `FLORACIÓN: ahora (mes ${mes}): ${ahoraFlor.join(', ') || 'ninguna registrada'}. Calendario: ${flor
        .map((f) => `${f.species} ${f.startMonth}–${f.endMonth}`)
        .join('; ')}`
    );
  }

  const inv = d.inventory ?? [];
  if (inv.length) {
    const libre = (i: InventoryItem) => num(i.cantidadTotal) - num(i.cantidadEnUso);
    const bajos = inv.filter((i) => libre(i) <= num(i.umbralAlerta));
    const filas = inv.slice(0, 60).map((i) => {
      const extra = [
        `en uso ${num(i.cantidadEnUso)}`,
        `mínimo ${num(i.umbralAlerta)}`,
        i.fechaVencimiento ? `vence ${dia(i.fechaVencimiento)}` : '',
        i.proveedor ? `proveedor ${i.proveedor}` : '',
      ].filter(Boolean).join(', ');
      return `- ${i.nombre} [${i.categoria}]: total ${num(i.cantidadTotal)} ${i.unidad}, disponible ${libre(i)} ${i.unidad} (${extra})${libre(i) <= num(i.umbralAlerta) ? ' STOCK BAJO' : ''}`;
    });
    out.push(
      `INVENTARIO (${inv.length} artículos, lista completa; ${bajos.length ? `${bajos.length} con stock bajo` : 'sin alertas de stock'}):\n${filas.join('\n')}${inv.length > 60 ? `\n(+${inv.length - 60} más no listados)` : ''}`
    );
  } else {
    out.push('INVENTARIO: el usuario no tiene artículos registrados.');
  }

  const soles = (n: number) => `S/ ${Math.round(num(n) * 100) / 100}`;
  const movs = d.finanzas ?? [];
  if (movs.length) {
    const anioF = ahora.getFullYear();
    const delAnio = movs.filter((m) => fechaLocal(m.fecha).getFullYear() === anioF);
    const suma = (l: Movimiento[], t: 'ingreso' | 'egreso') => l.filter((m) => m.tipo === t).reduce((s, m) => s + num(m.monto), 0);
    const porCat = new Map<string, number>();
    for (const m of delAnio) if (m.tipo === 'egreso') porCat.set(m.categoria, (porCat.get(m.categoria) ?? 0) + num(m.monto));
    const topCat = [...porCat].sort((a, b) => b[1] - a[1]).slice(0, 6).map(([c, v]) => `${c} ${soles(v)}`).join(', ');
    const ult = [...movs].sort((a, b) => ms(b.fecha) - ms(a.fecha)).slice(0, 10);
    out.push(
      `FINANZAS ${anioF}: ingresos ${soles(suma(delAnio, 'ingreso'))}, egresos ${soles(suma(delAnio, 'egreso'))}, balance ${soles(suma(delAnio, 'ingreso') - suma(delAnio, 'egreso'))} (${movs.length} movimientos en total).${topCat ? ` Egresos por categoría: ${topCat}.` : ''}\nÚltimos movimientos:\n${ult
        .map((m) => `- ${dia(m.fecha)} ${m.tipo} ${soles(m.monto)} [${m.categoria}] ${m.descripcion.replace(/\s+/g, ' ').slice(0, 80)} (${m.metodoPago})`)
        .join('\n')}`
    );
  } else out.push('FINANZAS: sin movimientos registrados.');

  const cajas = d.trapBoxes ?? [];
  if (cajas.length) {
    const hoyISO = dia(new Date(hoy).toISOString());
    out.push(
      `CAJAS TRAMPA (${cajas.length}):\n${cajas
        .slice(0, 20)
        .map((b) => {
          const caps = b.captures ?? [];
          const vencida = b.nextBaitCheck && b.nextBaitCheck <= hoyISO;
          return `- ${b.name} [${b.type}], estado ${b.status}${vencida ? ', CEBO POR RENOVAR' : ''}, instalada ${dia(b.installedDate)}, próx. cebo ${dia(b.nextBaitCheck)}, capturas ${caps.length}${caps.length ? ` (última ${dia(caps[caps.length - 1].date)})` : ''}`;
        })
        .join('\n')}`
    );
  } else out.push('CAJAS TRAMPA: ninguna registrada.');

  const contratos = d.polinizacion ?? [];
  if (contratos.length) {
    out.push(
      `POLINIZACIÓN (${contratos.length} contratos):\n${[...contratos]
        .sort((a, b) => ms(b.fechaInicio) - ms(a.fechaInicio))
        .slice(0, 12)
        .map((c) => `- ${c.cliente?.nombre ?? 's/n'}: ${c.cultivo}, ${c.cantidadColmenas} colmenas${c.colmenasAsignadas?.length ? ` (${c.colmenasAsignadas.map(cod).join(', ')})` : ''}, ${dia(c.fechaInicio)} a ${dia(c.fechaFin)}, ${c.ubicacion || 's/ubicación'}, total ${soles(c.total)}, estado ${c.estado}`)
        .join('\n')}`
    );
  } else out.push('POLINIZACIÓN: sin contratos registrados.');

  const trans = d.transfers ?? [];
  if (trans.length) {
    out.push(
      `TRANSFERENCIAS (últimas ${Math.min(trans.length, 8)} de ${trans.length}):\n${trans
        .slice(0, 8)
        .map((t) => `- ${dia(t.fecha)} ${t.tipo.replace(/_/g, ' ')}: ${t.entidadCodigo}${t.desdeApiarioNombre || t.hastaApiarioNombre ? ` (${t.desdeApiarioNombre ?? '—'} → ${t.hastaApiarioNombre ?? '—'})` : ''}${t.motivo ? `, ${t.motivo.slice(0, 60)}` : ''}`)
        .join('\n')}`
    );
  }

  out.push('FUERA DE ESTE CONTEXTO (no los ves): pedidos de la tienda y carrito. Si preguntan por ellos, dilo claro y no inventes datos.');

  const notas = [...(d.cuadernoEntries ?? [])].sort((a, b) => ms(b.date) - ms(a.date)).slice(0, 6);
  if (notas.length) {
    out.push(`CUADERNO (últimas notas):\n${notas.map((n) => `- ${dia(n.date)}: ${n.text.replace(/\s+/g, ' ').slice(0, 200)}`).join('\n')}`);
  }

  const w = ((d.weather as { data?: unknown } | null)?.data ?? d.weather) as
    | {
        current?: { temperature?: number; humidity?: number; windSpeed?: number; precipitation?: number };
        daily?: Array<{ date: string; tempMax: number; tempMin: number; precipitationProbability: number }>;
      }
    | null
    | undefined;
  if (w?.current && typeof w.current.temperature === 'number') {
    const pron = (w.daily ?? [])
      .slice(0, 4)
      .map((x) => `${dia(x.date)} ${Math.round(x.tempMin)}–${Math.round(x.tempMax)}°C, lluvia ${Math.round(x.precipitationProbability)}%`)
      .join('; ');
    out.push(
      `CLIMA: ahora ${Math.round(w.current.temperature)}°C, humedad ${Math.round(num(w.current.humidity))}%, viento ${Math.round(
        num(w.current.windSpeed)
      )} km/h.${pron ? ` Pronóstico: ${pron}` : ''}`
    );
  }

  const texto = out.join('\n\n');
  return texto.length > MAX_CHARS ? `${texto.slice(0, MAX_CHARS)}\n…(resumen recortado)` : texto;
}

