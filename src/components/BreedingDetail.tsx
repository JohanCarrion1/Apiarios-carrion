import { useMemo, useState, useEffect, useLayoutEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { motion } from 'framer-motion';
import { differenceInDays, parseISO, format } from 'date-fns';
import { es } from 'date-fns/locale';
import { useScrollLock } from '../hooks/useScrollLock';
import { backdropVariants, modalVariants } from '../lib/motion';
import type { Hive } from '../types/hive';
import type { BreedingLot } from '../types/breeding';
import { pasoSiguiente, embudo } from '../utils/breedingFlow';
import { BREEDING_STATUS_LABELS, BREEDING_STATUS_COLORS, BREEDING_TYPE_LABELS, ACCEPTANCE_BADGES } from '../types/breeding';
import type { Queen } from '../types/queen';
import { IconX } from '../ui';
import AnalisisIA from './AnalisisIA';
import PhotoUploader from './PhotoUploader';
import type { PhotoData } from '../services/photos';

interface BreedingDetailProps {
  lot: BreedingLot;
  hives: Hive[];
  nuclei: Hive[];
  breedingLots?: BreedingLot[];
  onClose: () => void;
  onUpdate: (lotId: string, updates: Partial<BreedingLot>) => void;
  /** Abre el formulario de registro del siguiente paso (o edita el conteo de aceptación). */
  onRegistrar: (lotId: string, editarAceptacion?: boolean) => void;
  onDelete: (lotId: string) => void;
  queens?: Queen[];
  onRequestAssign?: (lotId: string) => void;
  closing?: boolean;
}

const formatDate = (iso: string) => format(parseISO(iso), 'd MMM yyyy', { locale: es });

export default function BreedingDetail({ lot, hives, nuclei, breedingLots = [], onClose, onUpdate, onRegistrar, onDelete, queens = [], onRequestAssign, closing = false }: BreedingDetailProps) {
  const allColonies = [...hives, ...nuclei];
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  // Ref al contenedor que scrollea dentro de la tarjeta.
  const scrollRef = useRef<HTMLDivElement>(null);

  useScrollLock(showDeleteConfirm);

  const lastIdRef = useRef<string | null>(null);
  const prevId = lastIdRef.current;
  const isContentSwap = prevId !== null && prevId !== lot.id;
  lastIdRef.current = lot.id;
  const animClass = closing ? 'detalle-panel closing' : isContentSwap ? 'detalle-panel anim-in-sm' : 'detalle-panel';

  /* Al abrir el modal el scroll de la tarjeta debe quedar arriba, con la
     cabecera (titulo y fechas) a la vista.
     No basta un useEffect normal con deps []: en un montaje nuevo scrollTop
     ya vale 0, asi que ahi no hay nada que forzar, y el efecto se ejecuta
     ANTES de que el navegador resuelva el scroll anchoring y los ajustes de
     layout de la tarjeta (fotos/portacupulas), que volvian a empujar el
     contenido hacia abajo y dejaban el titulo fuera de vista. Por eso va en
     useLayoutEffect (antes del pintado) y se reafirma en el siguiente frame. */
  useLayoutEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    el.scrollTop = 0;
    const raf = requestAnimationFrame(() => {
      el.scrollTop = 0;
    });
    return () => cancelAnimationFrame(raf);
  }, [lot.id]);

  useEffect(() => {
    if (!showDeleteConfirm) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShowDeleteConfirm(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [showDeleteConfirm]);

  const today = new Date();
  const daysElapsed = differenceInDays(today, parseISO(lot.fechaInicio));
  const enclave = parseISO(lot.fechaEnjauladoEstimada);
  const birth = parseISO(lot.fechaNacimientoEstimada);

  const daysUntilEnjaulado = differenceInDays(enclave, today);
  const daysUntilBirth = differenceInDays(birth, today);

  const isOverdueBirth = lot.estado !== 'nacidas' && lot.estado !== 'fecundando' && lot.estado !== 'aceptadas' && lot.estado !== 'perdidas' && today > birth;

  const getColonyLabel = (id: string) => {
    const colony = allColonies.find(c => c.id === id);
    return colony ? `${colony.code}${colony.name ? ` · ${colony.name}` : ''}` : '—';
  };

  const paso = pasoSiguiente(lot);
  const filasEmbudo = embudo(lot);
  const hasAssignedQueen = queens.some(q => q.loteId === lot.id);

  const daysToAcceptance = 3 - daysElapsed;
  const acceptanceRegistered = Boolean(lot.acceptance);
  const shouldRegisterAcceptance = !acceptanceRegistered && daysElapsed >= 3;

  const avgAcceptance = useMemo(() => {
    const withAcceptance = breedingLots.filter(l => l.acceptance);
    if (withAcceptance.length === 0) return null;
    const sum = withAcceptance.reduce((acc, l) => acc + (l.acceptance?.percentage ?? 0), 0);
    return Math.round(sum / withAcceptance.length);
  }, [breedingLots]);

  const acceptanceBadge = lot.acceptance ? ACCEPTANCE_BADGES(lot.acceptance.percentage) : null;


  const alertBanner = useMemo(() => {
    if (lot.estado === 'perdidas') return null;
    if (isOverdueBirth) {
      return { color: 'bg-coral/15 border-coral/40 text-coral', text: 'Atrasado — Falta registrar nacimiento' };
    }
    if (daysUntilBirth >= 0 && daysUntilBirth <= 2) {
      return { color: 'bg-sage/15 border-sage/40 text-sage', text: 'Listas para nacer' };
    }
    if (daysUntilEnjaulado === 0) {
      return { color: 'bg-honey/15 border-honey/40 text-honey', text: 'Día de enjaulado' };
    }
    if (daysUntilEnjaulado === 1) {
      return { color: 'bg-orange-400/15 border-orange-400/40 text-orange-400', text: 'Mañana es día de enjaulado' };
    }
    return null;
  }, [lot, daysUntilEnjaulado, daysUntilBirth, isOverdueBirth]);

  return (
    /* La tarjeta (fondo, borde, flex-col, overflow-hidden) la pinta
       BreedingSection como contenedor relative; aqui solo va el contenido. */
    <aside key={lot.id} className="flex min-h-0 flex-1 flex-col">
      {/* Cabecera fija: NO scrollea. `flex-none` le impide a la flexbox
          aplastarla y el `border-b` dibuja la linea divisoria. */}
      <div className="flex-none p-5 sm:p-6 border-b border-yellow-900/30">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2 mb-2">
              <span
                className="inline-flex items-center rounded-full px-2.5 py-0.5 text-[10px] font-mono font-semibold uppercase tracking-widest"
                style={{ color: BREEDING_STATUS_COLORS[lot.estado], background: BREEDING_STATUS_COLORS[lot.estado] + '1c', border: `1px solid ${BREEDING_STATUS_COLORS[lot.estado]}55` }}
              >
                {BREEDING_STATUS_LABELS[lot.estado]}
              </span>
              <span className="inline-flex items-center rounded-full px-2.5 py-0.5 text-[10px] font-mono font-semibold uppercase tracking-widest bg-honey/15 text-honey border border-honey/40">
                {BREEDING_TYPE_LABELS[lot.tipo]}
              </span>
            </div>
            <h3 className="font-display text-xl font-bold text-cream">
              {getColonyLabel(lot.coloniaDonante)}
            </h3>
            <p className="text-sm text-husk">
              Inicio {formatDate(lot.fechaInicio)} · {daysElapsed} días transcurridos
            </p>
          </div>
          <button
            onClick={onClose}
            className="flex-none p-2 rounded-full bg-ink/60 hover:bg-ink/80 flex items-center justify-center"
            title="Cerrar"
            aria-label="Cerrar detalle del lote"
          >
            <IconX className="w-5 h-5 text-cream" />
          </button>
        </div>
      </div>

      {/* Cuerpo scrolleable: arranca justo debajo de la linea divisoria, con la
          alerta naranja como primer bloque. */}
      <div
        ref={scrollRef}
        className={`flex-1 min-h-0 overflow-y-auto p-5 sm:p-6 [overflow-anchor:none] ${animClass}`}
      >

        {/* Alert */}
        {alertBanner && (
          <div className={`mb-4 p-3 rounded-lg border text-sm font-semibold ${alertBanner.color}`}>
            {alertBanner.text}
          </div>
        )}

        {/* Datos */}
        <div className="grid grid-cols-2 gap-3 mb-5">
          <div className="card p-3">
            <p className="text-[10px] font-mono uppercase tracking-wider text-husk mb-1">Portacúpulas</p>
            <p className="font-display text-lg font-bold text-cream">{lot.cantidadPortacupulas}</p>
          </div>
          <div className="card p-3">
            <p className="text-[10px] font-mono uppercase tracking-wider text-husk mb-1">Método de retiro</p>
            <p className="font-display text-lg font-bold text-cream">
              {lot.metodoRetiro === 'enjaular' ? 'Enjaular' : 'Realeras'}
            </p>
          </div>
          <div className="card p-3">
            <p className="text-[10px] font-mono uppercase tracking-wider text-husk mb-1">Enjaulado estimado</p>
            <p className="font-display text-lg font-bold text-honey">{formatDate(lot.fechaEnjauladoEstimada)}</p>
          </div>
          <div className="card p-3">
            <p className="text-[10px] font-mono uppercase tracking-wider text-husk mb-1">Nacimiento estimado</p>
            <p className="font-display text-lg font-bold text-sage">{formatDate(lot.fechaNacimientoEstimada)}</p>
          </div>
        </div>

        {/* Receptoras */}
        <div className="mb-5">
          <p className="text-[10px] font-mono uppercase tracking-wider text-husk mb-2">Colonias receptoras ({lot.coloniasReceptoras.length})</p>
          <div className="flex flex-wrap gap-1.5">
            {lot.coloniasReceptoras.map(id => (
              <span key={id} className="rounded-lg border border-line bg-ink/50 px-2 py-0.5 font-mono text-[11px] text-cream">
                {getColonyLabel(id)}
              </span>
            ))}
          </div>
        </div>

        {/* Aceptación de celdas (día 2-3 del traslarve) */}
        <div className="mb-5">
          <p className="text-[10px] font-mono uppercase tracking-wider text-husk mb-2">Aceptación</p>

          {lot.acceptance ? (
            <div className="card p-4">
              <div className="flex items-baseline gap-3">
                <p className="font-display text-3xl font-bold text-cream">
                  {lot.acceptance.acceptedCount}/{lot.acceptance.totalCount}
                </p>
                <p className="text-sm text-husk">{lot.acceptance.percentage}% de aceptación</p>
              </div>
              <div className="flex flex-wrap items-center gap-2 mt-2">
                {acceptanceBadge && (
                  <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[10px] font-mono font-semibold uppercase tracking-widest border ${acceptanceBadge.bg}`}>
                    {acceptanceBadge.label}
                  </span>
                )}
                <span className="text-xs text-husk">Registrado {formatDate(lot.acceptance.registeredAt)}</span>
              </div>
              {lot.acceptance.notes && (
                <p className="mt-2 text-sm italic text-husk/80">"{lot.acceptance.notes}"</p>
              )}
              <motion.button
                onClick={() => onRegistrar(lot.id, true)}
                className="mt-3 rounded-xl border border-line px-3 py-1.5 text-xs font-medium text-husk hover:bg-ink/50 hover:text-cream"
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.98 }}
              >
                Editar conteo
              </motion.button>
            </div>
          ) : lot.estado === 'perdidas' ? (
            <div className="card p-4 text-sm text-husk">Lote perdido antes de registrar la aceptación.</div>
          ) : lot.estado !== 'enRealeras' ? (
            <div className="card p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 border border-orange-400/30">
              <div>
                <p className="font-semibold text-cream text-sm">Sin conteo registrado</p>
                <p className="text-xs text-husk mt-0.5">Este lote avanzó sin registrar cuántas celdas se aceptaron.</p>
              </div>
              <motion.button
                onClick={() => onRegistrar(lot.id, true)}
                className="rounded-xl border border-honey/40 bg-honey/10 px-4 py-2 text-sm font-semibold text-honey hover:bg-honey/20"
                whileHover={{ scale: 1.03 }}
                whileTap={{ scale: 0.97 }}
              >
                Registrar conteo ahora
              </motion.button>
            </div>
          ) : shouldRegisterAcceptance ? (
            <div className="card p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <p className="text-sm text-husk">Ya pasaron 3 días del traslarve: revisa cuántas celdas fueron aceptadas.</p>
              <motion.button
                onClick={() => onRegistrar(lot.id)}
                className="rounded-xl border border-honey/40 bg-honey/10 px-4 py-2 text-sm font-semibold text-honey hover:bg-honey/20"
                whileHover={{ scale: 1.03 }}
                whileTap={{ scale: 0.97 }}
              >
                Registrar aceptación
              </motion.button>
            </div>
          ) : (
            <div className="card p-4 flex items-center gap-3">
              <span className="text-xl text-honey">🕐</span>
              <div>
                <p className="font-semibold text-cream text-sm">
                  Revisión de aceptación en {Math.max(daysToAcceptance, 1)} {Math.max(daysToAcceptance, 1) === 1 ? 'día' : 'días'}
                </p>
                <p className="text-xs text-husk mt-0.5">A los 3 días del traslarve revisa cuántas celdas fueron aceptadas</p>
              </div>
            </div>
          )}

          {avgAcceptance !== null && (
            <p className="mt-2 text-xs text-husk">
              Tu promedio de aceptación: <span className="font-semibold text-honey">{avgAcceptance}%</span>
            </p>
          )}
        </div>

        {/* Embudo real: lo registrado etapa por etapa */}
        {filasEmbudo.length > 1 && (
          <div className="mb-5">
            <p className="text-[10px] font-mono uppercase tracking-wider text-husk mb-2">Registros del lote</p>
            <div className="card divide-y divide-line/60">
              {filasEmbudo.map((f) => (
                <div key={f.clave} className="flex items-baseline justify-between gap-3 px-4 py-2.5">
                  <span className="text-sm text-cream">{f.etiqueta}</span>
                  <span className="font-display text-lg font-bold text-honey">{f.cantidad}</span>
                  <span className="w-24 text-right font-mono text-[10px] text-husk">{f.fecha ? formatDate(f.fecha) : ''}</span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Notas */}
        {lot.notas && (
          <div className="mb-5">
            <p className="text-[10px] font-mono uppercase tracking-wider text-husk mb-1">Notas</p>
            <p className="text-sm italic text-husk/80">"{lot.notas}"</p>
          </div>
        )}

        {/* IA: lo que vio en las fotos del lote */}
        {lot.aiAnalysis && (
          <div className="mb-5">
            <AnalisisIA analisis={lot.aiAnalysis} titulo="Análisis de las fotos del lote" />
          </div>
        )}

        {/* Fotos del lote */}
        <div className="mb-5">
          <PhotoUploader
            photos={lot.fotos || []}
            onPhotosChange={(fotos: PhotoData[]) => onUpdate(lot.id, { fotos })}
          />
        </div>

        {/* Acciones */}
        <div className="space-y-2 mb-5">
          <p className="text-[10px] font-mono uppercase tracking-wider text-husk mb-2">Acciones</p>
          <div className="flex flex-wrap gap-2">
            {/* Un solo camino: el siguiente registro obligatorio del ciclo. */}
            {paso && (
              <motion.button
                onClick={() => onRegistrar(lot.id)}
                className="rounded-xl border border-honey bg-honey px-4 py-2 text-sm font-bold text-ink hover:bg-honeysoft"
                whileHover={{ scale: 1.03 }}
                whileTap={{ scale: 0.97 }}
              >
                {paso.boton}
              </motion.button>
            )}

            {lot.estado === 'aceptadas' && (
              hasAssignedQueen ? (
                <span className="inline-flex items-center gap-1.5 rounded-xl border border-sage/40 bg-sage/10 px-4 py-2 text-sm font-semibold text-sage">
                  ✓ Reina asignada a colmena
                </span>
              ) : (
                <motion.button
                  onClick={() => onRequestAssign && onRequestAssign(lot.id)}
                  className="rounded-xl border border-sage/40 bg-sage/10 px-4 py-2 text-sm font-semibold text-sage hover:bg-sage/20"
                  whileHover={{ scale: 1.03 }}
                  whileTap={{ scale: 0.97 }}
                >
                  👑 ¿Asignar a colmena?
                </motion.button>
              )
            )}

            {lot.estado !== 'perdidas' && (
              <motion.button
                onClick={() => onUpdate(lot.id, { estado: 'perdidas' })}
                className="rounded-xl border border-coral/40 bg-coral/10 px-4 py-2 text-sm font-semibold text-coral hover:bg-coral/20"
                whileHover={{ scale: 1.03 }}
                whileTap={{ scale: 0.97 }}
              >
                Marcar como perdida
              </motion.button>
            )}

            <motion.button
              onClick={() => setShowDeleteConfirm(true)}
              className="rounded-xl border border-coral/30 px-4 py-2 text-sm font-medium text-coral hover:bg-coral/10"
              whileHover={{ scale: 1.03 }}
              whileTap={{ scale: 0.97 }}
            >
              Eliminar
            </motion.button>
          </div>
        </div>

        {/* Historial de estados */}
        {lot.estadoHistorial.length > 0 && (
          <div>
            <p className="text-[10px] font-mono uppercase tracking-wider text-husk mb-2">Historial de estados</p>
            <div className="space-y-1.5">
              {lot.estadoHistorial.slice().reverse().map((entry, idx) => {
                const color = entry.estado === 'aceptacion' ? '#f97316' : BREEDING_STATUS_COLORS[entry.estado];
                const label = entry.estado === 'aceptacion' ? (entry.descripcion || 'Aceptación') : BREEDING_STATUS_LABELS[entry.estado];
                return (
                  <div key={idx} className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
                    <span
                      className="h-2.5 w-2.5 rounded-full shrink-0"
                      style={{ background: color }}
                    />
                    <span className="font-semibold text-cream">{label}</span>
                    {entry.estado !== 'aceptacion' && entry.descripcion && <span className="text-husk">{entry.descripcion}</span>}
                    <span className="text-husk">{formatDate(entry.fecha)}</span>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Confirmación eliminar — portalizado por el mismo motivo. */}
        {showDeleteConfirm && createPortal(
          <motion.div
            variants={backdropVariants}
            initial="hidden"
            animate="visible"
            exit="exit"
            className="fixed inset-0 z-[100] flex items-center justify-center p-4"
          >
            {/* Backdrop - tapa TODA la pantalla */}
            <motion.div
              variants={backdropVariants}
              initial="hidden"
              animate="visible"
              exit="exit"
              className="absolute inset-0 bg-black/80 backdrop-blur-sm touch-none"
              onClick={() => setShowDeleteConfirm(false)}
            />

            {/* Modal - centrado encima del backdrop */}
            <motion.div
              variants={modalVariants}
              initial="hidden"
              animate="visible"
              exit="exit"
              className="card relative max-w-sm w-full p-6 shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <h4 className="font-display text-xl font-bold text-cream mb-2">¿Eliminar lote?</h4>
              <p className="text-sm text-husk mb-5">Esta acción no se puede deshacer. Los eventos del calendario asociados también se eliminarán.</p>
              <div className="flex gap-2">
                <motion.button
                  onClick={() => {
                    onDelete(lot.id);
                    onClose();
                  }}
                  className="flex-1 rounded-xl bg-coral py-2 text-sm font-semibold text-white hover:bg-coral/90"
                  whileHover={{ scale: 1.02 }}
                  whileTap={{ scale: 0.98 }}
                >
                  Eliminar
                </motion.button>
                <motion.button
                  onClick={() => setShowDeleteConfirm(false)}
                  className="flex-1 rounded-xl border border-line py-2 text-sm font-medium text-husk hover:bg-ink/50"
                  whileHover={{ scale: 1.02 }}
                  whileTap={{ scale: 0.98 }}
                >
                  Cancelar
                </motion.button>
              </div>
            </motion.div>
          </motion.div>,
          document.body
        )}
      </div>
    </aside>
  );
}