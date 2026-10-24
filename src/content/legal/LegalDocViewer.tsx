
import { useEffect, useRef } from "react";
import { motion } from "framer-motion";
import { LegalSection } from "./LegalParts";
import PrivacidadContent from "./PrivacidadContent";
import CookiesContent from "./CookiesContent";
import TerminosContent from "./TerminosContent";

export type LegalDocId = "privacidad" | "cookies" | "terminos";

/** Título visible de la cabecera del visor. */
const TITULOS: Record<LegalDocId, string> = {
  privacidad: "Política de Privacidad",
  cookies: "Política de Cookies",
  terminos: "Términos y Condiciones",
};

export default function LegalDocViewer({
  doc,
  onClose,
}: {
  doc: LegalDocId;
  onClose: () => void;
}) {
  const botonRef = useRef<HTMLButtonElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    botonRef.current?.focus();

    scrollRef.current?.scrollTo({ top: 0 });
  }, [doc]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.22 }}

      className="absolute inset-0 z-20 flex items-start justify-center bg-ink/95 p-3 backdrop-blur-sm sm:p-5"
    >
      <motion.div
        initial={{ opacity: 0, y: 24, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 16, scale: 0.98 }}
        transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
        className="card flex max-h-[92dvh] w-full max-w-3xl flex-col overflow-hidden"
      >

        <div className="flex shrink-0 items-center justify-between gap-3 border-b border-line px-4 py-3">
          <h2 className="font-display text-base font-bold text-honey sm:text-lg">
            {TITULOS[doc]}
          </h2>
          <button
            ref={botonRef}
            type="button"
            onClick={onClose}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-line px-3.5 py-1.5 text-xs font-semibold text-husk transition-colors hover:border-honey/60 hover:text-honey focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-honey/60"
          >
            <svg
              className="h-3.5 w-3.5"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
              aria-hidden="true"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2.5}
                d="M19 12H5M12 19l-7-7 7-7"
              />
            </svg>
            Volver
          </button>
        </div>

        <div
          ref={scrollRef}
          className="min-h-0 flex-1 space-y-4 overflow-y-auto px-4 py-4 sm:px-5"
        >
          {doc === "privacidad" && <PrivacidadContent />}
          {doc === "cookies" && <CookiesContent />}
          {doc === "terminos" && <TerminosContent />}

          <LegalSection title="¿Volver a los documentos?">
            <p>
              Al cerrar este documento no se marca ninguna casilla. Si ya lo
              leíste, vuelve al formulario y acepta{" "}
              <strong className="text-cream">{TITULOS[doc]}</strong> de forma
              explícita.
            </p>
          </LegalSection>
        </div>
      </motion.div>
    </motion.div>
  );
}
