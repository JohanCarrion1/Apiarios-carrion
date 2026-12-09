import { useState, useEffect, useRef } from 'react';
import { motion } from 'framer-motion';
import { useScrollLock } from '../hooks/useScrollLock';
import { backdropVariants, modalVariants, DUR_OUT } from '../lib/motion';
import type { Fecundador, FecundadorQueenState } from '../types/fecundador';
import {
  FECUNDADOR_STATE_LABELS,
  FECUNDADOR_STATE_COLORS,
  FECUNDADOR_STATE_ORDER,
  FECUNDADOR_STATE_SELECTABLE,
  fecundadorStateIndex,
} from '../types/fecundador';
import InspectionPhotoUploader, {
  type InspectionPhotoUploaderHandle,
} from './InspectionPhotoUploader';
import Portal from './Portal';
import { hoyLocal } from '../utils/fechaLocal';

export interface FecundadorInspectionDraft {

  fecha: string;
  queenState: FecundadorQueenState;
  observaciones: string;

  photos: string[];

  proximaRevision?: string;

  promover: boolean;
}

interface FecundadorInspectionModalProps {
  open: boolean;
  fecundador: Fecundador | null;
  nextNucleoCode?: string;
  onClose: () => void;
  onSubmit: (d: FecundadorInspectionDraft) => void;
}

const today = () => hoyLocal();

const EXIT_MS = Math.ceil(DUR_OUT * 1000) + 60;

export default function FecundadorInspectionModal({
  open,
  fecundador,
  nextNucleoCode = '',
  onClose,
  onSubmit,
}: FecundadorInspectionModalProps) {
  const [fecha, setFecha] = useState(today());
  const [queenState, setQueenState] = useState<FecundadorQueenState>('celda_real');
  const [observaciones, setObservaciones] = useState('');
  const [proximaRevision, setProximaRevision] = useState<string>('');
  const [promover, setPromover] = useState(false);
  const [photos, setPhotos] = useState<string[]>([]);
  const [photosUploading, setPhotosUploading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorGuardado, setErrorGuardado] = useState('');
  const guardandoRef = useRef(false);
  const photoUploaderRef = useRef<InspectionPhotoUploaderHandle>(null);

  const [showContent, setShowContent] = useState(false);
  const [closing, setClosing] = useState(false);
  const lastFecRef = useRef(fecundador);
  const hadContentRef = useRef(false);
  if (open && fecundador) lastFecRef.current = fecundador;

  useEffect(() => {
    if (fecundador) lastFecRef.current = fecundador;
    if (open) {
      hadContentRef.current = true;
      setClosing(false);
      setShowContent(true);
      return;
    }

    if (!hadContentRef.current) return;
    setClosing(true);
    const t = setTimeout(() => {
      hadContentRef.current = false;
      setClosing(false);
      setShowContent(false);
    }, EXIT_MS);
    return () => clearTimeout(t);
  }, [open, fecundador]);

  const fecMostrar = fecundador ?? lastFecRef.current;

  useScrollLock(open);

  useEffect(() => {
    if (open && fecundador) {
      setFecha(today());
      setQueenState(fecundador.queenState);
      setObservaciones('');
      setProximaRevision(fecundador.proximaRevision || '');
      setPromover(false);
      setPhotos([]);
      setErrorGuardado('');
    }
  }, [open, fecundador]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && !guardandoRef.current && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const canPromote = !!fecundador && fecundador.estado === 'activo' && queenState === 'en_puesta';

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (guardandoRef.current || !fecundador) return;
    guardandoRef.current = true;
    setSubmitting(true);
    setErrorGuardado('');
    try {
      const adjuntos = await photoUploaderRef.current?.guardarPendientes() ?? photos;
      const fechaISO = new Date(`${fecha}T12:00:00`).toISOString();

      onSubmit({
        fecha: fechaISO,
        queenState,
        observaciones: observaciones.trim(),
        photos: adjuntos,
        proximaRevision: proximaRevision || undefined,
        promover: canPromote && promover,
      });
    } catch (err) {
      setErrorGuardado(err instanceof Error ? err.message : 'No se pudo guardar la inspección en este dispositivo.');
    } finally {
      guardandoRef.current = false;
      setSubmitting(false);
    }
  };

  return (
    <Portal>
    <>
      {showContent && fecMostrar && (
        <>
          <motion.div
            key="fec-insp-backdrop"
            variants={backdropVariants}
            initial="hidden"
            animate={closing ? 'exit' : 'visible'}
            className="fixed inset-0 z-[80] bg-ink/85 backdrop-blur-sm touch-none"
            onClick={() => { if (!guardandoRef.current) onClose(); }}
          />
          <div key="fec-insp-panel" className="fixed inset-0 z-[80] flex items-center justify-center p-4">
            <motion.div
              variants={modalVariants}
              initial="hidden"
              animate={closing ? 'exit' : 'visible'}
              className="card relative flex max-h-[80vh] w-full max-w-xl flex-col overflow-hidden shadow-[0_30px_80px_rgba(0,0,0,.6)]"
            >
              <div className="flex items-start justify-between border-b border-line px-6 pb-5 pt-6 sm:px-8">
                <div>
                  <p className="tick-label mb-1.5">
                    {fecMostrar.code} · Baby nuc
                  </p>
                  <h3 className="font-display text-3xl font-black tracking-tight text-cream">
                    Nueva inspección
                  </h3>
                </div>
                <motion.button
                  onClick={() => { if (!guardandoRef.current) onClose(); }}
                  aria-label="Cerrar"
                  className="flex h-9 w-9 items-center justify-center rounded-lg border border-line text-husk transition-colors hover:border-honey/60 hover:text-cream"
                  whileHover={{ scale: 1.1, rotate: 90 }}
                  whileTap={{ scale: 0.9 }}
                >
                  <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                  </svg>
                </motion.button>
              </div>

              <form onSubmit={submit} className="flex min-h-0 flex-1 flex-col">
                {errorGuardado && <p role="alert" className="px-4 py-2 text-sm text-coral">{errorGuardado}</p>}

                <div className="flex-1 space-y-6 overflow-y-auto px-6 py-6 sm:px-8">

                  <div className="grid gap-4 sm:grid-cols-2">
                    <div>
                      <span className="mb-2 block font-mono text-[10px] uppercase tracking-widest text-husk">Fecha</span>
                      <input
                        type="date"
                        value={fecha}
                        max={today()}
                        onChange={(e) => setFecha(e.target.value)}
                        className="w-full rounded-xl border border-line bg-ink px-3.5 py-2.5 text-sm font-semibold text-cream focus:border-honey/70"
                      />
                    </div>
                    <div>
                      <span className="mb-2 block font-mono text-[10px] uppercase tracking-widest text-husk">
                        Próxima revisión programada
                      </span>
                      <input
                        type="date"
                        value={proximaRevision}
                        min={fecha || today()}
                        onChange={(e) => setProximaRevision(e.target.value)}
                        className="w-full rounded-xl border border-line bg-ink px-3.5 py-2.5 text-sm font-semibold text-cream focus:border-honey/70"
                      />
                    </div>
                  </div>

                  <div>
                    <span className="mb-2 block font-mono text-[10px] uppercase tracking-widest text-husk">
                      Estado de la reina observado
                    </span>
                    <div className="mb-3 flex gap-1.5">
                      {FECUNDADOR_STATE_ORDER.map((s, idx) => {
                        const color = FECUNDADOR_STATE_COLORS[s];
                        const done = idx <= fecundadorStateIndex(queenState);
                        const isCurrent = queenState === s;
                        return (
                          <div key={s} className="flex-1">
                            <div
                              className="relative h-2 rounded-full"
                              style={{
                                background: done ? color : 'rgba(255,255,255,0.08)',
                                boxShadow: isCurrent ? `0 0 12px ${color}80` : undefined,
                              }}
                            />
                            <p
                              className="mt-1.5 text-center font-mono text-[9px] uppercase tracking-wider"
                              style={{ color: done ? color : 'var(--color-husk)' }}
                            >
                              {FECUNDADOR_STATE_LABELS[s].split(' ')[0]}
                            </p>
                          </div>
                        );
                      })}
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      {FECUNDADOR_STATE_SELECTABLE.map((s) => {
                        const color = FECUNDADOR_STATE_COLORS[s];
                        const selected = queenState === s;
                        return (
                          <motion.button
                            key={s}
                            type="button"
                            onClick={() => setQueenState(s)}
                            className={`flex items-center justify-center gap-1.5 rounded-xl border py-2.5 text-xs font-semibold transition-all duration-200 ${
                              selected
                                ? 'text-ink shadow'
                                : 'border-line text-husk hover:text-cream'
                            }`}
                            style={
                              selected
                                ? { background: color, borderColor: color }
                                : { borderColor: `${color}55` }
                            }
                            whileHover={{ scale: 1.03 }}
                            whileTap={{ scale: 0.95 }}
                          >
                            <span
                              className="h-2 w-2 rounded-full"
                              style={{ background: selected ? 'rgba(0,0,0,.35)' : color }}
                            />
                            {FECUNDADOR_STATE_LABELS[s]}
                          </motion.button>
                        );
                      })}
                    </div>
                  </div>

                  {canPromote && (
                    <label
                      className={`flex cursor-pointer select-none items-center gap-3 rounded-xl border px-3.5 py-2.5 text-sm transition-all ${
                        promover
                          ? 'border-sage/60 bg-sage/10 text-sage'
                          : 'border-line bg-ink/50 text-husk hover:border-sage/40 hover:text-cream'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={promover}
                        onChange={(e) => setPromover(e.target.checked)}
                        className="h-4 w-4 shrink-0 accent-[#93cc68]"
                      />
                      <span className="font-semibold">
                        Promover a núcleo tras esta inspección
                        {nextNucleoCode ? ` (será ${nextNucleoCode})` : ''}
                      </span>
                    </label>
                  )}

                  <div>
                    <span className="mb-2 block font-mono text-[10px] uppercase tracking-widest text-husk">
                      Observaciones
                    </span>
                    <textarea
                      value={observaciones}
                      onChange={(e) => setObservaciones(e.target.value)}
                      rows={3}
                      placeholder="Puesta, vigor, cría, reservas, alimentación, manejo…"
                      className="w-full resize-none rounded-xl border border-line bg-ink px-3.5 py-2.5 text-sm text-cream placeholder:text-husk/60 focus:border-honey/70"
                    />
                  </div>

                  <div className="border-t border-line pt-6">
                    <InspectionPhotoUploader
                      ref={photoUploaderRef}
                    guardarConInspeccion
                      unidad={fecundador?.code ?? lastFecRef.current?.code}
                      value={photos}
                      onChange={setPhotos}
                      onUploadingChange={setPhotosUploading}
                    />
                  </div>
                </div>

                <div className="border-t border-line px-6 py-4 sm:px-8">
                  <motion.button
                    type="submit"
                    disabled={photosUploading || submitting}
                    className="w-full rounded-xl bg-honey py-3.5 font-semibold text-ink transition-all duration-200 hover:bg-honeysoft hover:shadow-[0_8px_30px_rgba(255,169,10,.4)] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:shadow-none"
                    whileHover={{ scale: 1.02 }}
                    whileTap={{ scale: 0.98 }}
                  >
                    {photosUploading || submitting ? 'Guardando en el dispositivo…' : 'Guardar inspección'}
                  </motion.button>
                </div>
              </form>
            </motion.div>
          </div>
        </>
      )}
    </>
    </Portal>
  );
}