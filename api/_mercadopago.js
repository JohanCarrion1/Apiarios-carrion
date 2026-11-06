

import crypto from 'node:crypto';

export const MP_API = 'https://api.mercadopago.com';

export const env = (k) => String(process.env[k] || '').trim();

export const mpConfigurado = () => env('MP_ACCESS_TOKEN').length > 0;

export function siteUrl(req) {
  const fijo = env('SITE_URL').replace(/\/+$/, '');
  if (fijo) return fijo;
  const host = req?.headers?.['x-forwarded-host'] || req?.headers?.host || '';
  return host ? `https://${host}` : '';
}

export function leerJson(req) {
  let body = req.body;
  if (typeof body === 'string') {
    try { body = JSON.parse(body); } catch { body = null; }
  }
  return body && typeof body === 'object' ? body : null;
}

const supa = () => ({
  url: (env('VITE_SUPABASE_URL') || env('SUPABASE_URL')).replace(/\/+$/, ''),
  key: env('VITE_SUPABASE_PUBLISHABLE_KEY') || env('SUPABASE_PUBLISHABLE_KEY'),
});

export async function datosDelToken(token, fetchFn = fetch) {
  const { url, key } = supa();
  if (!token || !url || !key) return null;
  try {
    const r = await fetchFn(`${url}/auth/v1/user`, { headers: { apikey: key, Authorization: `Bearer ${token}` } });
    if (!r.ok) return null;
    const u = await r.json();
    if (!u?.id) return null;
    return { uid: u.id, email: String(u.email || '').toLowerCase(), verificado: !!(u.email_confirmed_at || u.confirmed_at) };
  } catch {
    return null;
  }
}

export async function uidDelToken(idToken, fetchFn = fetch) {
  return (await datosDelToken(idToken, fetchFn))?.uid || null;
}

export async function rpcServidor(nombre, args, fetchFn = fetch) {
  const { url, key } = supa();
  const secreto = env('SUPABASE_SERVER_SECRET');
  if (!url || !key || !secreto) return { configurado: false };
  const r = await fetchFn(`${url}/rest/v1/rpc/${nombre}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', apikey: key },
    body: JSON.stringify({ p_secret: secreto, ...args }),
  });
  if (!r.ok) throw new Error(`rpc ${nombre}: HTTP ${r.status}`);
  return { configurado: true, valor: await r.json() };
}

async function leerDoc(coleccion, id, token, fetchFn) {
  const { url, key } = supa();
  const headers = { apikey: key };
  if (token) headers.Authorization = `Bearer ${token}`;
  const r = await fetchFn(
    `${url}/rest/v1/app_docs?collection=eq.${encodeURIComponent(coleccion)}&id=eq.${encodeURIComponent(id)}&select=data&limit=1`,
    { headers }
  );
  if (!r.ok) return null;
  const filas = await r.json();
  return Array.isArray(filas) && filas[0] ? filas[0].data : null;
}

export const leerPedido = (numero, token, fetchFn = fetch) => leerDoc('pedidos', numero, token, fetchFn);

export const leerProducto = (id, fetchFn = fetch) => leerDoc('products', id, null, fetchFn);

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

export function firmaValida({ secret, signature, requestId, dataId }) {
  if (!secret) return true;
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

export async function leerPago(paymentId, fetchFn = fetch) {
  const r = await fetchFn(`${MP_API}/v1/payments/${encodeURIComponent(paymentId)}`, {
    headers: { Authorization: `Bearer ${env('MP_ACCESS_TOKEN')}` },
  });
  if (!r.ok) return null;
  return r.json();
}
