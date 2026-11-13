import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  uploadImage,
  getOptimizedImageUrl,
  normalizeProductImageUrl,
  MAX_FOTO_MB,
  CARPETA_PRODUCTOS,
} from '../lib/fotos';

interface ProductImageUploaderProps {

  value: string;

  onChange: (url: string) => void;

  emoji?: string;
  label?: string;
  disabled?: boolean;
}

export default function ProductImageUploader({
  value,
  onChange,
  emoji = '🛠️',
  label = 'Imagen del producto',
  disabled = false,
}: ProductImageUploaderProps) {
  const [preview, setPreview] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [cargaFallida, setCargaFallida] = useState(false);
  const previewRef = useRef<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const cameraRef = useRef<HTMLInputElement>(null);
  const successTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (successTimerRef.current) window.clearTimeout(successTimerRef.current);
      if (previewRef.current) URL.revokeObjectURL(previewRef.current);
    };
  }, []);

  const soltarPreview = () => {
    if (previewRef.current) URL.revokeObjectURL(previewRef.current);
    previewRef.current = null;
    setPreview(null);
  };

  const showSuccess = (msg: string) => {
    setSuccess(msg);
    if (successTimerRef.current) window.clearTimeout(successTimerRef.current);
    successTimerRef.current = window.setTimeout(() => setSuccess(null), 4000);
  };

  const handleFile = async (file: File) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setError('Selecciona un archivo de imagen');
      return;
    }
    if (file.size > MAX_FOTO_MB * 1024 * 1024) {
      setError(`La imagen "${file.name}" es demasiado grande (máximo ${MAX_FOTO_MB}MB)`);
      return;
    }

    setError(null);
    setSuccess(null);
    if (previewRef.current) URL.revokeObjectURL(previewRef.current);
    const objectUrl = URL.createObjectURL(file);
    previewRef.current = objectUrl;
    setPreview(objectUrl);
    setCargaFallida(false);
    setUploading(true);

    try {
      const url = await uploadImage(file, CARPETA_PRODUCTOS);
      onChange(url);
      showSuccess('¡Imagen subida!');
    } catch (err) {
      console.error('[PRODUCT IMAGE] Error al subir la imagen:', err);
      setError(err instanceof Error && err.message ? err.message : 'No se pudo subir la imagen');
      soltarPreview();
    } finally {
      setUploading(false);
    }
  };

  const displayed = preview ?? (value ? normalizeProductImageUrl(value) : '');
  const showPlaceholder = !displayed || (cargaFallida && !preview);

  return (
    <div>
      <span className="mb-1.5 block text-xs text-husk">{label}</span>

      <div className="relative h-32 w-full overflow-hidden rounded-lg border border-line bg-ink">
        {showPlaceholder ? (
          <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-pane3 via-pane2 to-ink">
            <span className="select-none" style={{ fontSize: 'clamp(1.75rem, 6vw, 3rem)' }}>
              {emoji}
            </span>
          </div>
        ) : (
          <img
            src={displayed}
            key={displayed}
            alt="Vista previa"
            className="h-full w-full object-cover object-center"
            onLoad={() => setCargaFallida(false)}
            onError={() => setCargaFallida(true)}
          />
        )}

        {uploading && (
          <div className="absolute inset-0 flex items-center justify-center gap-2 bg-black/55">
            <div className="h-5 w-5 animate-spin rounded-full border-2 border-honey border-t-transparent" />
            <span className="font-mono text-[10px] uppercase tracking-wider text-honey">
              Subiendo
            </span>
          </div>
        )}
      </div>

      <div className="mt-2 flex gap-2">
        <input
          ref={inputRef}
          type="file"
          accept="image/*"
          className="hidden"
          disabled={disabled || uploading}
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) void handleFile(f);
            e.target.value = '';
          }}
        />

        <input
          ref={cameraRef}
          type="file"
          accept="image/*"
          capture="environment"
          className="hidden"
          disabled={disabled || uploading}
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) void handleFile(f);
            e.target.value = '';
          }}
        />
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          disabled={disabled || uploading}
          className="flex flex-1 items-center justify-center gap-2 rounded-xl border border-honey/40 bg-honey/10 px-3 py-2.5 text-sm font-semibold text-honey transition-colors hover:bg-honey/20 disabled:opacity-50"
        >
          <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z"
            />
          </svg>
          {value ? 'Cambiar' : 'Galería'}
        </button>
        <button
          type="button"
          onClick={() => cameraRef.current?.click()}
          disabled={disabled || uploading}
          className="flex flex-1 items-center justify-center gap-2 rounded-xl border border-honey/40 bg-honey/10 px-3 py-2.5 text-sm font-semibold text-honey transition-colors hover:bg-honey/20 disabled:opacity-50"
        >
          <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              d="M3 9a2 2 0 012-2h1.5l1.5-2h8l1.5 2H19a2 2 0 012 2v9a2 2 0 01-2 2H5a2 2 0 01-2-2V9zm9 3a3 3 0 100 6 3 3 0 000-6z"
            />
          </svg>
          Cámara
        </button>
        {value && !uploading && (
          <button
            type="button"
            onClick={() => {
              soltarPreview();
              onChange('');
            }}
            disabled={disabled}
            aria-label="Quitar imagen"
            className="flex w-11 items-center justify-center rounded-xl border border-coral/40 bg-coral/10 px-3 text-coral transition-colors hover:bg-coral/20 disabled:opacity-50"
          >
            ✕
          </button>
        )}
      </div>

      <p className="mt-1 text-[10px] leading-tight text-husk">
        Se guarda en tu almacenamiento (carpeta productos). Si el producto se queda sin imagen se
        muestra un placeholder local.
      </p>

      {cargaFallida && !preview && value && (
        <p className="mt-1.5 text-[11px] text-honey">
          La imagen actual no carga (puede haberse borrado). Súbela de nuevo con «Cambiar» o «Cámara».
        </p>
      )}

      <AnimatePresence>
        {success && (
          <motion.p
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            className="mt-1.5 text-[11px] font-medium text-emerald-300"
            role="status"
          >
            {success}
          </motion.p>
        )}
        {error && (
          <motion.p
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            className="mt-1.5 text-[11px] text-coral"
            role="alert"
          >
            {error}
          </motion.p>
        )}
      </AnimatePresence>
    </div>
  );
}