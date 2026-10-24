

import type { SeveridadHallazgo } from '../types/aiAnalysis';

export interface AiAlert {
  /** Estable por registro: evita duplicar la notificación si se re-analiza. */
  id: string;
  titulo: string;
  descripcion: string;
  /** Unidad afectada (id de colmena/núcleo/fecundador), para abrirla desde la notificación. */
  unidadId?: string;
  severidad: Exclude<SeveridadHallazgo, 'baja'>;
}

type Listener = (alerta: AiAlert) => void;
const listeners = new Set<Listener>();

export function emitAiAlert(alerta: AiAlert): void {
  listeners.forEach((l) => {
    try {
      l(alerta);
    } catch (err) {
      console.error('[IA] Error en listener de alertas:', err);
    }
  });
}

export function subscribeAiAlerts(fn: Listener): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}
