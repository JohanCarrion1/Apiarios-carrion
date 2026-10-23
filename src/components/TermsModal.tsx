/**
 * Aviso de términos del primer ingreso (overlay sobre /seleccionar).
 *
 * Estilo "Acceder con Google": un solo texto con enlaces a los tres documentos
 * y dos botones, Cancelar / Aceptar y continuar. Nada de casillas por
 * documento: aceptar es una sola acción, y los documentos se leen (si se
 * quiere) en una superposición sin salir de este aviso.
 *
 * Es bloqueante: sin aceptar no se entra. "Cancelar" cierra la sesión.
 */
import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { useScrollLock } from "../hooks/useScrollLock";
import LegalDocViewer, {
  type LegalDocId,
} from "../content/legal/LegalDocViewer";
import Logo from "./Logo";

const enlace =
  "font-semibold text-honey underline-offset-2 hover:underline focus-visible:underline";

export default function TermsModal({
  nombre,
  onContinue,
  onCancel,
  guardando,
}: {
  nombre: string;
  onContinue: () => void;
  /** Rechazar: la app cierra la sesión (sin aceptación no hay acceso). */
  onCancel: () => void;
  guardando?: boolean;
}) {
  useScrollLock(true);
  const [docAbierto, setDocAbierto] = useState<LegalDocId | null>(null);

  const abrir = (id: LegalDocId) => (
    <button
      type="button"
      onClick={() => setDocAbierto(id)}
      aria-haspopup="dialog"
      className={enlace}
    >
      {id === "terminos"
        ? "Condiciones del Servicio"
        : id === "privacidad"
          ? "Política de Privacidad"
          : "Política de Cookies"}
    </button>
  );

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Aceptación de términos y políticas"
      className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/85 p-4 backdrop-blur-[4px]"
    >
      <motion.div
        initial={{ opacity: 0, y: 24, scale: 0.97 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 16, scale: 0.98 }}
        transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
        className="card w-full max-w-sm p-6"
      >
        <div className="flex justify-center">
          <Logo variant="horizontal" className="justify-center" />
        </div>

        <h1 className="mt-5 text-center font-display text-xl font-bold leading-snug text-cream">
          Antes de continuar, {nombre}
        </h1>

        <p className="mt-4 text-sm leading-relaxed text-husk">
          Si continúas, Apiarios Carrión usará tu nombre, correo y foto de
          perfil para crear tu cuenta. Consulta la {abrir("privacidad")}, las{" "}
          {abrir("terminos")} y la {abrir("cookies")}.
        </p>
        <p className="mt-3 text-sm leading-relaxed text-husk">
          Solo te lo pedimos una vez.
        </p>

        <div className="mt-6 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onCancel}
            disabled={guardando}
            className="rounded-full px-4 py-2.5 text-sm font-semibold text-husk transition-colors hover:bg-pane hover:text-cream disabled:opacity-50"
          >
            Cancelar
          </button>
          <button
            type="button"
            onClick={onContinue}
            disabled={guardando}
            className="rounded-full bg-honey px-5 py-2.5 text-sm font-bold text-ink transition-colors hover:bg-honeysoft disabled:cursor-not-allowed disabled:opacity-60"
          >
            {guardando ? "Guardando…" : "Aceptar y continuar"}
          </button>
        </div>
      </motion.div>

      <AnimatePresence>
        {docAbierto && (
          <LegalDocViewer
            doc={docAbierto}
            onClose={() => setDocAbierto(null)}
          />
        )}
      </AnimatePresence>
    </div>
  );
}
