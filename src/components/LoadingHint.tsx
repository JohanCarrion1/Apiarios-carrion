import { Loader2 } from 'lucide-react';
import LoadingScreen from './LoadingScreen';

interface LoadingHintProps {
  fullScreen?: boolean;
  /** Solo para lectores de pantalla; el indicador es deliberadamente mudo. */
  label?: string;
}

export default function LoadingHint({
  fullScreen = true,
  label = 'Cargando contenido',
}: LoadingHintProps) {
  if (fullScreen) {
    return (
      <div role="status" aria-busy="true" className="flex min-h-screen items-center justify-center bg-ink">
        <LoadingScreen size="lg" label="Cargando..." />
      </div>
    );
  }

  return (
    <div
      role="status"
      aria-busy="true"
      className="flex min-h-[40vh] items-center justify-center py-16"
    >
      <Loader2 className="h-5 w-5 animate-spin text-honey/70" aria-hidden="true" />
      <span className="sr-only">{label}</span>
    </div>
  );
}
