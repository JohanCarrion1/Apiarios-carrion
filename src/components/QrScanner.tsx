// Escáner de QR de colmenas: cámara en vivo (BarcodeDetector o jsQR) o foto.
import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import jsQR from 'jsqr';
import { ImageIcon, X } from 'lucide-react';
import { backdropVariants, modalVariants } from '../lib/motion';
import { useScrollLock } from '../hooks/useScrollLock';

interface Props {
  abierto: boolean;
  onCerrar: () => void;
  /** Devuelve `true` si el QR era válido (cierra el escáner) o `false` para seguir buscando. */
  onLeido: (texto: string) => boolean;
}

type BarcodeDetectorLike = { detect: (src: CanvasImageSource) => Promise<{ rawValue: string }[]> };

export default function QrScanner({ abierto, onCerrar, onLeido }: Props) {
  useScrollLock(abierto);
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const archivoRef = useRef<HTMLInputElement>(null);
  const ultimoRef = useRef<{ t: string; at: number }>({ t: '', at: 0 });
  const [aviso, setAviso] = useState('');

  useEffect(() => {
    if (!abierto) return;
    let vivo = true;
    let stream: MediaStream | null = null;
    let raf = 0;
    setAviso('');

    const manejar = (texto: string): boolean => {
      const ahora = Date.now();
      // evita repetir el mismo QR inválido varias veces por segundo
      if (ultimoRef.current.t === texto && ahora - ultimoRef.current.at < 2500) return false;
      ultimoRef.current = { t: texto, at: ahora };
      const ok = onLeido(texto);
      if (!ok) setAviso('Ese QR no es de una colmena de este apiario.');
      return ok;
    };

    (async () => {
      if (!navigator.mediaDevices?.getUserMedia) {
        setAviso('Tu navegador no deja usar la cámara aquí. Usa «Subir foto del QR».');
        return;
      }
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: 'environment' } },
          audio: false,
        });
        if (!vivo) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        const v = videoRef.current!;
        v.srcObject = stream;
        await v.play().catch(() => undefined);

        const BD = (window as unknown as { BarcodeDetector?: new (o: { formats: string[] }) => BarcodeDetectorLike })
          .BarcodeDetector;
        const detector = BD ? new BD({ formats: ['qr_code'] }) : null;
        const c = canvasRef.current!;
        const ctx = c.getContext('2d', { willReadFrequently: true })!;

        const tick = async () => {
          if (!vivo) return;
          if (v.readyState >= 2 && v.videoWidth > 0) {
            try {
              let texto = '';
              if (detector) {
                const r = await detector.detect(v);
                texto = r[0]?.rawValue ?? '';
              } else {
                const w = Math.min(640, v.videoWidth);
                const h = Math.round((v.videoHeight / v.videoWidth) * w);
                c.width = w;
                c.height = h;
                ctx.drawImage(v, 0, 0, w, h);
                texto = jsQR(ctx.getImageData(0, 0, w, h).data, w, h)?.data ?? '';
              }
              if (texto && manejar(texto)) return;
            } catch {
              /* un fotograma fallido no detiene el escaneo */
            }
          }
          raf = window.setTimeout(tick, 180) as unknown as number;
        };
        void tick();
      } catch {
        setAviso('No pude abrir la cámara (¿diste permiso?). Puedes subir una foto del QR.');
      }
    })();

    return () => {
      vivo = false;
      window.clearTimeout(raf);
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, [abierto, onLeido]);

  const desdeFoto = async (file: File | undefined) => {
    if (!file) return;
    try {
      const bmp = await createImageBitmap(file);
      const c = document.createElement('canvas');
      const esc = Math.min(1, 1200 / Math.max(bmp.width, bmp.height));
      c.width = Math.round(bmp.width * esc);
      c.height = Math.round(bmp.height * esc);
      const ctx = c.getContext('2d')!;
      ctx.drawImage(bmp, 0, 0, c.width, c.height);
      const r = jsQR(ctx.getImageData(0, 0, c.width, c.height).data, c.width, c.height);
      if (!r) setAviso('No encontré un QR en esa foto. Prueba con otra más cerca y con buena luz.');
      else if (!onLeido(r.data)) setAviso('Ese QR no es de una colmena de este apiario.');
    } catch {
      setAviso('No pude leer esa imagen.');
    }
  };

  return (
    <AnimatePresence>
      {abierto && (
        <>
          <motion.div
            className="fixed inset-0 z-[60] bg-black/80 backdrop-blur-sm"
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
            <div className="card pointer-events-auto flex max-h-[92dvh] w-full max-w-md flex-col overflow-hidden shadow-2xl">
              <div className="flex items-center justify-between border-b border-line px-5 py-4">
                <div>
                  <h3 className="font-display text-xl font-bold text-cream">Escanear QR</h3>
                  <p className="text-xs text-husk">Apunta a la etiqueta de la caja</p>
                </div>
                <button
                  onClick={onCerrar}
                  aria-label="Cerrar"
                  className="flex h-9 w-9 items-center justify-center rounded-xl border border-line bg-ink text-husk hover:text-cream"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <div className="px-5 py-4">
                <div className="relative aspect-square w-full overflow-hidden rounded-2xl bg-black">
                  <video ref={videoRef} playsInline muted className="h-full w-full object-cover" />
                  <canvas ref={canvasRef} className="hidden" />
                  <div className="pointer-events-none absolute inset-[18%] rounded-2xl border-2 border-honey/90 shadow-[0_0_0_9999px_rgba(0,0,0,.45)]" />
                </div>
                {aviso && <p className="mt-3 rounded-lg bg-coral/10 px-3 py-2 text-center text-xs text-coral">{aviso}</p>}
                <input
                  ref={archivoRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => {
                    void desdeFoto(e.target.files?.[0]);
                    e.target.value = '';
                  }}
                />
                <button
                  onClick={() => archivoRef.current?.click()}
                  className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl border border-line bg-ink px-3 py-2.5 text-sm font-semibold text-cream hover:border-honey/50"
                >
                  <ImageIcon className="h-4 w-4" /> Subir foto del QR
                </button>
              </div>
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}
