import { proveedorIA, type ProveedorIAId } from '../services/aiAssistant';

/**
 * Icono real (emoji) de una IA, tal como está definido en AI_PROVEEDORES.
 */
export default function IaIcono({ id, tam = 20 }: { id: ProveedorIAId; tam?: number }) {
  return (
    <span
      aria-hidden
      className="inline-flex shrink-0 items-center justify-center leading-none"
      style={{ width: tam, height: tam, fontSize: tam * 0.95 }}
    >
      {proveedorIA(id).icono}
    </span>
  );
}
