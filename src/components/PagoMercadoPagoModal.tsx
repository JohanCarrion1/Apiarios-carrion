import { useEffect, useMemo, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { modalVariants, backdropVariants } from '../lib/motion';
import { formatSoles } from '../types/store';
import type { CartLine } from '../types/store';
import type { PedidoProducto } from '../types/pedidos';
import { pedidoSubtotal } from '../types/pedidos';
import { nextPedidoNumero, crearPedido } from '../lib/pedidosService';
import { mercadoPagoConfigurado, crearEnlaceMercadoPago, MercadoPagoError } from '../services/mercadoPago';
import { useScrollLock } from '../hooks/useScrollLock';

/* ============================================================
   Modal "Pagar con Mercado Pago" (Checkout Pro)
   ============================================================
   1. Pide nombre, teléfono y dirección de entrega.
   2. Crea el pedido PED-xxx (pendiente de pago, método mercadopago).
   3. El servidor genera el enlace de cobro con los precios del catálogo.
   4. Redirige a Mercado Pago; al volver, la tienda muestra el resultado.
   Si el servidor aún no tiene las credenciales, se avisa y se ofrece Yape
   SIN crear ningún pedido.
   ============================================================ */

interface Props {
  open: boolean;
  onClose: () => void;
  lines: CartLine[];
  total: number;
  userEmail: string | null;
  userId: string;
  initialNombre?: string;
  /** Cambia al flujo de Yape (alternativa). */
  onUsarYape: () => void;
}

export default function PagoMercadoPagoModal({
  open, onClose, lines, total, userEmail, userId, initialNombre, onUsarYape,
}: Props) {
  const [nombre, setNombre] = useState('');
  const [telefono, setTelefono] = useState('');
  const [direccion, setDireccion] = useState('');
  const [errores, setErrores] = useState<{ nombre?: string; telefono?: string; direccion?: string; general?: string }>({});
  const [trabajando, setTrabajando] = useState(false);
  const [configurado, setConfigurado] = useState<boolean | null>(null);

  useScrollLock(open);

  useEffect(() => {
    if (!open) return;
    setNombre((prev) => prev || initialNombre || '');
    setTelefono('');
    setDireccion('');
    setErrores({});
    setTrabajando(false);
    setConfigurado(null);
    let vivo = true;
    mercadoPagoConfigurado().then((ok) => vivo && setConfigurado(ok));
    return () => { vivo = false; };
  }, [open, initialNombre]);

  const productos: PedidoProducto[] = useMemo(
    () =>
      lines.map((l) => ({
        id: l.productId,
        nombre: l.product?.nombre || 'Producto',
        unidad: l.product?.unidad || '',
        precio: l.product && !l.product.consultarPrecio ? l.product.precio || 0 : 0,
        consultarPrecio: l.product?.consultarPrecio || false,
        cantidad: l.cantidad,
        subtotal: pedidoSubtotal({
          precio: l.product?.precio || 0,
          consultarPrecio: l.product?.consultarPrecio || false,
          cantidad: l.cantidad,
        }),
      })),
    [lines]
  );

  const validar = (): boolean => {
    const next: typeof errores = {};
    if (!nombre.trim()) next.nombre = 'Escribe tu nombre.';
    if (!telefono.trim()) next.telefono = 'Escribe tu teléfono.';
    else if (!/^\+?[\d\s()-]{7,20}$/.test(telefono.trim())) next.telefono = 'El teléfono no parece válido.';
    if (!direccion.trim()) next.direccion = 'Escribe tu dirección.';
    if (!(total > 0)) next.general = 'El total del pedido es S/ 0. Escríbenos por WhatsApp para cotizarlo.';
    setErrores(next);
    return Object.keys(next).length === 0;
  };

  const pagar = async () => {
    if (!validar()) return;
    setTrabajando(true);
    try {
      const numero = await nextPedidoNumero();
      const pedido = await crearPedido(
        {
          clienteUid: userId,
          clienteEmail: userEmail || undefined,
          cliente: { nombre: nombre.trim(), telefono: telefono.trim(), correo: userEmail || undefined, direccion: direccion.trim() },
          productos,
          total,
          metodoPago: 'mercadopago',
        },
        numero
      );
      const url = await crearEnlaceMercadoPago(pedido.numero);
      // Redirección completa: Mercado Pago devuelve al cliente a /tienda?mp=...
      window.location.assign(url);
    } catch (err) {
      console.error('[MP] No se pudo iniciar el pago:', err);
      const msg =
        err instanceof MercadoPagoError || err instanceof Error
          ? err.message
          : 'No se pudo iniciar el pago. Intenta de nuevo.';
      setErrores({ general: msg });
      setTrabajando(false);
    }
  };

  const inputCls = (err?: string): string =>
    `w-full rounded-xl border bg-ink/60 px-4 py-3 text-sm text-cream placeholder:text-husk/50 focus:outline-none transition-colors ${
      err ? 'border-coral/60 focus:border-coral' : 'border-line focus:border-honey'
    }`;

  return (
    <AnimatePresence>
      {open && (
        <>
          <motion.div
            variants={backdropVariants}
            initial="hidden"
            animate="visible"
            exit="exit"
            className="fixed inset-0 z-[70] bg-black/70 backdrop-blur-sm"
            onClick={() => { if (!trabajando) onClose(); }}
          />
          <div className="fixed inset-0 z-[71] flex items-center justify-center overflow-y-auto p-3 sm:p-6">
            <motion.div
              variants={modalVariants}
              initial="hidden"
              animate="visible"
              exit="exit"
              className="card relative my-auto w-full max-w-lg overflow-hidden rounded-2xl border-line"
              role="dialog"
              aria-modal="true"
            >
              <div className="flex items-center justify-between border-b border-line bg-ink/40 px-5 py-4">
                <h2 className="font-display text-lg font-bold text-cream">Pagar con Mercado Pago</h2>
                <button
                  onClick={onClose}
                  disabled={trabajando}
                  aria-label="Cerrar"
                  className="flex h-9 w-9 items-center justify-center rounded-lg border border-line text-husk transition-colors hover:border-honey/60 hover:text-cream disabled:opacity-40"
                >
                  ✕
                </button>
              </div>

              <div className="modal-cuerpo max-h-[calc(100vh-10rem)] overflow-y-auto p-5">
                {configurado === false ? (
                  <div className="space-y-4 text-center">
                    <p className="text-4xl">🛠️</p>
                    <p className="font-display text-lg font-bold text-cream">Mercado Pago estará disponible muy pronto</p>
                    <p className="text-sm text-husk">
                      Todavía lo estamos activando. Mientras tanto puedes pagar con Yape: es igual de rápido.
                    </p>
                    <button
                      onClick={onUsarYape}
                      className="w-full rounded-xl bg-honey py-3 text-sm font-bold text-ink transition-colors hover:bg-honeysoft"
                    >
                      Pagar con Yape
                    </button>
                  </div>
                ) : (
                  <div className="space-y-4">
                    <div className="rounded-xl border border-line bg-ink/40 p-4 text-center">
                      <p className="text-xs uppercase tracking-wide text-husk">Total a pagar</p>
                      <p className="font-display text-3xl font-black text-honey">{formatSoles(total)}</p>
                      <p className="mt-1 text-[11px] text-husk">
                        Tarjeta, Yape, PagoEfectivo y más, dentro de Mercado Pago. Pago seguro.
                      </p>
                    </div>

                    <div>
                      <label className="mb-1 block text-xs font-mono uppercase tracking-wider text-husk">Nombre completo</label>
                      <input className={inputCls(errores.nombre)} value={nombre} onChange={(e) => setNombre(e.target.value)} autoComplete="name" />
                      {errores.nombre && <p className="mt-1 text-xs text-coral">{errores.nombre}</p>}
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-mono uppercase tracking-wider text-husk">Teléfono / WhatsApp</label>
                      <input className={inputCls(errores.telefono)} value={telefono} onChange={(e) => setTelefono(e.target.value)} inputMode="tel" autoComplete="tel" placeholder="+51 999 999 999" />
                      {errores.telefono && <p className="mt-1 text-xs text-coral">{errores.telefono}</p>}
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-mono uppercase tracking-wider text-husk">Dirección de entrega</label>
                      <input className={inputCls(errores.direccion)} value={direccion} onChange={(e) => setDireccion(e.target.value)} autoComplete="street-address" />
                      {errores.direccion && <p className="mt-1 text-xs text-coral">{errores.direccion}</p>}
                    </div>

                    {errores.general && (
                      <p className="rounded-lg border border-coral/30 bg-coral/10 p-3 text-xs text-coral">{errores.general}</p>
                    )}

                    <button
                      onClick={pagar}
                      disabled={trabajando || configurado === null}
                      className="flex w-full items-center justify-center gap-2 rounded-xl bg-honey py-3 text-sm font-bold text-ink transition-colors hover:bg-honeysoft disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      {trabajando ? 'Abriendo Mercado Pago…' : configurado === null ? 'Verificando…' : 'Ir a pagar'}
                    </button>
                    <button
                      onClick={onUsarYape}
                      disabled={trabajando}
                      className="w-full text-center text-xs text-husk underline-offset-2 transition-colors hover:text-cream hover:underline disabled:opacity-50"
                    >
                      Prefiero pagar con Yape
                    </button>
                  </div>
                )}
              </div>
            </motion.div>
          </div>
        </>
      )}
    </AnimatePresence>
  );
}
