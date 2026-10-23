// ============================================================
// QR POR LOTES — PDF A4 (jsPDF)
// ============================================================
// Genera una hoja de impresión con varios códigos QR del mismo estilo que
// el modal individual. Cada QR incluye borde dorado, código grande, etiqueta
// y, opcionalmente, apiario. El PDF es apto para imprimir y pegar en cajas.
//
// Todos los textos pasan por la codificación WinAnsi de jspdf para evitar
// caracteres rotos.

import QRCode from 'qrcode';
import { jsPDF } from 'jspdf';
import { enlaceDeEntidad, type QrEntidad, type TipoUnidad } from '../services/qr';

export interface QrPdfItem {
  entidad: QrEntidad;
  tipo: TipoUnidad;
  etiqueta: string;
  apiario?: string;
}

export interface QrPdfOptions {
  /** Nombre del archivo (sin extensión). Si vacío, se usa uno automático. */
  nombreArchivo?: string;
  /** Márgenes laterales/superiores (mm). */
  margen: number;
  /** Espacio entre etiquetas (mm). */
  gap: number;
  /** Ancho de cada etiqueta en mm (por defecto 70 mm). */
  anchoEtiqueta: number;
  /** Alto de cada etiqueta en mm (por defecto 90 mm). */
  altoEtiqueta: number;
  /** Cantidad de columnas por hoja. */
  columnas: number;
  /** Cantidad de filas por hoja. */
  filas: number;
}

export const QR_PDF_DEFAULTS: QrPdfOptions = {
  nombreArchivo: '',
  margen: 10,
  gap: 2,
  anchoEtiqueta: 62,
  altoEtiqueta: 77.5,
  columnas: 3,
  filas: 3,
};

/** Genera la imagen PNG (base64) del QR con el mismo diseño del modal. */
async function generarEtiquetaPng(item: QrPdfItem): Promise<string> {
  const qr = await QRCode.toDataURL(enlaceDeEntidad(item.entidad, item.tipo), {
    margin: 1,
    width: 640,
    errorCorrectionLevel: 'M',
  });
  const img = new Image();
  await new Promise<void>((res, rej) => {
    img.onload = () => res();
    img.onerror = () => rej(new Error('No se pudo generar el QR'));
    img.src = qr;
  });
  const W = 720;
  const H = 900;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d')!;
  g.fillStyle = '#ffffff';
  g.fillRect(0, 0, W, H);
  g.strokeStyle = '#E8A200';
  g.lineWidth = 8;
  g.strokeRect(14, 14, W - 28, H - 28);
  g.drawImage(img, 40, 60, 640, 640);
  g.fillStyle = '#1a1208';
  g.textAlign = 'center';
  g.font = 'bold 120px Arial, sans-serif';
  g.fillText(item.entidad.code, W / 2, 810);
  g.font = '34px Arial, sans-serif';
  g.fillStyle = '#6b5a3a';
  const etiquetaLinea = `${item.etiqueta}${item.entidad.name ? ' · ' + item.entidad.name : ''}`.slice(0, 40);
  g.fillText(etiquetaLinea, W / 2, 855);
  if (item.apiario) {
    g.font = '26px Arial, sans-serif';
    g.fillText(item.apiario.slice(0, 40), W / 2, 62);
  }
  return c.toDataURL('image/png');
}

function nombreArchivoAuto(items: QrPdfItem[]): string {
  if (items.length === 0) return 'qr-lote.pdf';
  const primeros = items.slice(0, 3).map((i) => i.entidad.code.replace(/[^A-Z0-9-]/gi, ''));
  const fecha = new Date().toISOString().slice(0, 10);
  return `qr-lote-${primeros.join('-')}-${fecha}.pdf`;
}

export async function descargarQrLote(items: QrPdfItem[], opciones?: Partial<QrPdfOptions>): Promise<string> {
  if (items.length === 0) throw new Error('No hay códigos QR para imprimir');
  const opts: QrPdfOptions = { ...QR_PDF_DEFAULTS, ...opciones };
  const archivo = opts.nombreArchivo?.trim() || nombreArchivoAuto(items);
  const doc = new jsPDF({ unit: 'mm', format: 'a4', orientation: 'portrait' });

  const pageW = 210;
  const pageH = 297;
  const margen = opts.margen;
  const gap = opts.gap;
  const w = opts.anchoEtiqueta;
  const h = opts.altoEtiqueta;
  const cols = opts.columnas;
  const filas = opts.filas;

  // La cuadrícula completa queda centrada en la hoja.
  const gridW = cols * w + (cols - 1) * gap;
  const gridH = filas * h + (filas - 1) * gap;
  const x0 = Math.max(margen, (pageW - gridW) / 2);
  const y0 = Math.max(margen, (pageH - gridH) / 2);

  let x = x0;
  let y = y0;
  let col = 0;
  let fila = 0;

  for (let i = 0; i < items.length; i++) {
    const png = await generarEtiquetaPng(items[i]);
    if (col === cols) {
      col = 0;
      fila += 1;
      x = x0;
      y += h + gap;
    }
    if (fila === filas) {
      fila = 0;
      y = y0;
      doc.addPage();
    }
    // Dibuja la imagen centrada en la celda (mantiene relación 720x900)
    doc.addImage(png, 'PNG', x, y, w, h, undefined, 'FAST');
    col += 1;
    x += w + gap;
  }

  doc.save(archivo.endsWith('.pdf') ? archivo : `${archivo}.pdf`);
  return archivo.endsWith('.pdf') ? archivo : `${archivo}.pdf`;
}
