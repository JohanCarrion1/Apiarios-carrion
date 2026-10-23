// Modal para imprimir QR por lotes (hoja A4, 3×3 etiquetas por hoja)
// Estilo y composición idénticos a QrUnidadModal (mismo canvas).

import { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Download, X, Layers } from 'lucide-react';
import { backdropVariants, modalVariants } from '../lib/motion';
import { useScrollLock } from '../hooks/useScrollLock';
import { descargarQrLote } from '../lib/qrPdf';
import type { QrEntidad, TipoUnidad } from '../services/qr';

export interface QrLoteItem {
  entidad: QrEntidad;
  tipo: TipoUnidad;
  etiqueta: string;
  apiario?: string;
  selected?: boolean;
}

interface Props {
  abierto: boolean;
  titulo: string;
  items: QrLoteItem[];
  onCerrar: () => void;
  onItemsChange: (items: QrLoteItem[]) => void;
}

export default function QrLoteModal({ abierto, titulo, items, onCerrar, onItemsChange }: Props) {
  useScrollLock(abierto);
  const [generando, setGenerando] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!abierto) {
      setError('');
      setGenerando(false);
    }
  }, [abierto]);

  const [filtro, setFiltro] = useState<'todos' | TipoUnidad>('todos');
  useEffect(() => {
    if (abierto) setFiltro('todos');
  }, [abierto]);

  const cuentas = useMemo(
    () => ({
      todos: items.length,
      colmena: items.filter((i) => i.tipo === 'colmena').length,
      nucleo: items.filter((i) => i.tipo === 'nucleo').length,
      fecundador: items.filter((i) => i.tipo === 'fecundador').length,
    }),
    [items]
  );
  const visibles = useMemo(
    () => items.map((it, idx) => ({ it, idx })).filter(({ it }) => filtro === 'todos' || it.tipo === filtro),
    [items, filtro]
  );

  // Cambiar de pestaña deja marcado solo lo de esa pestaña (en «Todos», todo).
  const cambiarFiltro = (f: 'todos' | TipoUnidad) => {
    setFiltro(f);
    setError('');
    onItemsChange(items.map((i) => ({ ...i, selected: f === 'todos' || i.tipo === f })));
  };

  const seleccionados = useMemo(
    () => visibles.map(({ it }) => it).filter((i) => i.selected).map((i) => ({ entidad: i.entidad, tipo: i.tipo, etiqueta: i.etiqueta, apiario: i.apiario })),
    [visibles]
  );

  const toggle = (idx: number) => {
    const next = items.slice();
    next[idx] = { ...next[idx], selected: !next[idx].selected };
    onItemsChange(next);
  };

  const marcarTodos = (val: boolean) => {
    onItemsChange(items.map((i) => ({ ...i, selected: filtro === 'todos' || i.tipo === filtro ? val : i.selected })));
  };

  const imprimir = async () => {
    if (seleccionados.length === 0) {
      setError('Selecciona al menos un código QR');
      return;
    }
    setGenerando(true);
    setError('');
    try {
      await descargarQrLote(seleccionados);
      onCerrar();
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'No se pudo generar el PDF');
    } finally {
      setGenerando(false);
    }
  };

  return (
    <AnimatePresence>
      {abierto && (
        <>
          <motion.div
            className="fixed inset-0 z-[70] bg-black/75 backdrop-blur-sm"
            initial="hidden"
            animate="visible"
            exit="hidden"
            variants={backdropVariants}
            onClick={onCerrar}
          />
          <motion.div
            className="pointer-events-none fixed inset-0 z-[80] flex items-center justify-center p-4"
            initial="hidden"
            animate="visible"
            exit="hidden"
            variants={modalVariants}
          >
            <div
              className="card pointer-events-auto flex max-h-[92dvh] w-full max-w-lg flex-col overflow-hidden shadow-2xl"
              role="dialog"
              aria-label={titulo}
            >
              <div className="flex items-center justify-between border-b border-line px-5 py-4">
                <div className="min-w-0">
                  <h3 className="font-display text-xl font-bold text-cream">{titulo}</h3>
                  <p className="text-xs text-husk">{seleccionados.length} seleccionados de {visibles.length}</p>
                </div>
                <button
                  onClick={onCerrar}
                  aria-label="Cerrar"
                  className="flex h-9 w-9 items-center justify-center rounded-xl border border-line bg-ink text-husk hover:text-cream"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <div className="flex shrink-0 gap-1.5 overflow-x-auto overflow-y-hidden border-b border-line px-5 py-3">
                {(
                  [
                    ['todos', 'Todos'],
                    ['colmena', 'Colmenas'],
                    ['nucleo', 'Núcleos'],
                    ['fecundador', 'Fecundadores'],
                  ] as const
                ).map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => cambiarFiltro(id)}
                    aria-pressed={filtro === id}
                    className={`shrink-0 rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors ${
                      filtro === id
                        ? 'border-honey bg-honey text-ink'
                        : 'border-line bg-ink text-husk hover:border-honey/50 hover:text-cream'
                    }`}
                  >
                    {label} <span className="opacity-70">{cuentas[id]}</span>
                  </button>
                ))}
              </div>
              <div className="flex shrink-0 items-center justify-between gap-2 border-b border-line px-5 py-3">
                <button
                  onClick={() => marcarTodos(true)}
                  className="rounded-xl border border-line bg-ink px-3 py-1.5 text-xs font-semibold text-cream hover:border-honey/50"
                >
                  Marcar todos
                </button>
                <button
                  onClick={() => marcarTodos(false)}
                  className="rounded-xl border border-line bg-ink px-3 py-1.5 text-xs font-semibold text-cream hover:border-honey/50"
                >
                  Desmarcar
                </button>
                <div className="ml-auto flex items-center gap-1 text-xs text-husk">
                  <Layers className="h-3.5 w-3.5" /> 3×3 · A4
                </div>
              </div>
              <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 py-4">
                <div className="space-y-2">
                  {visibles.map(({ it, idx }) => {
                    const key = it.tipo + ':' + it.entidad.id + ':' + idx;
                    return (
                      <label
                        key={key}
                        className="flex items-center gap-3 rounded-xl border border-line bg-ink/40 px-3 py-2.5 hover:border-honey/40"
                      >
                        <input
                          type="checkbox"
                          checked={!!it.selected}
                          onChange={() => toggle(idx)}
                          className="h-4 w-4 rounded border-line accent-honey"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between">
                            <span className="font-mono text-sm font-semibold text-cream">{it.entidad.code}</span>
                            <span className="text-[10px] uppercase tracking-wide text-husk">{it.etiqueta}</span>
                          </div>
                          {it.entidad.name && <p className="truncate text-xs text-husk">{it.entidad.name}</p>}
                          {it.apiario && <p className="truncate text-[11px] text-husk/70">{it.apiario}</p>}
                        </div>
                      </label>
                    );
                  })}
                  {visibles.length === 0 && <p className="py-6 text-center text-sm text-husk">No hay elementos para imprimir</p>}
                </div>
                {error && <p className="mt-3 text-center text-sm text-red-500">{error}</p>}
              </div>
              <div className="grid grid-cols-2 gap-2 border-t border-line px-5 py-4">
                <button
                  onClick={onCerrar}
                  className="flex items-center justify-center gap-2 rounded-xl border border-line bg-ink px-3 py-2.5 text-sm font-semibold text-cream hover:border-honey/50"
                >
                  Cancelar
                </button>
                <button
                  onClick={imprimir}
                  disabled={generando || seleccionados.length === 0}
                  className="flex items-center justify-center gap-2 rounded-xl bg-honey px-3 py-2.5 text-sm font-bold text-ink hover:bg-honeysoft disabled:opacity-40"
                >
                  <Download className="h-4 w-4" /> {generando ? 'Generando PDF…' : 'Descargar PDF (A4)'}
                </button>
              </div>
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}
