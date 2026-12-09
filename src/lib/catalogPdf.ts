import { productImageSrc } from './fotos';


import { jsPDF } from 'jspdf';
import { STORE_MACROS, type StoreProduct } from '../types/store';
import { esPrecioConsultar, formatSoles } from '../types/store';

export const CATALOG_COLS = 4;
export const CATALOG_ROWS = 6;
export const CATALOG_PER_PAGE = CATALOG_COLS * CATALOG_ROWS;

export interface CatalogMetrics {
  pageW: number;
  pageH: number;
  margin: number;
  headerH: number;
  footerH: number;
  gridX: number;
  gridY: number;
  gridW: number;
  gridH: number;
  cellW: number;
  cellH: number;
  cols: number;
  rows: number;
}

const PAGE_W = 210;
const PAGE_H = 297;
const MARGIN = 10;
const HEADER_H = 22;
const FOOTER_H = 10;

export const CATALOG_METRICS: CatalogMetrics = (() => {
  const gridW = PAGE_W - MARGIN * 2;
  const gridH = PAGE_H - MARGIN - HEADER_H - FOOTER_H - MARGIN;
  return {
    pageW: PAGE_W,
    pageH: PAGE_H,
    margin: MARGIN,
    headerH: HEADER_H,
    footerH: FOOTER_H,
    gridX: MARGIN,
    gridY: MARGIN + HEADER_H,
    gridW,
    gridH,
    cellW: gridW / CATALOG_COLS,
    cellH: gridH / CATALOG_ROWS,
    cols: CATALOG_COLS,
    rows: CATALOG_ROWS,
  };
})();

export const CATALOG_ROWS_SECTION = CATALOG_ROWS - 1;

export const CATALOG_PER_PAGE_SECTION = CATALOG_COLS * CATALOG_ROWS_SECTION;

export const CATALOG_SECTION_BAND_H = 17;

export const CATALOG_CHROME = {
  logo: 13,
  logoTop: 1,
  gap: 4,
  nameY: 6.4,
  taglineY: 11,
  docY: 6,
  dateY: 10.6,
  headerRuleDY: 4,
  footerRuleDY: -2.5,
  footerTextDY: 3.5,
} as const;

export interface CatalogBandBox {
  top: number;
  titleY: number;
  metaY: number;
  ruleY: number;
}

export function catalogBandBox(m: CatalogMetrics, abre: boolean): CatalogBandBox {
  if (abre) {
    const top = m.gridY - CATALOG_SECTION_BAND_H;
    return { top, titleY: top + 9.8, metaY: top + 9.1, ruleY: top + 12.8 };
  }
  return { top: m.gridY - 4, titleY: m.gridY - 1.1, metaY: m.gridY - 1.1, ruleY: 0 };
}

export const CATALOG_COVER = {
  bg: '#FCF8F1',
  frame: 12,
  frame2: 14.6,
  bracket: 17.8,
  bracketArm: 7,
  topRuleY: 26,
  plateCx: 105,
  plateCy: 64,
  logo: 38,
  nameY: 105,
  taglineY: 112,
  ornamentY: 122,
  titleY: 136,
  dateY: 146,
  resumenY: 154,

  noteRuleY: 208,
  noteY: 216,
  footRuleY: 271,
  footY: 279,
  nameW: 152,
  noteW: 150,

  nameTopY: 85,
  nameBottomY: 109,

  nameTwoLineMax: 16,
  nameGap: 8,
} as const;

export const CATALOG_SECTION_METRICS: CatalogMetrics = (() => {
  const base = CATALOG_METRICS;
  const gridH = base.gridH - CATALOG_SECTION_BAND_H;
  return {
    ...base,
    gridY: base.gridY + CATALOG_SECTION_BAND_H,
    gridH,
    cellH: gridH / CATALOG_ROWS_SECTION,
    rows: CATALOG_ROWS_SECTION,
  };
})();

export const CATALOG_CELL_PAD = 2.2;

export const CATALOG_THUMB_H = 19;
export const CATALOG_THUMB_H_STOCK = 15;

const PRINT_DPI = 300;

const printPx = (mm: number): number => Math.ceil(((mm / 25.4) * PRINT_DPI) / 32) * 32;

export interface CatalogPdfOptions {
  mostrarPrecios: boolean;
  mostrarStock: boolean;
}

export const CATALOG_DEFAULT_OPTIONS: CatalogPdfOptions = {
  mostrarPrecios: true,
  mostrarStock: false,
};

export interface CatalogPdfBranding {
  nombreEmpresa: string;
  logoUrl?: string;
  primario?: string;
  secundario?: string;
  ubicacion?: string;
  tagline?: string;
  fecha?: Date;
}

const HONEY = '#D9A94F';
const DEEP = '#B57E1C';
const INK: readonly [number, number, number] = [26, 20, 13];
const TEXT_DARK: readonly [number, number, number] = [52, 47, 40];
const TEXT_MUTED: readonly [number, number, number] = [122, 113, 99];

const RULE_RGB: readonly [number, number, number] = [226, 216, 197];
export const CATALOG_RULE_COLOR = '#E2D8C5';

export const CATALOG_TEXTOS = {
  notaCierre:
    'Documento de referencia: confirma precios, disponibilidad y plazos de entrega antes de cerrar tu pedido.',
  notaRail: 'Pedidos al por mayor, transporte y pedidos personalizados: consúltanos.',
} as const;

export const CATALOG_TAGLINE = 'Miel & Productos Naturales';
const DEFAULT_COMPANY = 'Apiarios Carrión';
const DEFAULT_LOCATION = 'Huaraz · Perú';

const WIN_ANSI_EXTRA = new Set([
  '\u0192', '\u2013', '\u2014', '\u2018', '\u2019', '\u201a', '\u201c', '\u201d', '\u201e',
  '\u2020', '\u2021', '\u2022', '\u2026', '\u2030', '\u2039', '\u203a', '\u20ac', '\u2122',
  '\u0152', '\u0153', '\u0160', '\u0161', '\u0178', '\u017d', '\u017e', '\u02c6', '\u02dc',
]);

const SUSTITUCIONES: Record<string, string> = {
  '\u2010': '-', '\u2011': '-', '\u2012': '-', '\u2015': '\u2014', '\u2212': '-',
  '\u00a0': ' ', '\u2007': ' ', '\u2009': ' ', '\u202f': ' ', '\u200b': '', '\ufeff': '',
  '\u00ad': '', '\u00ab': '"', '\u00bb': '"', '\u201e': '"', '\u201a': "'",
  '\u2190': '<', '\u2192': '>', '\u25a0': '\u25aa', '\u25cf': '\u2022', '\u2028': ' ', '\u2029': ' ',
  '\ufffd': '',
};

export function textoPdf(s: string | null | undefined): string {
  if (!s) return '';
  let out = '';
  for (const ch of s.normalize('NFC')) {
    const rep = SUSTITUCIONES[ch];
    if (rep !== undefined) {
      out += rep;
      continue;
    }
    const cp = ch.codePointAt(0) ?? 0;
    if (cp <= 0xff || WIN_ANSI_EXTRA.has(ch)) out += ch;
  }
  return out.replace(/\s+/g, ' ').trim();
}

const AVANCE_BOLD: Record<string, number> = {
  ' ': 0.278, '!': 0.333, '"': 0.474, '&': 0.722, "'": 0.238, '(': 0.333, ')': 0.333,
  '*': 0.389, ',': 0.278, '-': 0.333, '.': 0.278, '/': 0.278, ':': 0.333, ';': 0.333,
  '?': 0.556, '@': 1.015, '\u00b7': 0.333, '\u2014': 1.0, '\u2013': 0.556, '\u2026': 1.0,
  A: 0.722, B: 0.722, C: 0.722, D: 0.722, E: 0.667, F: 0.611, G: 0.778, H: 0.722,
  I: 0.278, J: 0.556, K: 0.722, L: 0.611, M: 0.833, N: 0.722, O: 0.778, P: 0.667,
  Q: 0.778, R: 0.722, S: 0.667, T: 0.611, U: 0.722, V: 0.667, W: 0.944, X: 0.667,
  Y: 0.667, Z: 0.611,
  a: 0.556, b: 0.611, c: 0.556, d: 0.611, e: 0.556, f: 0.333, g: 0.611, h: 0.611,
  i: 0.278, j: 0.278, k: 0.556, l: 0.278, m: 0.889, n: 0.611, o: 0.611, p: 0.611,
  q: 0.611, r: 0.389, s: 0.556, t: 0.333, u: 0.611, v: 0.556, w: 0.778, x: 0.556,
  y: 0.556, z: 0.5,
  0: 0.556, 1: 0.556, 2: 0.556, 3: 0.556, 4: 0.556, 5: 0.556, 6: 0.556, 7: 0.556,
  8: 0.556, 9: 0.556,
};

export function anchoBold(texto: string, size: number, charSpace = 0): number {
  let em = 0;
  for (const ch of texto.toUpperCase()) em += (AVANCE_BOLD[ch] ?? 0.6) * size + charSpace;
  return (em * 25.4) / 72;
}

export function coverNameSize(nombre: string, maxW = CATALOG_COVER.nameW): number {
  const txt = textoPdf(nombre).toUpperCase();
  let size = 19;
  if (!txt) return size;
  while (size < 34 && anchoBold(txt, size, 0.9) <= maxW) size += 0.5;
  while (size > 12 && anchoBold(txt, size, 0.9) > maxW) size -= 0.5;
  return size;
}

export function coverNameLines(
  nombre: string,
  size: number,
  maxW = CATALOG_COVER.nameW
): string[] {
  const txt = textoPdf(nombre).toUpperCase();
  if (!txt) return [''];
  if (anchoBold(txt, size, 0.9) <= maxW) return [txt];

  const palabras = txt.split(/\s+/).filter(Boolean);
  if (palabras.length < 2) return [txt];

  let mejor: [string, string] | null = null;
  let mejorDelta = Infinity;
  for (let corte = 1; corte < palabras.length; corte += 1) {
    const a = palabras.slice(0, corte).join(' ');
    const b = palabras.slice(corte).join(' ');
    if (anchoBold(a, size, 0.9) > maxW || anchoBold(b, size, 0.9) > maxW) continue;
    const delta = Math.abs(anchoBold(a, size, 0.9) - anchoBold(b, size, 0.9));
    if (delta < mejorDelta) {
      mejorDelta = delta;
      mejor = [a, b];
    }
  }
  return mejor ?? [txt];
}

export function coverNameLayout(nombre: string, maxW = CATALOG_COVER.nameW): {
  size: number;
  lines: string[];
  baselines: number[];
} {
  let size = coverNameSize(nombre, maxW);
  let lines = coverNameLines(nombre, size, maxW);
  if (lines.length > 1) {
    size = Math.min(size, CATALOG_COVER.nameTwoLineMax);
    lines = coverNameLines(nombre, size, maxW);
  }
  if (lines.length === 1) return { size, lines, baselines: [CATALOG_COVER.nameY] };

  const alto = CATALOG_COVER.nameGap;
  const totalAlto = (lines.length - 1) * alto;
  const top = (CATALOG_COVER.nameTopY + CATALOG_COVER.nameBottomY) / 2 - totalAlto / 2;
  return { size, lines, baselines: lines.map((_, i) => top + i * alto) };
}

export function catalogDateLabel(fecha: Date = new Date()): string {
  const d = Number.isNaN(fecha.getTime()) ? new Date() : fecha;
  return d.toLocaleDateString('es-PE', { day: 'numeric', month: 'long', year: 'numeric' });
}

function stampArchivo(fecha: Date): string {
  const d = Number.isNaN(fecha.getTime()) ? new Date() : fecha;
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

function slugEmpresa(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function catalogFileName(branding?: Partial<CatalogPdfBranding> | null): string {
  const empresa = (branding?.nombreEmpresa || DEFAULT_COMPANY).trim();
  return `catalogo-${slugEmpresa(empresa)}-${stampArchivo(branding?.fecha ?? new Date())}.pdf`;
}

export function recorta(s: string, max = 48): string {
  const t = textoPdf(s);
  if (t.length <= max) return t;
  const cut = t.slice(0, max);
  const lastSpace = cut.lastIndexOf(' ');
  return `${cut.slice(0, lastSpace > 0 ? lastSpace : max)}…`;
}

function hexToRgb(hex: string): [number, number, number] {
  const h = (hex || '').trim().replace('#', '');
  const full = h.length === 3 ? h.split('').map((c) => c + c).join('') : h;
  const n = parseInt(full, 16);
  if (!Number.isFinite(n) || full.length !== 6) return [0, 0, 0];
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

const BEE_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120" width="120" height="120">
  <defs>
    <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#F3D78C"/>
      <stop offset=".5" stop-color="#D9A94F"/>
      <stop offset="1" stop-color="#A97A25"/>
    </linearGradient>
  </defs>
  <g fill="none" stroke="url(#g)" stroke-linecap="round" stroke-linejoin="round">
    <path stroke-width="4" d="M42 28 L18 8 L25 31 Z"/>
    <path stroke-width="4" d="M39 37 L10 24 L23 43 Z"/>
    <path stroke-width="3.5" d="M40 45 L18 48 L31 57 Z"/>
    <path stroke-width="4" d="M42 26 L56 21 L64 34 L56 46 L42 46 L36 36 Z"/>
    <path stroke-width="4" d="M62 18 Q74 15 76 27 Q77 36 67 38 Q60 39 59 30 Q58 22 62 18 Z"/>
    <path stroke-width="3.5" d="M66 15 L72 5"/>
    <path stroke-width="3.5" d="M73 17 L81 9"/>
    <path stroke-width="4" d="M38 48 Q27 58 29 74 L31 85 Q44 75 46 59 L46 50"/>
    <path stroke-width="3" d="M32 60 L45 58"/>
    <path stroke-width="3" d="M31 68 L43 66"/>
    <path stroke-width="3" d="M33 76 L40 74"/>
    <path stroke-width="5" d="M86 58 A16 16 0 1 0 86 80"/>
    <path stroke-width="4" d="M60 86 L53 100"/>
    <path stroke-width="4" d="M67 91 L73 100"/>
  </g>
</svg>`;

const rasterCache = new Map<string, string | null>();

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();

    if (!src.startsWith('data:')) {
      img.crossOrigin = 'anonymous';
      img.referrerPolicy = 'no-referrer';
    }
    img.decoding = 'async';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('No se pudo cargar la imagen'));
    img.src = src;
  });
}

async function rasterize(src: string, sizePx: number): Promise<string | null> {
  const clean = (src || '').trim();
  if (!clean || clean === 'data:,') return null;
  const key = `${clean}@${sizePx}`;
  const cached = rasterCache.get(key);
  if (cached !== undefined) return cached;

  let out: string | null = null;
  try {
    const img = await loadImage(clean);
    const w = img.naturalWidth || sizePx;
    const h = img.naturalHeight || sizePx;
    const side = Math.min(w, h);
    const sx = (w - side) / 2;
    const sy = (h - side) / 2;

    const canvas = document.createElement('canvas');
    canvas.width = sizePx;
    canvas.height = sizePx;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D no disponible');
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.fillStyle = '#f7f1e3';
    ctx.fillRect(0, 0, sizePx, sizePx);
    ctx.drawImage(img, sx, sy, side, side, 0, 0, sizePx, sizePx);
    out = canvas.toDataURL('image/jpeg', 0.86);
  } catch {
    out = null;
  }
  rasterCache.set(key, out);
  return out;
}

export const BEE_SVG_URL = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(BEE_SVG)}`;

let cachedBeeLogo: string | null = null;

async function resolveLogoPng(): Promise<string | null> {
  if (cachedBeeLogo) return cachedBeeLogo;
  try {
    const img = await loadImage(BEE_SVG_URL);
    const size = 512;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    ctx.clearRect(0, 0, size, size);
    ctx.drawImage(img, 0, 0, size, size);
    cachedBeeLogo = canvas.toDataURL('image/png');
    return cachedBeeLogo;
  } catch (error) {
    console.warn('[CATALOGO] No se pudo rasterizar el logo de marca:', error);
    return null;
  }
}

export type CatalogBookPage =
  | { kind: 'portada' }
  | { kind: 'prologo' }
  | {
      kind: 'categoria';
      categoria: string;
      productos: StoreProduct[];
      abre: boolean;
      n: number;
      total: number;
    };

function categoriasOrdenadas(products: StoreProduct[]): string[] {
  const presentes = new Set(products.map((p) => p.categoria));
  const conocidas = STORE_MACROS.map((m) => m.nombre).filter((n) => presentes.has(n));
  const extra = [...presentes].filter((n) => !conocidas.includes(n)).sort();
  return [...conocidas, ...extra];
}

export function catalogBookPages(products: StoreProduct[]): CatalogBookPage[] {
  const book: CatalogBookPage[] = [{ kind: 'portada' }, { kind: 'prologo' }];

  for (const categoria of categoriasOrdenadas(products)) {
    const propios = products.filter((p) => p.categoria === categoria);
    const primero = CATALOG_PER_PAGE_SECTION;
    const trozos: StoreProduct[][] = [propios.slice(0, primero)];
    for (let i = primero; i < propios.length; i += CATALOG_PER_PAGE) {
      trozos.push(propios.slice(i, i + CATALOG_PER_PAGE));
    }
    for (const productos of trozos) {
      if (productos.length === 0) continue;
      book.push({
        kind: 'categoria',
        categoria,
        productos,
        abre: productos === trozos[0],
        n: 0,
        total: trozos.length,
      });
    }
  }

  const porCategoria = new Map<string, number>();
  for (const pg of book) {
    if (pg.kind !== 'categoria') continue;
    const n = (porCategoria.get(pg.categoria) ?? 0) + 1;
    porCategoria.set(pg.categoria, n);
    pg.n = n;
  }
  return book;
}

export interface CatalogIndiceEntry {
  categoria: string;
  productos: number;
  pagina: number;
  hojas: number;
}

export function catalogIndice(book: CatalogBookPage[]): CatalogIndiceEntry[] {
  const filas: CatalogIndiceEntry[] = [];
  for (const [i, pg] of book.entries()) {
    if (pg.kind !== 'categoria') continue;
    const previa = filas[filas.length - 1];
    if (previa && previa.categoria === pg.categoria) {
      previa.productos += pg.productos.length;
      continue;
    }
    filas.push({ categoria: pg.categoria, productos: pg.productos.length, pagina: i + 1, hojas: pg.total });
  }
  return filas;
}

function polyPoints(
  cx: number,
  cy: number,
  r: number,
  lados: number,
  giro = -90
): [number, number][] {
  const pts: [number, number][] = [];
  for (let i = 0; i < lados; i += 1) {
    const a = (Math.PI / 180) * ((360 / lados) * i + giro);
    pts.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]);
  }
  return pts;
}

function drawPolygon(
  doc: jsPDF,
  pts: [number, number][],
  lw = 0.3,
  close = true
): void {
  doc.setLineWidth(lw);
  for (let i = 0; i < pts.length - (close ? 0 : 1); i += 1) {
    const [x1, y1] = pts[i];
    const [x2, y2] = pts[(i + 1) % pts.length];
    doc.line(x1, y1, x2, y2);
  }
}

function drawDiamond(doc: jsPDF, cx: number, cy: number, r: number, c: [number, number, number]): void {
  const pts = polyPoints(cx, cy, r, 4, -90);
  doc.setFillColor(c[0], c[1], c[2]);
  for (let i = 0; i < 4; i += 1) {
    const [x1, y1] = pts[i];
    const [x2, y2] = pts[(i + 1) % 4];
    doc.line(x1, y1, x2, y2);
  }
}

function drawPlaceholder(
  doc: jsPDF,
  x: number,
  y: number,
  size: number,
  color: [number, number, number]
): void {
  doc.setFillColor(248, 243, 231);
  doc.rect(x, y, size, size, 'F');
  doc.setDrawColor(color[0], color[1], color[2]);
  drawPolygon(doc, polyPoints(x + size / 2, y + size / 2, size * 0.26, 6), 0.35);
}

function precioLinea(p: StoreProduct): string {
  if (esPrecioConsultar(p)) return 'A consultar';
  return formatSoles(p.precio);
}

interface ResolvedBranding {
  nombre: string;
  tagline: string;
  ubicacion: string;
  honey: [number, number, number];
  deep: [number, number, number];
  fecha: Date;
  pie: string;
}

function resolveBranding(branding?: CatalogPdfBranding | null): ResolvedBranding {
  const nombre = textoPdf(branding?.nombreEmpresa || DEFAULT_COMPANY) || DEFAULT_COMPANY;
  const ubicacion = textoPdf(branding?.ubicacion || DEFAULT_LOCATION) || DEFAULT_LOCATION;
  const tagline = textoPdf(branding?.tagline || CATALOG_TAGLINE) || CATALOG_TAGLINE;
  return {
    nombre,
    tagline,
    ubicacion,
    honey: hexToRgb(branding?.primario || HONEY),
    deep: hexToRgb(branding?.secundario || DEEP),
    fecha: branding?.fecha ?? new Date(),
    pie: `${nombre} · ${tagline} · ${ubicacion}`,
  };
}

function drawHeader(doc: jsPDF, b: ResolvedBranding, logoUrl: string | null): void {
  const { margin, headerH, pageW } = CATALOG_METRICS;
  const C = CATALOG_CHROME;
  const logoSize = C.logo;

  if (logoUrl) {
    doc.addImage(logoUrl, 'PNG', margin, margin + C.logoTop, logoSize, logoSize);
  } else {
    drawPlaceholder(doc, margin, margin + C.logoTop, logoSize, b.honey);
  }

  const textX = margin + logoSize + C.gap;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(15);
  doc.setTextColor(b.deep[0], b.deep[1], b.deep[2]);
  doc.text(recorta(b.nombre.toUpperCase(), 30), textX, margin + C.nameY);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(TEXT_DARK[0], TEXT_DARK[1], TEXT_DARK[2]);
  doc.text(
    recorta(`${b.tagline.toUpperCase()} · ${b.ubicacion.toUpperCase()}`, 54),
    textX,
    margin + C.taglineY
  );

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(b.deep[0], b.deep[1], b.deep[2]);
  doc.text('CATÁLOGO', pageW - margin, margin + C.docY, { align: 'right' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(TEXT_MUTED[0], TEXT_MUTED[1], TEXT_MUTED[2]);
  doc.text(`Fecha: ${catalogDateLabel(b.fecha)}`, pageW - margin, margin + C.dateY, { align: 'right' });

  doc.setDrawColor(b.honey[0], b.honey[1], b.honey[2]);
  doc.setLineWidth(0.5);
  doc.line(margin, margin + headerH - C.headerRuleDY, pageW - margin, margin + headerH - C.headerRuleDY);
}

function drawFooter(doc: jsPDF, b: ResolvedBranding, pageIndex: number, totalPages: number): void {
  const { margin, footerH, pageW, pageH } = CATALOG_METRICS;
  const base = pageH - margin - footerH;
  const y = base + CATALOG_CHROME.footerTextDY;

  doc.setDrawColor(b.honey[0], b.honey[1], b.honey[2]);
  doc.setLineWidth(0.3);
  doc.line(margin, base + CATALOG_CHROME.footerRuleDY, pageW - margin, base + CATALOG_CHROME.footerRuleDY);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.5);
  doc.setTextColor(TEXT_MUTED[0], TEXT_MUTED[1], TEXT_MUTED[2]);
  doc.text(recorta(b.pie, 62), margin, y);
  doc.text(`Página ${pageIndex + 1} de ${totalPages}`, pageW - margin, y, { align: 'right' });
}

function drawArcText(
  doc: jsPDF,
  cx: number,
  cy: number,
  r: number,
  texto: string,
  centro: number,
  size: number,
  color: [number, number, number],
  invertir = false
): void {
  const t = textoPdf(texto).toUpperCase();
  const chars = [...t];
  const charSpace = (size * 0.14 * 25.4) / 72;
  const halfCap = (size * 0.3585 * 25.4) / 72;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(size);
  doc.setTextColor(color[0], color[1], color[2]);

  const anchos = chars.map((c) => doc.getTextWidth(c) + charSpace);
  const total = anchos.reduce((acc, w) => acc + w, 0) / r;

  const dir = invertir ? -1 : 1;
  let a = (centro * Math.PI) / 180 - (dir * total) / 2;

  for (let i = 0; i < chars.length; i += 1) {
    const ang = a + (dir * anchos[i]) / 2 / r;

    const rot = (ang * 180) / Math.PI - (invertir ? 180 : 0);
    const rad = (rot * Math.PI) / 180;
    const px = cx + r * Math.sin(ang);
    const py = cy - r * Math.cos(ang);

    const x = px - halfCap * Math.sin(rad) - (anchos[i] / 2) * Math.cos(rad);
    const y = py + halfCap * Math.cos(rad) - (anchos[i] / 2) * Math.sin(rad);
    doc.text(chars[i], x, y, { angle: -rot, rotationDirection: 0 });
    a += (dir * anchos[i]) / r;
  }
}

function textoCentrado(
  doc: jsPDF,
  txt: string,
  eje: number,
  y: number,
  charSpacePt = 0
): void {
  const cs = (charSpacePt * 25.4) / 72;
  const n = [...txt].length;
  const glifos = doc.getTextWidth(txt);
  const visible = glifos + Math.max(0, n - 1) * cs;
  doc.text(txt, eje - visible / 2, y, { align: 'left', charSpace: cs });
}

function drawCover(
  doc: jsPDF,
  b: ResolvedBranding,
  logoPng: string | null,
  resumen: { total: number; categorias: number }
): void {
  const { pageW, pageH } = CATALOG_METRICS;
  const C = CATALOG_COVER;
  const cx = C.plateCx;

  doc.setFillColor(252, 248, 241);
  doc.rect(0, 0, pageW, pageH, 'F');

  doc.setDrawColor(b.honey[0], b.honey[1], b.honey[2]);
  doc.setLineWidth(0.7);
  doc.rect(C.frame, C.frame, pageW - C.frame * 2, pageH - C.frame * 2, 'S');
  doc.setLineWidth(0.25);
  doc.rect(C.frame2, C.frame2, pageW - C.frame2 * 2, pageH - C.frame2 * 2, 'S');

  doc.setLineWidth(0.6);
  const arms: [number, number, number, number][] = [
    [C.bracket, C.bracket, 1, 1],
    [pageW - C.bracket, C.bracket, -1, 1],
    [C.bracket, pageH - C.bracket, 1, -1],
    [pageW - C.bracket, pageH - C.bracket, -1, -1],
  ];
  for (const [ax, ay, sx, sy] of arms) {
    doc.line(ax, ay, ax + C.bracketArm * sx, ay);
    doc.line(ax, ay, ax, ay + C.bracketArm * sy);
  }

  doc.setLineWidth(0.3);
  doc.line(cx - 34, C.topRuleY, cx - 3, C.topRuleY);
  doc.line(cx + 3, C.topRuleY, cx + 34, C.topRuleY);
  drawDiamond(doc, cx, C.topRuleY, 1.7, b.honey);

  const logoSize = C.logo;
  if (logoPng) {
    doc.addImage(logoPng, 'PNG', C.plateCx - logoSize / 2, C.plateCy - logoSize / 2, logoSize, logoSize);
  } else {
    drawPlaceholder(doc, C.plateCx - logoSize / 2, C.plateCy - logoSize / 2, logoSize, b.honey);
  }

  const nombre = b.nombre.toUpperCase();
  const nombreLayout = coverNameLayout(nombre);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(nombreLayout.size);
  doc.setTextColor(b.deep[0], b.deep[1], b.deep[2]);
  nombreLayout.lines.forEach((linea, i) => {
    textoCentrado(doc, linea, cx, nombreLayout.baselines[i], 0.9);
  });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(TEXT_MUTED[0], TEXT_MUTED[1], TEXT_MUTED[2]);
  textoCentrado(doc, recorta(`${b.tagline} · ${b.ubicacion}`.toUpperCase(), 52), cx, C.taglineY, 0.7);

  doc.setDrawColor(b.honey[0], b.honey[1], b.honey[2]);
  doc.setLineWidth(0.3);
  doc.line(cx - 30, C.ornamentY, cx - 4, C.ornamentY);
  doc.line(cx + 4, C.ornamentY, cx + 30, C.ornamentY);
  drawDiamond(doc, cx, C.ornamentY, 1.6, b.deep);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.setTextColor(TEXT_DARK[0], TEXT_DARK[1], TEXT_DARK[2]);
  textoCentrado(doc, 'CATÁLOGO DE PRODUCTOS', cx, C.titleY, 2.4);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(TEXT_DARK[0], TEXT_DARK[1], TEXT_DARK[2]);
  textoCentrado(doc, catalogDateLabel(b.fecha), cx, C.dateY, 0.4);

  doc.setFontSize(8);
  doc.setTextColor(TEXT_MUTED[0], TEXT_MUTED[1], TEXT_MUTED[2]);
  const plural = resumen.total === 1 ? '' : 's';
  textoCentrado(
    doc,
    recorta(
      `Edición ${b.fecha.getFullYear()} · ${resumen.total} producto${plural} · ${resumen.categorias} familia${resumen.categorias === 1 ? '' : 's'}`,
      60
    ),
    cx,
    C.resumenY,
    0.5
  );

  doc.setDrawColor(b.honey[0], b.honey[1], b.honey[2]);
  doc.setLineWidth(0.3);
  doc.line(cx - 40, C.noteRuleY, cx + 40, C.noteRuleY);
  doc.setFont('helvetica', 'italic');
  doc.setFontSize(7.5);
  doc.setTextColor(TEXT_MUTED[0], TEXT_MUTED[1], TEXT_MUTED[2]);
  const nota = CATALOG_TEXTOS.notaCierre;
  let ny = C.noteY;
  for (const linea of doc.splitTextToSize(nota, C.noteW)) {
    textoCentrado(doc, linea, cx, ny);
    ny += 4;
  }

  doc.setDrawColor(b.honey[0], b.honey[1], b.honey[2]);
  doc.setLineWidth(0.25);
  doc.line(cx - 30, C.footRuleY, cx + 30, C.footRuleY);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(TEXT_MUTED[0], TEXT_MUTED[1], TEXT_MUTED[2]);
  textoCentrado(doc, recorta(`${b.nombre} · ${b.ubicacion}`, 46), cx, C.footY);
}

export const CATALOG_PROLOGUE = {
  eyebrowY: 38,
  titleY: 50,
  ruleY: 55,
  bodyY: 64,
  textW: 134,
  bodySize: 10.5,
  lead: 5.7,
  paraGap: 4.6,
  railRuleX: 150,
  railX: 154,
  railW: 46,
  indexY: 206,
  indexRowH: 8.4,
  indexMaxRows: 5,
} as const;

export function catalogPrologoParrafos(
  nombreEmpresa: string,
  ubicacion: string,
  total: number,
  familias: number
): string[] {
  const nombre = textoPdf(nombreEmpresa) || DEFAULT_COMPANY;
  const firma = textoPdf(ubicacion).split('·')[0].trim() || 'la sierra';
  return [
    `Desde ${firma}, ${nombre} trabaja con la miel y los productos de la colmena como lo que son: el resultado de una estación entera, de una flora concreta y de manos que saben esperar. Este catálogo reúne ${total} producto${total === 1 ? '' : 's'} ordenados en ${familias} familia${familias === 1 ? '' : 's'}.`,
    'Los productos naturales —mieles, polen, propóleo y jalea real— se elaboran de forma artesanal y en su mejor momento, cuando la cosecha es más generosa y la humedad es la correcta. Los equipos y las herramientas están elegidos para durar en el taller: preferimos pocas piezas que se puedan reparar a muchas que haya que sustituir.',
    'El material biológico requiere su tiempo. Por eso lo trabajamos por encargo y por temporada, indicándote la fecha de entrega en cada consulta. No es una demora: es la forma en que la colmena avisa que está lista.',
    'Este documento es una guía de referencia, no un inventario en tiempo real. Los precios y las cantidades disponibles pueden variar; confírmalos con nosotros antes de cerrar un pedido. Para cualquier consulta sobre pedidos al por mayor, transporte o un pedido personalizado, escríbenos. Estaremos encantados de ayudarte.',
  ];
}

function drawPrologue(
  doc: jsPDF,
  b: ResolvedBranding,
  indice: CatalogIndiceEntry[],
  logoPng: string | null,
  totalPages: number
): void {
  const { margin, pageW, gridW } = CATALOG_METRICS;
  const P = CATALOG_PROLOGUE;
  const total = indice.reduce((acc, e) => acc + e.productos, 0);
  const familias = indice.length;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7);
  doc.setTextColor(b.deep[0], b.deep[1], b.deep[2]);
  doc.text('P R E S E N T A C I Ó N', margin, P.eyebrowY, { charSpace: 0.8 });

  doc.setFontSize(24);
  doc.text('Prólogo', margin, P.titleY);

  doc.setDrawColor(b.honey[0], b.honey[1], b.honey[2]);
  doc.setLineWidth(0.3);
  doc.line(margin, P.ruleY, margin + gridW, P.ruleY);
  doc.setLineWidth(0.8);
  doc.line(margin, P.ruleY, margin + 34, P.ruleY);

  const parrafos = catalogPrologoParrafos(b.nombre, b.ubicacion, total, familias);

  const limite = P.indexY - 16;
  let y = P.bodyY;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(P.bodySize);
  doc.setTextColor(TEXT_DARK[0], TEXT_DARK[1], TEXT_DARK[2]);
  for (const p of parrafos) {
    const lineas: string[] = doc.splitTextToSize(textoPdf(p), P.textW);
    lineas.forEach((linea, i) => {
      if (y > limite) return;

      const ultima = i === lineas.length - 1;
      if (ultima || !/\s/.test(linea)) doc.text(linea, margin, y);
      else doc.text(linea, margin, y, { align: 'justify', maxWidth: P.textW });
      y += P.lead;
    });
    y += P.paraGap;
  }

  if (y < limite) {
    y += 4;
    doc.setFont('helvetica', 'bolditalic');
    doc.setFontSize(10);
    doc.setTextColor(b.deep[0], b.deep[1], b.deep[2]);
    doc.text(b.nombre, margin, y);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(TEXT_MUTED[0], TEXT_MUTED[1], TEXT_MUTED[2]);
    doc.text(b.ubicacion, margin, y + 4.4);
  }

  drawPrologueRail(doc, b, total, familias);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7);
  doc.setTextColor(b.deep[0], b.deep[1], b.deep[2]);
  doc.text('Í N D I C E   D E   C O N T E N I D O S', margin, P.indexY, { charSpace: 0.6 });

  const filas = indice.slice(0, P.indexMaxRows);
  const ocultas = indice.length - filas.length;
  let ry = P.indexY + 4;
  for (const fila of [...filas]) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(INK[0], INK[1], INK[2]);
    doc.text(recorta(fila.categoria, 40), margin, ry + 3);

    const plural = fila.productos === 1 ? '' : 's';
    const hojas = fila.hojas > 1 ? ` · ${fila.hojas} páginas` : '';
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(TEXT_MUTED[0], TEXT_MUTED[1], TEXT_MUTED[2]);
    doc.text(`${fila.productos} producto${plural}${hojas} · pág. ${fila.pagina}`, pageW - margin, ry + 3, {
      align: 'right',
    });

    doc.setDrawColor(RULE_RGB[0], RULE_RGB[1], RULE_RGB[2]);
    doc.setLineWidth(0.15);
    doc.line(margin, ry + P.indexRowH - 1.6, margin + gridW, ry + P.indexRowH - 1.6);
    ry += P.indexRowH;
  }
  if (ocultas > 0) {
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(7.5);
    doc.setTextColor(TEXT_MUTED[0], TEXT_MUTED[1], TEXT_MUTED[2]);
    doc.text(`y ${ocultas} familia${ocultas === 1 ? '' : 's'} más`, margin, ry + 3);
  }

  drawHeader(doc, b, logoPng);
  drawFooter(doc, b, 1, totalPages);
}

function drawPrologueRail(
  doc: jsPDF,
  b: ResolvedBranding,
  total: number,
  familias: number
): void {
  const P = CATALOG_PROLOGUE;
  const { x, w } = { x: P.railX, w: P.railW };
  const nota = CATALOG_TEXTOS.notaRail;

  let y = P.bodyY;
  doc.setDrawColor(b.honey[0], b.honey[1], b.honey[2]);
  doc.setLineWidth(0.25);
  doc.line(P.railRuleX, P.bodyY - 4, P.railRuleX, P.indexY - 14);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.5);
  doc.setTextColor(b.deep[0], b.deep[1], b.deep[2]);
  doc.text('E N   E S T E   C A T Á L O G O', x, y, { charSpace: 0.4 });
  doc.setLineWidth(0.5);
  doc.line(x, y + 2.6, x + 18, y + 2.6);
  y += 10;

  const datos: [string, string][] = [
    ['Productos', String(total)],
    ['Familias', String(familias)],
    ['Edición', String(b.fecha.getFullYear())],
  ];
  for (const [label, valor] of datos) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.5);
    doc.setTextColor(TEXT_MUTED[0], TEXT_MUTED[1], TEXT_MUTED[2]);
    doc.text(label.toUpperCase(), x, y, { charSpace: 0.5 });
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.setTextColor(b.deep[0], b.deep[1], b.deep[2]);
    doc.text(valor, x, y + 4.6);
    y += 12.4;
  }

  doc.setDrawColor(RULE_RGB[0], RULE_RGB[1], RULE_RGB[2]);
  doc.setLineWidth(0.2);
  doc.line(x, y - 4, x + w, y - 4);

  doc.setFont('helvetica', 'italic');
  doc.setFontSize(7.5);
  doc.setTextColor(TEXT_DARK[0], TEXT_DARK[1], TEXT_DARK[2]);
  for (const linea of doc.splitTextToSize(textoPdf(nota), w)) {
    doc.text(linea, x, y + 1);
    y += 3.8;
  }

  const oy = Math.max(y + 10, P.indexY - 26);
  const cx = x + w / 2;
  doc.setDrawColor(b.honey[0], b.honey[1], b.honey[2]);
  doc.setLineWidth(0.3);
  doc.line(x + 4, oy, cx - 11, oy);
  doc.line(cx + 11, oy, x + w - 4, oy);
  drawPolygon(doc, polyPoints(cx, oy, 7, 6), 0.45);
  drawDiamond(doc, cx, oy, 1.6, b.deep);
  drawDiamond(doc, cx - 10, oy, 1.1, b.honey);
  drawDiamond(doc, cx + 10, oy, 1.1, b.honey);
}

function drawSectionBand(
  doc: jsPDF,
  b: ResolvedBranding,
  categoria: string,
  cantidad: number,
  pagina: number,
  total: number
): void {
  const { margin, gridW, pageW } = CATALOG_METRICS;
  const box = catalogBandBox(CATALOG_SECTION_METRICS, true);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(20);
  doc.setTextColor(b.deep[0], b.deep[1], b.deep[2]);
  doc.text(recorta(categoria, 34), margin, box.titleY, { charSpace: 0.5 });

  const etiqueta = `${cantidad} producto${cantidad === 1 ? '' : 's'}`;
  const cola =
    total > 1 ? ` · página ${pagina} de ${total}` : '';
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(TEXT_MUTED[0], TEXT_MUTED[1], TEXT_MUTED[2]);
  doc.text(`${etiqueta}${cola}`, pageW - margin, box.metaY, { align: 'right' });

  doc.setDrawColor(b.honey[0], b.honey[1], b.honey[2]);
  doc.setLineWidth(0.5);
  doc.line(margin, box.ruleY, margin + gridW, box.ruleY);
}

function drawContinuationTag(
  doc: jsPDF,
  b: ResolvedBranding,
  categoria: string,
  pagina: number,
  total: number
): void {
  const { margin, pageW } = CATALOG_METRICS;
  const box = catalogBandBox(CATALOG_METRICS, false);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(b.deep[0], b.deep[1], b.deep[2]);
  doc.text(recorta(categoria, 34), margin, box.titleY, { charSpace: 0.4 });

  doc.setFont('helvetica', 'italic');
  doc.setFontSize(7.5);
  doc.setTextColor(TEXT_MUTED[0], TEXT_MUTED[1], TEXT_MUTED[2]);
  doc.text(`continuación · página ${pagina} de ${total}`, pageW - margin, box.metaY, { align: 'right' });
}

function drawGrid(
  doc: jsPDF,
  productos: StoreProduct[],
  m: CatalogMetrics,
  b: ResolvedBranding,
  options: CatalogPdfOptions,
  thumbs: Map<string, string | null>
): void {
  const cols = m.cols;
  const total = productos.length;
  if (total === 0) return;

  const usadas = Math.ceil(total / cols);
  const enUltima = total % cols;
  const anchoUltima = enUltima === 0 ? cols : enUltima;
  const bottom = m.gridY + usadas * m.cellH;

  doc.setDrawColor(RULE_RGB[0], RULE_RGB[1], RULE_RGB[2]);
  doc.setLineWidth(0.15);

  const topUltima = m.gridY + (usadas - 1) * m.cellH;
  for (let c = 0; c < anchoUltima; c += 1) {
    const x = m.gridX + c * m.cellW;
    doc.line(x, enUltima > 0 && c === enUltima ? topUltima : m.gridY, x, bottom);
  }
  doc.line(m.gridX + anchoUltima * m.cellW, m.gridY, m.gridX + anchoUltima * m.cellW, bottom);

  for (let r = 0; r < usadas; r += 1) {
    const y = m.gridY + r * m.cellH;
    const ancho = r === usadas - 1 ? anchoUltima * m.cellW : m.gridW;
    doc.line(m.gridX, y, m.gridX + ancho, y);
  }

  for (let k = 0; k < total; k += 1) {
    const col = k % cols;
    const row = Math.floor(k / cols);
    drawCell(
      doc,
      productos[k],
      m.gridX + col * m.cellW,
      m.gridY + row * m.cellH,
      m.cellW,
      b,
      options,
      thumbs.get(productos[k].id) ?? null
    );
  }
}

function drawCell(
  doc: jsPDF,
  p: StoreProduct,
  x: number,
  y: number,
  cellW: number,
  b: ResolvedBranding,
  options: CatalogPdfOptions,
  thumb: string | null
): void {
  const innerW = cellW - CATALOG_CELL_PAD * 2;

  const imgH = options.mostrarStock ? CATALOG_THUMB_H_STOCK : CATALOG_THUMB_H;
  const imgW = Math.min(imgH, innerW);
  const imgX = x + (cellW - imgW) / 2;
  const imgY = y + 2;

  if (thumb) {
    doc.addImage(thumb, 'JPEG', imgX, imgY, imgW, imgH);
  } else {
    drawPlaceholder(doc, imgX, imgY, imgW, b.honey);
  }

  let cursor = imgY + imgH + 2.4;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.8);
  doc.setTextColor(INK[0], INK[1], INK[2]);
  const lines: string[] = doc.splitTextToSize(textoPdf(p.nombre) || 'Producto', innerW);
  const nameLines = lines.slice(0, 2);
  if (lines.length > 2 && nameLines.length === 2) {
    nameLines[1] = `${nameLines[1].replace(/[\s,;.]+$/, '')}…`;
  }
  nameLines.forEach((line: string) => {
    doc.text(line, x + cellW / 2, cursor, { align: 'center' });
    cursor += 3.3;
  });

  if (options.mostrarPrecios) {
    const consultar = esPrecioConsultar(p);
    doc.setFont('helvetica', consultar ? 'italic' : 'bold');
    doc.setFontSize(consultar ? 6.2 : 8);
    doc.setTextColor(consultar ? TEXT_MUTED[0] : b.deep[0], consultar ? TEXT_MUTED[1] : b.deep[1], consultar ? TEXT_MUTED[2] : b.deep[2]);
    doc.text(recorta(precioLinea(p), 22), x + cellW / 2, cursor, { align: 'center' });
    cursor += 4;
  }

  const unidad = textoPdf(p.unidad);
  if (unidad) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6);
    doc.setTextColor(TEXT_MUTED[0], TEXT_MUTED[1], TEXT_MUTED[2]);
    doc.text(recorta(unidad, 26), x + cellW / 2, cursor, { align: 'center' });
    cursor += 3.2;
  }

  if (options.mostrarStock) {
    const sinStock = !p.stock || p.stock <= 0;
    doc.setFont('helvetica', sinStock ? 'bold' : 'normal');
    doc.setFontSize(5.8);
    if (sinStock) {
      doc.setTextColor(178, 70, 48);
    } else {
      doc.setTextColor(106, 122, 88);
    }
    doc.text(sinStock ? 'Agotado' : `Stock: ${p.stock}`, x + cellW / 2, cursor, { align: 'center' });
  }
}

function countInCategory(paginas: Extract<CatalogBookPage, { kind: 'categoria' }>[], categoria: string): number {
  return paginas
    .filter((pg) => pg.categoria === categoria)
    .reduce((acc, pg) => acc + pg.productos.length, 0);
}

export async function buildCatalogDoc(
  products: StoreProduct[],
  branding?: CatalogPdfBranding | null,
  options: CatalogPdfOptions = CATALOG_DEFAULT_OPTIONS
): Promise<{ doc: jsPDF; archivo: string; totalPages: number }> {
  const b = resolveBranding(branding);
  const book = catalogBookPages(products);
  const paginas = book.filter((pg) => pg.kind === 'categoria') as Extract<
    CatalogBookPage,
    { kind: 'categoria' }
  >[];
  if (paginas.length === 0) throw new Error('No hay productos para el catálogo');

  const doc = new jsPDF({ unit: 'mm', format: 'a4', orientation: 'portrait' });
  const totalPages = paginas.length + 2;
  const indice = catalogIndice(book);

  const logoPng = await resolveLogoPng();

  const thumbPx = printPx(options.mostrarStock ? CATALOG_THUMB_H_STOCK : CATALOG_THUMB_H);
  const thumbs = new Map<string, string | null>();
  for (const pg of paginas) {
    for (const p of pg.productos) {
      if (!thumbs.has(p.id)) thumbs.set(p.id, await rasterize(productImageSrc(p.imageUrl), thumbPx));
    }
  }

  drawCover(doc, b, logoPng, {
    total: products.length,
    categorias: indice.length,
  });

  doc.addPage();
  drawPrologue(doc, b, indice, logoPng, totalPages);

  for (let i = 0; i < paginas.length; i += 1) {
    const pg = paginas[i];
    doc.addPage();
    const pageIndex = i + 2;

    const m = pg.abre ? CATALOG_SECTION_METRICS : CATALOG_METRICS;
    if (pg.abre) {
      drawSectionBand(
        doc,
        b,
        pg.categoria,
        pg.total === 1 ? pg.productos.length : countInCategory(paginas, pg.categoria),
        pg.n,
        pg.total
      );
    } else {
      drawContinuationTag(doc, b, pg.categoria, pg.n, pg.total);
    }

    drawGrid(doc, pg.productos, m, b, options, thumbs);
    drawHeader(doc, b, logoPng);
    drawFooter(doc, b, pageIndex, totalPages);
  }

  return {
    doc,
    archivo: catalogFileName({ nombreEmpresa: b.nombre, fecha: b.fecha }),
    totalPages,
  };
}

export async function downloadCatalogPdf(
  products: StoreProduct[],
  branding?: CatalogPdfBranding | null,
  options: CatalogPdfOptions = CATALOG_DEFAULT_OPTIONS
): Promise<string> {
  const { doc, archivo, totalPages } = await buildCatalogDoc(products, branding, options);
  doc.save(archivo);
  console.log(`[CATALOGO] PDF generado: ${archivo} · ${products.length} productos · ${totalPages} página(s)`);
  return archivo;
}
