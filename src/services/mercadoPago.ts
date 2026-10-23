// ============================================================
// Mercado Pago (Checkout Pro) — cliente
// ============================================================
// El navegador NUNCA ve credenciales ni decide precios:
//   1. crea el pedido en Firestore (método 'mercadopago', pendiente de pago),
//   2. pide a /api/mp-crear-preferencia el enlace de pago (el servidor recalcula
//      el total con el catálogo), y
//   3. redirige a Mercado Pago. Al volver, la tienda lee ?mp=...&pedido=...
// El estado "pagado" lo confirma el webhook (/api/mp-webhook) o un administrador.

import { auth } from '../lib/firebase';

export class MercadoPagoError extends Error {
  codigo: string;
  constructor(codigo: string, mensaje: string) {
    super(mensaje);
    this.codigo = codigo;
  }
}

/** ¿El servidor tiene configuradas las credenciales de Mercado Pago? */
export async function mercadoPagoConfigurado(): Promise<boolean> {
  try {
    const r = await fetch('/api/mp-crear-preferencia', { method: 'GET' });
    if (!r.ok) return false;
    const data = await r.json();
    return data?.configurado === true;
  } catch {
    return false;
  }
}

/** Devuelve la URL de pago de Mercado Pago para un pedido ya creado. */
export async function crearEnlaceMercadoPago(numeroPedido: string): Promise<string> {
  const user = auth?.currentUser;
  if (!user) throw new MercadoPagoError('sin_sesion', 'Inicia sesión para pagar.');
  const idToken = await user.getIdToken();

  let r: Response;
  try {
    r = await fetch('/api/mp-crear-preferencia', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${idToken}` },
      body: JSON.stringify({ pedido: numeroPedido }),
    });
  } catch {
    throw new MercadoPagoError('red', 'No hay conexión. Revisa tu internet e intenta de nuevo.');
  }
  const data = await r.json().catch(() => ({}));
  if (!r.ok || !data?.url) {
    throw new MercadoPagoError(data?.error || 'error', data?.mensaje || 'No se pudo iniciar el pago con Mercado Pago.');
  }
  return String(data.url);
}

export type ResultadoMP = 'success' | 'pending' | 'failure';

/** Lee ?mp=...&pedido=... al volver de Mercado Pago. */
export function leerRetornoMercadoPago(search: string): { estado: ResultadoMP; pedido: string } | null {
  const p = new URLSearchParams(search);
  const estado = p.get('mp');
  const pedido = p.get('pedido') || '';
  if ((estado === 'success' || estado === 'pending' || estado === 'failure') && /^PED-\d+$/.test(pedido)) {
    return { estado, pedido };
  }
  return null;
}
