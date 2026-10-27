import { useState } from 'react';
import { createPortal } from 'react-dom';
import { motion } from 'framer-motion';
import { format } from 'date-fns';
import { useScrollLock } from '../hooks/useScrollLock';
import { backdropVariants, modalVariants } from '../lib/motion';
import { ACCEPTANCE_BADGES, type BreedingLot } from '../types/breeding';
import type { Paso } from '../utils/breedingFlow';
import { contarMarco } from '../utils/breedingFlow';
import type { EstadoCelda } from '../types/breeding';
import MarcoInjertoDiagrama from './MarcoInjertoDiagrama';

interface Props {
  lot: BreedingLot;
  paso: Paso;
  /** Etiqueta de la colonia donante, solo para el encabezado. */
  donante: string;
  onClose: () => void;
  onConfirm: (cantidad: number, fechaISO: string, notas: string, estadosMarco?: EstadoCelda[]) => void;
}

const hoy = () => format(new Date(), 'yyyy-MM-dd');

/** Formulario único para registrar cada etapa del lote: conteo real + fecha real. */
export default function RegistroPasoModal({ lot, paso, donante, onClose, onConfirm }: Props) {
  useScrollLock(true);
  const esAceptacion = paso.id === 'aceptacion';
  const previo =
    esAceptacion ? lot.acceptance?.acceptedCount
    : lot.registros?.[paso.id as 'enjauladas']?.cantidad;
  const [cantidad, setCantidad] = useState<string>(previo !== undefined ? String(previo) : String(paso.max));
  const [fecha, setFecha] = useState(hoy());
  const [notas, setNotas] = useState(esAceptacion ? lot.acceptance?.notes ?? '' : '');
  const [error, setError] = useState('');
  const conMarco = esAceptacion && Boolean(lot.marco);
  const [estados, setEstados] = useState<EstadoCelda[]>(lot.marco?.estados ?? []);

  const n = conMarco && lot.marco ? contarMarco({ ...lot.marco, estados }).aceptadas : Math.round(Number(cantidad));
  const valido = (conMarco || cantidad.trim() !== '') && Number.isFinite(n) && n >= 0 && n <= paso.max;
  const pct = paso.max > 0 && valido ? Math.round((n / paso.max) * 100) : 0;
  const inicio = lot.fechaInicio.slice(0, 10);

  const confirmar = () => {
    if (!conMarco && (cantidad.trim() === '' || !Number.isFinite(n))) return setError('Ingresa la cantidad');
    if (n < 0) return setError('No se permiten números negativos');
    if (n > paso.max) return setError(`Máximo ${paso.max} (${paso.maxDe})`);
    if (!fecha) return setError('Elige la fecha del registro');
    if (fecha < inicio) return setError('La fecha no puede ser anterior al inicio del lote');
    if (fecha > hoy()) return setError('La fecha no puede ser futura');
    // Validación biológica: cada etapa tiene su día mínimo desde el injerto (día 1).
    const minBio = (offset: number) =>
      format(new Date(new Date(inicio + 'T12:00:00').getTime() + offset * 86400000), 'yyyy-MM-dd');
    if (paso.id === 'aceptacion' && fecha < minBio(2)) return setError('La aceptación se revisa recién a partir del día 3');
    if (paso.id === 'enjauladas' && fecha < minBio(8)) return setError('El enjaulado se hace a partir del día 9: antes la celda aún está tierna');
    if (paso.id === 'nacidas' && fecha < minBio(9)) return setError('El nacimiento ocurre a partir del día 10: antes la reina aún no emerge');
    onConfirm(n, new Date(`${fecha}T12:00:00`).toISOString(), notas, conMarco ? estados : undefined);
  };

  const ajustar = (d: number) => {
    const base = Number.isFinite(n) ? n : 0;
    setCantidad(String(Math.min(paso.max, Math.max(0, base + d))));
    setError('');
  };

  const badge = esAceptacion ? ACCEPTANCE_BADGES(pct) : null;

  return createPortal(
    <motion.div
      variants={backdropVariants}
      initial="hidden"
      animate="visible"
      className="fixed inset-0 z-[100] flex items-center justify-center p-3"
    >
      <div className="absolute inset-0 bg-black/80 touch-none" onClick={onClose} />
      <motion.div
        variants={modalVariants}
        initial="hidden"
        animate="visible"
        className={`card relative max-h-[90dvh] w-full overflow-y-auto p-5 shadow-2xl ${conMarco ? 'max-w-lg' : 'max-w-md'}`}
      >
        <h4 className="mb-1 font-display text-xl font-bold text-cream">{paso.boton}</h4>
        <p className="mb-4 text-sm text-husk">
          Lote {lot.id.slice(-6).toUpperCase()} · {donante}
        </p>
        <p className="mb-3 text-sm text-cream">{paso.pregunta}</p>

        {conMarco && lot.marco ? (
          <div className="mb-3">
            <p className="mb-2 text-xs text-husk">
              Toca cada celda: una vez = aceptada ✓, dos = rechazada ✕, tres = sin marcar. Las sin marcar cuentan como no aceptadas.
            </p>
            <MarcoInjertoDiagrama marco={{ ...lot.marco, estados }} dias={Math.max(0, Math.floor((Date.now() - new Date(lot.fechaInicio).getTime()) / 86400000))} onChange={(e) => { setEstados(e); setError(''); }} />
          </div>
        ) : (
        <div className="mb-2 flex items-center gap-2">
          <button type="button" onClick={() => ajustar(-1)} aria-label="Menos" className="h-14 w-14 shrink-0 rounded-xl border border-line text-2xl font-bold text-cream active:bg-ink/60">−</button>
          <input
            type="number"
            inputMode="numeric"
            min={0}
            max={paso.max}
            value={cantidad}
            onChange={(e) => {
              // Nunca pasa del tope ni baja de 0: se recorta al escribir.
              const v = e.target.value;
              if (v === '') setCantidad('');
              else {
                const num = Math.round(Number(v));
                setCantidad(Number.isFinite(num) ? String(Math.min(paso.max, Math.max(0, num))) : '');
              }
              setError('');
            }}
            className="w-full min-w-0 rounded-xl border border-line bg-ink px-2 py-3 text-center font-display text-4xl font-bold text-cream focus:border-honey/70 focus:outline-none"
          />
          <button type="button" onClick={() => ajustar(1)} aria-label="Más" className="h-14 w-14 shrink-0 rounded-xl border border-line text-2xl font-bold text-cream active:bg-ink/60">+</button>
        </div>
        )}
        <p className="mb-3 text-center text-xs text-husk">
          de <span className="font-semibold text-cream">{paso.max}</span> {paso.maxDe}
          {valido && <> · <span className="font-semibold text-cream">{pct}%</span></>}
        </p>

        {badge && valido && (
          <span className={`mb-3 inline-flex items-center rounded-full border px-2.5 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-widest ${badge.bg}`}>
            {badge.label}
          </span>
        )}
        {valido && n === 0 && (
          <div className="mb-3 rounded-xl border border-coral/40 bg-coral/10 p-3 text-sm text-coral">
            Con 0 el lote se marca como perdido: no queda nada para continuar el ciclo.
          </div>
        )}

        <label className="mb-1 block font-mono text-xs uppercase tracking-wider text-husk">Fecha del registro</label>
        <input
          type="date"
          value={fecha}
          min={inicio}
          max={hoy()}
          onChange={(e) => { setFecha(e.target.value); setError(''); }}
          className="mb-3 w-full rounded-xl border border-line bg-ink px-4 py-2.5 text-sm text-cream focus:border-honey/70"
        />

        <label className="mb-1 block font-mono text-xs uppercase tracking-wider text-husk">
          Notas <span className="normal-case font-normal text-husk/50">(opcional)</span>
        </label>
        <textarea
          value={notas}
          onChange={(e) => setNotas(e.target.value)}
          rows={2}
          placeholder="Ej: C-04 aceptó mejor que C-02"
          className="mb-4 w-full resize-none rounded-xl border border-line bg-ink px-4 py-2.5 text-sm text-cream focus:border-honey/70"
        />

        {error && <p className="mb-3 text-sm font-semibold text-coral">{error}</p>}

        <div className="flex gap-2">
          <button type="button" onClick={onClose} className="flex-1 rounded-xl border border-line py-2 text-sm font-medium text-husk hover:bg-ink/50">Cancelar</button>
          <button type="button" onClick={confirmar} className="flex-1 rounded-xl bg-honey py-2 text-sm font-semibold text-ink hover:bg-honeysoft">Guardar registro</button>
        </div>
      </motion.div>
    </motion.div>,
    document.body,
  );
}
