// Modal "Generar QR / Imprimir" de una colmena, núcleo o fecundador.
import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import QRCode from 'qrcode';
import { Download, Printer, X } from 'lucide-react';
import { backdropVariants, modalVariants } from '../lib/motion';
import { useScrollLock } from '../hooks/useScrollLock';
import { enlaceDeEntidad, type QrEntidad, type TipoUnidad } from '../services/qr';
import Portal from './Portal';

interface Props {
  unidad: QrEntidad | null;
  tipo: TipoUnidad; // "Colmena" | "Núcleo" | "Fecundador"
  etiqueta: string;
  apiario?: string;
  onCerrar: () => void;
}

/** Imagen lista para pegar en la caja: QR + código grande + nombre del apiario. */
async function componerEtiqueta(
  unidad: QrEntidad,
  tipo: TipoUnidad,
  etiqueta: string,
  apiario?: string
): Promise<string> {
  const qr = await QRCode.toDataURL(enlaceDeEntidad(unidad, tipo), {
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
  g.fillText(unidad.code, W / 2, 810);
  g.font = '34px Arial, sans-serif';
  g.fillStyle = '#6b5a3a';
  g.fillText(`${etiqueta}${unidad.name ? ' · ' + unidad.name : ''}`.slice(0, 40), W / 2, 855);
  if (apiario) {
    g.font = '26px Arial, sans-serif';
    g.fillText(apiario.slice(0, 40), W / 2, 62);
  }
  return c.toDataURL('image/png');
}

export default function QrUnidadModal({ unidad, tipo, etiqueta, apiario, onCerrar }: Props) {
  useScrollLock(!!unidad);
  const [src, setSrc] = useState<string>('');
  const [error, setError] = useState('');

  useEffect(() => {
    let vivo = true;
    setSrc('');
    setError('');
    if (!unidad) return;
    componerEtiqueta(unidad, tipo, etiqueta, apiario)
      .then((u) => vivo && setSrc(u))
      .catch((e: Error) => vivo && setError(e.message));
    return () => {
      vivo = false;
    };
  }, [unidad, tipo, etiqueta, apiario]);

  const descargar = () => {
    if (!unidad || !src) return;
    const a = document.createElement('a');
    a.href = src;
    a.download = `qr-${unidad.code}.png`;
    document.body.appendChild(a);
    a.click();
    a.remove();
  };

  const imprimir = () => {
    if (!src || !unidad) return;
    const w = window.open('', '_blank', 'width=600,height=760');
    if (!w) {
      descargar();
      return;
    }
    w.document.write(
      `<!doctype html><title>QR ${unidad.code}</title><style>body{margin:0;display:flex;justify-content:center}img{width:min(100%,520px)}@page{margin:10mm}</style><img src="${src}" onload="setTimeout(()=>{print();},150)">`
    );
    w.document.close();
  };

  return (
    <Portal>
    <AnimatePresence>
      {unidad && (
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
            <div
              className="card pointer-events-auto flex max-h-[90dvh] w-full max-w-sm flex-col overflow-hidden shadow-2xl"
              role="dialog"
              aria-label={`Código QR de ${unidad.code}`}
            >
              <div className="flex items-center justify-between border-b border-line px-5 py-4">
                <div className="min-w-0">
                  <h3 className="font-display text-xl font-bold text-cream">Código QR</h3>
                  <p className="truncate text-xs text-husk">
                    {etiqueta} {unidad.code} · pégalo en la caja
                  </p>
                </div>
                <button
                  onClick={onCerrar}
                  aria-label="Cerrar"
                  className="flex h-9 w-9 items-center justify-center rounded-xl border border-line bg-ink text-husk hover:text-cream"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <div className="overflow-y-auto overscroll-contain px-5 py-4">
                <div className="mx-auto flex aspect-[4/5] w-full max-w-[260px] items-center justify-center overflow-hidden rounded-xl bg-white">
                  {src ? (
                    <img src={src} alt={`QR de ${unidad.code}`} className="h-full w-full object-contain" />
                  ) : error ? (
                    <p className="px-4 text-center text-sm text-red-600">{error}</p>
                  ) : (
                    <span className="h-6 w-6 animate-spin rounded-full border-2 border-honey border-t-transparent" />
                  )}
                </div>
                <p className="mt-3 text-center text-xs text-husk">
                  Al escanearlo desde «Escanear QR» (o con la cámara del celular) se abre la ficha de {unidad.code} con
                  los datos actualizados.
                </p>
              </div>
              <div className="grid grid-cols-2 gap-2 border-t border-line px-5 py-4">
                <button
                  onClick={descargar}
                  disabled={!src}
                  className="flex items-center justify-center gap-2 rounded-xl border border-line bg-ink px-3 py-2.5 text-sm font-semibold text-cream hover:border-honey/50 disabled:opacity-40"
                >
                  <Download className="h-4 w-4" /> Descargar
                </button>
                <button
                  onClick={imprimir}
                  disabled={!src}
                  className="flex items-center justify-center gap-2 rounded-xl bg-honey px-3 py-2.5 text-sm font-bold text-ink hover:bg-honeysoft disabled:opacity-40"
                >
                  <Printer className="h-4 w-4" /> Imprimir
                </button>
              </div>
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
    </Portal>
  );
}
