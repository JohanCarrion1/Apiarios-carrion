import { useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { motion, AnimatePresence, type Variants } from 'framer-motion';
import { useAuth } from '../context/AuthContext';
import { uid, type Toast } from '../data';
import {
  EASE,
  backdropVariants,
  modalVariants,
  drawerVariants,
  tIn,
  tOut,
} from '../lib/motion';
import { useScrollLock } from '../hooks/useScrollLock';
import AnimatedTabs from './AnimatedTabs';
import { useScrollToTopOnMount } from '../hooks/useScrollToTopOnMount';
import { useDebouncedValue } from '../hooks/useDebouncedValue';
import StoreImage from './StoreImage';
import { normalizeProductImageUrl } from '../lib/fotos';
import { volarAlCarrito } from '../lib/volarAlCarrito';
import Logo from './Logo';
import QuantityInput from './QuantityInput';
import { HeroAmbient, HoneyDrips } from './StoreFx';
import LivingHive from './LivingHive';
import { SelectionBackdrop } from './StoreFx';
import { IconPlus } from '../ui';
import {
  STORE_MACROS,
  catEmoji,
  esMaterialBiologico,
  esPrecioConsultar,
  formatSoles,
  normalizeStoreProduct,
  POR_ENCARGO_NOTA,
  precioTexto,
  sortProducts,
  subcategoriasDe,
  type CartItem,
  type CartLine,
  type OrderLine,
  type StoreCategory,
  type StoreOrder,
  type StoreProduct,
  type Subcategoria,
} from '../types/store';
import { STORE_SEED_PRODUCTS } from '../utils/storeSeed';
import {
  loadStoreCart,
  saveStoreCart,
  loadAdminOrders,
  saveAdminOrders,
  PRODUCTS_UPDATED_EVENT,
  saveLastView,
  LAST_VIEW_STORE,
} from '../utils/storage';
import { saveTiendaUltimaVista, loadTiendaUltimaVista, saveUltimaVista } from '../utils/lastView';
import * as productsService from '../lib/productsService';
import { isEmailAdmin } from '../lib/adminAccess';
import { CONTACT_EMAIL, WHATSAPP_NUMBER, WHATSAPP_LABEL } from '../config';
import { sanitizeText, sanitizeUrl } from '../utils/sanitize';
import StoreFooter from './StoreFooter';
import {
  CifrasApiario,
  SabiasQue,
  Testimonios,
  Garantias,
  PreguntasFrecuentes,
} from './store/StoreExtras';
import PagoYapeModal from './PagoYapeModal';
import PagoMercadoPagoModal from './PagoMercadoPagoModal';
import { leerRetornoMercadoPago } from '../services/mercadoPago';

const WA_MENSAJE_CONSULTA = 'Hola Apiarios Carrión, quisiera consultar por productos 🍯';

const normalize = (s: string) =>
  s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

const buildOrderMessage = (userEmail: string | null, lines: CartLine[]): string => {
  const items = lines
    .map((l) => {
      const nombre = l.product?.nombre || 'Producto';
      if (l.product?.consultarPrecio) return `${nombre} × ${l.cantidad} — Precio por consultar`;
      return `${nombre} × ${l.cantidad} — ${formatSoles((l.product?.precio || 0) * l.cantidad)}`;
    })
    .join('\n');
  const total = lines.reduce(
    (sum, l) => sum + (l.product && !l.product.consultarPrecio ? (l.product.precio || 0) * l.cantidad : 0),
    0
  );
  const linesMsg = [
    '*Pedido · Apiarios Carrión*',
    '',
    items,
    '',
    '──────────────────',
    `*Total: ${formatSoles(total)}*`,
    userEmail ? `\nCliente: ${userEmail}` : '',
  ]
    .filter(Boolean)
    .join('\n');
  return linesMsg;
};

function StoreToasts({ toasts }: { toasts: Toast[] }) {
  return (
    <div className="fixed bottom-24 right-4 z-[80] flex w-[min(19rem,calc(100vw-2rem))] flex-col gap-2 sm:right-5">
      <AnimatePresence>
        {toasts.map((t) => (
          <motion.div
            key={t.id}
            layout
            className="card relative flex items-start gap-3 overflow-hidden border-sage/50 p-4 shadow-[0_16px_40px_rgba(0,0,0,.5)]"
            initial={{ opacity: 0, x: 80, scale: 0.9 }}
            animate={{ opacity: 1, x: 0, scale: 1, transition: { type: 'spring', stiffness: 380, damping: 24 } }}
            exit={{ opacity: 0, x: 60, scale: 0.95, transition: { duration: 0.22 } }}
          >
            <motion.span
              className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-sage text-ink"
              initial={{ scale: 0, rotate: -90 }}
              animate={{ scale: [0, 1.25, 1], rotate: 0 }}
              transition={{ duration: 0.45, ease: 'easeOut', delay: 0.1 }}
            >
              <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={3.2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                <motion.path
                  d="M5 12.5l4.5 4.5L19 7.5"
                  initial={{ pathLength: 0 }}
                  animate={{ pathLength: 1 }}
                  transition={{ duration: 0.35, delay: 0.3, ease: 'easeOut' }}
                />
              </svg>
            </motion.span>
            <motion.div
              className="min-w-0"
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.15, duration: 0.3 }}
            >
              <p className="text-sm font-semibold text-cream">{t.title}</p>
              {t.desc && <p className="mt-0.5 truncate font-mono text-[11px] text-husk">{t.desc}</p>}
            </motion.div>
            <motion.span
              aria-hidden
              className="absolute inset-x-0 bottom-0 h-[3px] origin-left bg-sage"
              initial={{ scaleX: 1 }}
              animate={{ scaleX: 0 }}
              transition={{ duration: 3.1, ease: 'linear' }}
            />
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
}

function ProductCard({
  product,
  onOpen,
  onAdd,
}: {
  product: StoreProduct;
  onOpen: (p: StoreProduct) => void;
  onAdd: (p: StoreProduct) => void;
}) {
  const emoji = catEmoji(product.categoria);
  const porEncargo = esMaterialBiologico(product);
  const agotado = !product.activo || (!porEncargo && product.stock <= 0);

  const [recienAgregado, setRecienAgregado] = useState(false);
  const [pulso, setPulso] = useState(0);
  useEffect(() => {
    if (!recienAgregado) return;
    const t = setTimeout(() => setRecienAgregado(false), 1300);
    return () => clearTimeout(t);
  }, [recienAgregado, pulso]);

  const precioCard = esPrecioConsultar(product) ? 'A consultar' : precioTexto(product);
  return (
    <motion.div
      onClick={() => onOpen(product)}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {

        if (e.target !== e.currentTarget) return;
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onOpen(product);
        }
      }}
      whileHover={{ y: -4 }}
      whileTap={{ scale: 0.98 }}
      transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
      className="card card-sheen group flex h-full min-h-[284px] flex-col overflow-hidden text-left sm:min-h-[318px]"
    >
      <div className="relative">
        <StoreImage
          src={normalizeProductImageUrl(product.imageUrl)}
          alt={product.nombre}
          emoji={emoji}
          className="h-28 w-full rounded-t-[14px] sm:h-32"
        />
        {porEncargo && (
          <span className="absolute left-2 top-2 rounded-full bg-amber-400 px-2.5 py-1 text-[10px] font-black uppercase tracking-wide text-amber-950 shadow-lg">
            Por encargo
          </span>
        )}
        {product.badge && !porEncargo && (
          <span className="absolute left-2 top-2 rounded-full bg-honey px-2.5 py-1 text-[10px] font-black uppercase tracking-wide text-ink shadow-lg">
            {product.badge}
          </span>
        )}
        {product.subcategoria && (
          <span className="absolute bottom-2 left-2 max-w-[calc(100%-1rem)] truncate rounded-full bg-ink/70 px-2 py-0.5 text-[10px] font-semibold leading-none text-honey backdrop-blur-sm">
            {product.subcategoria}
          </span>
        )}
      </div>
      <div className="flex flex-1 flex-col p-3 sm:px-3.5 sm:pt-3.5 sm:pb-4">

        <span className="tick-label mb-1 line-clamp-2 shrink-0" title={product.categoria}>
          {product.categoria}
        </span>
        <h3 className="line-clamp-2 font-display text-sm font-semibold leading-snug text-cream sm:text-base">
          {product.nombre}
        </h3>
        {product.descripcion && (
          <p className="mt-1 line-clamp-2 text-[11px] leading-relaxed text-husk sm:text-xs">
            {product.descripcion}
          </p>
        )}

        <div className="mt-auto flex items-end gap-1.5 border-t border-line/60 pt-2.5">
          <span className="flex min-w-0 shrink items-center gap-1.5">
            <span
              className={`min-w-0 shrink truncate font-black leading-none text-honey ${
                product.consultarPrecio ? 'text-xs' : 'text-base sm:text-lg'
              }`}
              title={precioTexto(product)}
            >
              {precioCard}
            </span>
            <span
              className="min-w-0 shrink truncate text-[10px] leading-none text-husk sm:text-[11px]"
              title={product.unidad}
            >
              {product.unidad}
            </span>
          </span>
          {agotado && (
            <span className="shrink-0 rounded-full bg-coral/15 px-2 py-0.5 text-[10px] font-bold leading-none text-coral">
              Agotado
            </span>
          )}
          <div className="relative -mb-1.5 -mr-1.5 ml-auto shrink-0 self-end sm:-mb-1">
            <AnimatePresence>
              {recienAgregado && (
                <>
                  <motion.span
                    key={`ring-${pulso}`}
                    aria-hidden
                    className="pointer-events-none absolute inset-0 rounded-full border-2 border-sage"
                    initial={{ scale: 1, opacity: 0.9 }}
                    animate={{ scale: 2.4, opacity: 0 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.65, ease: 'easeOut' }}
                  />
                  <motion.span
                    key={`ring2-${pulso}`}
                    aria-hidden
                    className="pointer-events-none absolute inset-0 rounded-full bg-sage/40"
                    initial={{ scale: 1, opacity: 0.7 }}
                    animate={{ scale: 1.9, opacity: 0 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.5, ease: 'easeOut', delay: 0.05 }}
                  />
                  {Array.from({ length: 8 }).map((_, i) => {
                    const ang = (i / 8) * Math.PI * 2;
                    return (
                      <motion.span
                        key={`chispa-${pulso}-${i}`}
                        aria-hidden
                        className="pointer-events-none absolute left-1/2 top-1/2 -ml-[3px] -mt-[3px] h-1.5 w-1.5 rounded-full bg-sage"
                        initial={{ x: 0, y: 0, opacity: 1, scale: 1 }}
                        animate={{ x: Math.cos(ang) * 30, y: Math.sin(ang) * 30, opacity: 0, scale: 0.3 }}
                        exit={{ opacity: 0 }}
                        transition={{ duration: 0.6, ease: 'easeOut' }}
                      />
                    );
                  })}
                  <motion.span
                    key={`plus-${pulso}`}
                    aria-hidden
                    className="pointer-events-none absolute -top-1 left-1/2 -translate-x-1/2 text-xs font-black text-sage"
                    initial={{ y: 0, opacity: 1, scale: 0.6 }}
                    animate={{ y: -32, opacity: 0, scale: 1.25 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.8, ease: 'easeOut' }}
                  >
                    +1
                  </motion.span>
                </>
              )}
            </AnimatePresence>
            <motion.button
              onClick={(e) => {
                e.stopPropagation();
                if (!agotado) volarAlCarrito(e.currentTarget);
                onAdd(product);
                setPulso((n) => n + 1);
                setRecienAgregado(true);
              }}
              disabled={agotado}
              aria-label={`Agregar ${product.nombre} al carrito`}
              animate={recienAgregado ? { scale: [1, 1.35, 0.94, 1], rotate: [0, -14, 8, 0] } : { scale: 1, rotate: 0 }}
              transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
              whileTap={{ scale: 0.88 }}
              style={{ aspectRatio: '1 / 1' }}
              className={`btn-redondo flex size-8 min-h-8 min-w-8 shrink-0 items-center justify-center rounded-full p-0 text-ink transition-colors duration-200 disabled:cursor-not-allowed disabled:opacity-40 sm:size-9 sm:min-h-9 sm:min-w-9 ${
                recienAgregado ? 'bg-sage' : 'bg-honey hover:bg-honeysoft'
              }`}
            >
              {recienAgregado ? (
                <motion.svg
                  key={`check-${pulso}`}
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth={3}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className="h-4 w-4 sm:h-[18px] sm:w-[18px]"
                  aria-hidden
                >
                  <motion.path
                    d="M5 12.5l4.5 4.5L19 7.5"
                    initial={{ pathLength: 0 }}
                    animate={{ pathLength: 1 }}
                    transition={{ duration: 0.35, ease: 'easeOut', delay: 0.08 }}
                  />
                </motion.svg>
              ) : (
                <IconPlus className="h-4 w-4 sm:h-[18px] sm:w-[18px]" />
              )}
            </motion.button>
          </div>
        </div>
      </div>
    </motion.div>
  );
}

function ProductDetailModal({
  product,
  onClose,
  onAdd,
  onExitComplete,
}: {
  product: StoreProduct | null;
  onClose: () => void;
  onAdd: (p: StoreProduct, qty: number) => void;
  onExitComplete?: () => void;
}) {
  const [qty, setQty] = useState(1);
  const [closing, setClosing] = useState(false);

  const porEncargo = !!product && esMaterialBiologico(product);
  const maxQty = porEncargo ? 999 : (product?.stock ?? 0);
  const agotado = !product || !product.activo || (!porEncargo && product.stock <= 0);

  useEffect(() => {
    setQty(1);
  }, [product?.id]);

  const handleClose = () => {
    if (closing) return;
    setClosing(true);
    setTimeout(() => {
      setClosing(false);
      onClose();
    }, 160);
  };

  return (
    <AnimatePresence onExitComplete={onExitComplete}>
      {product && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <motion.div
            variants={backdropVariants}
            initial="hidden"
            animate="visible"
            exit="exit"
            className="absolute inset-0 bg-black/75 backdrop-blur-sm touch-none"
            onClick={handleClose}
          />
          <motion.div
            variants={modalVariants}
            initial="hidden"
            animate="visible"
            exit="exit"
            className="card relative flex max-h-[85vh] w-full max-w-md flex-col overflow-hidden shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-line px-5 py-4">
              <h2 className="font-display text-lg font-bold text-cream">Detalle</h2>
              <button
                onClick={handleClose}
                aria-label="Cerrar"
                className="flex h-9 w-9 items-center justify-center rounded-lg border border-line text-husk transition-colors hover:border-honey/60 hover:text-cream"
              >
                ✕
              </button>
            </div>

            <div className="modal-cuerpo flex-1">
              {product && (
                <div className="p-5">
                  <StoreImage
                    src={normalizeProductImageUrl(product.imageUrl)}
                    alt={product.nombre}
                    emoji={catEmoji(product.categoria)}
                    className="aspect-[4/3] w-full rounded-xl border border-line"
                  />
                  <div className="mt-4">
                    <span className="tick-label">{product.categoria}</span>
                    <h3 className="mt-1 font-display text-xl font-bold text-cream">{product.nombre}</h3>
                    {product.subcategoria && (
                      <span className="mb-2 inline-flex rounded-full bg-honey/10 px-2 py-0.5 text-[11px] font-semibold text-honey">
                        {product.subcategoria}
                      </span>
                    )}
                    {product.badge && (
                      <span className="mb-2 ml-1.5 inline-flex rounded-full bg-honey px-2 py-0.5 text-[10px] font-black uppercase tracking-wide text-ink">
                        {product.badge}
                      </span>
                    )}
                    <p className="mt-2 text-sm leading-relaxed text-husk">{product.descripcion}</p>
                    {porEncargo && (
                      <p className="mt-2 inline-flex rounded-lg bg-amber-400/10 px-3 py-1.5 text-xs font-semibold text-amber-300">
                        🐝 {POR_ENCARGO_NOTA}
                      </p>
                    )}
                    <div className="mt-3 flex flex-wrap items-end gap-x-4 gap-y-1">
                      <span
                        className={`font-black text-honey ${
                          product.consultarPrecio ? 'text-sm' : 'text-2xl'
                        }`}
                      >
                        {precioTexto(product)}
                      </span>
                      <span className="text-xs text-husk">
                        {product.unidad}
                        {porEncargo ? ' · Por encargo' : !agotado && ` · Stock: ${product.stock}`}
                      </span>
                    </div>
                  </div>
                </div>
              )}
            </div>

            <div className="border-t border-line p-4">
              <div className="flex items-center gap-3">
                <QuantityInput
                  value={qty}
                  onChange={setQty}
                  min={1}
                  max={maxQty}
                  disabled={agotado}
                  size="lg"
                  ariaLabel={product?.nombre}
                />
                <button
                  onClick={(e) => {
                    if (!product) return;
                    if (!agotado) volarAlCarrito(e.currentTarget);
                    onAdd(product, qty);
                  }}
                  disabled={agotado}
                  className="flex-1 rounded-xl bg-honey py-3 text-sm font-bold text-ink transition-colors hover:bg-honeysoft disabled:cursor-not-allowed disabled:bg-line2 disabled:text-husk"
                >
                  {agotado ? 'Agotado' : 'Agregar al carrito'}
                </button>
              </div>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}

function CartDrawer({
  open,
  onClose,
  lines,
  onUpdateQty,
  onRemove,
  onClear,
  onOrder,
  onOrderYape,
}: {
  open: boolean;
  onClose: () => void;
  lines: CartLine[];
  onUpdateQty: (productId: string, qty: number) => void;
  onRemove: (productId: string) => void;
  onClear: () => void;
  onOrder: () => void;

  onOrderYape: () => void;
}) {
  const subtotal = lines.reduce(
    (sum, l) => sum + (l.product && !l.product.consultarPrecio ? (l.product.precio || 0) * l.cantidad : 0),
    0
  );
  const count = lines.reduce((sum, l) => sum + l.cantidad, 0);

  const hayPrecioPorConsultar = lines.some((l) => l.product?.consultarPrecio);
  const puedePagarse = subtotal > 0 && !hayPrecioPorConsultar;

  return (
    <AnimatePresence>
      {open && (
        <>
          <motion.div
            variants={backdropVariants}
            initial="hidden"
            animate="visible"
            exit="exit"
            className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm touch-none"
            onClick={onClose}
          />
          <motion.div
            variants={drawerVariants}
            initial="hidden"
            animate="visible"
            exit="exit"
            className="fixed right-0 top-0 bottom-0 z-50 flex w-full max-w-md flex-col bg-pane shadow-2xl sm:rounded-l-2xl sm:border-l sm:border-line"
          >
            <div className="flex items-center justify-between border-b border-line px-5 py-4">
              <h2 className="font-display text-lg font-bold text-cream">
                🛒 Carrito {count > 0 && <span className="text-honey">({count})</span>}
              </h2>
              <button
                onClick={onClose}
                aria-label="Cerrar carrito"
                className="flex h-9 w-9 items-center justify-center rounded-lg border border-line text-husk transition-colors hover:border-honey/60 hover:text-cream"
              >
                ✕
              </button>
            </div>

            <div className="modal-cuerpo flex-1 p-4">
              {lines.length === 0 ? (
                <div className="flex h-full flex-col items-center justify-center gap-3 text-center">
                  <span className="text-5xl">🧺</span>
                  <p className="text-husk">Tu carrito está vacío.</p>
                  <p className="text-sm text-husk/60">Explora el catálogo y agrega tus productos.</p>
                </div>
              ) : (
                <ul className="space-y-3">
                  {lines.map((l) => {
                    const p = l.product;
                    if (!p) return null;
                    return (
                      <li key={l.productId} className="flex items-center gap-3 rounded-xl border border-line bg-ink/40 p-3">
                        <StoreImage
                          src={normalizeProductImageUrl(p.imageUrl)}
                          alt={p.nombre}
                          emoji={catEmoji(p.categoria)}
                          className="h-16 w-16 flex-shrink-0 rounded-lg border border-line"
                        />
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-semibold text-cream">{p.nombre}</p>
                          <p className="text-xs text-husk">
                            {precioTexto(p)} · {p.unidad}
                          </p>
                          <div className="mt-1.5 flex items-center gap-2">
                            <QuantityInput
                              value={l.cantidad}
                              onChange={(next) => onUpdateQty(l.productId, next)}
                              min={1}
                              max={esMaterialBiologico(p) ? 999 : p.stock}
                              size="sm"
                              ariaLabel={p.nombre}
                            />
                            <span className="ml-auto text-sm font-bold text-honey">
                              {p.consultarPrecio ? 'Precio por consultar' : formatSoles(p.precio * l.cantidad)}
                            </span>
                            <button
                              onClick={() => onRemove(l.productId)}
                              aria-label={`Eliminar ${p.nombre}`}
                              className="flex h-7 w-7 items-center justify-center rounded-lg text-coral transition-colors hover:bg-coral/10"
                            >
                              🗑️
                            </button>
                          </div>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>

            {lines.length > 0 && (
              <div className="border-t border-line p-4">
                <div className="mb-1 flex items-center justify-between text-sm text-husk">
                  <span>Subtotal</span>
                  <span className="font-mono">{formatSoles(subtotal)}</span>
                </div>
                <div className="mb-4 flex items-center justify-between">
                  <span className="font-display text-base font-bold text-cream">Total</span>
                  <span className="font-display text-2xl font-black text-honey">{formatSoles(subtotal)}</span>
                </div>
                <div className="flex flex-col gap-2">
                  <button
                    onClick={onOrder}
                    disabled={!puedePagarse}
                    title={
                      puedePagarse
                        ? 'Pagar con Mercado Pago'
                        : 'Hay productos sin precio publicado. Confirma el monto por WhatsApp.'
                    }
                    className="w-full rounded-xl bg-honey py-3 text-sm font-bold text-ink transition-colors hover:bg-honeysoft disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {puedePagarse ? 'Pagar con Mercado Pago' : 'Confirmar por WhatsApp'}
                  </button>
                  <div className="flex gap-2">
                    <button
                      onClick={onClear}
                      className="rounded-xl border border-line px-4 py-2.5 text-sm font-semibold text-husk transition-colors hover:border-coral/60 hover:text-coral"
                    >
                      Vaciar carrito
                    </button>
                    {puedePagarse && (
                      <button
                        onClick={onOrderYape}
                        className="flex-1 rounded-xl border border-honey/40 py-2.5 text-sm font-semibold text-honey transition-colors hover:bg-honey/10"
                      >
                        Pagar con Yape
                      </button>
                    )}
                  </div>
                </div>
              </div>
            )}
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}

const OFICIO_CARDS = [
  {
    titulo: 'Genética de altura',
    emoji: '🧬',
    texto:
      'Seleccionamos año tras año las colonias mejor adaptadas a la sierra: abejas tolerantes al frío y a los bruscos cambios de temperatura de la Cordillera Blanca. Cada colmena está identificada individualmente y se registra su comportamiento en el apiario.',
  },
  {
    titulo: 'Floración andina',
    emoji: '🌸',
    texto:
      'El flujo principal de néctar llega con la floración del eucalipto (marzo a mayo), y lo complementamos con tarwi, retama y las flores silvestres de montaña que rodean el apiario.',
  },
  {
    titulo: 'Cosecha responsable',
    emoji: '🍯',
    texto:
      'Miel cruda, sin mezclar ni sobrecalentar ni pasteurizar: sale de la cosecha como sale del panal. Dejamos siempre las reservas necesarias a cada colmena y trabajamos sin transgénicos ni tratamientos invasivos.',
  },
  {
    titulo: 'Apiario familiar y artesanal',
    emoji: '🏡',
    texto:
      'Una operación familiar, hecha a mano cuadro por cuadro. Atipayán, Independencia, Áncash — a unos 3,050 msnm, al pie del macizo de la Cordillera Blanca.',
  },
];

const OFICIO_CALENDARIO = [
  {
    emoji: '🌧️',
    titulo: 'Temporada activa',
    periodo: 'Oct–Abr',
    texto:
      'Las lluvias reactivan la vegetación, las colonias crecen y trabajan la floración de montaña.',
  },
  {
    emoji: '🌸',
    titulo: 'Miel de eucalipto',
    periodo: 'Mar–May',
    texto:
      'El flujo principal de néctar del apiario: la floración del eucalipto y de las flores nativas.',
  },
  {
    emoji: '🍂',
    periodo: 'Jul–Sep',
    titulo: 'Época de escasez',
    texto:
      'Los meses más secos y fríos del año: cuidamos que cada colmena conserve sus reservas hasta la nueva floración.',
  },
];

const VALUE_PROPS = [
  { emoji: '🏔️', titulo: 'Apiario de altura', texto: '3,052 m sobre el mar, Cordillera Blanca' },
  { emoji: '🍯', titulo: 'Miel cruda', texto: 'Sin pasteurizar ni mezclar: como sale del panal' },
  { emoji: '🐝', titulo: 'Material vivo', texto: 'Reinas y núcleos con garantía de llegada' },
  { emoji: '🤝', titulo: 'Trato directo', texto: 'Compras al apicultor, sin intermediarios' },
];

const PROCESO_STEPS = [
  {
    num: '01',
    emoji: '🐝',
    titulo: 'Cosecha a mano',
    texto: 'Cuadro por cuadro, sin apuro y sin maltratar la colonia',
  },
  {
    num: '02',
    emoji: '🫙',
    titulo: 'Envasado en frío',
    texto: 'Sin pasteurizar: la miel conserva sus enzimas y aroma',
  },
  {
    num: '03',
    emoji: '📦',
    titulo: 'Envío cuidado',
    texto: 'Empaque protegido desde Huaraz a todo el Perú',
  },
];

const BAND_IMG = `/img/band-apicultor.jpg`;

function PublicBrandHeader({
  open,
  onMenu,
  onClose,
  activeSection,
  onNavigate,
  onWhatsApp,
  onVolver,
}: {
  open: boolean;
  onMenu: () => void;
  onClose: () => void;
  activeSection: string;
  onNavigate: (id: TabId) => void;
  onWhatsApp: () => void;
  onVolver: () => void;
}) {

  const wrapRef = useRef<HTMLDivElement>(null);

  return (
    <header className="flex items-center justify-between gap-3 py-5 sm:py-6">
      <div className="flex min-w-0 items-center gap-3">
        <Logo variant="compact" className="h-10 w-10 flex-shrink-0 sm:h-12 sm:w-12" />
        <div className="min-w-0 leading-tight">
          <p className="truncate font-display text-lg font-bold text-cream sm:text-xl">Apiarios Carrión</p>
          <p className="tick-label mt-0.5 hidden sm:block">MIEL & PRODUCTOS NATURALES · HUARAZ</p>
          <p className="tick-label mt-0.5 sm:hidden">MIEL & NATURAL · HUARAZ</p>
        </div>
      </div>

      <div className="flex flex-shrink-0 items-center gap-2 sm:gap-3">
        <motion.button
          onClick={onVolver}
          whileTap={{ scale: 0.92 }}
          aria-label="Volver al inicio"
          title="Volver al inicio"
          className="flex w-auto flex-shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-full bg-honey px-2.5 py-1.5 text-xs font-medium leading-none text-ink transition-all duration-200 hover:bg-honeysoft active:scale-95 md:gap-2 md:px-4 md:py-2 md:text-sm md:leading-normal md:shadow-[0_2px_10px_rgba(255,169,10,.35)]"
        >

          <svg
            className="h-3.5 w-3.5 shrink-0"
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
            aria-hidden="true"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2.5}
              d="M11 17l-5-5m0 0l5-5m-5 5h12"
            />
          </svg>
          Volver al inicio
        </motion.button>
        <div ref={wrapRef} className="relative flex flex-col items-end">
          <button
            onClick={onMenu}
            aria-label={open ? 'Cerrar menú' : 'Abrir menú'}
            aria-expanded={open}
            className="flex h-11 w-11 items-center justify-center rounded-full border-2 border-honey/50 text-honey transition-colors hover:border-honey hover:bg-honey/10"
          >
            <span className="relative block h-4 w-5" aria-hidden="true">
              <span
                className={`absolute left-0 top-0 h-[2px] w-full rounded-full bg-current transition-all duration-200 ease-out ${
                  open ? 'translate-y-[7px] rotate-45' : ''
                }`}
              />
              <span
                className={`absolute left-0 top-1/2 h-[2px] w-full -translate-y-1/2 rounded-full bg-current transition-all duration-200 ${
                  open ? 'opacity-0' : ''
                }`}
              />
              <span
                className={`absolute bottom-0 left-0 h-[2px] w-full rounded-full bg-current transition-all duration-200 ease-out ${
                  open ? '-translate-y-[7px] -rotate-45' : ''
                }`}
              />
            </span>
          </button>
          <BrandMenu
            open={open}
            containerRef={wrapRef}
            onClose={onClose}
            activeSection={activeSection}
            onNavigate={onNavigate}
            onWhatsApp={onWhatsApp}
          />
        </div>
      </div>
    </header>
  );
}

type TabId = 'inicio' | 'tienda' | 'oficio' | 'contacto';

const MENU_LINKS: { id: TabId; label: string; icon: string }[] = [
  { id: 'inicio', label: 'Inicio', icon: '🏠' },
  { id: 'tienda', label: 'Tienda', icon: '🛒' },
  { id: 'oficio', label: 'Nuestro oficio', icon: '🍯' },
  { id: 'contacto', label: 'Contacto', icon: '📧' },
];

const panelHexPattern = `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='28' height='49'%3E%3Cpath d='M13.99 9.25l13 7.5v15l-13 7.5-13-7.5v-15z' fill='none' stroke='%23f0a41c' stroke-width='0.5'/%3E%3C/svg%3E")`;

const dropdownVariants: Variants = {
  hidden: { opacity: 0, y: -8, scale: 0.98 },
  visible: { opacity: 1, y: 0, scale: 1, transition: tIn },
  exit: { opacity: 0, y: -8, scale: 0.98, transition: tOut },
};

const tabVariants: Variants = {
  hidden: { opacity: 0, y: 16 },
  visible: { opacity: 1, y: 0, transition: tIn },
  exit: { opacity: 0, y: -12, transition: tOut },
};

function BrandMenu({
  open,
  containerRef,
  activeSection,
  onClose,
  onNavigate,
  onWhatsApp,
}: {
  open: boolean;
  containerRef: React.RefObject<HTMLDivElement | null>;
  activeSection: string;
  onClose: () => void;
  onNavigate: (id: TabId) => void;
  onWhatsApp: () => void;
}) {

  useEffect(() => {
    if (!open) return;
    const handle = (e: MouseEvent | TouchEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) onClose();
    };
    document.addEventListener('mousedown', handle);
    document.addEventListener('touchstart', handle);
    return () => {
      document.removeEventListener('mousedown', handle);
      document.removeEventListener('touchstart', handle);
    };
  }, [open, containerRef, onClose]);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          variants={dropdownVariants}
          initial="hidden"
          animate="visible"
          exit="exit"
          role="menu"
          className="absolute right-0 top-[calc(100%+10px)] z-50 w-[232px] origin-top-right overflow-hidden rounded-xl border border-honey/40 bg-[#2A2118] p-2 shadow-[0_24px_60px_rgba(0,0,0,.55)]"
        >
          <p className="px-2 pb-2 pt-1 text-[11px] font-bold tracking-[0.16em] text-cream">
            🐝 APIARIOS CARRIÓN
          </p>

          <nav className="flex flex-col divide-y divide-honey/10">
            {MENU_LINKS.map((l) => {
              const active = activeSection === l.id;
              return (
                <button
                  key={l.id}
                  role="menuitem"
                  onClick={() => onNavigate(l.id)}
                  className={`flex w-full items-center gap-2 px-2 py-2 text-left text-sm font-medium transition-colors duration-150 ${
                    active ? 'text-honey' : 'text-cream hover:text-honey'
                  }`}
                >
                  <span className={`text-lg leading-none ${active ? 'text-honey' : 'text-husk'}`} aria-hidden="true">
                    {l.icon}
                  </span>
                  {l.label}
                </button>
              );
            })}
          </nav>

          <a
            href={`https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(WA_MENSAJE_CONSULTA)}`}
            target="_blank"
            rel="noreferrer"
            onClick={onWhatsApp}
            className="mt-2 flex items-center justify-center gap-2 rounded-lg px-3 py-2 text-xs font-bold text-white transition-opacity hover:opacity-90"
            style={{ backgroundColor: '#1FA855' }}
          >
            <svg viewBox="0 0 24 24" className="h-4 w-4 fill-current" aria-hidden="true">
              <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z" />
            </svg>
            WhatsApp
          </a>

          <p className="px-2 pb-1 pt-2 text-center text-[10px] tracking-wide text-husk">
            LUN-SÁB · 8:00-18:00
          </p>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

function FloatingCartButton({ count, onClick }: { count: number; onClick: () => void }) {
  return (
    <motion.button
      onClick={onClick}
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: 20, transition: { duration: 0.2, ease: [0.22, 1, 0.36, 1] } }}
      transition={{ delay: 0.6, duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
      whileTap={{ scale: 0.95 }}
      aria-label="Carrito"
      data-count={count}
      className="fixed bottom-5 right-4 z-40 flex items-center gap-2 rounded-full bg-honey py-3 pl-4 pr-4 text-sm font-bold text-ink shadow-[0_10px_30px_rgba(0,0,0,.5)] transition-colors hover:bg-honeysoft sm:right-5"
    >
      <motion.span key={`cart-${count}`} initial={{ rotate: count > 0 ? -18 : 0, scale: count > 0 ? 1.2 : 1 }} animate={{ rotate: 0, scale: 1 }} transition={{ type: 'spring', stiffness: 420, damping: 12 }}>🛒 Carrito</motion.span>
      {count > 0 && (
        <motion.span
          key={count}
          initial={{ scale: 1.7 }}
          animate={{ scale: 1 }}
          transition={{ type: 'spring', stiffness: 500, damping: 14 }}
          className="flex h-5 min-w-5 items-center justify-center rounded-full bg-ink px-1.5 text-[11px] font-black text-honey"
        >
          {count}
        </motion.span>
      )}
    </motion.button>
  );
}

export default function Store() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const userId = user?.uid || 'anonymous';

  const isAdminUser = !!user && isEmailAdmin(user?.email);

  const [products, setProducts] = useState<StoreProduct[]>(() => {
    try {
      const loaded = productsService.getAll();
      console.log(`🛒 Tienda cargó productos: ${loaded.length}`);
      return loaded;
    } catch (error) {
      console.error('❌ [TIENDA] Error al cargar catálogo, usando semilla:', error);
      return productsService.SEED_PRODUCTS.map((p) => ({ ...p }));
    }
  });
  const [cart, setCart] = useState<CartItem[]>(() => {
    const raw = loadStoreCart(userId);
    const saved = Array.isArray(raw) ? (raw as CartItem[]) : [];
    if (!saved.length) return [];
    const valid = new Set(products.map((p) => p.id));
    return saved.filter((c) => c && typeof c.productId === 'string' && typeof c.cantidad === 'number' && valid.has(c.productId));
  });

  const [query, setQuery] = useState('');

  const debouncedQuery = useDebouncedValue(query, 200);

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const selected = useMemo(
    () => products.find((p) => p.id === selectedId) || null,
    [products, selectedId]
  );
  const [detailExiting, setDetailExiting] = useState(false);
  const [cartOpen, setCartOpen] = useState(false);
  const [pagoAbierto, setPagoAbierto] = useState(false);
  const [pagoMpAbierto, setPagoMpAbierto] = useState(false);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [menuOpen, setMenuOpen] = useState(false);
  const location = useLocation();

  const urlTab = (location.state as { tab?: TabId } | null)?.tab;

  const savedTiendaView = useMemo(() => loadTiendaUltimaVista(user?.uid), [user?.uid]);
  const savedTab = savedTiendaView?.tab;
  const isTab = (t: string | undefined): t is TabId =>
    !!t && (t === 'inicio' || t === 'tienda' || t === 'oficio' || t === 'contacto');
  const initialTab: TabId = isTab(urlTab) ? urlTab : isTab(savedTab) ? savedTab : 'inicio';
  const [tab, setTab] = useState<TabId>(initialTab);

  const [macro, setMacro] = useState<string | null>(() => {
    if (initialTab !== 'tienda') return null;
    const saved = savedTiendaView?.macro;
    return typeof saved === 'string' && STORE_MACROS.some((m) => m.nombre === saved) ? saved : null;
  });
  const [sub, setSub] = useState<Subcategoria>(() => {
    if (initialTab !== 'tienda') return 'Todas' as Subcategoria;
    const savedMacro = savedTiendaView?.macro;
    const savedSub = savedTiendaView?.sub;
    if (
      typeof savedSub === 'string' &&
      savedSub !== 'Todas' &&
      typeof savedMacro === 'string' &&
      subcategoriasDe(savedMacro).includes(savedSub)
    ) {
      return savedSub as Subcategoria;
    }
    return 'Todas' as Subcategoria;
  });

  const [storageAlert, setStorageAlert] = useState(false);

  useEffect(() => {
    const onQuota = () => setStorageAlert(true);
    window.addEventListener(productsService.PRODUCTS_QUOTA_EVENT, onQuota);
    return () => window.removeEventListener(productsService.PRODUCTS_QUOTA_EVENT, onQuota);
  }, []);

  const handleLimpiarCache = () => {
    try {
      productsService.clearProductsCache();
    } catch {

    }
    window.location.reload();
  };

  useScrollToTopOnMount();

  useEffect(() => {
    if (user?.uid) {
      saveLastView(LAST_VIEW_STORE, user.uid);
      console.log(
        `🛒 [TIENDA] Guardada última ruta en localStorage: key=panal_v1_user_${user.uid}_lastView | valor=${LAST_VIEW_STORE}`
      );
    }
  }, [user?.uid]);

  useEffect(() => {
    const uid = user?.uid;
    if (!uid) return;
    saveTiendaUltimaVista(
      { tab, macro: macro || undefined, sub: sub === 'Todas' ? undefined : sub },
      uid
    );
  }, [tab, macro, sub, user?.uid]);

  const goToTab = (id: TabId) => {
    setTab(id);
    setMenuOpen(false);
  };

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [tab]);

  useScrollLock(!!selected || detailExiting || cartOpen || pagoAbierto);

  useEffect(() => {
    saveStoreCart(cart, userId);
  }, [cart, userId]);

  useEffect(() => {
    const applyProducts = (next: StoreProduct[]) => {
      setProducts((prev) => {
        const normalized = next.map(normalizeStoreProduct);
        const prevJson = JSON.stringify(prev.map(normalizeStoreProduct));
        const nextJson = JSON.stringify(normalized);
        if (prevJson === nextJson) return prev;
        console.log(`🔄 Productos actualizados desde admin: ${normalized.length}`);
        return normalized;
      });
    };

    const handleProductsChanged = (e: Event) => {
      const detail = (e as CustomEvent<{ products?: StoreProduct[] }>).detail;
      if (!Array.isArray(detail?.products) || detail.products.length === 0) return;
      console.log(`📡 [TIENDA] Recibido products-changed: ${detail.products.length}`);
      applyProducts(detail.products);
    };

    const handleProductsUpdated = (e: Event) => {
      const productsDetail = (e as CustomEvent<{ products?: StoreProduct[] }>).detail?.products;
      if (!Array.isArray(productsDetail) || productsDetail.length === 0) return;
      console.log('📡 [TIENDA] Recibido products-updated (evento legado):', productsDetail.length);
      applyProducts(productsDetail);
    };

    const handleStorageChange = (e: StorageEvent) => {
      if (e.key !== productsService.STORAGE_KEY || !e.newValue) return;
      console.log('📦 [TIENDA] Storage change detectado en', e.key);
      try {
        const parsed = JSON.parse(e.newValue) as StoreProduct[];
        if (Array.isArray(parsed) && parsed.length > 0) applyProducts(parsed);
      } catch (err) {
        console.error('❌ [TIENDA] JSON inválido en storage event:', err);
      }
    };

    window.addEventListener(productsService.PRODUCTS_CHANGED_EVENT, handleProductsChanged);
    window.addEventListener(PRODUCTS_UPDATED_EVENT, handleProductsUpdated);
    window.addEventListener('storage', handleStorageChange);
    return () => {
      window.removeEventListener(productsService.PRODUCTS_CHANGED_EVENT, handleProductsChanged);
      window.removeEventListener(PRODUCTS_UPDATED_EVENT, handleProductsUpdated);
      window.removeEventListener('storage', handleStorageChange);
    };
  }, []);

  useEffect(() => {
    let last = 0;
    const refresh = () => {
      const now = Date.now();
      if (now - last < 15000) return;
      last = now;
      void productsService.refreshFromCloud().catch((error) =>
        console.warn('[TIENDA] No se pudo actualizar el catálogo desde la nube:', error)
      );
    };
    refresh();
    const onVisible = () => { if (!document.hidden) refresh(); };
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('focus', refresh);
    return () => {
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('focus', refresh);
    };
  }, []);

  useEffect(() => {
    products.forEach((p) => {
      console.log(
        `📦 ${p.nombre}:`,
        p.imageUrl
          ? `✅ Tiene imagen (${p.imageUrl.startsWith('data:') ? 'base64' : p.imageUrl.substring(0, 50)})`
          : '❌ Sin imagen'
      );
    });
  }, [products]);

  const pushToast = (title: string, desc?: string) => {
    const t: Toast = { id: uid(), title, desc };
    setToasts((prev) => [...prev, t]);
    setTimeout(() => setToasts((prev) => prev.filter((x) => x.id !== t.id)), 3200);
  };

  const filtered = useMemo(() => {
    const q = normalize(debouncedQuery.trim());

    const result = products.filter((p) => {
      if (!p.activo) return false;
      if (macro && p.categoria !== macro) return false;
      if (sub !== 'Todas' && p.subcategoria !== sub) return false;
      if (q === '') return true;
      return (
        normalize(p.nombre).includes(q) ||
        normalize(p.descripcion || '').includes(q) ||
        normalize(p.subcategoria || '').includes(q) ||
        normalize(p.categoria || '').includes(q) ||
        normalize(p.unidad || '').includes(q)
      );
    });
    return sortProducts(result);
  }, [products, debouncedQuery, macro, sub]);

  const macroCounts = useMemo(() => {
    const q = normalize(debouncedQuery.trim());
    return STORE_MACROS.map((m) => ({
      emoji: m.emoji,
      nombre: m.nombre,
      count: products.filter((p) => {
        if (!p.activo) return false;
        if (p.categoria !== m.nombre) return false;
        if (sub !== 'Todas' && p.subcategoria !== sub) return false;
        if (q === '') return true;
        return (
          normalize(p.nombre).includes(q) ||
          normalize(p.descripcion || '').includes(q) ||
          normalize(p.subcategoria || '').includes(q) ||
          normalize(p.categoria || '').includes(q) ||
          normalize(p.unidad || '').includes(q)
        );
      }).length,
    }));
  }, [products, debouncedQuery, sub]);

  const subsVisibles = (macroNombre: string): string[] => {
    const declaradas = subcategoriasDe(macroNombre);
    const conProductos = new Set(
      products.filter((p) => p.activo && p.categoria === macroNombre).map((p) => p.subcategoria || '')
    );
    return ['Todas', ...declaradas.filter((s) => conProductos.has(s))];
  };

  const cartCount = useMemo(() => cart.reduce((s, c) => s + c.cantidad, 0), [cart]);

  const cartLines: CartLine[] = useMemo(
    () =>
      cart
        .map((c) => ({ ...c, product: products.find((p) => p.id === c.productId && p.activo) }))
        .filter((l) => l.product),
    [cart, products]
  );

  useEffect(() => {
    setCart((prev) => {
      const siguiente = prev.filter((c) => {
        const p = products.find((x) => x.id === c.productId);
        if (!p || !p.activo) return false;
        const cap = esMaterialBiologico(p) ? Number.MAX_SAFE_INTEGER : p.stock;
        return c.cantidad > 0 && (cap === Number.MAX_SAFE_INTEGER || c.cantidad <= cap);
      });
      if (siguiente.length === prev.length) return prev;
      return siguiente.map((c) => {
        const p = products.find((x) => x.id === c.productId);
        const cap = p && esMaterialBiologico(p) ? Number.MAX_SAFE_INTEGER : p?.stock ?? 0;
        return cap === Number.MAX_SAFE_INTEGER ? c : { ...c, cantidad: Math.min(cap, c.cantidad) };
      });
    });
  }, [products, userId]);

  const addToCart = (p: StoreProduct, qty: number) => {
    const available = esMaterialBiologico(p) ? qty : Math.min(qty, p.stock);
    if (available <= 0) return;

    const existente = cart.find((c) => c.productId === p.id);
    const cap = esMaterialBiologico(p) ? Number.MAX_SAFE_INTEGER : p.stock;
    const cantidadFinal = existente ? Math.min(cap, existente.cantidad + available) : available;
    const agregado = cantidadFinal > (existente?.cantidad ?? 0);

    setCart((prev) => {
      if (existente) {
        return prev.map((c) => (c.productId === p.id ? { ...c, cantidad: cantidadFinal } : c));
      }
      return [...prev, { productId: p.id, cantidad: available }];
    });

    if (selected) {
      setSelectedId(null);
      setDetailExiting(true);
    }
    if (agregado) pushToast('Agregado al carrito', `${p.nombre} × ${available}`);
    else pushToast('No se agregó', `Stock máximo: ${p.stock} ${p.stock === 1 ? 'unidad' : 'unidades'}`);
  };

  const updateQty = (productId: string, qty: number) => {
    setCart((prev) =>
      qty <= 0
        ? prev.filter((c) => c.productId !== productId)
        : prev.map((c) => (c.productId === productId ? { ...c, cantidad: qty } : c))
    );
  };

  const removeFromCart = (productId: string) => {
    setCart((prev) => prev.filter((c) => c.productId !== productId));
  };

  const clearCart = (silencioso = false) => {
    setCart([]);
    if (!silencioso) pushToast('Carrito vaciado');
  };

  useEffect(() => {
    const retorno = leerRetornoMercadoPago(location.search);
    if (!retorno) return;
    if (retorno.estado === 'failure') {
      pushToast('El pago no se completó', `Tu pedido ${retorno.pedido} sigue pendiente. Puedes intentarlo de nuevo.`);
    } else {

      setCart([]);
      pushToast(
        retorno.estado === 'success' ? '¡Pago recibido!' : 'Pago en proceso',
        retorno.estado === 'success'
          ? `Pedido ${retorno.pedido}: lo confirmamos y te contactamos.`
          : `Pedido ${retorno.pedido}: te avisaremos cuando Mercado Pago lo confirme.`
      );
    }
    navigate(location.pathname, { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.search]);

  const orderByWhatsApp = () => {
    if (cartLines.length === 0) return;
    const msg = buildOrderMessage(user?.email || null, cartLines);

    try {
      const lineas: OrderLine[] = cartLines.map((l) => ({
        productId: l.productId,
        nombre: l.product?.nombre || 'Producto',
        cantidad: l.cantidad,
        precio: l.product && !l.product.consultarPrecio ? l.product.precio : 0,
        consultarPrecio: l.product?.consultarPrecio,
        unidad: l.product?.unidad,
      }));
      const total = lineas.reduce((s, l) => s + (l.consultarPrecio ? 0 : l.precio * l.cantidad), 0);
      const nuevo: StoreOrder = {
        id: uid(),
        date: new Date().toISOString(),
        cliente: user?.email || undefined,
        lineas,
        total,
        estado: 'Pendiente',
      };
      const existentes = loadAdminOrders();
      saveAdminOrders([nuevo, ...existentes]);
    } catch (e) {
      console.error('[TIENDA] Error al registrar el pedido:', e);
    }
    window.open(`https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(msg)}`, '_blank');
    pushToast('Pedido enviado por WhatsApp', 'Quedó registrado para el administrador');
  };

  const handlePagarMp = () => {
    if (cartLines.length === 0) return;
    const total = cartLines.reduce(
      (sum, l) => sum + (l.product && !l.product.consultarPrecio ? (l.product.precio || 0) * l.cantidad : 0),
      0
    );
    if (!(total > 0)) {
      orderByWhatsApp();
      return;
    }
    setCartOpen(false);
    setPagoMpAbierto(true);
  };

  const handlePagarYape = () => {
    if (cartLines.length === 0) return;

    const total = cartLines.reduce(
      (sum, l) => sum + (l.product && !l.product.consultarPrecio ? (l.product.precio || 0) * l.cantidad : 0),
      0
    );
    if (!(total > 0)) {
      orderByWhatsApp();
      return;
    }
    setCartOpen(false);
    setPagoAbierto(true);
  };

  const whatsappUrl = useMemo(
    () =>
      cartLines.length > 0
        ? `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(
            buildOrderMessage(user?.email || null, cartLines)
          )}`
        : '',
    [cartLines, user?.email]
  );

  const handleWhatsappPedido = () => {
    orderByWhatsApp();
  };

  const handleBack = () => {
    try {
      localStorage.removeItem('lastSelection');
    } catch {

    }

    saveUltimaVista('/seleccionar', user?.uid);
    navigate('/seleccionar');
  };
  return (
    <div className="relative min-h-screen tienda-opaca" style={{ background: '#1a1410' }}>
      <SelectionBackdrop fixed />
      <LivingHive />

      {storageAlert && (
        <div className="fixed inset-x-0 top-0 z-[95] px-3 pt-3">
          <div className="mx-auto flex max-w-md flex-col items-center gap-3 rounded-2xl border border-coral/50 bg-ink/95 p-4 shadow-[0_10px_40px_rgba(0,0,0,.6)] backdrop-blur">
            <p className="text-center text-xs leading-relaxed text-cream">
              El almacenamiento del navegador está lleno y no se pudieron guardar todas las
              imágenes. Los productos se muestran con imágenes por defecto.
            </p>
            <button
              onClick={handleLimpiarCache}
              className="rounded-xl bg-coral px-5 py-2.5 text-sm font-bold text-white transition-colors hover:bg-coral/80"
            >
              Limpiar caché
            </button>
          </div>
        </div>
      )}

      <div className="relative z-10">

        <div className="w-full px-4 sm:px-6 lg:px-12 xl:px-16">
          <PublicBrandHeader
            open={menuOpen}
            onMenu={() => setMenuOpen((o) => !o)}
            onClose={() => setMenuOpen(false)}
            activeSection={tab}
            onNavigate={goToTab}
            onWhatsApp={() => setMenuOpen(false)}
            onVolver={handleBack}
          />
        </div>

        <AnimatePresence mode="wait">
          <motion.div key={tab} variants={tabVariants} initial="hidden" animate="visible" exit="exit">
            {tab === 'inicio' && (
              <>
                <section id="inicio" className="relative overflow-hidden pb-16">
                <div className="w-full px-4 sm:px-6 lg:px-12 xl:px-16">
                  <div className="relative z-10 flex flex-col items-center gap-8 py-10 text-center sm:py-16 lg:py-20">
                    <motion.p
                      className="tick-label mb-5 flex items-center justify-center gap-3"
                      initial={{ opacity: 0, y: 12 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.45 }}
                    >
                      <span className="h-px w-8 bg-honey/60" />
                      APIARIO DE ALTURA — HUARAZ, ÁNCASH
                    </motion.p>

                    <motion.h1
                      initial={{ opacity: 0, y: 24 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: 0.12, duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
                      className="font-display text-[2.6rem] font-black leading-[1.04] tracking-tight text-cream sm:text-6xl lg:text-6xl xl:text-7xl"
                    >
                      Abejas criadas a <em className="text-honey italic">3,052 metros,</em> miel de montaña.
                    </motion.h1>

                    <motion.p
                      initial={{ opacity: 0, y: 16 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: 0.24, duration: 0.5 }}
                      className="mt-6 max-w-xl text-base leading-relaxed text-husk sm:text-lg"
                    >
                      Somos Apiarios Carrión: criadores de abejas al pie de la Cordillera Blanca. Genética
                      adaptada a la altura, cosecha de floración andina y trato directo con el apicultor.
                    </motion.p>

                    <motion.div
                      initial={{ opacity: 0, y: 16 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: 0.34, duration: 0.5 }}
                      className="mt-8 flex flex-wrap items-center justify-center gap-3"
                    >
                      <motion.button
                        onClick={() => goToTab('tienda')}
                        whileTap={{ scale: 0.96 }}
                        className="group inline-flex items-center gap-2 rounded-full bg-honey px-6 py-3.5 text-sm font-bold text-ink transition-colors hover:bg-honeysoft"
                      >
                        Entrar a la tienda
                        <span className="transition-transform group-hover:translate-x-1">→</span>
                      </motion.button>
                      <motion.button
                        onClick={() => goToTab('oficio')}
                        whileTap={{ scale: 0.96 }}
                        className="rounded-full border border-line px-6 py-3.5 text-sm font-semibold text-cream transition-colors hover:border-honey/60 hover:text-honey"
                      >
                        Nuestro oficio
                      </motion.button>
                    </motion.div>
                  </div>
                </div>

                <HeroAmbient />

                <div
                  className="pointer-events-none absolute inset-0 z-0"
                  style={{ background: 'radial-gradient(ellipse at 50% 20%, rgba(245,166,35,0.06) 0%, transparent 60%)' }}
                  aria-hidden="true"
                />
              </section>

              <HoneyDrips />

              {(() => {
                const destacados = products
                  .filter((p) => p.activo && p.imageUrl && (p.categoria === 'Productos naturales' || p.categoria === 'Material biológico'))
                  .slice(0, 8);
                if (destacados.length < 3) return null;
                return (
                  <section className="w-full px-4 sm:px-6 lg:px-12 xl:px-16 pb-6 sm:pb-10">
                    <div className="mb-5 text-center">
                      <p className="tick-label mb-2">DEL APIARIO A TU MESA</p>
                      <h2 className="font-display text-2xl font-black tracking-tight text-cream sm:text-3xl">
                        Lo que cosechamos
                      </h2>
                    </div>
                    <div className="-mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-2 sm:mx-0 sm:grid sm:grid-cols-4 sm:gap-4 sm:overflow-visible sm:px-0 lg:grid-cols-8">
                      {destacados.map((p, i) => (
                        <motion.button
                          key={p.id}
                          type="button"
                          onClick={() => goToTab('tienda')}
                          initial={{ opacity: 0, y: 16 }}
                          whileInView={{ opacity: 1, y: 0 }}
                          viewport={{ once: true, margin: '-30px' }}
                          transition={{ duration: 0.4, delay: i * 0.05, ease: EASE }}
                          whileTap={{ scale: 0.97 }}
                          className="group relative aspect-[3/4] w-[44%] shrink-0 snap-start overflow-hidden rounded-2xl border border-honey/15 text-left sm:w-auto"
                        >
                          <StoreImage
                            src={p.imageUrl}
                            alt={p.nombre}
                            emoji="🍯"
                            className="h-full w-full"
                            imgClassName="transition-transform duration-500 group-hover:scale-105"
                          />
                          <div className="absolute inset-0 bg-gradient-to-t from-ink/90 via-ink/10 to-transparent" aria-hidden="true" />
                          <div className="absolute inset-x-0 bottom-0 p-3">
                            <p className="font-display text-sm font-bold leading-tight text-cream">{p.nombre}</p>
                            {!p.consultarPrecio && (
                              <p className="mt-0.5 font-mono text-xs font-bold text-honey">S/ {p.precio}</p>
                            )}
                          </div>
                        </motion.button>
                      ))}
                    </div>
                  </section>
                );
              })()}

              <CifrasApiario />

              <section className="w-full px-4 sm:px-6 lg:px-12 xl:px-16 py-10 sm:py-14">
                <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
                  {VALUE_PROPS.map((v, i) => (
                    <motion.div
                      key={v.titulo}
                      initial={{ opacity: 0, y: 20 }}
                      whileInView={{ opacity: 1, y: 0 }}
                      viewport={{ once: true, margin: '-40px' }}
                      transition={{ duration: 0.4, delay: i * 0.06, ease: EASE }}
                      className="rounded-xl border border-honey/10 bg-[#241C12] p-4 sm:p-5"
                    >
                      <span className="text-3xl sm:text-4xl" aria-hidden="true">
                        {v.emoji}
                      </span>
                      <h3 className="mt-3 font-display text-base font-bold text-cream">{v.titulo}</h3>
                      <p className="mt-1.5 text-sm leading-relaxed text-husk">{v.texto}</p>
                    </motion.div>
                  ))}
                </div>
              </section>

              <SabiasQue />

              <section className="w-full px-4 sm:px-6 lg:px-12 xl:px-16 py-10 sm:py-14">
                <div className="mb-10 text-center">
                  <p className="tick-label mb-2 flex items-center justify-center gap-3">
                    <span className="h-px w-8 bg-honey/60" />
                    NUESTRO PROCESO
                  </p>
                  <h2 className="font-display text-2xl font-black tracking-tight text-cream sm:text-3xl">
                    Del panal a tu mesa
                  </h2>
                </div>

                <div className="grid gap-6 sm:grid-cols-3 sm:gap-4">
                  {PROCESO_STEPS.map((s, i) => (
                    <div key={s.num} className="relative">
                      {i < PROCESO_STEPS.length - 1 && (
                        <div
                          className="pointer-events-none absolute left-full top-9 hidden h-px w-4 bg-gradient-to-r from-honey/50 to-honey/10 sm:block"
                          aria-hidden="true"
                        />
                      )}
                      <motion.div
                        initial={{ opacity: 0, y: 20 }}
                        whileInView={{ opacity: 1, y: 0 }}
                        viewport={{ once: true, margin: '-40px' }}
                        transition={{ duration: 0.4, delay: i * 0.08, ease: EASE }}
                        className="card flex h-full flex-col p-5"
                      >
                        <div className="flex items-center gap-3">
                          <span className="font-display text-3xl font-black text-honey/30">{s.num}</span>
                          <span className="text-3xl" aria-hidden="true">
                            {s.emoji}
                          </span>
                        </div>
                        <h3 className="mt-3 font-display text-lg font-bold text-cream">{s.titulo}</h3>
                        <p className="mt-1.5 text-sm leading-relaxed text-husk">{s.texto}</p>
                      </motion.div>
                    </div>
                  ))}
                </div>
              </section>

              <section className="relative h-[220px] overflow-hidden sm:h-[320px]">
                <StoreImage
                  src={BAND_IMG}
                  alt="Apicultor de Apiarios Carrión en la Cordillera Blanca"
                  emoji="🏔️"
                  className="h-full w-full"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-ink via-ink/55 to-ink/25" aria-hidden="true" />
                <div className="absolute inset-0 flex flex-col items-center justify-center px-6 text-center">
                  <p className="max-w-2xl font-display text-2xl font-medium italic leading-snug text-cream sm:text-4xl">
                    "La altura no se apura: se respeta."
                  </p>
                  <p className="mt-3 text-xs tracking-[0.18em] text-husk sm:mt-4 sm:text-sm">
                    — FAMILIA CARRIÓN
                  </p>
                </div>
              </section>

              <Testimonios />

              <Garantias />

              <PreguntasFrecuentes />

              <section className="w-full px-4 sm:px-6 lg:px-12 xl:px-16 py-14 sm:py-20">
                <div className="card relative overflow-hidden rounded-2xl px-6 py-10 text-center sm:px-12 sm:py-14">
                  <div
                    className="pointer-events-none absolute inset-0 opacity-[0.06]"
                    style={{ backgroundImage: panelHexPattern }}
                    aria-hidden="true"
                  />
                  <div className="relative">
                    <p className="tick-label mb-4">APIARIOS CARRIÓN · HUARAZ</p>
                    <h2 className="font-display text-2xl font-black tracking-tight text-cream sm:text-4xl">
                      ¿Listo para probar la miel de montaña?
                    </h2>
                    <p className="mx-auto mt-3 max-w-md text-sm text-husk sm:text-base">
                      Mira el catálogo y arma tu pedido por WhatsApp.
                    </p>
                    <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
                      <motion.button
                        onClick={() => goToTab('tienda')}
                        whileTap={{ scale: 0.96 }}
                        className="group inline-flex items-center gap-2 rounded-full bg-honey px-6 py-3.5 text-sm font-bold text-ink transition-colors hover:bg-honeysoft"
                      >
                        Entrar a la tienda
                        <span className="transition-transform group-hover:translate-x-1">→</span>
                      </motion.button>
                      <a
href={`https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(WA_MENSAJE_CONSULTA)}`}
                        target="_blank"
                        rel="noreferrer"
                        className="rounded-full border border-line px-6 py-3.5 text-sm font-semibold text-cream transition-colors hover:border-honey/60 hover:text-honey"
                      >
                        Escríbenos
                      </a>
                    </div>
                  </div>
                </div>
              </section>
              </>
            )}

        {tab === 'oficio' && (
              <section id="oficio" className="w-full px-4 sm:px-6 lg:px-12 xl:px-16 py-10 pb-28 sm:py-14">
            <div>
              <p className="tick-label mb-3 flex items-center justify-center gap-3 lg:justify-start">
                <span className="h-px w-8 bg-honey/60" />
                NUESTRO OFICIO
              </p>
            <h2 className="text-center font-display text-3xl font-black tracking-tight text-cream sm:text-4xl lg:text-left">
              El oficio del apicultor de altura
            </h2>
          </div>

          <p className="mx-auto mt-6 max-w-2xl text-center text-base leading-relaxed text-husk lg:mx-0 lg:text-left">
            Desde el pie de la Cordillera Blanca mantenemos nuestro apiario como lo hacían los primeros
            cosechadores de miel de la región: con paciencia, cariño y respeto por la abeja y su floración.
          </p>

          <motion.div
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, margin: '-40px' }}
            transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
            className="relative mt-8 h-[200px] overflow-hidden rounded-2xl border border-honey/15 sm:h-[300px]"
          >
            <StoreImage
              src={BAND_IMG}
              alt="Apicultor de Apiarios Carrión en la Cordillera Blanca"
              emoji="🏔️"
              className="h-full w-full"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-ink/90 via-ink/20 to-transparent" aria-hidden="true" />
            <div className="absolute inset-x-0 bottom-0 p-4 sm:p-6">
              <p className="tick-label mb-1">ATIPAYÁN · INDEPENDENCIA · ÁNCASH</p>
              <p className="font-display text-lg font-bold text-cream sm:text-2xl">A unos 3,050 msnm, al pie de la Cordillera Blanca</p>
            </div>
          </motion.div>

          <div className="mt-5 flex flex-wrap justify-center gap-2 sm:justify-start">
            {['Miel cruda', 'Sin pasteurizar', 'Sin transgénicos', 'Cosecha a mano', 'Apiario familiar'].map((t) => (
              <span key={t} className="rounded-full border border-honey/30 bg-honey/10 px-3 py-1.5 text-xs font-semibold text-honey">
                ✓ {t}
              </span>
            ))}
          </div>

          <div className="mt-10 grid gap-5 sm:grid-cols-2">
            {OFICIO_CARDS.map((c, i) => (
              <motion.div
                key={c.titulo}
                initial={{ opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, margin: '-60px' }}
                transition={{ duration: 0.45, delay: i * 0.08, ease: [0.22, 1, 0.36, 1] }}
                className="card flex items-start gap-4 p-6"
              >
                <span className="flex h-14 w-14 flex-shrink-0 items-center justify-center rounded-2xl bg-honey/10 text-3xl">
                  {c.emoji}
                </span>
                <div className="min-w-0">
                  <h3 className="font-display text-lg font-bold text-cream">{c.titulo}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-husk">{c.texto}</p>
                </div>
              </motion.div>
            ))}
          </div>

          <div className="mt-12">
            <div className="flex items-center gap-3">
              <span className="h-px w-8 bg-honey/60" />
              <p className="tick-label">DE LA FLORACIÓN A TU MESA</p>
            </div>
            <div className="mt-5 grid gap-4 sm:grid-cols-4">
              {[
                { emoji: '🌸', titulo: 'Floración andina', texto: 'Las abejas trabajan el eucalipto, el tarwi, la retama y las flores de montaña.' },
                { emoji: '🐝', titulo: 'Colmenas seleccionadas', texto: 'Cada colmena está identificada y se registra su comportamiento.' },
                { emoji: '🧑‍🌾', titulo: 'Cosecha a mano', texto: 'Cuadro por cuadro, dejando siempre las reservas a cada colmena.' },
                { emoji: '🍯', titulo: 'Envasado sin procesos', texto: 'Miel cruda, sin mezclar ni sobrecalentar ni pasteurizar.' },
              ].map((paso, i) => (
                <motion.div
                  key={paso.titulo}
                  initial={{ opacity: 0, y: 20 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, margin: '-40px' }}
                  transition={{ duration: 0.45, delay: i * 0.08, ease: [0.22, 1, 0.36, 1] }}
                  className="card relative p-5"
                >
                  <span className="absolute right-4 top-3 font-display text-3xl font-black text-honey/20">{i + 1}</span>
                  <span className="text-3xl" aria-hidden="true">{paso.emoji}</span>
                  <h4 className="mt-3 font-display text-base font-bold text-cream">{paso.titulo}</h4>
                  <p className="mt-1.5 text-sm leading-relaxed text-husk">{paso.texto}</p>
                </motion.div>
              ))}
            </div>
          </div>

          {(() => {
            const fotos = products
              .filter((p) => p.activo && p.imageUrl && (p.categoria === 'Productos naturales' || p.categoria === 'Material biológico'))
              .slice(0, 6);
            if (fotos.length < 3) return null;
            return (
              <div className="mt-12">
                <div className="flex items-center gap-3">
                  <span className="h-px w-8 bg-honey/60" />
                  <p className="tick-label">DEL APIARIO</p>
                </div>
                <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4">
                  {fotos.map((p, i) => (
                    <motion.button
                      key={p.id}
                      type="button"
                      onClick={() => goToTab('tienda')}
                      initial={{ opacity: 0, scale: 0.96 }}
                      whileInView={{ opacity: 1, scale: 1 }}
                      viewport={{ once: true, margin: '-30px' }}
                      transition={{ duration: 0.4, delay: i * 0.06, ease: [0.22, 1, 0.36, 1] }}
                      whileTap={{ scale: 0.97 }}
                      className={`group relative overflow-hidden rounded-2xl border border-honey/15 text-left ${i === 0 ? 'col-span-2 aspect-[16/9] sm:col-span-1 sm:aspect-[4/3]' : 'aspect-[4/3]'}`}
                    >
                      <StoreImage
                        src={p.imageUrl}
                        alt={p.nombre}
                        emoji="🍯"
                        className="h-full w-full"
                        imgClassName="transition-transform duration-500 group-hover:scale-105"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-ink/85 via-transparent to-transparent" aria-hidden="true" />
                      <p className="absolute inset-x-0 bottom-0 p-3 font-display text-sm font-bold text-cream">{p.nombre}</p>
                    </motion.button>
                  ))}
                </div>
              </div>
            );
          })()}

          <div className="mt-12">
            <div className="flex items-center gap-3">
              <span className="h-px w-8 bg-honey/60" />
              <p className="tick-label">CALENDARIO APÍCOLA DE LA ZONA</p>
            </div>
            <div className="mt-5 grid gap-5 sm:grid-cols-3">
              {OFICIO_CALENDARIO.map((c, i) => (
                <motion.div
                  key={c.titulo}
                  initial={{ opacity: 0, y: 20 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, margin: '-60px' }}
                  transition={{ duration: 0.45, delay: i * 0.1, ease: [0.22, 1, 0.36, 1] }}
                  className="card p-5"
                >
                  <p className="text-2xl">{c.emoji}</p>
                  <div className="mt-3 flex items-center justify-between gap-2">
                    <h4 className="font-display text-base font-bold text-cream">{c.titulo}</h4>
                    <span className="tick-label text-[10px] text-honey">{c.periodo}</span>
                  </div>
                  <p className="mt-2 text-sm leading-relaxed text-husk">{c.texto}</p>
                </motion.div>
              ))}
            </div>
          </div>

          <p className="mx-auto mt-8 max-w-3xl text-center text-sm leading-relaxed text-husk/80 lg:mx-0 lg:text-left">
            Los 3,052 metros de altura no son una anécdota: la floración tardía, el aire seco y el sol de
            montaña le dan a nuestra miel un carácter único. Por eso cada cosecha se hace a mano, cuadro
            por cuadro, y se envasa sin procesos que le quiten vida.
          </p>
              </section>
            )}

            {tab === 'tienda' && (
              <div id="tienda" className="w-full px-4 sm:px-6 lg:px-12 xl:px-16 pb-32">

        <header className="flex flex-wrap items-center justify-between gap-3 py-5 sm:py-6">
          <div className="min-w-0">
            <div className="flex items-center gap-3">
              <div className="min-w-0">
                <motion.h1
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.4 }}
                  className="font-display text-2xl sm:text-3xl font-black tracking-tight text-cream"
                >
                  Tienda
                </motion.h1>
                <motion.p
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  transition={{ delay: 0.15, duration: 0.4 }}
                  className="truncate text-sm text-husk"
                >
                  Miel, polen, cera, herramientas y material vivo del apiario
                </motion.p>
              </div>
            </div>
          </div>

          <div className="ml-auto flex items-center gap-2">
            {isAdminUser && (
              <motion.button
                onClick={() => navigate('/tienda/admin')}
                whileTap={{ scale: 0.95 }}
                initial={{ opacity: 0, x: 10 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ duration: 0.4 }}
                className="rounded-xl border border-honey/30 bg-honey/10 px-3.5 py-2.5 text-sm font-semibold text-honey transition-colors hover:bg-honey/20"
              >
                ⚙️ Panel admin
              </motion.button>
            )}
          </div>
        </header>

        <div className="mb-6 space-y-3">

          <AnimatedTabs
            className="flex flex-row items-center justify-start gap-2 overflow-x-auto scrollbar-hide"
            ariaLabel="Categorías de la tienda"
            items={macroCounts.map((m) => ({ key: m.nombre, label: m.nombre }))}
            value={macro}
            onChange={(nombre) => {
              if (nombre === macro) {
                setMacro(null);
                setSub('Todas');
              } else {
                setMacro(nombre);
                setSub('Todas');
              }
            }}
            contentClassName="relative z-10 flex shrink-0 items-center min-h-[32px]"
            buttonClassName={(active) =>
              `relative flex shrink-0 items-center whitespace-nowrap rounded-full border px-3 py-1.5 text-xs font-medium transition-colors ${
                active
                  ? 'border-transparent text-gray-900'
                  : 'border-amber-500/30 bg-[#241C12]/80 text-cream hover:border-amber-500/60'
              }`
            }
            pillClassName="border border-[#F5A623] bg-[#F5A623]"
            renderTab={(item, isActive) => {
              const m = macroCounts.find((x) => x.nombre === item.key)!;
              return (
                <>
                  <span className="mr-1 shrink-0 text-sm">{m.emoji}</span>
                  <span className="shrink-0">{m.nombre}</span>
                  <span className={`ml-1 shrink-0 text-[10px] ${isActive ? 'text-gray-900/80' : 'text-husk'}`}>
                    {m.count}
                  </span>
                  {isActive && <span className="ml-1 shrink-0 text-[10px] font-black">✓</span>}
                </>
              );
            }}
          />

          <div className="relative">
            <svg className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-husk" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-4.35-4.35M17 10a7 7 0 11-14 0 7 7 0 0114 0z" />
            </svg>
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Buscar productos…"
              className="w-full rounded-xl border border-line bg-pane py-3 pl-11 pr-4 text-sm text-cream placeholder:text-husk/60 focus:border-honey/70"
            />
          </div>

          {macro && (
            <div className="flex flex-wrap gap-2">
              {subsVisibles(macro).map((c) => {
                const active = sub === c;
                return (
                  <button
                    key={c}
                    onClick={() => setSub(c)}
                    className={`rounded-full border px-3.5 py-2 text-sm font-medium transition-all ${
                      active
                        ? 'border-honey bg-honey text-ink font-bold'
                        : 'border-line bg-pane text-husk hover:border-honey/50 hover:text-cream'
                    }`}
                  >
                    {c}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {filtered.length === 0 ? (
          <div className="card flex flex-col items-center justify-center gap-3 p-12 text-center">
            <span className="text-6xl">🔍</span>
            <p className="font-display text-lg font-bold text-cream">Sin resultados</p>
            <p className="max-w-xs text-sm text-husk">
              {query.trim()
                ? `No encontramos productos para "${query}"${macro ? ` en ${macro}` : ''}.`
                : `No hay productos${macro ? ` en ${macro}` : ''}${sub !== 'Todas' ? ` · ${sub}` : ''}.`}
            </p>
            <button
              onClick={() => {
                setQuery('');
                setMacro(null);
                setSub('Todas');
              }}
              className="mt-2 rounded-xl border border-honey/40 px-4 py-2 text-sm font-semibold text-honey transition-colors hover:bg-honey/10"
            >
              Limpiar filtros
            </button>
          </div>
        ) : (
          <motion.div layout className="grid grid-cols-2 gap-3 sm:gap-5 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-6">
            {filtered.map((p, i) => (
              <motion.div
                key={p.id}
                layout
                className="h-full"
                initial={{ opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.25, delay: Math.min(i * 0.03, 0.3), ease: [0.22, 1, 0.36, 1] }}
              >
                <ProductCard product={p} onOpen={(prod) => setSelectedId(prod.id)} onAdd={(prod) => addToCart(prod, 1)} />
              </motion.div>
            ))}
          </motion.div>
        )}
        </div>
            )}

            {tab === 'contacto' && (
              <section id="contacto" className="w-full px-4 sm:px-6 lg:px-12 xl:px-16 py-10 pb-28 sm:py-14">
                <div>
                  <p className="tick-label mb-3 flex items-center justify-center gap-3 lg:justify-start">
                    <span className="h-px w-8 bg-honey/60" />
                    CONTACTO
                  </p>
                  <h2 className="text-center font-display text-3xl font-black tracking-tight text-cream sm:text-4xl lg:text-left">
                    Hablemos de tu pedido
                  </h2>
                </div>

                <p className="mx-auto mt-6 max-w-2xl text-center text-base leading-relaxed text-husk lg:mx-0 lg:text-left">
                  Escríbenos por correo o por WhatsApp y te contamos disponibilidad, precios y opciones de
                  envío desde Huaraz, Áncash — Perú.
                </p>

                <div className="mt-10 grid gap-5 sm:grid-cols-2">
                  {CONTACT_EMAIL && (
                    <motion.div
                      initial={{ opacity: 0, y: 20 }}
                      whileInView={{ opacity: 1, y: 0 }}
                      viewport={{ once: true, margin: '-60px' }}
                      transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
                      className="card p-6"
                    >
                      <div className="flex items-start gap-4">
                        <span className="flex h-12 w-12 flex-shrink-0 items-center justify-center rounded-xl bg-honey/10 text-2xl">✉️</span>
                        <div className="min-w-0">
                          <p className="tick-label text-[10px] text-husk">CORREO</p>
                          <h3 className="mt-1 font-display text-lg font-bold text-cream">Escríbenos</h3>
                          <a
                            href={`mailto:${CONTACT_EMAIL}`}
                            className="mt-2 inline-block break-all text-sm text-honey transition-colors hover:underline"
                          >
                            {CONTACT_EMAIL}
                          </a>
                        </div>
                      </div>
                    </motion.div>
                  )}

                  {WHATSAPP_NUMBER && (
                    <motion.div
                      initial={{ opacity: 0, y: 20 }}
                      whileInView={{ opacity: 1, y: 0 }}
                      viewport={{ once: true, margin: '-60px' }}
                      transition={{ duration: 0.45, delay: 0.08, ease: [0.22, 1, 0.36, 1] }}
                      className="card p-6"
                    >
                      <div className="flex items-start gap-4">
                        <span className="flex h-12 w-12 flex-shrink-0 items-center justify-center rounded-xl bg-honey/10 text-2xl">🛒</span>
                        <div className="min-w-0">
                          <p className="tick-label text-[10px] text-husk">PEDIDOS</p>
                          <h3 className="mt-1 font-display text-lg font-bold text-cream">WhatsApp</h3>
                          <a
                            href={`https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(WA_MENSAJE_CONSULTA)}`}
                            target="_blank"
                            rel="noreferrer"
                            className="mt-2 inline-block break-all text-sm text-honey transition-colors hover:underline"
                          >
                            {WHATSAPP_LABEL || 'WhatsApp'}
                          </a>
                        </div>
                      </div>
                    </motion.div>
                  )}

                  <motion.div
                    initial={{ opacity: 0, y: 20 }}
                    whileInView={{ opacity: 1, y: 0 }}
                    viewport={{ once: true, margin: '-60px' }}
                    transition={{ duration: 0.45, delay: 0.16, ease: [0.22, 1, 0.36, 1] }}
                    className="card p-6"
                  >
                    <div className="flex items-start gap-4">
                      <span className="flex h-12 w-12 flex-shrink-0 items-center justify-center rounded-xl bg-honey/10 text-2xl">📍</span>
                      <div className="min-w-0">
                        <p className="tick-label text-[10px] text-husk">UBICACIÓN</p>
                        <h3 className="mt-1 font-display text-lg font-bold text-cream">Apiarios Carrión</h3>
                        <p className="mt-2 text-sm text-husk">Huaraz, Áncash — Perú</p>
                      </div>
                    </div>
                  </motion.div>

                  <motion.div
                    initial={{ opacity: 0, y: 20 }}
                    whileInView={{ opacity: 1, y: 0 }}
                    viewport={{ once: true, margin: '-60px' }}
                    transition={{ duration: 0.45, delay: 0.24, ease: [0.22, 1, 0.36, 1] }}
                    className="card p-6"
                  >
                    <div className="flex items-start gap-4">
                      <span className="flex h-12 w-12 flex-shrink-0 items-center justify-center rounded-xl bg-honey/10 text-2xl">🕗</span>
                      <div className="min-w-0">
                        <p className="tick-label text-[10px] text-husk">HORARIO</p>
                        <h3 className="mt-1 font-display text-lg font-bold text-cream">Atención</h3>
                        <p className="mt-2 text-sm text-husk">Lun–Sáb · 8:00 – 18:00</p>
                      </div>
                    </div>
                  </motion.div>
                </div>

                <p className="mx-auto mt-8 max-w-2xl text-center text-sm leading-relaxed text-husk/80 lg:mx-0 lg:text-left">
                  Respondemos todos los pedidos dentro del horario de atención. Si prefieres, también puedes
                  escribirnos directo desde el botón de WhatsApp que aparece junto a cada producto.
                </p>
              </section>
            )}
          </motion.div>
        </AnimatePresence>
      </div>

      <AnimatePresence>
        {tab === 'tienda' && (
          <FloatingCartButton count={cartCount} onClick={() => setCartOpen(true)} />
        )}
      </AnimatePresence>

      <ProductDetailModal
        product={selected}
        onClose={() => {
          setSelectedId(null);
          setDetailExiting(true);
        }}
        onAdd={addToCart}
        onExitComplete={() => setDetailExiting(false)}
      />

      <CartDrawer
        open={cartOpen}
        onClose={() => setCartOpen(false)}
        lines={cartLines}
        onUpdateQty={updateQty}
        onRemove={removeFromCart}
        onClear={clearCart}
        onOrder={handlePagarMp}
        onOrderYape={handlePagarYape}
      />

      <PagoMercadoPagoModal
        open={pagoMpAbierto}
        onClose={() => setPagoMpAbierto(false)}
        lines={cartLines}
        total={cartLines.reduce(
          (sum, l) => sum + (l.product && !l.product.consultarPrecio ? (l.product.precio || 0) * l.cantidad : 0),
          0
        )}
        userEmail={user?.email || null}
        userId={userId}
        initialNombre={user?.displayName || undefined}
        onUsarYape={() => {
          setPagoMpAbierto(false);
          setPagoAbierto(true);
        }}
      />

      <PagoYapeModal
        open={pagoAbierto}
        onClose={() => setPagoAbierto(false)}
        lines={cartLines}
        total={cartLines.reduce(
          (sum, l) => sum + (l.product && !l.product.consultarPrecio ? (l.product.precio || 0) * l.cantidad : 0),
          0
        )}
        userEmail={user?.email || null}
        userId={userId}
        whatsappUrl={whatsappUrl}
        initialNombre={user?.displayName || undefined}
        onWhatsapp={handleWhatsappPedido}
        onCompletado={(numero) => {
          clearCart(true);
          pushToast('¡Pedido enviado!', `${numero} quedó pendiente de pago`);
        }}
      />

      <StoreToasts toasts={toasts} />

      <StoreFooter />
    </div>
  );
}