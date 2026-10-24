import { IconPlus } from '../ui';

interface ShowMoreButtonProps {
  /** Elementos renderizados hasta ahora. */
  shown: number;
  /** Total de elementos tras aplicar búsqueda y filtros. */
  total: number;
  /** Muestra el siguiente bloque (suma `step` a lo mostrado). */
  onClick: () => void;
  label?: string;
}

export default function ShowMoreButton({
  shown,
  total,
  onClick,
  label = 'Cargar más',
}: ShowMoreButtonProps) {
  if (shown >= total) return null;
  const restantes = total - shown;
  return (
    <div className="mt-4 flex justify-center">
      <button
        type="button"
        onClick={onClick}
        aria-label={`${label}. Quedan ${restantes} por mostrar`}
        className="flex items-center gap-2 rounded-full border border-honey/50 bg-pane px-5 py-2 font-mono text-xs font-bold uppercase tracking-wide text-honey transition-all duration-200 hover:border-honey hover:bg-honey/10"
      >
        <IconPlus className="h-4 w-4" />
        {label}
        <span className="rounded-full bg-honey/15 px-1.5 py-0.5 text-[9px] leading-none">
          {shown}/{total}
        </span>
      </button>
    </div>
  );
}
