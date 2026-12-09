import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { chromium } from 'playwright';
import { build, preview } from 'vite';

const BASE_SUPABASE = 'https://apiarios-test.supabase.co';
const UID = '11111111-1111-4111-8111-111111111111';
const APIARIO = 'apiario-prueba';
const STORAGE_KEY = `panal_v1_user_${UID}_inspections_${APIARIO}`;
const SESSION_KEY = 'sb-apiarios-test-auth-token';
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aWxoAAAAASUVORK5CYII=', 'base64');

const sesion = () => {
  const exp = Math.floor(Date.now() / 1000) + 3600;
  const payload = Buffer.from(JSON.stringify({ sub: UID, exp, role: 'authenticated' })).toString('base64url');
  return {
    access_token: `eyJhbGciOiJIUzI1NiJ9.${payload}.test`,
    refresh_token: 'fixture',
    expires_at: exp,
    expires_in: 3600,
    token_type: 'bearer',
    user: { id: UID, email: 'prueba@example.test', aud: 'authenticated', app_metadata: { provider: 'email' }, user_metadata: {} },
  };
};

test('una inspección y su foto sobreviven al cierre sin red y se sincronizan al volver', { timeout: 90000 }, async (t) => {
  const outDir = await mkdtemp(join(tmpdir(), 'apiarios-offline-'));
  t.after(() => rm(outDir, { recursive: true, force: true }));
  const buildOptions = { outDir, emptyOutDir: true };
  await build({
    build: buildOptions,
    logLevel: 'error',
    define: {
      'import.meta.env.VITE_SUPABASE_URL': JSON.stringify(BASE_SUPABASE),
      'import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY': JSON.stringify('sb_publishable_fixture'),
    },
  });
  const servidor = await preview({ build: buildOptions, preview: { host: '127.0.0.1', port: 0 }, logLevel: 'error' });
  t.after(() => new Promise((done) => servidor.httpServer.close(done)));
  const origen = `http://127.0.0.1:${servidor.httpServer.address().port}`;
  const browser = await chromium.launch({
    executablePath: process.env.APIARIOS_CHROMIUM_PATH || undefined,
  });
  t.after(() => browser.close());
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, timezoneId: 'America/Lima' });
  await context.addInitScript(({ uid, apiario, session, sessionKey }) => {
    const prefix = `panal_v1_user_${uid}_`;
    if (localStorage.getItem(prefix + 'apiaries')) return;
    localStorage.setItem(sessionKey, JSON.stringify(session));
    localStorage.setItem(`panal_v1_terms_${uid}`, 'accepted');
    localStorage.setItem(prefix + 'hydratedAt', String(Date.now()));
    localStorage.setItem(prefix + 'apiaries', JSON.stringify([{ id: apiario, name: 'Apiario de prueba' }]));
    localStorage.setItem(prefix + 'hives_' + apiario, JSON.stringify([
      { id: 'c2', code: 'C-2', status: 'saludable', entityType: 'colmena', createdAt: '2026-10-01', updatedAt: '2026-10-01' },
    ]));
  }, { uid: UID, apiario: APIARIO, session: sesion(), sessionKey: SESSION_KEY });

  const subidas = [];
  const inspecciones = [];
  let sinRed = false;
  await context.route(`${BASE_SUPABASE}/**`, async (route) => {
    if (sinRed) return route.abort('internetdisconnected');
    const url = new URL(route.request().url());
    const method = route.request().method();
    const headers = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': 'GET, POST, OPTIONS' };
    if (method === 'OPTIONS') return route.fulfill({ status: 204, headers });
    if (url.pathname === '/auth/v1/token') return route.fulfill({ json: sesion(), headers });
    if (url.pathname.startsWith('/storage/v1/object/fotos/') && method === 'POST') {
      subidas.push(url.pathname);
      return route.fulfill({ json: { Key: url.pathname.split('/object/')[1] }, headers });
    }
    if (url.pathname === '/rest/v1/apiario_data' && method === 'POST') {
      const body = route.request().postDataJSON();
      if (body.entity === 'inspections' && body.items.length) inspecciones.push(body.items);
      return route.fulfill({ status: 201, headers });
    }
    if (url.searchParams.get('collection') === 'eq.users') {
      return route.fulfill({ json: [{ data: { apiario: { nombre: 'Apiario de prueba' }, termsAcceptedAt: '2026-10-01', termsVersion: 1 } }], headers });
    }
    return route.fulfill({ json: [], headers });
  });
  await context.route('**/*', (route) => {
    const url = new URL(route.request().url());
    return url.origin === origen || url.origin === BASE_SUPABASE ? route.fallback() : route.abort();
  });

  let page = await context.newPage();
  await page.goto(`${origen}/dashboard/${APIARIO}`, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => !!navigator.serviceWorker.controller);
  await page.getByRole('button', { name: /Registrar Inspección/ }).click();
  sinRed = true;
  await context.setOffline(true);
  await page.locator('form input[type=file]').setInputFiles({ name: 'campo.png', mimeType: 'image/png', buffer: PNG });
  await page.getByRole('button', { name: 'Guardar en el cuaderno' }).click();
  await page.getByText('Inspección guardada sin conexión', { exact: true }).waitFor();
  const leerLocal = () => page.evaluate((key) => JSON.parse(localStorage.getItem(key)), STORAGE_KEY);
  const [inspeccion] = await leerLocal();
  assert.match(inspeccion.photos[0], /^foto-inspeccion:/);
  assert.equal(subidas.length, 0);
  assert.equal(inspecciones.length, 0);

  // La sesión supera el vencimiento normal del token mientras la app está cerrada.
  await page.evaluate((key) => {
    const session = JSON.parse(localStorage.getItem(key));
    localStorage.setItem(key, JSON.stringify({ ...session, expires_at: 1 }));
  }, SESSION_KEY);
  await page.close();
  page = await context.newPage();
  await page.goto(`${origen}/dashboard/${APIARIO}`, { waitUntil: 'domcontentloaded' });
  await page.getByRole('button', { name: /Registrar Inspección/ }).waitFor();
  assert.equal((await leerLocal())[0].id, inspeccion.id);

  sinRed = false;
  await context.setOffline(false);
  await page.waitForFunction((key) => JSON.parse(localStorage.getItem(key))[0].photos[0].startsWith('https://'), STORAGE_KEY);
  assert.equal(subidas.length, 2); // Foto y miniatura
  assert.equal(inspecciones.length, 1);
  assert.deepEqual(inspecciones[0].map(({ id }) => id), [inspeccion.id]);
  assert.match(inspecciones[0][0].photos[0], /\/storage\/v1\/object\/authenticated\/fotos\//);
});
