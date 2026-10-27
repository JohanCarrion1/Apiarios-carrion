import { useEffect, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useScrollLock } from '../hooks/useScrollLock';

interface Props {
  children: ReactNode;
  onClose: () => void;
  closing?: boolean;
}

/**
 * Ventana flotante para la ficha de una colmena, núcleo o fecundador.
 * Va por encima de la pantalla (no empuja el contenido), así que da igual
 * cuántas unidades tenga el apiario: la ficha siempre se abre en el mismo lugar.
 * En el celular sube desde abajo; en pantallas grandes queda centrada.
 */
export default function DetailSheet({ children, onClose, closing = false }: Props) {
  useScrollLock(true);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return createPortal(
    <div
      className={`fixed inset-0 z-[55] flex items-end justify-center sm:items-center sm:p-4 transition-opacity duration-200 ${
        closing ? 'opacity-0' : 'opacity-100'
      }`}
      role="dialog"
      aria-modal="true"
    >
      <div className="absolute inset-0 bg-black/75 backdrop-blur-[2px]" onClick={onClose} />
      <div className="relative max-h-[92dvh] w-full overflow-y-auto overscroll-contain rounded-t-2xl pb-[env(safe-area-inset-bottom)] sm:max-w-xl sm:rounded-2xl">
        {children}
      </div>
    </div>,
    document.body,
  );
}
