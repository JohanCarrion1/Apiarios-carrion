// ============================================================
// Utilidades compartidas de Mercado Pago (Checkout Pro) para VERCEL
// ============================================================
// El prefijo "_" hace que Vercel NO publique este archivo como endpoint.
//
// Variables de entorno (Vercel → Settings → Environment Variables), ver
// MERCADOPAGO.md:
//   MP_ACCESS_TOKEN          Access Token de Mercado Pago (TEST-... o APP_USR-...)
//   MP_WEBHOOK_SECRET        (recomendado) clave secreta de la notificación
//   FIREBASE_SERVICE_ACCOUNT (opcional) JSON de la cuenta de servicio: permite
//                            marcar el pedido como PAGADO automáticamente
//   SITE_URL                 (opcional) https://tu-dominio.com
// Ya existentes: VITE_FIREBASE_API_KEY, VITE_FIREBASE_PROJECT_ID.

import crypto from 'node:crypto';

export const MP_API = 'https://api.mercadopago.com';

export const env = (k) => String(process.env[k] || '').trim();

export const mpConfigurado = () => env('MP_ACCESS_TOKEN').length > 0;

/** URL pública del sitio (para back_urls y webhook). */
export function siteUrl(req) {
  const fijo = env('SITE_URL').replace(/\/+$/, '');
  if (fijo) return fijo;
  const host = req?.headers?.['x-forwarded-host'] || req?.headers?.host || '';
  return host ? `https://${host}` : '';
}

/** Lee el cuerpo JSON aunque llegue como texto. */
export function leerJson(req) {
  let body = req.body;
  if (typeof body === 'string') {
    try { body = JSON.parse(body); } catch { body = null; }
  }
  return body && typeof body === 'object' ? body : null;
}

/** Convierte un valor tipado de la API REST de Firestore a JS. */
export function valorFirestore(v) {
  if (!v || typeof v !== 'object') return undefined;
  if ('stringValue' in v) return v.stringValue;
  if ('integerValue' in v) return Number(v.integerValue);
  if ('doubleValue' in v) return Number(v.doubleValue);
  if ('booleanValue' in v) return v.booleanValue;
  if ('nullValue' in v) return null;
  if ('timestampValue' in v) return v.timestampValue;
  if ('arrayValue' in v) return (v.arrayValue.values || []).map(valorFirestore);
  if ('mapValue' in v) return documentoFirestore(v.mapValue);
  return undefined;
}

export function documentoFirestore(doc) {
  const out = {};
  for (const [k, v] of Object.entries(doc?.fields || {})) out[k] = valorFirestore(v);
  return out;
}

const proyecto = () => env('VITE_FIREBASE_PROJECT_ID') || env('FIREBASE_PROJECT_ID');
const docUrl = (ruta) =>
  `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(proyecto())}/databases/(default)/documents/${ruta}`;

/** Verifica el ID token de Firebase del cliente y devuelve su uid (o null). */
export async function uidDelToken(idToken, fetchFn = fetch) {
  const key = env('VITE_FIREBASE_API_KEY') || env('FIREBASE_API_KEY');
  if (!idToken || !key) return null;
  try {
    const r = await fetchFn(`https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(key)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ idToken }),
    });
    if (!r.ok) return null;
    const data = await r.json();
    return data?.users?.[0]?.localId || null;
  } catch {
    return null;
  }
}

/** Lee el pedido COMO el cliente (las reglas solo dejan al dueño o a un admin). */
export async function leerPedido(numero, idToken, fetchFn = fetch) {
  const r = await fetchFn(docUrl(`pedidos/${encodeURIComponent(numero)}`), {
    headers: { Authorization: `Bearer ${idToken}` },
  });
  if (!r.ok) return null;
  return documentoFirestore(await r.json());
}

/** Lee un producto del catálogo (lectura pública). */
export async function leerProducto(id, fetchFn = fetch) {
  const r = await fetchFn(docUrl(`products/${encodeURIComponent(id)}`));
  if (!r.ok) return null;
  return documentoFirestore(await r.json());
}

/**
 * Arma los ítems de Mercado Pago con los PRECIOS DEL SERVIDOR (catálogo), nunca
 * con los que mande el navegador. Devuelve { items, total } o lanza Error con
 * un mensaje apto para mostrar.
 */
export async function itemsDesdeCatalogo(lineas, fetchFn = fetch) {
  if (!Array.isArray(lineas) || lineas.length === 0) throw new Error('El pedido no tiene productos.');
  const items = [];
  let total = 0;
  for (const l of lineas) {
    const cantidad = Number(l?.cantidad);
    if (!l?.id || !Number.isInteger(cantidad) || cantidad < 1 || cantidad > 999) {
      throw new Error('Cantidad inválida en el pedido.');
    }
    const p = await leerProducto(l.id, fetchFn);
    if (!p || p.activo === false) throw new Error(`El producto "${l.nombre || l.id}" ya no está disponible.`);
    if (p.consultarPrecio || !(Number(p.precio) > 0)) {
      throw new Error(`"${p.nombre || l.id}" es de precio por consultar: pídelo por WhatsApp.`);
    }
    const precio = Math.round(Number(p.precio) * 100) / 100;
    items.push({
      id: String(l.id),
      title: String(p.nombre || 'Producto').slice(0, 250),
      description: p.unidad ? `Por ${p.unidad}` : undefined,
      quantity: cantidad,
      unit_price: precio,
      currency_id: 'PEN',
    });
    total += precio * cantidad;
  }
  return { items, total: Math.round(total * 100) / 100 };
}

/** Crea la preferencia de Checkout Pro. */
export async function crearPreferencia({ items, pedido, numero, uid, base }, fetchFn = fetch) {
  const token = env('MP_ACCESS_TOKEN');
  const volver = (estado) => `${base}/tienda?mp=${estado}&pedido=${encodeURIComponent(numero)}`;
  const cuerpo = {
    items,
    payer: {
      name: String(pedido?.cliente?.nombre || '').slice(0, 100) || undefined,
      email: pedido?.clienteEmail || pedido?.cliente?.correo || undefined,
      phone: pedido?.cliente?.telefono ? { number: String(pedido.cliente.telefono).replace(/\D/g, '').slice(-15) } : undefined,
    },
    external_reference: numero,
    statement_descriptor: 'APIARIOS CARRION',
    back_urls: { success: volver('success'), pending: volver('pending'), failure: volver('failure') },
    auto_return: 'approved',
    notification_url: `${base}/api/mp-webhook`,
    metadata: { pedido: numero, uid },
  };
  const r = await fetchFn(`${MP_API}/checkout/preferences`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify(cuerpo),
  });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) {
    const e = new Error(data?.message || 'Mercado Pago rechazó la solicitud.');
    e.status = r.status;
    throw e;
  }
  const sandbox = token.startsWith('TEST-');
  return { id: data.id, url: (sandbox && data.sandbox_init_point) || data.init_point };
}

/** Valida la firma `x-signature` de las notificaciones (si hay clave secreta). */
export function firmaValida({ secret, signature, requestId, dataId }) {
  if (!secret) return true; // sin clave: se confía solo en la consulta directa a la API de MP
  if (!signature) return false;
  const partes = Object.fromEntries(
    String(signature).split(',').map((p) => p.trim().split('=').map((x) => x.trim()))
  );
  if (!partes.ts || !partes.v1) return false;
  const id = /^[a-z0-9]+$/i.test(String(dataId)) ? String(dataId).toLowerCase() : String(dataId);
  const manifiesto = `id:${id};request-id:${requestId || ''};ts:${partes.ts};`;
  const esperado = crypto.createHmac('sha256', secret).update(manifiesto).digest('hex');
  const a = Buffer.from(esperado);
  const b = Buffer.from(String(partes.v1));
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

/** Consulta un pago a Mercado Pago (la fuente de verdad, no la notificación). */
export async function leerPago(paymentId, fetchFn = fetch) {
  const r = await fetchFn(`${MP_API}/v1/payments/${encodeURIComponent(paymentId)}`, {
    headers: { Authorization: `Bearer ${env('MP_ACCESS_TOKEN')}` },
  });
  if (!r.ok) return null;
  return r.json();
}

/** Firestore Admin (solo si hay cuenta de servicio). Devuelve null si no hay. */
export async function firestoreAdmin() {
  const crudo = env('FIREBASE_SERVICE_ACCOUNT');
  if (!crudo) return null;
  let cred;
  try {
    cred = JSON.parse(crudo.startsWith('{') ? crudo : Buffer.from(crudo, 'base64').toString('utf8'));
  } catch {
    console.error('[MP] FIREBASE_SERVICE_ACCOUNT no es un JSON válido.');
    return null;
  }
  const { initializeApp, getApps, cert } = await import('firebase-admin/app');
  const { getFirestore, FieldValue } = await import('firebase-admin/firestore');
  const app = getApps()[0] || initializeApp({ credential: cert(cred) });
  return { db: getFirestore(app), FieldValue };
}
