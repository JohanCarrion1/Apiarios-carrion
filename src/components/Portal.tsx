import type { ReactNode } from 'react';
import { createPortal } from 'react-dom';

/** Saca el contenido al <body> para que ningún contenedor padre lo deje por debajo de otras ventanas. */
export default function Portal({ children }: { children: ReactNode }) {
  if (typeof document === 'undefined') return null;
  return createPortal(children, document.body);
}
