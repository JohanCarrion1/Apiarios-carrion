// Traductor en vivo ES → EN: recorre el DOM (textos y atributos) y reemplaza con el diccionario.
// Guarda el original de cada nodo para poder volver a español al instante.
import { DICCIONARIO_RAW } from './diccionario';

const SEP = ' => ';
let mapa: Map<string, string> | null = null;

function cargar(): Map<string, string> {
  if (mapa) return mapa;
  mapa = new Map();
  for (const linea of DICCIONARIO_RAW.split('\n')) {
    const i = linea.indexOf(SEP);
    if (i < 1) continue;
    const es = linea.slice(0, i).trim();
    const en = linea.slice(i + SEP.length).trim();
    if (es && en && !mapa.has(es)) mapa.set(es, en);
  }
  return mapa;
}

const MESES: Record<string, string> = {
  enero: 'January', febrero: 'February', marzo: 'March', abril: 'April', mayo: 'May', junio: 'June',
  julio: 'July', agosto: 'August', septiembre: 'September', setiembre: 'September', octubre: 'October',
  noviembre: 'November', diciembre: 'December',
};
const MESES_CORTOS: Record<string, string> = {
  ene: 'Jan', feb: 'Feb', mar: 'Mar', abr: 'Apr', may: 'May', jun: 'Jun', jul: 'Jul', ago: 'Aug',
  sep: 'Sep', sept: 'Sep', set: 'Sep', oct: 'Oct', nov: 'Nov', dic: 'Dec',
};
const DIAS: Record<string, string> = {
  lunes: 'Monday', martes: 'Tuesday', miércoles: 'Wednesday', miercoles: 'Wednesday', jueves: 'Thursday',
  viernes: 'Friday', sábado: 'Saturday', sabado: 'Saturday', domingo: 'Sunday',
  lun: 'Mon', mar: 'Tue', mié: 'Wed', mie: 'Wed', jue: 'Thu', vie: 'Fri', sáb: 'Sat', sab: 'Sat', dom: 'Sun',
};

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** Plurales y frases con números: "3 colmenas" → "3 hives". */
const PATRONES: Array<[RegExp, (m: RegExpMatchArray) => string]> = [
  [/^(\d+(?:[.,]\d+)?)\s*colmenas?$/i, (m) => `${m[1]} ${Number(m[1]) === 1 ? 'hive' : 'hives'}`],
  [/^(\d+)\s*núcleos?$/i, (m) => `${m[1]} ${Number(m[1]) === 1 ? 'nuc' : 'nucs'}`],
  [/^(\d+)\s*apiarios?$/i, (m) => `${m[1]} ${Number(m[1]) === 1 ? 'apiary' : 'apiaries'}`],
  [/^(\d+)\s*días?$/i, (m) => `${m[1]} ${Number(m[1]) === 1 ? 'day' : 'days'}`],
  [/^(\d+)\s*semanas?$/i, (m) => `${m[1]} ${Number(m[1]) === 1 ? 'week' : 'weeks'}`],
  [/^(\d+)\s*meses$/i, (m) => `${m[1]} months`],
  [/^(\d+)\s*años?$/i, (m) => `${m[1]} ${Number(m[1]) === 1 ? 'year' : 'years'}`],
  [/^(\d+)\s*fotos?$/i, (m) => `${m[1]} ${Number(m[1]) === 1 ? 'photo' : 'photos'}`],
  [/^(\d+)\s*celdas?$/i, (m) => `${m[1]} ${Number(m[1]) === 1 ? 'cell' : 'cells'}`],
  [/^(\d+)\s*cuadros?$/i, (m) => `${m[1]} ${Number(m[1]) === 1 ? 'frame' : 'frames'}`],
  [/^(\d+)\s*alzas?$/i, (m) => `${m[1]} ${Number(m[1]) === 1 ? 'super' : 'supers'}`],
  [/^(\d+)\s*lotes?$/i, (m) => `${m[1]} ${Number(m[1]) === 1 ? 'batch' : 'batches'}`],
  [/^(\d+)\s*tareas?$/i, (m) => `${m[1]} ${Number(m[1]) === 1 ? 'task' : 'tasks'}`],
  [/^(\d+)\s*eventos?$/i, (m) => `${m[1]} ${Number(m[1]) === 1 ? 'event' : 'events'}`],
  [/^(\d+)\s*inspecci(?:ón|ones)$/i, (m) => `${m[1]} ${Number(m[1]) === 1 ? 'inspection' : 'inspections'}`],
  [/^(\d+)\s*cosechas?$/i, (m) => `${m[1]} ${Number(m[1]) === 1 ? 'harvest' : 'harvests'}`],
  [/^(\d+)\s*reinas?$/i, (m) => `${m[1]} ${Number(m[1]) === 1 ? 'queen' : 'queens'}`],
  [/^(\d+)\s*registros?$/i, (m) => `${m[1]} ${Number(m[1]) === 1 ? 'record' : 'records'}`],
  [/^hace\s+(\d+)\s*min$/i, (m) => `${m[1]} min ago`],
  [/^hace\s+(\d+)\s*h$/i, (m) => `${m[1]} h ago`],
  [/^hace\s+(\d+)\s*días?$/i, (m) => `${m[1]} ${Number(m[1]) === 1 ? 'day' : 'days'} ago`],
  [/^en\s+(\d+)\s*días?$/i, (m) => `in ${m[1]} ${Number(m[1]) === 1 ? 'day' : 'days'}`],
  [/^Día\s+(\d+)$/i, (m) => `Day ${m[1]}`],
  [/^Semana\s+(\d+)$/i, (m) => `Week ${m[1]}`],
  [/^Lote\s+(.+)$/i, (m) => `Batch ${m[1]}`],
  [/^Hola,?\s+(.+)$/i, (m) => `Hello, ${m[1]}`],
  // Fechas: "14 de octubre de 2026", "14 de oct", "lunes 14 de octubre"
  [/^(?:([a-záéíóú]+),?\s+)?(\d{1,2})\s+de\s+([a-záéíóú]+)(?:\s+de\s+(\d{4}))?$/i, (m) => {
    const mes = MESES[m[3].toLowerCase()] ?? MESES_CORTOS[m[3].toLowerCase().replace('.', '')];
    if (!mes) return m[0];
    const dia = m[1] ? DIAS[m[1].toLowerCase()] : '';
    return `${dia ? dia + ', ' : ''}${mes} ${m[2]}${m[4] ? ', ' + m[4] : ''}`;
  }],
  // "14 oct 2026", "14 oct", "14 oct."
  [/^(\d{1,2})\s+([a-záéíóú]{3,4})\.?(?:\s+(\d{4}))?(,?\s+\d{1,2}:\d{2})?$/i, (m) => {
    const mes = MESES_CORTOS[m[2].toLowerCase()];
    if (!mes) return m[0];
    return `${mes} ${m[1]}${m[3] ? ', ' + m[3] : ''}${m[4] ?? ''}`;
  }],
  // "octubre 2026", "octubre de 2026"
  [/^([a-záéíóú]+)\s+(?:de\s+)?(\d{4})$/i, (m) => {
    const mes = MESES[m[1].toLowerCase()];
    return mes ? `${mes} ${m[2]}` : m[0];
  }],
  // "lunes 14 de octubre"
  [/^([a-záéíóú]+)\s+(\d{1,2})\s+de\s+([a-záéíóú]+)$/i, (m) => {
    const dia = DIAS[m[1].toLowerCase()]; const mes = MESES[m[3].toLowerCase()];
    return dia && mes ? `${dia}, ${mes} ${m[2]}` : m[0];
  }],
];

function traducirExacto(t: string): string | null {
  const d = cargar();
  const directo = d.get(t);
  if (directo) return directo;
  const bajo = d.get(cap(t.toLowerCase()));
  if (bajo && /^[A-ZÁÉÍÓÚÑ\s·\-—]+$/.test(t)) return bajo.toUpperCase();
  for (const [re, f] of PATRONES) {
    const m = t.match(re);
    if (m) {
      const r = f(m);
      if (r !== t) return r;
    }
  }
  return null;
}

/** Traduce un texto; conserva espacios de los bordes y puntuación final (: * … ! . ?). */
export function traducirTexto(texto: string): string {
  if (!texto || !/[A-Za-zÁÉÍÓÚáéíóúñÑ]/.test(texto)) return texto;
  const lead = texto.match(/^\s*/)![0];
  const trail = texto.match(/\s*$/)![0];
  const core = texto.slice(lead.length, texto.length - trail.length);
  if (!core) return texto;

  let r = traducirExacto(core);
  if (r == null) {
    // Quitar puntuación final y reintentar
    const m = core.match(/^(.*?)([:*…!?.]+)$/s);
    if (m) {
      const x = traducirExacto(m[1].trim());
      if (x != null) r = x + m[2];
    }
  }
  if (r == null) {
    // Partes separadas por " · ", " — ", " | " o saltos de línea
    const partes = core.split(/(\s·\s|\s—\s|\s\|\s|\n)/);
    if (partes.length > 1) {
      let alguno = false;
      const out = partes.map((p, i) => {
        if (i % 2 === 1) return p;
        const x = traducirExacto(p.trim());
        if (x != null) { alguno = true; return p.replace(p.trim(), x); }
        return p;
      });
      if (alguno) r = out.join('');
    }
  }
  if (r == null) {
    // Emoji / símbolo delante: "🌸 Floración"
    const m = core.match(/^([^A-Za-zÁÉÍÓÚáéíóúñÑ0-9]+)\s*(.+)$/s);
    if (m) {
      const x = traducirExacto(m[2].trim());
      if (x != null) r = `${m[1]} ${x}`.replace(/\s+/g, ' ');
    }
  }
  if (r == null) {
    // Prefijo con número: "3 Colmenas saludables"
    const m = core.match(/^(\d+(?:[.,]\d+)?\s*(?:%|kg|g|S\/)?)\s+(.+)$/);
    if (m) {
      const x = traducirExacto(m[2].trim());
      if (x != null) r = `${m[1]} ${x}`;
    }
  }
  return r == null ? texto : lead + r + trail;
}

const ATRIBUTOS = ['placeholder', 'title', 'aria-label', 'alt'];
const IGNORAR = new Set(['SCRIPT', 'STYLE', 'NOSCRIPT', 'CODE', 'PRE', 'TEXTAREA']);

// Originales para poder revertir
const origTexto = new WeakMap<Text, string>();
const origAttr = new WeakMap<Element, Record<string, string>>();
const tocados = new Set<Text>();
const tocadosEl = new Set<Element>();

function omitido(el: Element | null): boolean {
  for (let e = el; e; e = e.parentElement) {
    if (IGNORAR.has(e.tagName) || e.hasAttribute('data-no-translate') || e.getAttribute('translate') === 'no') return true;
  }
  return false;
}

function podar() {
  if (tocados.size < 4000) return;
  for (const n of tocados) if (!n.isConnected) tocados.delete(n);
  for (const e of tocadosEl) if (!e.isConnected) tocadosEl.delete(e);
}

function traducirNodoTexto(n: Text) {
  const v = n.nodeValue ?? '';
  if (omitido(n.parentElement)) return;
  const nuevo = traducirTexto(v);
  if (nuevo !== v) {
    if (!origTexto.has(n)) { origTexto.set(n, v); tocados.add(n); }
    n.nodeValue = nuevo;
  }
}

function traducirAtributos(el: Element) {
  if (omitido(el)) return;
  for (const a of ATRIBUTOS) {
    const v = el.getAttribute(a);
    if (!v) continue;
    const nuevo = traducirTexto(v);
    if (nuevo !== v) {
      let o = origAttr.get(el);
      if (!o) { o = {}; origAttr.set(el, o); tocadosEl.add(el); }
      if (!(a in o)) o[a] = v;
      el.setAttribute(a, nuevo);
    }
  }
  if (el instanceof HTMLInputElement && (el.type === 'button' || el.type === 'submit') && el.value) {
    const nuevo = traducirTexto(el.value);
    if (nuevo !== el.value) el.value = nuevo;
  }
}

function recorrer(raiz: Node) {
  if (raiz.nodeType === Node.TEXT_NODE) { traducirNodoTexto(raiz as Text); return; }
  if (raiz.nodeType !== Node.ELEMENT_NODE) return;
  const el = raiz as Element;
  traducirAtributos(el);
  const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
  let n: Node | null = w.nextNode();
  while (n) {
    if (n.nodeType === Node.TEXT_NODE) traducirNodoTexto(n as Text);
    else traducirAtributos(n as Element);
    n = w.nextNode();
  }
}

let observador: MutationObserver | null = null;
let titulo: string | null = null;

export function activarTraduccion() {
  if (observador || typeof document === 'undefined') return;
  recorrer(document.body);
  if (titulo == null) titulo = document.title;
  const t = traducirTexto(document.title);
  if (t !== document.title) document.title = t;
  observador = new MutationObserver((muts) => {
    observador?.disconnect();
    podar();
    try {
      for (const m of muts) {
        if (m.type === 'characterData') recorrer(m.target);
        else if (m.type === 'attributes') traducirAtributos(m.target as Element);
        else m.addedNodes.forEach((n) => recorrer(n));
      }
    } finally {
      observador?.observe(document.body, OPCIONES);
    }
  });
  observador.observe(document.body, OPCIONES);
}

const OPCIONES: MutationObserverInit = {
  childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ATRIBUTOS,
};

export function desactivarTraduccion() {
  observador?.disconnect();
  observador = null;
  for (const n of tocados) {
    const o = origTexto.get(n);
    if (o != null) n.nodeValue = o;
  }
  tocados.clear();
  for (const el of tocadosEl) {
    const o = origAttr.get(el);
    if (o) for (const [a, v] of Object.entries(o)) el.setAttribute(a, v);
  }
  tocadosEl.clear();
  if (titulo != null) { document.title = titulo; titulo = null; }
}
