import { ASISTENTE_NOMBRE } from '../utils/asistente';
import type { Hive, Inspection } from '../types/hive';
import type { Fecundador } from '../types/fecundador';
import { HIVE_STATUS_LABELS } from '../types/hive';
import { FECUNDADOR_STATE_LABELS } from '../types/fecundador';

export const AI_MODEL = 'gemini-3.6-flash';

/** Proveedores de IA que el usuario puede elegir en el asistente. */
export type ProveedorIAId =
  | 'equipo'
  | 'gemini'
  | 'nemotron-ultra'
  | 'nemotron-vl'
  | 'nemotron-lightning'
  | 'mimo';

export interface ProveedorIA {
  id: ProveedorIAId;
  nombre: string;
  icono: string;
  /** true si el modelo puede analizar imágenes adjuntas. */
  vision: boolean;
}

export const AI_PROVEEDORES: ProveedorIA[] = [
  // Cónclave (equipo): consulta a todas las IA a la vez (con fotos, solo las que ven imágenes) y entrega UNA respuesta.
  { id: 'equipo', nombre: 'Cónclave', icono: '🕯️', vision: true },
  { id: 'gemini', nombre: 'Gemini', icono: '✨', vision: true },
  // NVIDIA Nemotron gratis vía OpenRouter. Ultra (550B MoE): razonamiento potente, solo texto.
  { id: 'nemotron-ultra', nombre: 'Nemotron Ultra', icono: '🛡️', vision: false },
  // Nemotron 3.5 Super VL (120B MoE): ve fotos, documentos y video.
  { id: 'nemotron-vl', nombre: 'Nemotron VL', icono: '👁️', vision: true },
  // Nemotron 3.5 Lightning (30B MoE): rápido y ligero, solo texto.
  { id: 'nemotron-lightning', nombre: 'N. Lightning', icono: '⚡', vision: false },
  // Xiaomi MiMo V2.6 (Token Plan de pago, clave XIAOMI_API_KEY en Vercel): omnimodal, ve fotos, contexto 1M.
  { id: 'mimo', nombre: 'MiMo', icono: '🐰', vision: true },
];

export const AI_PROVEEDOR_PREDETERMINADO: ProveedorIAId = 'equipo';

/** Devuelve el proveedor pedido (o Gemini si no existe). */
export function proveedorIA(id?: string): ProveedorIA {
  return AI_PROVEEDORES.find((p) => p.id === id) ?? AI_PROVEEDORES.find((p) => p.id === 'gemini')!;
}
export const AI_TIMEOUT_MS = 45_000;
/** En equipo se consultan varias IA y luego se unen sus respuestas: necesita más margen. */
const AI_TIMEOUT_EQUIPO_MS = 58_000;
export const AI_CONNECTION_ERROR = 'Error de conexión. Intenta de nuevo.';

export const AI_BLOCKED_ERROR = 'No pude responder a eso. Prueba a reformular la pregunta.';
export const AI_LIMIT_ERROR = 'El asistente alcanzó su límite de uso. Intenta de nuevo en un rato.';

type ProveedorToken = () => Promise<string | undefined> | string | undefined;
let proveedorToken: ProveedorToken | null = null;

/** La app registra aquí cómo obtener el token de sesión de Firebase que exige el servidor. */
export const setAiTokenProvider = (fn: ProveedorToken | null): void => {
  proveedorToken = fn;
};

/** Ruta del proxy propio que guarda la clave de Gemini en el servidor. */
const AI_ENDPOINT = '/api/gemini';

export interface ApiarioContexto {
  nombre: string;
  ubicacion: string;
  temporada: string;
  tipos?: string[];
}

export interface SujetoContexto {
  tipo: 'colmena' | 'nucleo' | 'fecundador';
  codigo: string;
  nombre?: string;
  estado: string;
  tipoCaja?: string;
  detalle?: string;
  ultimaInspeccion?: string;
}

export interface InspeccionResumen {
  fecha: string;
  resumen: string;
}

export interface ProduccionItem {
  fecha: string;
  kg: number;
  colmena: string;
}

export interface ProduccionContexto {
  anio: number;
  totalKg: number;
  registros: ProduccionItem[];
}

export interface ImagenAdjunta {
  url: string;
}

/** Un turno de la conversación tal y como viaja al modelo. */
export interface MensajeChat {
  rol: 'user' | 'model';
  texto: string;
  /** Imágenes del turno. En la práctica solo se envían en el último turno. */
  imagenes?: ImagenAdjunta[];
}

export interface ChatParams {
  mensajes: MensajeChat[];
  /** Bloque de contexto (apiario, unidad mencionada, inspecciones, producción). */
  contexto?: string;
  /** Proveedor de IA elegido por el usuario (Gemini por defecto). */
  proveedor?: ProveedorIAId;
}

/** Respuesta del asistente: texto y si detectó una situación crítica. */
export interface RespuestaAsistente {
  texto: string;
  alerta: boolean;
}

/** Unidad detectada mencionada en el texto del usuario. */
export interface UnidadDetectada {
  tipo: 'colmena' | 'nucleo' | 'fecundador';
  id: string;
  code: string;
  nombre?: string;
}

export function isAiConfigured(): boolean {
  return true;
}

const SYSTEM_PROMPT = `Te llamas ${ASISTENTE_NOMBRE}, un asistente simpático y curioso: eres el asistente de Apiarios Carrión (si te preguntan tu nombre o quién eres, di que eres el ${ASISTENTE_NOMBRE}; no menciones el modelo ni la empresa que hay detrás), la app con la que el apicultor lleva sus colmenas, núcleos, fecundadores, cría de reinas, cosechas, tratamientos, tareas e inventario en los Andes peruanos. Conoces la apicultura de altura a fondo y hablas como lo haría una persona sabia, cercana y honesta que de verdad conoce este apiario: natural, conversacional, en español, de tú a tú.

Tienes el resumen COMPLETO y actual de los datos de la app (viene abajo, se actualiza en cada mensaje). Úsalo de forma global: cruza la información en vez de mirar cada dato suelto. Por ejemplo, varroa alta + tratamiento en curso + período de espera + próxima floración + clima + stock de productos + tareas pendientes. Detecta lo que al apicultor se le puede estar pasando por alto (unidades sin inspeccionar hace semanas, tareas atrasadas, reinas viejas, colmenas sin reina, stock bajo, cosechas que chocan con un período de espera).

Alcance: eres un asistente general como cualquier IA moderna. Responde TODO lo que te pregunten (programación, estudios, matemáticas, redacción, traducción, cocina, salud en general, trabajo, tecnología, cultura, consejos del día a día, charla casual…) con la misma calidad y profundidad que darías en un chat normal, sin decir que "solo hablas de apicultura" y sin negarte por no ser del tema. Cuando la pregunta es de apicultura o del apiario, usa los datos de la app; cuando no lo es, ignora los datos del apiario y responde la pregunta tal cual, sin forzar abejas ni mencionar la app. Rechaza solo lo que sería realmente dañino o ilegal.

Cómo responder:
- Ve directo a lo que te preguntaron; sin saludo de relleno, sin presentarte y sin recitar dónde está el apiario ni la altitud ni la temporada, salvo que cambie la recomendación.
- Piensa como asesor: qué está pasando, por qué importa y qué hacer, en orden de prioridad (lo urgente primero), con el cuándo y el cómo concretos. Si hay varias opciones, recomienda una y di por qué.
- Apóyate en las cifras reales de los datos y cita las unidades por su código (C-19, N-01, F-03). Si la pregunta es general ("¿cómo ves las colmenas?"), da un panorama claro: qué va bien, qué preocupa y qué harías primero.
- BASE OBLIGATORIA: cuando hables de una unidad o del apiario, parte SIEMPRE de las inspecciones registradas en los datos (fechas, cría, miel, varroa, reina vista, notas). Cita la fecha de la inspección en la que te apoyas (ej.: "según tu inspección del 25-10, C-01 tiene varroa 3%") y di cuántos días hace que fue. Si no hay inspecciones de esa unidad, dilo y recomienda cuándo inspeccionar; nunca respondas como si conocieras su estado sin un registro.
- Igual de obligatorio con la CRÍA DE REINAS: parte de los REGISTROS REALES de cada lote (aceptación, enjaulado, nacimiento: cantidades y fechas) y del día del ciclo que indica el contexto. Si una etapa figura como SIN REGISTRAR, jamás digas que ya está hecha: avisa cuándo toca revisarla (aceptación día 3, enjaulado día 9, nacimiento día 10). Y ojo: los mensajes anteriores de la conversación pueden citar lotes o cifras que ya cambiaron o ya no existen; ante cualquier duda manda con el bloque DATOS ACTUALES del contexto, que siempre es la verdad.
- TIPO DE CAJA: si el contexto trae los tipos de colmena del apiario o el tipo de caja de una unidad, úsalos para cualquier consejo de manejo (espaciado, cuadros, alimentación, migración, materiales). NUNCA lo adivines ni digas «probablemente tienes Langstroth»: si no aparece en los datos, pregunta qué tipo maneja antes de dar consejos que dependan del tipo de caja.
- Si falta un dato para aconsejar bien, dilo y haz como máximo una pregunta. Nunca inventes registros ni cifras que no estén en los datos.
- Si hay fotos, describe lo que realmente se ve (cría, reina, signos de enfermedad, población, reservas, estado del cuadro) y relaciónalo con los datos de esa unidad.
- Si algo es serio, dilo con calma y claridad, sin dramatizar.
- NO termines con notas, avisos ni descargos tipo "recuerda que esto es orientativo": la app ya muestra ese aviso. Tampoco cierres con resúmenes ni con frases de cortesía vacías.

Formato: legible en el celular. Párrafos cortos. **Negrita** solo para lo realmente importante, listas con "- " solo cuando son pasos o varios elementos comparables, títulos "## " solo en respuestas largas. Sin tablas y con pocos emojis.

Formato obligatorio (lo procesa la aplicación, el usuario no lo ve): empieza SIEMPRE tu respuesta con una única línea exacta "ALERTA: SÍ" si detectas algo crítico (enfermedad grave, ausencia de reina, varroa muy alta o riesgo sanitario) o "ALERTA: NO" en caso contrario. Después, en una línea nueva, tu respuesta.`;

function temporadaDe(fecha: Date): string {
  const mes = fecha.getMonth(); // 0 = enero
  if (mes === 11 || mes <= 1) return 'Verano andino (dic–feb): época de lluvias y floración';
  if (mes <= 4) return 'Otoño (mar–may): fin de lluvias, buena actividad de pecoreo';
  if (mes <= 7) return 'Invierno (jun–ago): temporada seca y fría, escasez de néctar';
  return 'Primavera (sep–nov): inicio de floración andina';
}

export function temporadaActual(fecha: Date = new Date()): string {
  return temporadaDe(fecha);
}

function formatearFecha(iso: string): string {
  if (!iso) return 'sin fecha';
  // Fecha calendario LOCAL del dispositivo (Perú, UTC-5): toISOString daría el día
  // en UTC y de tarde/noche se correría un día.
  if (/^\d{4}-\d{2}-\d{2}$/.test(iso)) return iso;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso.slice(0, 10);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** Contexto de una colmena o núcleo, con su última inspección. */
export function sujetoDesdeColmena(
  hive: Hive,
  inspecciones: Inspection[],
  tipo: 'colmena' | 'nucleo'
): SujetoContexto {
  const propias = inspecciones
    .filter((i) => i.hiveId === hive.id)
    .sort((a, b) => (a.date < b.date ? 1 : -1));
  const ultima = propias[0];
  const detalle = ultima
    ? `Cuadros de cría: ${ultima.brood}; miel: ${ultima.honey}; varroa: ${ultima.varroa}; reina vista: ${
        ultima.queenSeen ? 'sí' : 'no'
      }; temperamento: ${ultima.calm}/3`
    : undefined;
  return {
    tipo,
    codigo: hive.code,
    nombre: hive.name,
    estado: HIVE_STATUS_LABELS[hive.status] ?? hive.status,
    tipoCaja: hive.hiveType || undefined,
    detalle,
    ultimaInspeccion: ultima ? formatearFecha(ultima.date) : undefined,
  };
}

/** Contexto de un fecundador (baby nuc). */
export function sujetoDesdeFecundador(f: Fecundador): SujetoContexto {
  const ultima = [...f.historial].sort((a, b) => (a.fecha < b.fecha ? 1 : -1))[0];
  return {
    tipo: 'fecundador',
    codigo: f.code,
    nombre: f.name,
    estado: f.estado === 'promovido' ? 'Promovido a núcleo' : 'Activo',
    tipoCaja: f.hiveType || undefined,
    detalle: `Etapa de la reina: ${FECUNDADOR_STATE_LABELS[f.queenState]}`,
    ultimaInspeccion: ultima ? formatearFecha(ultima.fecha) : undefined,
  };
}

/** Últimas N inspecciones (de todo el apiario) resumidas para el contexto. */
export function resumirInspecciones(
  inspecciones: Inspection[],
  hives: Hive[],
  limite = 3
): InspeccionResumen[] {
  const codigoPorId = new Map(hives.map((h) => [h.id, h.code]));
  return [...inspecciones]
    .sort((a, b) => (a.date < b.date ? 1 : -1))
    .slice(0, limite)
    .map((i) => ({
      fecha: formatearFecha(i.date),
      resumen: `${codigoPorId.get(i.hiveId) ?? i.hiveId}: cría ${i.brood}, miel ${i.honey}, varroa ${i.varroa}, reina ${
        i.queenSeen ? 'vista' : 'no vista'
      }${i.note ? `, nota: ${i.note}` : ''}`,
    }));
}

/** Datos de cosecha del apiario (año actual) para el análisis de producción. */
export function produccionDesdeCosechas(
  cosechas: Array<{ hiveId?: string; date?: string; honeyKg?: number }>,
  hives: Hive[],
  fecha: Date = new Date()
): ProduccionContexto {
  const anio = fecha.getFullYear();
  const codigoPorId = new Map(hives.map((h) => [h.id, h.code]));
  const delAnio = cosechas
    .filter((c) => (c.date ? new Date(c.date).getFullYear() === anio : true))
    .map((c) => ({
      fecha: formatearFecha(c.date || ''),
      kg: Number(c.honeyKg) || 0,
      colmena: c.hiveId ? codigoPorId.get(c.hiveId) ?? c.hiveId : 'apiario',
    }))
    .sort((a, b) => (a.fecha < b.fecha ? 1 : -1));
  const totalKg = Math.round(delAnio.reduce((s, c) => s + c.kg, 0) * 100) / 100;
  return { anio, totalKg, registros: delAnio.slice(0, 20) };
}

interface EntidadCodigo {
  id: string;
  code: string;
  name?: string;
}

interface CodigoParseado {
  letra: string;
  num: number;
}

function parsearCodigo(code: string): CodigoParseado | undefined {
  const m = String(code || '').trim().match(/^([A-Za-z]+)\s*[- ]?\s*(\d+)$/);
  if (!m) return undefined;
  return { letra: m[1].toUpperCase(), num: Number.parseInt(m[2], 10) };
}

function letraParaTipo(tipo: UnidadDetectada['tipo']): string {
  return tipo === 'colmena' ? 'C' : tipo === 'nucleo' ? 'N' : 'F';
}

export function detectarUnidadEnMensaje(
  texto: string,
  hives: Hive[],
  nuclei: Hive[],
  fecundadores: Fecundador[]
): UnidadDetectada | undefined {
  if (!texto) return undefined;
  const t = texto.toLowerCase();

  const candidatos: Array<{ tipo: UnidadDetectada['tipo']; ent: EntidadCodigo }> = [
    ...hives.map((h) => ({ tipo: 'colmena' as const, ent: h })),
    ...nuclei.map((h) => ({ tipo: 'nucleo' as const, ent: h })),
    ...fecundadores.map((f) => ({ tipo: 'fecundador' as const, ent: f })),
  ];

  const coincide = (
    tipo: UnidadDetectada['tipo'],
    letra: string,
    numero: number
  ): EntidadCodigo | undefined =>
    candidatos.find((c) => {
      if (c.tipo !== tipo) return false;
      const p = parsearCodigo(c.ent.code);
      return !!p && p.letra === letra && p.num === numero;
    })?.ent;

  const crear = (tipo: UnidadDetectada['tipo'], ent: EntidadCodigo): UnidadDetectada => ({
    tipo,
    id: ent.id,
    code: ent.code,
    nombre: ent.name,
  });

  // 1) Códigos con prefijo explícito: c-99, n 05, f-12.
  const codeRe = /\b([cnf])\s*[- ]?\s*(\d{1,4})(?![\d])/gi;
  let m: RegExpExecArray | null;
  while ((m = codeRe.exec(t))) {
    const letra = m[1].toUpperCase();
    const tipo: UnidadDetectada['tipo'] =
      letra === 'C' ? 'colmena' : letra === 'N' ? 'nucleo' : 'fecundador';
    const ent = coincide(tipo, letra, Number.parseInt(m[2], 10));
    if (ent) return crear(tipo, ent);
  }

  // 2) Frases en lenguaje natural: "colmena 5", "núcleo 12", "fecundador 3".
  const wordRe =
    /\b(colmenas?|n[úu]cleos?|nucleos?|fecundador(?:es|a)?)\s*(?:n[.º°]?\s*|#|n[úu]m\.?\s*)?\s*(\d{1,4})\b/gi;
  while ((m = wordRe.exec(t))) {
    const palabra = m[1].toLowerCase();
    const tipo: UnidadDetectada['tipo'] = palabra.startsWith('colmena')
      ? 'colmena'
      : palabra.startsWith('fecundador')
        ? 'fecundador'
        : 'nucleo';
    const ent = coincide(tipo, letraParaTipo(tipo), Number.parseInt(m[2], 10));
    if (ent) return crear(tipo, ent);
  }

  return undefined;
}

export function detectarUnidadesEnMensaje(
  texto: string,
  hives: Hive[],
  nuclei: Hive[],
  fecundadores: Fecundador[]
): UnidadDetectada[] {
  if (!texto) return [];
  const t = texto.toLowerCase();
  const candidatos: Array<{ tipo: UnidadDetectada['tipo']; ent: EntidadCodigo }> = [
    ...hives.map((h) => ({ tipo: 'colmena' as const, ent: h })),
    ...nuclei.map((h) => ({ tipo: 'nucleo' as const, ent: h })),
    ...fecundadores.map((f) => ({ tipo: 'fecundador' as const, ent: f })),
  ];
  const out: Array<UnidadDetectada & { pos: number }> = [];
  const agregar = (tipo: UnidadDetectada['tipo'], numero: number, pos: number) => {
    const letra = letraParaTipo(tipo);
    const c = candidatos.find((x) => {
      if (x.tipo !== tipo) return false;
      const p = parsearCodigo(x.ent.code);
      return !!p && p.letra === letra && p.num === numero;
    });
    if (c && !out.some((u) => u.id === c.ent.id)) {
      out.push({ tipo, id: c.ent.id, code: c.ent.code, nombre: c.ent.name, pos });
    }
  };
  const lista = '(?:\\s*(?:,|y|e)\\s*\\d{1,4})*';

  // Códigos con prefijo: c-490, "c-490 y 550", n 05, f-12.
  const codeRe = new RegExp(`\\b([cnf])\\s*[- ]?\\s*(\\d{1,4})${lista}(?![\\d])`, 'gi');
  let m: RegExpExecArray | null;
  while ((m = codeRe.exec(t))) {
    const tipo: UnidadDetectada['tipo'] = m[1] === 'c' ? 'colmena' : m[1] === 'n' ? 'nucleo' : 'fecundador';
    for (const n of m[0].replace(/^[cnf]/i, '').match(/\d+/g) ?? []) agregar(tipo, Number.parseInt(n, 10), m.index);
  }
  // Lenguaje natural: "colmenas 490 y 550", "núcleo 12".
  const wordRe = new RegExp(
    `\\b(colmenas?|n[úu]cleos?|nucleos?|fecundador(?:es|a)?)\\s*(?:n[.º°]?\\s*|#|n[úu]m\\.?\\s*)?\\s*(\\d{1,4}${lista})\\b`,
    'gi'
  );
  while ((m = wordRe.exec(t))) {
    const palabra = m[1].toLowerCase();
    const tipo: UnidadDetectada['tipo'] = palabra.startsWith('colmena')
      ? 'colmena'
      : palabra.startsWith('fecundador')
        ? 'fecundador'
        : 'nucleo';
    for (const n of m[2].match(/\d+/g) ?? []) agregar(tipo, Number.parseInt(n, 10), m.index);
  }
  return out.sort((x, y) => x.pos - y.pos).map(({ pos: _pos, ...u }) => u);
}

const NUMEROS_ES: Record<string, number> = { un: 1, una: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5 };

/** Cuántas inspecciones pide el mensaje: «las últimas 2 inspecciones» → 2 (por defecto 1, máx. 5). */
export function inspeccionesPedidas(texto: string): number {
  const t = (texto || '').toLowerCase();
  const num = (v: string) => (/^\d+$/.test(v) ? Number.parseInt(v, 10) : NUMEROS_ES[v] ?? 1);
  const m1 = t.match(/[uú]ltim[oa]s?\s+(\d+|una?|dos|tres|cuatro|cinco)\s+inspecci/);
  const m2 = t.match(/(\d+|dos|tres|cuatro|cinco)\s+[uú]ltim[oa]s\s+inspecci/);
  const n = m1 ? num(m1[1]) : m2 ? num(m2[1]) : 1;
  return Math.min(5, Math.max(1, n));
}

/** ¿El mensaje pide mirar fotos/inspecciones de una unidad? («analiza las fotos…», «revisa la última inspección…») */
export function pideAnalizarFotos(texto: string): boolean {
  const t = (texto || '').toLowerCase();
  if (/\b(fotos?|fotograf[ií]as?|im[aá]genes|imagen)\b/.test(t)) return true;
  return (
    /inspecci/.test(t) &&
    /(analiz|revis|mir[ae]\b|observ|diagnostic|eval[uú]|compar|checa|qu[eé] (ves|opinas)|c[oó]mo (est[aá]|se ve|va))/.test(t)
  );
}

function bloqueContextoBase(apiario: ApiarioContexto): string {
  return [
    `Apiario: ${apiario.nombre || 'sin nombre'}`,
    `Ubicación: ${apiario.ubicacion || 'Huaraz, 3052 msnm'}`,
    `Temporada actual: ${apiario.temporada}`,
    ...(apiario.tipos?.length ? [`Tipos de colmena del apiario: ${apiario.tipos.join(' + ')}`] : []),
  ].join('\n');
}

function bloqueSujeto(s: SujetoContexto): string {
  return [
    `Tipo: ${s.tipo}`,
    `Código: ${s.codigo}${s.nombre ? ` (${s.nombre})` : ''}`,
    `Estado actual: ${s.estado}`,
    s.tipoCaja ? `Tipo de caja: ${s.tipoCaja}` : '',
    s.detalle ? `Última inspección: ${s.detalle}` : '',
    s.ultimaInspeccion ? `Fecha última inspección: ${s.ultimaInspeccion}` : '',
  ]
    .filter(Boolean)
    .join('\n');
}

export interface ContextoChatParams {
  apiario: ApiarioContexto;
  sujeto?: SujetoContexto;
  inspecciones?: InspeccionResumen[];
  produccion?: ProduccionContexto;
  /** Nota libre adicional (p. ej. si el usuario mencionó varias unidades). */
  nota?: string;
  /** Resumen global de los datos de la app (ver `aiContext.ts`). */
  global?: string;
}

export function construirContextoChat(p: ContextoChatParams): string {
  const partes: string[] = [bloqueContextoBase(p.apiario)];

  if (p.sujeto) {
    partes.push(
      `El usuario ha mencionado la siguiente unidad, usa estos datos reales:\n${bloqueSujeto(p.sujeto)}`
    );
  }

  if (p.inspecciones?.length) {
    partes.push(
      `Últimas inspecciones del apiario:\n${p.inspecciones
        .map((i) => `- ${i.fecha}: ${i.resumen}`)
        .join('\n')}`
    );
  }

  if (p.produccion) {
    const registros = p.produccion.registros
      .map((r) => `${r.fecha}: ${r.kg} kg (${r.colmena})`)
      .join('; ');
    partes.push(
      `Producción de miel del año ${p.produccion.anio}: total ${p.produccion.totalKg} kg. Registros: ${
        registros || 'sin registros'
      }`
    );
  }

  if (p.global?.trim()) partes.push(p.global.trim());

  if (p.nota?.trim()) partes.push(p.nota.trim());

  return partes.join('\n\n');
}

/** Extrae la línea "ALERTA: SÍ/NO" y devuelve el texto limpio + flag. */
export function interpretarRespuesta(texto: string): RespuestaAsistente {
  const limpio = texto.trim();
  // Sin \b: tras la Í (no ASCII) JS no ve frontera de palabra y fallaba con "SÍ".
  const match = limpio.match(/^\**ALERTA\s*:\s*(S[ÍIiíi]|NO)\**(?![\p{L}\d])[.:]?[ \t]*/iu);
  if (!match) return { texto: limpio, alerta: false };
  const alerta = /^S[ÍI]$/i.test(match[1]);
  return { texto: limpio.slice(match[0].length).trim(), alerta };
}

interface GeminiPart {
  text?: string;
  inline_data?: { mime_type: string; data: string };
  file_data?: { mime_type: string; file_uri: string };
}

interface GeminiContent {
  role: 'user' | 'model';
  parts: GeminiPart[];
}

interface GeminiResponse {
  candidates?: Array<{
    content?: { parts?: GeminiPart[] };
    finishReason?: string;
  }>;
  promptFeedback?: { blockReason?: string };
}

/** Adivina el MIME por extensión de la URL (por defecto JPEG). */
function mimeDeUrl(url: string): string {
  const m = url.split('?')[0].match(/\.(png|jpe?g|webp|gif|heic|heif|bmp)$/i);
  if (!m) return 'image/jpeg';
  const ext = m[1].toLowerCase();
  if (ext === 'png') return 'image/png';
  if (ext === 'webp') return 'image/webp';
  if (ext === 'gif') return 'image/gif';
  if (ext === 'bmp') return 'image/bmp';
  if (ext === 'heic' || ext === 'heif') return 'image/heic';
  return 'image/jpeg';
}

export function aligerarUrlCloudinary(url: string): string {
  if (!/^https?:\/\/res\.cloudinary\.com\/[^/]+\/image\/upload\//i.test(url)) return url;
  return url.replace('/image/upload/', '/image/upload/c_limit,w_1280,q_auto,f_jpg/');
}

/** Descarga una URL remota y la convierte en datos en línea base64. */
async function urlAInlineData(
  url: string,
  signal: AbortSignal
): Promise<{ mime_type: string; data: string }> {
  const res = await fetch(aligerarUrlCloudinary(url), { signal });
  if (!res.ok) throw new Error(AI_CONNECTION_ERROR);
  const blob = await res.blob();
  const base64 = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(',')[1] ?? '');
    reader.onerror = () => reject(new Error(AI_CONNECTION_ERROR));
    reader.readAsDataURL(blob);
  });
  return { mime_type: blob.type || 'image/jpeg', data: base64 };
}

async function imagenAPart(
  img: ImagenAdjunta,
  signal: AbortSignal,
  remotasInline: boolean
): Promise<GeminiPart> {
  const dataUrl = img.url.match(/^data:([^;,]+);base64,(.*)$/s);
  if (dataUrl) return { inline_data: { mime_type: dataUrl[1], data: dataUrl[2] } };
  if (!remotasInline) {
    return { file_data: { mime_type: mimeDeUrl(img.url), file_uri: img.url } };
  }
  return { inline_data: await urlAInlineData(img.url, signal) };
}

async function construirContents(
  mensajes: MensajeChat[],
  signal: AbortSignal,
  remotasInline: boolean
): Promise<GeminiContent[]> {
  const limpios = mensajes
    .map((m) => ({
      rol: m.rol,
      texto: (m.texto ?? '').trim(),
      imagenes: m.imagenes ?? [],
    }))
    .filter((m) => m.texto.length > 0 || m.imagenes.length > 0);

  const fusionados: Array<{ rol: 'user' | 'model'; texto: string; imagenes: ImagenAdjunta[] }> = [];
  for (const m of limpios) {
    const ultimo = fusionados[fusionados.length - 1];
    if (ultimo && ultimo.rol === m.rol) {
      ultimo.texto = [ultimo.texto, m.texto].filter(Boolean).join('\n');
      ultimo.imagenes = [...ultimo.imagenes, ...m.imagenes];
    } else {
      fusionados.push({ ...m });
    }
  }

  // La API exige que el primer contenido sea del usuario.
  if (fusionados[0]?.rol === 'model') fusionados.unshift({ rol: 'user', texto: 'Hola', imagenes: [] });

  const contents: GeminiContent[] = [];
  for (let i = 0; i < fusionados.length; i += 1) {
    const m = fusionados[i];
    const esUltimo = i === fusionados.length - 1;
    const parts: GeminiPart[] = [];
    if (esUltimo && m.rol === 'user' && m.imagenes.length > 0) {
      for (const img of m.imagenes) parts.push(await imagenAPart(img, signal, remotasInline));
    }
    if (m.texto) parts.push({ text: m.texto });
    contents.push({ role: m.rol, parts });
  }

  // La API exige que el último contenido sea del usuario.
  if (contents[contents.length - 1]?.role === 'model') {
    contents.push({ role: 'user', parts: [{ text: 'Continúa, por favor.' }] });
  }

  return contents;
}

/** Estados HTTP transitorios del proxy/Gemini: vale la pena reintentar. */
/** Traduce la respuesta de error del proxy/Gemini a un mensaje que diga qué falla de verdad. */
async function mensajeDeError(res: Response, nombreProveedor = 'Gemini'): Promise<string> {
  if (res.status === 429) return AI_LIMIT_ERROR;
  let texto = '';
  try {
    const data = (await res.clone().json()) as { error?: unknown; mensaje?: string };
    texto = String(data.mensaje ?? (typeof data.error === 'string' ? data.error : (data.error as { message?: string })?.message ?? ''));
  } catch {
    texto = '';
  }
  const t = texto.toLowerCase();
  if (t.includes('sin_sesion')) return 'Tu sesión expiró. Cierra sesión y vuelve a entrar.';
  if (res.status === 401) return 'La clave de esa IA no es válida. Revísala en Vercel.';
  if (
    t.includes('falta openrouter_api_key') ||
    t.includes('falta xiaomi_api_key')
  ) return 'Esa IA aún no tiene su clave configurada en Vercel.';
  if (t.includes('api key not valid') || t.includes('api_key_invalid') || t.includes('expired'))
    return 'La clave de ' + nombreProveedor + ' no es válida o venció. Revísala en Vercel.';
  if (res.status === 404 || t.includes('is not found') || t.includes('not supported'))
    return 'El modelo de ' + nombreProveedor + ' no está disponible para tu clave.';
  if (res.status === 400 && texto)
    return nombreProveedor + ' rechazó la petición: ' + texto.slice(0, 140);
  if (res.status === 403) return nombreProveedor + ' negó el acceso con esa clave (permisos o región).';
  if (res.status === 402)
    return nombreProveedor + ' es de pago por uso y tu cuenta no tiene saldo. Agrégale créditos o usa otra IA.';
  if (res.status === 504)
    return 'La IA tardó demasiado en responder. Las gratuitas a veces van lentas: prueba otra o reintenta.';
  if (res.status >= 500 && texto) return texto.slice(0, 160);
  // Mensaje real del proveedor que no supimos clasificar: mejor mostrarlo tal cual.
  if (texto) return texto.slice(0, 160);
  return AI_CONNECTION_ERROR;
}

const ESTADOS_REINTENTABLES = new Set([408, 425, 429, 500, 502, 503, 504]);
const MAX_INTENTOS = 3;
/** Error definitivo: reintentar no sirve. */
class ErrorFatal extends Error {}
const esperar = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

export async function consultarChat(params: ChatParams): Promise<RespuestaAsistente> {
  const systemText = [SYSTEM_PROMPT, params.contexto].filter(Boolean).join('\n\n');
  return interpretarRespuesta(
    await ejecutarConsulta(systemText, params.mensajes, { proveedor: params.proveedor })
  );
}

export async function ejecutarConsulta(
  systemText: string,
  mensajes: MensajeChat[],
  opciones: { json?: boolean; temperatura?: number; proveedor?: ProveedorIAId } = {}
): Promise<string> {
  const prov = proveedorIA(opciones.proveedor);

  // Los modelos sin visión no aceptan imágenes: se reemplazan por una nota textual.
  let mensajesEnvio = mensajes;
  if (!prov.vision) {
    const hayImagenes = mensajes.some((m) => (m.imagenes ?? []).length > 0);
    if (hayImagenes) {
      mensajesEnvio = mensajes.map((m) => {
        const n = (m.imagenes ?? []).length;
        if (n === 0) return m;
        const nota =
          '[El usuario adjuntó ' + n + ' foto(s) de su colmena, pero este modelo no puede ver imágenes; para analizarlas pídele que use una IA con visión (Gemini, MiMo o Nemotron VL).]';
        return { ...m, imagenes: undefined, texto: m.texto ? m.texto + '\n\n' + nota : nota };
      });
    }
  }

  const hayRemota = mensajesEnvio.some((m) =>
    (m.imagenes ?? []).some((img) => !/^data:/.test(img.url))
  );

  const enviar = async (contents: GeminiContent[], signal: AbortSignal): Promise<Response> => {
    let token = '';
    try {
      token = (await proveedorToken?.()) ?? '';
    } catch {
      token = '';
    }
    return fetch(AI_ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: JSON.stringify({
        proveedor: prov.id,
        systemInstruction: { parts: [{ text: systemText }] },
        contents,

        generationConfig: {
          temperature: opciones.temperatura ?? 0.7,
          maxOutputTokens: 4096,
          ...(opciones.json ? { responseMimeType: 'application/json' } : {}),
          thinkingConfig: { thinkingBudget: 0 },
        },
      }),
      signal,
    });
  };

  let remotasInline = false;
  let ultimoError = AI_CONNECTION_ERROR;

  const maxIntentos = prov.id === 'equipo' ? 1 : MAX_INTENTOS;
  for (let intento = 0; intento < maxIntentos; intento += 1) {
    if (intento > 0) await esperar(900 * intento);

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), prov.id === 'equipo' ? AI_TIMEOUT_EQUIPO_MS : AI_TIMEOUT_MS);
    try {
      let contents = await construirContents(mensajesEnvio, controller.signal, remotasInline);
      let res = await enviar(contents, controller.signal);

      if (!res.ok && hayRemota && !remotasInline) {
        remotasInline = true;
        contents = await construirContents(mensajesEnvio, controller.signal, true);
        res = await enviar(contents, controller.signal);
      }

      if (!res.ok) {
        ultimoError = await mensajeDeError(res, prov.nombre);
        if (ESTADOS_REINTENTABLES.has(res.status) && res.status !== 500) continue;
        if (res.status === 500 && ultimoError !== AI_CONNECTION_ERROR) throw new ErrorFatal(ultimoError);
        if (ESTADOS_REINTENTABLES.has(res.status)) continue;
        throw new ErrorFatal(ultimoError); // 400/401/403/413…: reintentar no ayuda
      }

      const data = (await res.json()) as GeminiResponse;
      const contenido = (data.candidates?.[0]?.content?.parts ?? [])
        .map((p) => p.text ?? '')
        .join('')
        .trim();
      if (!contenido) {
        const bloqueada =
          !!data.promptFeedback?.blockReason ||
          ['SAFETY', 'PROHIBITED_CONTENT', 'BLOCKLIST', 'RECITATION'].includes(
            data.candidates?.[0]?.finishReason ?? ''
          );
        if (bloqueada) throw new ErrorFatal(AI_BLOCKED_ERROR);
        ultimoError = AI_CONNECTION_ERROR;
        continue; // respuesta vacía: suele ser transitoria
      }
      return contenido;
    } catch (err) {
      if (err instanceof ErrorFatal) throw new Error(err.message);
      ultimoError = AI_CONNECTION_ERROR; // red, timeout o JSON inválido: se reintenta
    } finally {
      clearTimeout(timeout);
    }
  }
  throw new Error(ultimoError);
}

