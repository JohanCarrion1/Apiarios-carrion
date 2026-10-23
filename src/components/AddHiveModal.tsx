import { useState, useEffect } from 'react';
import { motion, AnimatePresence, useIsPresent } from 'framer-motion';
import { useScrollLock } from '../hooks/useScrollLock';
import { backdropVariants, modalVariants } from '../lib/motion';
import { IconX } from '../ui';
import type { Hive, HiveStatus, EntityType } from '../types/hive';
import { HIVE_STATUS_LABELS } from '../types/hive';
import { hiveTypeLabel } from '../types/apiary';

interface AddHiveModalProps {
  open: boolean;
  hive: Hive | null;
  existingCodes: string[];
  /** Ubicaciones ya usadas en este apiario (para elegirlas con un toque). */
  existingLocations?: string[];
  /** Tipos de colmena que maneja el apiario (se eligen al crearlo). Con uno solo no se
   *  pregunta nada; con varios se elige entre ellos; sin dato (apiarios antiguos) se ofrece la lista completa. */
  apiaryHiveTypes?: string[];
  entityType?: EntityType;
  onClose: () => void;
  onSave: (hive: Partial<Hive>) => void;
}

const UBICACIONES_RAPIDAS = ['Zona norte', 'Zona sur', 'Zona este', 'Zona oeste', 'Centro', 'Bajo sombra', 'A pleno sol', 'Cerca del agua'];
const TIPOS_CAJA = ['Langstroth', 'Dadant', 'Layens', 'Top bar', 'Warré', 'Otra'];
const ORIGENES = ['Enjambre capturado', 'División', 'Compra', 'Núcleo propio', 'Caja trampa'];
const ORIENTACIONES = ['N', 'NE', 'E', 'SE', 'S', 'SO', 'O', 'NO'];

/** Fila de «chips» de selección única (tocar de nuevo desmarca). */
function Chips({ opciones, valor, onChange }: { opciones: string[]; valor: string; onChange: (v: string) => void }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {opciones.map((o) => (
        <button
          key={o}
          type="button"
          onClick={() => onChange(valor === o ? '' : o)}
          aria-pressed={valor === o}
          className={`rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors ${
            valor === o ? 'border-honey bg-honey/15 text-honey' : 'border-line text-husk hover:border-honey/50 hover:text-cream'
          }`}
        >
          {o}
        </button>
      ))}
    </div>
  );
}

/** Capa a pantalla completa que deja de capturar toques en cuanto empieza su salida.
 *  (Un hijo que sale de AnimatePresence conserva sus props viejas, por eso se usa
 *  useIsPresent y no la prop `open`.) Así, aunque la animación de salida se
 *  atasque, la pantalla no queda «congelada». */
function Capa({ className, onClick, children }: { className: string; onClick?: () => void; children?: React.ReactNode }) {
  const presente = useIsPresent();
  return (
    <div className={className} onClick={onClick} style={{ pointerEvents: presente ? 'auto' : 'none' }}>
      {children}
    </div>
  );
}

export default function AddHiveModal({ open, hive, existingCodes, existingLocations = [], apiaryHiveTypes, entityType = 'colmena', onClose, onSave }: AddHiveModalProps) {
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [location, setLocation] = useState('');
  const [status, setStatus] = useState<HiveStatus>('saludable');
  const [lastInspection, setLastInspection] = useState('');
  const [notes, setNotes] = useState('');
  const [hiveType, setHiveType] = useState('');
  // Tipos del apiario como etiquetas visibles (sin repetir).
  const tiposApiario = Array.from(new Set((apiaryHiveTypes ?? []).filter(Boolean).map((t) => hiveTypeLabel(t))));
  const [colonyOrigin, setColonyOrigin] = useState('');
  const [installedAt, setInstalledAt] = useState('');
  const [entranceFacing, setEntranceFacing] = useState('');
  const [error, setError] = useState('');
  const [autoCode, setAutoCode] = useState(true);

  useScrollLock(open);

  // Generar código automático según el tipo de entidad
  const generateNextCode = () => {
    const prefix = entityType === 'nucleo' ? 'N-' : 'C-';
    const numbers = existingCodes
      .map(c => {
        const match = c.match(new RegExp(`${prefix}(\\d+)`));
        return match ? parseInt(match[1]) : 0;
      })
      .filter(n => n > 0);
    
    const maxNum = numbers.length > 0 ? Math.max(...numbers) : 0;
    const nextNum = maxNum + 1;
    return `${prefix}${nextNum.toString().padStart(2, '0')}`;
  };

  useEffect(() => {
    if (open) {
      if (hive) {
        // Modo edición
        setCode(hive.code);
        setName(hive.name || '');
        setLocation(hive.location || '');
        setStatus(hive.status);
        setLastInspection(hive.updatedAt ? hive.updatedAt.split('T')[0] : '');
        setNotes(hive.notes || '');
        setHiveType(hive.hiveType || (tiposApiario.length === 1 ? tiposApiario[0] : ''));
        setColonyOrigin(hive.colonyOrigin || '');
        setInstalledAt(hive.installedAt || '');
        setEntranceFacing(hive.entranceFacing || '');
        setAutoCode(false);
      } else {
        // Modo agregar
        const nextCode = generateNextCode();
        setCode(nextCode);
        setName('');
        setLocation('');
        setStatus('saludable');
        setLastInspection(new Date().toISOString().split('T')[0]);
        setNotes('');
        setHiveType(tiposApiario[0] ?? '');
        setColonyOrigin('');
        setInstalledAt(new Date().toISOString().split('T')[0]);
        setEntranceFacing('');
        setAutoCode(true);
      }
      setError('');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, hive]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (!code.trim()) {
      setError('El código de colmena es obligatorio');
      return;
    }

    // Validar código único (excepto si estamos editando la misma colmena)
    if (!hive && existingCodes.includes(code.trim())) {
      setError('Ya existe una colmena con ese código');
      return;
    }

    if (hive && code.trim() !== hive.code && existingCodes.includes(code.trim())) {
      setError('Ya existe una colmena con ese código');
      return;
    }

    // La reina ya NO se captura aquí: se registra desde la ficha de la colmena
    // ("Registrar reina"). Al editar no se envían campos de reina, así que lo ya
    // registrado se conserva; solo se sincroniza hasQueen con el estado «sin reina».
    const queenSync: Partial<Hive> = {};
    if (!hive) queenSync.hasQueen = status !== 'sin_reina';
    else if (status === 'sin_reina') queenSync.hasQueen = false;
    else if (hive.status === 'sin_reina') queenSync.hasQueen = true;

    onSave({
      code: code.trim(),
      name: name.trim() || undefined,
      location: location.trim() || undefined,
      status,
      hiveType: hiveType || undefined,
      colonyOrigin: colonyOrigin || undefined,
      installedAt: installedAt || undefined,
      entranceFacing: entranceFacing || undefined,
      ...queenSync,
      notes: notes.trim() || undefined,
      entityType: entityType,
      updatedAt: lastInspection ? new Date(lastInspection).toISOString() : new Date().toISOString(),
    });
  };

  return (
    <AnimatePresence>
      {open && (
        <>
          {/* Backdrop */}
          <Capa className="fixed inset-0 z-50 touch-none" onClick={onClose}>
            <motion.div
              variants={backdropVariants}
              initial="hidden"
              animate="visible"
              exit="exit"
              className="absolute inset-0 bg-ink/90 backdrop-blur-sm"
            />
          </Capa>

          {/* Modal */}
          <Capa className="fixed inset-0 z-50 flex items-center justify-center p-4 overflow-y-auto">
            <motion.div
              variants={modalVariants}
              initial="hidden"
              animate="visible"
              exit="exit"
              className="card relative w-full max-w-2xl my-8 shadow-[0_30px_80px_rgba(0,0,0,.6)]"
            >
              {/* Header */}
              <div className="border-b border-line p-6 flex items-start justify-between">
                <div>
                  <p className="tick-label mb-1.5">{hive ? 'Editar' : 'Nuevo'} {entityType === 'nucleo' ? 'Núcleo' : 'Colmena'}</p>
                  <h3 className="font-display text-3xl font-black tracking-tight text-cream">
                    {hive ? 'Editar' : 'Nuevo'} {entityType === 'nucleo' ? 'Núcleo' : 'Colmena'}
                  </h3>
                </div>
                <motion.button
                  onClick={onClose}
                  aria-label="Cerrar"
                  className="flex h-10 w-10 items-center justify-center rounded-lg border border-line text-husk transition-colors hover:border-honey/60 hover:text-cream"
                  whileHover={{ scale: 1.1, rotate: 90 }}
                  whileTap={{ scale: 0.9 }}
                >
                  <IconX className="h-5 w-5" />
                </motion.button>
              </div>

              {/* Content */}
              <div className="p-6 max-h-[60vh] overflow-y-auto">
                {error && (
                  <motion.div
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: 'auto' }}
                    exit={{ opacity: 0, height: 0 }}
                    className="mb-4 p-3 rounded-lg border border-coral/40 bg-coral/10 text-coral text-sm"
                  >
                    {error}
                  </motion.div>
                )}

                <form onSubmit={handleSubmit} className="space-y-5">
                  {/* Código */}
                  <div>
                    <label className="block text-xs font-mono uppercase tracking-widest text-husk mb-2">
                      Código de Colmena *
                    </label>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={code}
                        onChange={(e) => {
                          setCode(e.target.value);
                          setAutoCode(false);
                        }}
                        placeholder={entityType === 'nucleo' ? "Ej: N-01, N-02" : "Ej: C-01, C-02"}
                        required
                        disabled={autoCode && !hive}
                        className="flex-1 rounded-xl border border-line bg-ink px-4 py-3 text-sm text-cream placeholder:text-husk/60 focus:border-honey/70 focus:shadow-[0_0_0_3px_rgba(255,169,10,.12)] disabled:opacity-50"
                      />
                      {!hive && (
                        <motion.button
                          type="button"
                          onClick={() => {
                            setAutoCode(!autoCode);
                            if (!autoCode) {
                              setCode(generateNextCode());
                            }
                          }}
                          className={`px-4 py-3 rounded-xl border text-xs font-semibold transition-all ${
                            autoCode
                              ? 'border-honey bg-honey/10 text-honey'
                              : 'border-line text-husk hover:border-honey/50'
                          }`}
                          whileHover={{ scale: 1.05 }}
                          whileTap={{ scale: 0.95 }}
                        >
                          Auto
                        </motion.button>
                      )}
                    </div>
                    {autoCode && !hive && (
                      <p className="mt-1 text-xs text-husk">Código generado automáticamente</p>
                    )}
                  </div>

                  {/* Nombre */}
                  <div>
                    <label className="block text-xs font-mono uppercase tracking-widest text-husk mb-2">
                      Nombre (opcional)
                    </label>
                    <input
                      type="text"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="Ej: La Reina, Abeja Dorada"
                      className="w-full rounded-xl border border-line bg-ink px-4 py-3 text-sm text-cream placeholder:text-husk/60 focus:border-honey/70 focus:shadow-[0_0_0_3px_rgba(255,169,10,.12)]"
                    />
                  </div>

                  {/* Ubicación dentro del apiario: toque rápido + texto libre */}
                  <div>
                    <label className="block text-xs font-mono uppercase tracking-widest text-husk mb-2">
                      Ubicación en el Apiario
                    </label>
                    <Chips
                      opciones={[...new Set([...[...new Set(existingLocations.map(l => l.trim()).filter(Boolean))].slice(0, 6), ...UBICACIONES_RAPIDAS])].slice(0, 12)}
                      valor={location}
                      onChange={setLocation}
                    />
                    <input
                      type="text"
                      value={location}
                      onChange={(e) => setLocation(e.target.value)}
                      placeholder="O escribe otra: Bancal norte, cerca del río"
                      className="mt-2 w-full rounded-xl border border-line bg-ink px-4 py-3 text-sm text-cream placeholder:text-husk/60 focus:border-honey/70 focus:shadow-[0_0_0_3px_rgba(255,169,10,.12)]"
                    />
                  </div>

                  {/* Tipo de caja: solo se pregunta si el apiario maneja varios tipos (o es un
                      apiario antiguo sin tipo). Con un único tipo ya lo fijó el apiario. */}
                  {tiposApiario.length !== 1 && (
                    <div>
                      <label className="block text-xs font-mono uppercase tracking-widest text-husk mb-2">Tipo de caja</label>
                      {tiposApiario.length > 1 && (
                        <p className="mb-2 text-[11px] text-husk">Tu apiario maneja varios tipos: elige el de esta unidad.</p>
                      )}
                      <Chips opciones={tiposApiario.length > 1 ? tiposApiario : TIPOS_CAJA} valor={hiveType} onChange={setHiveType} />
                    </div>
                  )}

                  {/* Origen de la colonia */}
                  <div>
                    <label className="block text-xs font-mono uppercase tracking-widest text-husk mb-2">¿Cómo llegó la colonia?</label>
                    <Chips opciones={ORIGENES} valor={colonyOrigin} onChange={setColonyOrigin} />
                  </div>

                  {/* Orientación de la piquera */}
                  <div>
                    <label className="block text-xs font-mono uppercase tracking-widest text-husk mb-2">Orientación de la piquera</label>
                    <Chips opciones={ORIENTACIONES} valor={entranceFacing} onChange={setEntranceFacing} />
                  </div>

                  {/* Fecha de instalación */}
                  <div>
                    <label className="block text-xs font-mono uppercase tracking-widest text-husk mb-2">Fecha de instalación</label>
                    <input
                      type="date"
                      value={installedAt}
                      onChange={(e) => setInstalledAt(e.target.value)}
                      className="w-full rounded-xl border border-line bg-ink px-4 py-3 text-sm text-cream focus:border-honey/70"
                    />
                  </div>

                  {/* Estado */}
                  <div>
                    <label className="block text-xs font-mono uppercase tracking-widest text-husk mb-2">
                      Estado Inicial
                    </label>
                    <div className="grid grid-cols-2 gap-2">
                      {Object.entries(HIVE_STATUS_LABELS).map(([value, label]) => (
                        <motion.button
                          key={value}
                          type="button"
                          onClick={() => setStatus(value as HiveStatus)}
                          className={`rounded-xl border py-3 text-xs font-semibold transition-all ${
                            status === value
                              ? 'border-honey bg-honey/15 text-honey'
                              : 'border-line text-husk hover:border-honey/50 hover:text-cream'
                          }`}
                          whileHover={{ scale: 1.02 }}
                          whileTap={{ scale: 0.98 }}
                        >
                          {label}
                        </motion.button>
                      ))}
                    </div>
                  </div>

                  {/* Fecha de última inspección */}
                  <div>
                    <label className="block text-xs font-mono uppercase tracking-widest text-husk mb-2">
                      Fecha de Última Inspección
                    </label>
                    <input
                      type="date"
                      value={lastInspection}
                      onChange={(e) => {
                        setLastInspection(e.target.value);
                      }}
                      className="w-full rounded-xl border border-line bg-ink px-4 py-3 text-sm text-cream focus:border-honey/70"
                    />
                  </div>

                  {/* Notas */}
                  <div>
                    <label className="block text-xs font-mono uppercase tracking-widest text-husk mb-2">
                      Notas Adicionales
                    </label>
                    <textarea
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      rows={3}
                      placeholder="Observaciones, historial, características especiales..."
                      className="w-full resize-none rounded-xl border border-line bg-ink px-4 py-3 text-sm text-cream placeholder:text-husk/60 focus:border-honey/70"
                    />
                  </div>

                  {/* Botones */}
                  <div className="flex gap-3 pt-4 border-t border-line">
                    <motion.button
                      type="button"
                      onClick={onClose}
                      className="flex-1 px-4 py-3 text-sm font-medium text-husk border border-line rounded-xl hover:bg-pane2 transition-colors"
                      whileHover={{ scale: 1.02 }}
                      whileTap={{ scale: 0.98 }}
                    >
                      Cancelar
                    </motion.button>
                    <motion.button
                      type="submit"
                      className="flex-1 px-4 py-3 text-sm font-semibold text-ink bg-honey rounded-xl hover:bg-honeysoft transition-colors shadow-[0_4px_20px_rgba(255,169,10,.3)]"
                      whileHover={{ scale: 1.02 }}
                      whileTap={{ scale: 0.98 }}
                    >
                      {hive ? 'Guardar Cambios' : entityType === 'nucleo' ? 'Crear Núcleo' : 'Crear Colmena'}
                    </motion.button>
                  </div>
                </form>
              </div>
            </motion.div>
          </Capa>
        </>
      )}
    </AnimatePresence>
  );
}
