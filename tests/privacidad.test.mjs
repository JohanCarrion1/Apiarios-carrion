import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import catalogImage from '../api/catalog-image.js';
import { verificarClaveNueva } from '../src/lib/passwordSecurity.ts';

test('ruta pública del catálogo descarga exclusivamente imágenes de productos', async () => {
  const realFetch = globalThis.fetch;
  process.env.VITE_SUPABASE_URL = 'https://sb.test';
  process.env.VITE_SUPABASE_PUBLISHABLE_KEY = 'pk';
  const llamadas = [];
  globalThis.fetch = async (url, init) => {
    llamadas.push({ url, init });
    return new Response(new Uint8Array([1, 2, 3]), { headers: { 'Content-Type': 'image/webp' } });
  };
  const pedir = async (path) => {
    const res = { cabeceras: {}, code: 0, body: undefined };
    res.setHeader = (key, value) => { res.cabeceras[key] = value; };
    res.status = (code) => { res.code = code; return res; };
    res.send = res.json = (body) => { res.body = body; return res; };
    await catalogImage({ method: 'GET', query: { path } }, res);
    return res;
  };
  const uid = '11111111-1111-4111-8111-111111111111';
  try {
    assert.equal((await pedir(`${uid}/inspections/a.webp`)).code, 404);
    assert.equal((await pedir(`${uid}/productos/../inspections/a.webp`)).code, 404);
    assert.equal((await pedir([`${uid}/productos/miel.webp`])).code, 404);
    assert.equal(llamadas.length, 0);
    const res = await pedir(`${uid}/productos/miel.webp`);
    assert.equal(res.code, 200);
    assert.equal(res.cabeceras['Content-Type'], 'image/webp');
    assert.match(llamadas[0].url, /\/storage\/v1\/object\/fotos\/[^/]+\/productos\/miel\.webp$/);
    assert.deepEqual(llamadas[0].init.headers, { apikey: 'pk' });
  } finally {
    globalThis.fetch = realFetch;
  }
});

test('registro verifica contraseñas filtradas enviando solo el prefijo del hash', async () => {
  const clave = 'una clave de prueba 2026';
  const hash = createHash('sha1').update(clave).digest('hex').toUpperCase();
  const pedir = (cantidad) => async (url, opciones) => {
    assert.equal(url, `https://api.pwnedpasswords.com/range/${hash.slice(0, 5)}`);
    assert.equal(opciones.headers['Add-Padding'], 'true');
    return new Response(`${hash.slice(5)}:${cantidad}\r\n${'F'.repeat(35)}:3\r\n`);
  };
  await assert.rejects(verificarClaveNueva('corta', pedir(0)), /12 caracteres/);
  await assert.rejects(verificarClaveNueva(clave, pedir(2)), /filtraciones/);
  await verificarClaveNueva(clave, pedir(0));
  await assert.rejects(verificarClaveNueva(clave, async () => new Response('', { status: 503 })), /verificar/);
});
