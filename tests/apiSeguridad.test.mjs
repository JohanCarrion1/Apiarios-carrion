import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import gemini from '../api/gemini.js';
import verificarComprobante from '../api/verificar-comprobante.js';

const realFetch = globalThis.fetch;
const json = (data, status = 200) => Response.json(data, { status });
const llamadas = [];
const usuario = { id: 'uid-a', email: 'apiarios@example.test' };
const mensaje = { contents: [{ role: 'user', parts: [{ text: 'Hola' }] }] };

let cupo = true;
let pedido;

before(() => {
  process.env.VITE_SUPABASE_URL = 'https://sb.test';
  process.env.VITE_SUPABASE_PUBLISHABLE_KEY = 'pk';
  process.env.GEMINI_API_KEY = 'key-test';
  globalThis.fetch = async (url, init) => {
    llamadas.push({ url, init });
    if (url.endsWith('/auth/v1/user')) return json(usuario);
    if (url.includes('collection=eq.pedidos')) return json([{ data: pedido }]);
    if (url.endsWith('/rpc/srv_consumir_cupo')) return json(cupo);
    if (/\/storage\/v1\/object\/authenticated\/(?:comprobantes|fotos)\//.test(url)) return new Response(null, { status: 404 });
    if (url.endsWith('/rpc/srv_pedido_verificacion')) return json({ resultado: 'guardado' });
    if (url.startsWith('https://generativelanguage.googleapis.com/')) return json({ candidates: [] });
    throw new Error('Llamada inesperada');
  };
});

after(() => { globalThis.fetch = realFetch; });

async function llamar(handler, body, authorization = 'Bearer prueba') {
  const res = {
    code: 0,
    data: undefined,
    setHeader() {},
    status(code) { this.code = code; return this; },
    json(data) { this.data = data; return this; },
  };
  llamadas.length = 0;
  await handler({ method: 'POST', headers: { authorization }, body }, res);
  return res;
}

test('asistente exige sesión y un cupo disponible', async () => {
  delete process.env.SUPABASE_SERVER_SECRET;
  assert.equal((await llamar(gemini, mensaje, 'prueba')).code, 401);
  assert.equal(llamadas.length, 0);

  assert.equal((await llamar(gemini, mensaje)).code, 503);
  assert.equal(llamadas.length, 1);

  process.env.SUPABASE_SERVER_SECRET = 'secret-test';
  cupo = false;
  assert.equal((await llamar(gemini, mensaje)).code, 429);
  assert.equal(llamadas.length, 2);
  cupo = true;
});

test('asistente reenvía solo los campos y límites admitidos', async () => {
  process.env.SUPABASE_SERVER_SECRET = 'secret-test';
  const res = await llamar(gemini, {
    ...mensaje,
    generationConfig: { maxOutputTokens: 999999, candidateCount: 5 },
    tools: [{ codeExecution: {} }],
  });
  assert.equal(res.code, 200);
  const envio = JSON.parse(llamadas.at(-1).init.body);
  assert.equal(envio.generationConfig.maxOutputTokens, 4096);
  assert.equal(envio.generationConfig.candidateCount, undefined);
  assert.equal(envio.tools, undefined);
  const rpc = llamadas.find((l) => l.url.endsWith('/rpc/srv_consumir_cupo'));
  assert.equal(rpc.init.headers.Authorization, 'Bearer prueba');
});

test('asistente valida el historial antes de gastar cupo', async () => {
  const res = await llamar(gemini, { contents: [{ role: 'user', parts: [] }] });
  assert.equal(res.code, 400);
  assert.equal(llamadas.length, 1);
});

test('Yape no descarga un comprobante ajeno ni analiza cuando no puede verificar el cupo', async () => {
  pedido = {
    clienteUid: 'uid-a', estado: 'pendiente_pago', metodoPago: 'yape',
    comprobantePago: { url: 'https://sb.test/storage/v1/object/public/fotos/uid-b/comprobantes/PED-42/2026-11-02/foto.jpg' },
  };
  assert.equal((await llamar(verificarComprobante, { pedido: 'PED-42' })).code, 400);
  assert.equal(llamadas.length, 2);

  delete process.env.SUPABASE_SERVER_SECRET;
  pedido.comprobantePago.url = pedido.comprobantePago.url.replace('uid-b', 'uid-a');
  const res = await llamar(verificarComprobante, { pedido: 'PED-42' });
  assert.equal(res.code, 200);
  assert.equal(res.data.estado, 'revisar');
  assert.equal(llamadas.length, 2);
});

test('Yape descarga el comprobante privado con la sesión del comprador', async () => {
  process.env.SUPABASE_SERVER_SECRET = 'secret-test';
  pedido = {
    clienteUid: 'uid-a', estado: 'pendiente_pago', metodoPago: 'yape',
    comprobantePago: { url: 'https://sb.test/storage/v1/object/authenticated/comprobantes/uid-a/9ab-2cd.png' },
  };
  const res = await llamar(verificarComprobante, { pedido: 'PED-42' });
  assert.equal(res.code, 200);
  const descarga = llamadas.find(({ url }) => url.includes('/storage/v1/'));
  assert.equal(descarga.init.headers.Authorization, 'Bearer prueba');
  assert.equal(descarga.init.redirect, 'error');
});


test('Yape usa la sesión del comprador también para comprobantes históricos', async () => {
  process.env.SUPABASE_SERVER_SECRET = 'secret-test';
  pedido = {
    clienteUid: 'uid-a', estado: 'pendiente_pago', metodoPago: 'yape',
    comprobantePago: { url: 'https://sb.test/storage/v1/object/public/fotos/uid-a/comprobantes/PED-42/2026-11-02/foto.jpg' },
  };
  const res = await llamar(verificarComprobante, { pedido: 'PED-42' });
  assert.equal(res.code, 200);
  const descarga = llamadas.find(({ url }) => url.includes('/storage/v1/'));
  assert.match(descarga.url, /\/object\/authenticated\/fotos\//);
  assert.equal(descarga.init.headers.Authorization, 'Bearer prueba');
});
