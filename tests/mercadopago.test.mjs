

import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';

process.env.MP_ACCESS_TOKEN = 'TEST-123';
process.env.VITE_SUPABASE_URL = 'https://sb.test';
process.env.VITE_SUPABASE_PUBLISHABLE_KEY = 'pk';
process.env.SITE_URL = 'https://tienda.test';
process.env.MP_WEBHOOK_SECRET = 'abc';
process.env.SUPABASE_SERVER_SECRET = 's3';
process.env.SUPABASE_MP_SECRET_KEY = 'sb_secret_fixture';

const M = await import('../api/_mercadopago.js');
const crear = (await import('../api/mp-crear-preferencia.js')).default;
const webhook = (await import('../api/mp-webhook.js')).default;

function resFalsa() {
  const r = { code: 0, body: undefined, headers: {} };
  r.setHeader = (k, v) => { r.headers[k] = v; };
  r.status = (c) => { r.code = c; return r; };
  r.json = (b) => { r.body = b; return r; };
  r.send = (b) => { r.body = b; return r; };
  return r;
}

function instalarFetch({ pedido, productos, mpOk = true, pago } = {}) {
  const llamadas = [];
  globalThis.fetch = async (url, init = {}) => {
    llamadas.push({ url: String(url), init });
    const u = String(url);
    if (u.includes('/auth/v1/user')) return new Response(JSON.stringify({ id: 'uid-a', email: 'a@a.com', email_confirmed_at: 'x' }), { status: 200 });
    if (u.includes('collection=eq.pedidos')) {
      if (!pedido) return new Response('[]', { status: 200 });
      return new Response(JSON.stringify([{ data: { ...pedido, clienteEmail: 'a@a.com', cliente: { nombre: 'Ana', telefono: '+51 999 888 777' } } }]), { status: 200 });
    }
    if (u.includes('collection=eq.products')) {
      const id = decodeURIComponent(u.split('&id=eq.')[1].split('&')[0]);
      const p = productos?.[id];
      return new Response(JSON.stringify(p ? [{ data: p }] : []), { status: 200 });
    }
    if (u.includes('/rpc/srv_confirmar_pago')) return new Response(JSON.stringify('pagado'), { status: 200 });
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
  assert.equal(M.firmaValida({ ...ok, secret: '' }), false);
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
  await assert.rejects(M.itemsDesdeCatalogo([{ id: 'x', cantidad: 1 }], async () => new Response(JSON.stringify([{ data: { nombre: 'X', precio: 0, consultarPrecio: true } }]), { status: 200 })), /consultar/);
  await assert.rejects(M.itemsDesdeCatalogo([{ id: 'x', cantidad: 1 }], async () => new Response(JSON.stringify([{ data: { nombre: 'X', precio: 5, activo: false } }]), { status: 200 })), /disponible/);
  await assert.rejects(M.itemsDesdeCatalogo([{ id: 'x', cantidad: 0 }]), /Cantidad/);
});

function notificacion(id = '99') {
  const ts = '1700000000';
  const requestId = 'mp-req';
  const v1 = crypto.createHmac('sha256', process.env.MP_WEBHOOK_SECRET)
    .update(`id:${id};request-id:${requestId};ts:${ts};`).digest('hex');
  return req({
    headers: { 'x-request-id': requestId, 'x-signature': `ts=${ts},v1=${v1}` },
    query: { 'data.id': id, type: 'payment' },
  });
}

const pagoBase = { id: 99, status: 'approved', external_reference: 'PED-001', transaction_amount: 50, currency_id: 'PEN' };

test('sin clave de firma, el webhook y el checkout no consultan proveedores', async () => {
  delete process.env.MP_WEBHOOK_SECRET;
  try {
    const llamadas = instalarFetch();
    const res = resFalsa();
    await webhook(req(), res);
    assert.equal(res.code, 503);
    const checkout = resFalsa();
    await crear(req(), checkout);
    assert.equal(checkout.code, 503);
    assert.deepEqual(llamadas, []);
  } finally {
    process.env.MP_WEBHOOK_SECRET = 'abc';
  }
});

test('webhook: exige credencial exclusiva de servidor para habilitar Mercado Pago', async () => {
  delete process.env.SUPABASE_MP_SECRET_KEY;
  try {
    const llamadas = instalarFetch({ pago: pagoBase });
    const res = resFalsa();
    await webhook(notificacion(), res);
    assert.equal(res.code, 503);
    assert.deepEqual(llamadas, []);
  } finally {
    process.env.SUPABASE_MP_SECRET_KEY = 'sb_secret_fixture';
  }
});

test('webhook: ignora notificaciones que no son de pago y firmas falsas', async () => {
  let res = resFalsa();
  await webhook({ method: 'POST', headers: {}, query: { type: 'merchant_order', 'data.id': '1' }, body: {} }, res);
  assert.equal(res.body.ignorado, 'merchant_order');

  res = resFalsa();
  await webhook({ method: 'POST', headers: { 'x-signature': 'ts=1,v1=00' }, query: { type: 'payment', 'data.id': '5' }, body: {} }, res);
  assert.equal(res.code, 401);
});

test('webhook: con secreto confirma el pago por la función de Supabase', async () => {
  process.env.SUPABASE_SERVER_SECRET = 's3';
  const llamadas = instalarFetch({ pago: pagoBase });
  const res = resFalsa();
  await webhook(notificacion(), res);
  assert.equal(res.code, 200);
  assert.equal(res.body.resultado, 'pagado');
  const rpc = llamadas.find((l) => l.url.includes('/rpc/srv_confirmar_pago'));
  assert.ok(rpc);
  const cuerpo = JSON.parse(rpc.init.body);
  assert.equal(cuerpo.p_numero, 'PED-001');
  assert.equal(cuerpo.p_monto, 50);
  assert.equal(cuerpo.p_secret, 's3');
  assert.equal(rpc.init.headers.apikey, 'sb_secret_fixture');
  assert.equal(rpc.init.headers.Authorization, undefined);
});

test('webhook: no registra pagos de otra moneda', async () => {
  const llamadas = instalarFetch({ pago: { ...pagoBase, currency_id: 'USD' } });
  const res = resFalsa();
  await webhook(notificacion(), res);
  assert.equal(res.body.ignorado, 'pago_invalido');
  assert.equal(llamadas.some((l) => l.url.includes('/rest/v1/rpc/')), false);
});

test('la URL canónica no depende de los encabezados del visitante', () => {
  const anterior = process.env.SITE_URL;
  try {
    delete process.env.SITE_URL;
    assert.equal(M.siteUrl({ headers: { 'x-forwarded-host': 'externo.test' } }), 'https://apiarios-carrion.vercel.app');
    process.env.SITE_URL = 'https://tienda.test/ruta';
    assert.equal(M.siteUrl(), '');
  } finally {
    process.env.SITE_URL = anterior;
  }
});
