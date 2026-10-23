// Tests del backend de Mercado Pago (api/_mercadopago.js, mp-crear-preferencia, mp-webhook).
// Sin red: fetch se reemplaza por un simulador.
import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';

process.env.MP_ACCESS_TOKEN = 'TEST-123';
process.env.VITE_FIREBASE_API_KEY = 'k';
process.env.VITE_FIREBASE_PROJECT_ID = 'proj';
process.env.SITE_URL = 'https://tienda.test';

const M = await import('../api/_mercadopago.js');
const crear = (await import('../api/mp-crear-preferencia.js')).default;
const webhook = (await import('../api/mp-webhook.js')).default;

const fs = (o) => ({
  fields: Object.fromEntries(
    Object.entries(o).map(([k, v]) => [
      k,
      typeof v === 'string' ? { stringValue: v } : typeof v === 'boolean' ? { booleanValue: v } : Number.isInteger(v) ? { integerValue: String(v) } : { doubleValue: v },
    ])
  ),
});

function resFalsa() {
  const r = { code: 0, body: undefined, headers: {} };
  r.setHeader = (k, v) => { r.headers[k] = v; };
  r.status = (c) => { r.code = c; return r; };
  r.json = (b) => { r.body = b; return r; };
  r.send = (b) => { r.body = b; return r; };
  return r;
}

/** fetch simulado: catálogo, pedido, verificación de token y MP. */
function instalarFetch({ pedido, productos, mpOk = true, pago } = {}) {
  const llamadas = [];
  globalThis.fetch = async (url, init = {}) => {
    llamadas.push({ url: String(url), init });
    const u = String(url);
    if (u.includes('accounts:lookup')) return new Response(JSON.stringify({ users: [{ localId: 'uid-a' }] }), { status: 200 });
    if (u.includes('/documents/pedidos/')) {
      if (!pedido) return new Response('{}', { status: 404 });
      return new Response(JSON.stringify({ fields: {
        ...fs({ clienteUid: pedido.clienteUid, metodoPago: pedido.metodoPago, estado: pedido.estado, total: pedido.total, clienteEmail: 'a@a.com' }).fields,
        cliente: { mapValue: fs({ nombre: 'Ana', telefono: '+51 999 888 777' }) },
        productos: { arrayValue: { values: pedido.productos.map((p) => ({ mapValue: fs(p) })) } },
      } }), { status: 200 });
    }
    if (u.includes('/documents/products/')) {
      const id = decodeURIComponent(u.split('/products/')[1]);
      const p = productos?.[id];
      return p ? new Response(JSON.stringify(fs(p)), { status: 200 }) : new Response('{}', { status: 404 });
    }
    if (u.includes('/checkout/preferences')) {
      return mpOk
        ? new Response(JSON.stringify({ id: 'pref1', init_point: 'https://mp/real', sandbox_init_point: 'https://mp/sandbox' }), { status: 201 })
        : new Response(JSON.stringify({ message: 'bad' }), { status: 400 });
    }
    if (u.includes('/v1/payments/')) return pago ? new Response(JSON.stringify(pago), { status: 200 }) : new Response('{}', { status: 404 });
    return new Response('{}', { status: 404 });
  };
  return llamadas;
}

const pedidoBase = (over = {}) => ({
  clienteUid: 'uid-a', metodoPago: 'mercadopago', estado: 'pendiente_pago', total: 50,
  productos: [{ id: 'miel', nombre: 'Miel', cantidad: 2 }], ...over,
});
const catalogo = { miel: { nombre: 'Miel', precio: 25, unidad: 'kg', activo: true } };
const req = (over = {}) => ({ method: 'POST', headers: { authorization: 'Bearer tok' }, body: { pedido: 'PED-001' }, query: {}, ...over });

test('valorFirestore convierte los tipos de la API REST', () => {
  assert.equal(M.valorFirestore({ integerValue: '7' }), 7);
  assert.equal(M.valorFirestore({ doubleValue: 2.5 }), 2.5);
  assert.deepEqual(M.valorFirestore({ arrayValue: { values: [{ stringValue: 'x' }] } }), ['x']);
  assert.deepEqual(M.documentoFirestore({ fields: { a: { mapValue: { fields: { b: { booleanValue: true } } } } } }), { a: { b: true } });
});

test('firmaValida acepta la firma correcta y rechaza la manipulada', () => {
  const secret = 's3cret';
  const ts = '1700000000';
  const manifiesto = `id:abc123;request-id:rid;ts:${ts};`;
  const v1 = crypto.createHmac('sha256', secret).update(manifiesto).digest('hex');
  const ok = { secret, signature: `ts=${ts},v1=${v1}`, requestId: 'rid', dataId: 'ABC123' };
  assert.equal(M.firmaValida(ok), true);
  assert.equal(M.firmaValida({ ...ok, signature: `ts=${ts},v1=${'0'.repeat(64)}` }), false);
  assert.equal(M.firmaValida({ ...ok, dataId: 'otro' }), false);
  assert.equal(M.firmaValida({ ...ok, signature: undefined }), false);
  assert.equal(M.firmaValida({ ...ok, secret: '' }), true, 'sin clave configurada no se exige firma');
});

test('GET informa si Mercado Pago está configurado', async () => {
  const res = resFalsa();
  await crear({ method: 'GET', headers: {} }, res);
  assert.equal(res.code, 200);
  assert.deepEqual(res.body, { configurado: true });
});

test('sin sesión válida se rechaza (401)', async () => {
  instalarFetch({ pedido: pedidoBase(), productos: catalogo });
  const res = resFalsa();
  await crear(req({ headers: {} }), res);
  assert.equal(res.code, 401);
});

test('crea la preferencia con los PRECIOS DEL CATÁLOGO y la URL sandbox con token TEST', async () => {
  const llamadas = instalarFetch({ pedido: pedidoBase(), productos: catalogo });
  const res = resFalsa();
  await crear(req(), res);
  assert.equal(res.code, 200, JSON.stringify(res.body));
  assert.equal(res.body.url, 'https://mp/sandbox');
  const pref = llamadas.find((l) => l.url.includes('/checkout/preferences'));
  const cuerpo = JSON.parse(pref.init.body);
  assert.equal(cuerpo.items[0].unit_price, 25);
  assert.equal(cuerpo.items[0].quantity, 2);
  assert.equal(cuerpo.items[0].currency_id, 'PEN');
  assert.equal(cuerpo.external_reference, 'PED-001');
  assert.equal(cuerpo.notification_url, 'https://tienda.test/api/mp-webhook');
  assert.equal(cuerpo.back_urls.success, 'https://tienda.test/tienda?mp=success&pedido=PED-001');
});

test('si el total del pedido no coincide con el catálogo se bloquea (409)', async () => {
  instalarFetch({ pedido: pedidoBase({ total: 1 }), productos: catalogo });
  const res = resFalsa();
  await crear(req(), res);
  assert.equal(res.code, 409);
  assert.equal(res.body.error, 'total_distinto');
});

test('no deja pagar el pedido de otra persona ni uno ya pagado', async () => {
  instalarFetch({ pedido: pedidoBase({ clienteUid: 'otro' }), productos: catalogo });
  let res = resFalsa();
  await crear(req(), res);
  assert.equal(res.code, 404);

  instalarFetch({ pedido: pedidoBase({ estado: 'pagado' }), productos: catalogo });
  res = resFalsa();
  await crear(req(), res);
  assert.equal(res.code, 409);
});

test('rechaza productos por consultar, inactivos o con cantidad inválida', async () => {
  await assert.rejects(M.itemsDesdeCatalogo([{ id: 'x', cantidad: 1 }], async () => new Response(JSON.stringify(fs({ nombre: 'X', precio: 0, consultarPrecio: true })), { status: 200 })), /consultar/);
  await assert.rejects(M.itemsDesdeCatalogo([{ id: 'x', cantidad: 1 }], async () => new Response(JSON.stringify(fs({ nombre: 'X', precio: 5, activo: false })), { status: 200 })), /disponible/);
  await assert.rejects(M.itemsDesdeCatalogo([{ id: 'x', cantidad: 0 }]), /Cantidad/);
});

test('webhook: sin cuenta de servicio no rompe y responde 200', async () => {
  delete process.env.FIREBASE_SERVICE_ACCOUNT;
  instalarFetch({ pago: { id: 99, status: 'approved', external_reference: 'PED-001', transaction_amount: 50 } });
  const res = resFalsa();
  await webhook({ method: 'POST', headers: {}, query: { 'data.id': '99', type: 'payment' }, body: {} }, res);
  assert.equal(res.code, 200);
  assert.equal(res.body.persistido, false);
});

test('webhook: ignora notificaciones que no son de pago y firmas falsas', async () => {
  let res = resFalsa();
  await webhook({ method: 'POST', headers: {}, query: { type: 'merchant_order', 'data.id': '1' }, body: {} }, res);
  assert.equal(res.body.ignorado, 'merchant_order');

  process.env.MP_WEBHOOK_SECRET = 'abc';
  res = resFalsa();
  await webhook({ method: 'POST', headers: { 'x-signature': 'ts=1,v1=00' }, query: { type: 'payment', 'data.id': '5' }, body: {} }, res);
  assert.equal(res.code, 401);
  delete process.env.MP_WEBHOOK_SECRET;
});
