
import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');
async function carga(entrada) {
  const out = join(mkdtempSync(join(tmpdir(), 'apiar-')), 'm.mjs');
  await build({ entryPoints: [join(root, entrada)], bundle: true, format: 'esm', platform: 'node', outfile: out, logLevel: 'silent' });
  return import(out);
}

const { sinUndefined } = await carga('src/lib/firestoreSafe.ts');
const { prepararChatsParaNube, conservarFotosLocales } = await carga('src/lib/chatSync.ts');
const { reservaMielBaja } = await carga('src/utils/colonyHealth.ts');
const { pasoSiguiente, registrarPaso, embudo, cantidadPrevia, crearMarco, contarMarco, totalMarco } = await carga('src/utils/breedingFlow.ts');
const { interpretarAnalisis, hallazgosParaAvisar } = await carga('src/services/aiPhotoAnalysis.ts');
const { interpretarRespuesta, detectarUnidadesEnMensaje, inspeccionesPedidas, pideAnalizarFotos, aligerarUrlCloudinary } = await carga('src/services/aiAssistant.ts');

test('sinUndefined elimina undefined anidados', () => {
  const r = sinUndefined({ a: 1, b: undefined, c: { d: undefined, e: [1, undefined] } });
  assert.deepEqual(r, { a: 1, c: { e: [1, null] } });
  assert.ok(!('b' in r));
});

test('chats: sin undefined ni fotos base64, conserva fotos remotas', () => {
  const estado = {
    activaId: 'c1',
    conversaciones: [{ id: 'c1', actualizada: 2, mensajes: [
      { id: 'm1', rol: 'user', texto: 'hola', imagenes: ['data:image/png;base64,AAA', 'https://x/y.jpg'] },
      { id: 'm2', rol: 'model', texto: 'ok', imagenes: undefined },
      { id: 'm3', rol: 'user', texto: 'f', imagenes: ['data:image/png;base64,BBB'] },
    ] }],
  };
  const r = prepararChatsParaNube(estado);
  const [m1, m2, m3] = r.conversaciones[0].mensajes;
  assert.deepEqual(m1.imagenes, ['https://x/y.jpg']);
  assert.ok(!('imagenes' in m2));
  assert.ok(!('imagenes' in m3));
  assert.ok(!JSON.stringify(r).includes('data:'));
});

test('chats: respeta el tope de 600 KB descartando lo más antiguo, nunca la activa', () => {
  const grande = 'x'.repeat(150 * 1024);
  const convs = [1, 2, 3, 4, 5, 6].map((n) => ({ id: 'c' + n, actualizada: n, mensajes: [{ id: 'm', rol: 'user', texto: grande }] }));
  const r = prepararChatsParaNube({ activaId: 'c1', conversaciones: convs });
  assert.ok(new TextEncoder().encode(JSON.stringify(r)).length <= 600 * 1024);
  assert.ok(r.conversaciones.some((c) => c.id === 'c1'));
});

test('chats: al bajar de la nube se conservan las fotos locales del mismo mensaje', () => {
  const local = { conversaciones: [{ id: 'c', mensajes: [{ id: 'm', imagenes: ['data:image/png;base64,AAA'] }] }] };
  const remoto = { conversaciones: [{ id: 'c', mensajes: [{ id: 'm' }] }] };
  const r = conservarFotosLocales(remoto, local);
  assert.deepEqual(r.conversaciones[0].mensajes[0].imagenes, ['data:image/png;base64,AAA']);
});

test('asistente: la línea ALERTA nunca queda visible', () => {
  for (const [entrada, alerta, texto] of [
    ['ALERTA: SÍ\nRevisa la reina', true, 'Revisa la reina'],
    ['ALERTA: NO\nTodo bien', false, 'Todo bien'],
    ['**ALERTA: SÍ**\nHola', true, 'Hola'],
    ['alerta: si\nHola', true, 'Hola'],
    ['Sin línea de alerta', false, 'Sin línea de alerta'],
  ]) {
    const r = interpretarRespuesta(entrada);
    assert.equal(r.alerta, alerta, entrada);
    assert.equal(r.texto, texto, entrada);
  }
});

const mk = (n, id) => ({ id: id ?? `h${n}`, code: `C-${String(n).padStart(3, '0')}`, name: `Colmena ${n}` });
const colmenas = [490, 550, 12, 30].map((n) => mk(n));

test('detecta varias colmenas en un mensaje («colmenas 490 y 550», «C-12, C-30»)', () => {
  const codes = (t) => detectarUnidadesEnMensaje(t, colmenas, [], []).map((u) => u.code);
  assert.deepEqual(codes('Analiza las últimas 2 inspecciones de las colmenas 490 y 550'), ['C-490', 'C-550']);
  assert.deepEqual(codes('revisa C-12, C-30 y c-490'), ['C-012', 'C-030', 'C-490']);
  assert.deepEqual(codes('mira la colmena 550'), ['C-550']);
  assert.deepEqual(codes('colmena 999'), []);
  assert.deepEqual(codes('colmenas 490 y 490'), ['C-490']);
});

test('inspeccionesPedidas entiende cuántas inspecciones se piden', () => {
  assert.equal(inspeccionesPedidas('analiza las últimas 2 inspecciones de la colmena 4'), 2);
  assert.equal(inspeccionesPedidas('las 3 últimas inspecciones'), 3);
  assert.equal(inspeccionesPedidas('últimas dos inspecciones'), 2);
  assert.equal(inspeccionesPedidas('revisa la última inspección'), 1);
  assert.equal(inspeccionesPedidas('analiza la colmena 4'), 1);
  assert.equal(inspeccionesPedidas('las últimas 99 inspecciones'), 5);
});

test('pideAnalizarFotos distingue pedir análisis de una pregunta suelta', () => {
  assert.equal(pideAnalizarFotos('analiza las fotos de la colmena 4'), true);
  assert.equal(pideAnalizarFotos('Analiza las últimas 2 inspecciones de las colmenas 490 y 550'), true);
  assert.equal(pideAnalizarFotos('cuándo fue la última inspección de C-04'), false);
  assert.equal(pideAnalizarFotos('cuántas colmenas tengo'), false);
});

test('aligerarUrlCloudinary reduce las fotos de Cloudinary y deja otras URLs intactas', () => {
  assert.equal(
    aligerarUrlCloudinary('https://res.cloudinary.com/demo/image/upload/v123/inspections/a.jpg'),
    'https://res.cloudinary.com/demo/image/upload/c_limit,w_1280,q_auto,f_jpg/v123/inspections/a.jpg'
  );
  assert.equal(aligerarUrlCloudinary('https://otro.com/a.jpg'), 'https://otro.com/a.jpg');
});

test('reserva de miel: alerta solo con 0 cuadros de miel y sin reserva en arco', () => {
  assert.equal(reservaMielBaja(0), true);
  assert.equal(reservaMielBaja(0, true), false);
  assert.equal(reservaMielBaja(1), false);
  assert.equal(reservaMielBaja(1, false), false);
});

test('cría: el estado solo avanza registrando cada etapa con su conteo', () => {
  const base = { id: 'abc123xyz', tipo: 'Traslarve', cantidadPortacupulas: 26, estado: 'enRealeras', estadoHistorial: [{ estado: 'enRealeras', fecha: '2026-10-20T12:00:00.000Z' }] };
  // Antes de registrar la aceptación NO se puede enjaular.
  let paso = pasoSiguiente(base);
  assert.equal(paso.id, 'aceptacion');
  assert.equal(paso.max, 26);
  assert.equal(paso.destino, undefined);
  let r = registrarPaso(base, paso, 18, '2026-10-22T12:00:00.000Z');
  assert.equal(r.lot.estado, 'enRealeras');
  assert.equal(r.lot.acceptance.percentage, 69);
  // Ahora toca enjaular, con tope = celdas aceptadas.
  paso = pasoSiguiente(r.lot);
  assert.equal(paso.id, 'enjauladas');
  assert.equal(paso.max, 18);
  r = registrarPaso(r.lot, paso, 99, '2026-10-30T12:00:00.000Z'); // se recorta al tope
  assert.equal(r.lot.estado, 'enjauladas');
  assert.equal(r.lot.registros.enjauladas.cantidad, 18);
  paso = pasoSiguiente(r.lot);
  assert.equal(paso.id, 'nacidas');
  r = registrarPaso(r.lot, paso, 15, '2026-11-02T12:00:00.000Z');
  assert.equal(r.lot.estado, 'nacidas');
  assert.equal(cantidadPrevia(r.lot, 'fecundando'), 15);
  r = registrarPaso(r.lot, pasoSiguiente(r.lot), 12, '2026-11-07T12:00:00.000Z');
  assert.equal(r.lot.estado, 'fecundando');
  r = registrarPaso(r.lot, pasoSiguiente(r.lot), 10, '2026-11-20T12:00:00.000Z');
  assert.equal(r.lot.estado, 'aceptadas');
  assert.equal(pasoSiguiente(r.lot), null);
  assert.deepEqual(embudo(r.lot).map((f) => f.cantidad), [26, 18, 18, 15, 12, 10]);
  assert.equal(r.lot.estadoHistorial.at(-1).fecha, '2026-11-20T12:00:00.000Z');
});

test('cría: registrar 0 en una etapa marca el lote como perdido', () => {
  const base = { id: 'zzz999', tipo: 'Nicot', cantidadPortacupulas: 10, estado: 'enRealeras', estadoHistorial: [] };
  const r = registrarPaso(base, pasoSiguiente(base), 0, '2026-10-22T12:00:00.000Z');
  assert.equal(r.perdido, true);
  assert.equal(r.lot.estado, 'perdidas');
  assert.equal(pasoSiguiente(r.lot), null);
});

test('análisis de fotos: interpreta JSON (con o sin ```), ordena por gravedad y avisa solo alta/media', () => {
  const crudo = '```json\n{"resumen":"Cría salteada","hallazgos":[{"severidad":"baja","titulo":"Polvo de cera","detalle":"x"},{"severidad":"ALTA","titulo":"Opérculos hundidos","detalle":"Sospecha de loque"},{"severidad":"rara","titulo":"Otro"},{"titulo":""}]}\n```';
  const a = interpretarAnalisis(crudo, 3);
  assert.equal(a.fotos, 3);
  assert.deepEqual(a.hallazgos.map((h) => h.severidad), ['alta', 'baja', 'baja']);
  assert.equal(hallazgosParaAvisar(a).length, 1);
  assert.equal(hallazgosParaAvisar(a)[0].titulo, 'Opérculos hundidos');
  assert.equal(interpretarAnalisis('no es json', 1), null);
  assert.deepEqual(interpretarAnalisis('{"resumen":"Todo bien","hallazgos":[]}', 1).hallazgos, []);
});

test('marco técnico: la aceptación sale de las celdas marcadas y se guarda en el lote', () => {
  const marco = crearMarco(3, 7);
  assert.equal(totalMarco(marco), 21);
  assert.equal(contarMarco(marco).pendientes, 21);
  const base = {
    id: 'lote-marco-000001', tipo: 'Traslarve', coloniaDonante: 'a', coloniasReceptoras: ['b'],
    fechaInicio: '2026-10-10T12:00:00.000Z', cantidadPortacupulas: 21, marco,
    estado: 'enRealeras', estadoHistorial: [], notas: '', fechaCreacion: '2026-10-10T12:00:00.000Z',
  };
  const estados = marco.estados.map((_, i) => (i < 15 ? 'aceptada' : i < 19 ? 'rechazada' : 'pendiente'));
  const paso = pasoSiguiente(base);
  const r = registrarPaso(base, paso, contarMarco({ ...marco, estados }).aceptadas, '2026-10-13T12:00:00.000Z', '', estados);
  assert.equal(r.lot.acceptance.acceptedCount, 15);
  assert.equal(r.lot.acceptance.percentage, 71);
  assert.deepEqual(r.lot.marco.estados, estados);
  // Un arreglo del tamaño equivocado no pisa el marco.
  const r2 = registrarPaso(base, paso, 5, '2026-10-13T12:00:00.000Z', '', ['aceptada']);
  assert.equal(r2.lot.marco.estados.length, 21);
});

test('asistente: MiMo usa la URL, la clave y el modelo de Vercel (Token Plan regional o pago por uso)', async () => {
  const { PROVEEDORES, llamarOpenAICompatible } = await carga('api/gemini.js');
  assert.ok(PROVEEDORES.mimo, 'existe el proveedor mimo');
  for (const quitado of ['mistral', 'qwen', 'nemotron-omni', 'deepseek-v4-pro']) {
    assert.equal(PROVEEDORES[quitado], undefined, quitado + ' ya no está');
  }
  const llamadas = [];
  const fetchOriginal = globalThis.fetch;
  globalThis.fetch = async (url, init) => {
    llamadas.push({ url, init });
    return { ok: true, status: 200, json: async () => ({ choices: [{ message: { content: 'hola' } }] }) };
  };
  const body = { contents: [{ role: 'user', parts: [{ text: 'hola' }] }] };
  try {
    delete process.env.XIAOMI_API_KEY;
    const sinClave = await llamarOpenAICompatible(PROVEEDORES.mimo, body, '');
    assert.equal(sinClave.status, 500);
    assert.match(sinClave.data.error, /XIAOMI_API_KEY/);
    assert.equal(llamadas.length, 0);

    process.env.XIAOMI_API_KEY = 'sk-prueba';
    delete process.env.XIAOMI_BASE_URL;
    delete process.env.XIAOMI_MODEL;
    const normal = await llamarOpenAICompatible(PROVEEDORES.mimo, body, '');
    assert.equal(normal.status, 200);
    assert.equal(normal.data.candidates[0].content.parts[0].text, 'hola');
    assert.equal(llamadas[0].url, 'https://api.xiaomimimo.com/v1/chat/completions');
    assert.equal(llamadas[0].init.headers.Authorization, 'Bearer sk-prueba');
    assert.equal(JSON.parse(llamadas[0].init.body).model, 'mimo-v2.6-pro');

    process.env.XIAOMI_API_KEY = 'tp-plan';
    process.env.XIAOMI_BASE_URL = 'https://token-plan-sgp.xiaomimimo.com/v1/';
    process.env.XIAOMI_MODEL = 'mimo-otro';
    await llamarOpenAICompatible(PROVEEDORES.mimo, body, '');
    assert.equal(llamadas[1].url, 'https://token-plan-sgp.xiaomimimo.com/v1/chat/completions');
    assert.equal(llamadas[1].init.headers.Authorization, 'Bearer tp-plan');
    assert.equal(JSON.parse(llamadas[1].init.body).model, 'mimo-otro');
  } finally {
    globalThis.fetch = fetchOriginal;
    delete process.env.XIAOMI_API_KEY;
    delete process.env.XIAOMI_BASE_URL;
    delete process.env.XIAOMI_MODEL;
  }
});

test('asistente en equipo: consulta a varias IA y entrega una sola respuesta', async () => {
  const { consultarEquipo } = await carga('api/gemini.js');
  const guardado = { ...process.env };
  const fetchOriginal = globalThis.fetch;
  const configurar = (extra = {}) => {
    process.env.GEMINI_API_KEY = 'g-clave';
    process.env.XIAOMI_API_KEY = 'tp-clave';
    process.env.OPENROUTER_API_KEY = 'or-clave';
    Object.assign(process.env, extra);
  };
  let llamadas = [];
  const simular = ({ mimo = 200, unionGemini = 200 } = {}) => {
    llamadas = [];
    globalThis.fetch = async (url, init) => {
      const cuerpo = String(init?.body || '');
      llamadas.push({ url: String(url), cuerpo });
      const ok = (texto) => ({ ok: true, status: 200, json: async () => ({ choices: [{ message: { content: texto } }] }) });
      if (String(url).includes('generativelanguage')) {
        if (cuerpo.includes('TU TAREA AHORA')) {
          return unionGemini === 200
            ? { ok: true, status: 200, json: async () => ({ candidates: [{ content: { parts: [{ text: 'RESPUESTA FINAL' }] } }] }) }
            : { ok: false, status: 500, json: async () => ({ error: 'caído' }) };
        }
        return { ok: true, status: 200, json: async () => ({ candidates: [{ content: { parts: [{ text: 'borrador gemini' }] } }] }) };
      }
      if (String(url).includes('xiaomimimo')) {
        return mimo === 200 ? ok('borrador mimo') : { ok: false, status: mimo, json: async () => ({ error: 'fallo' }) };
      }
      return ok('borrador nemotron');
    };
  };
  const texto = { contents: [{ role: 'user', parts: [{ text: '¿Cuántas colmenas tengo?' }] }], systemInstruction: { parts: [{ text: 'Eres un asistente apícola.' }] } };
  const conFoto = {
    contents: [{ role: 'user', parts: [{ text: 'Mira esta foto' }, { inline_data: { mime_type: 'image/jpeg', data: 'AAAABASE64' } }] }],
    systemInstruction: { parts: [{ text: 'Eres un asistente apícola.' }] },
  };
  const leer = (r) => r.data.candidates[0].content.parts[0].text;
  try {
    // Solo texto: Gemini + MiMo + 3 Nemotron, y una llamada final para unir.
    configurar();
    simular();
    let r = await consultarEquipo(texto, ['g-clave']);
    assert.equal(r.status, 200);
    assert.equal(leer(r), 'RESPUESTA FINAL');
    assert.equal(llamadas.length, 6);
    const union = llamadas.find((l) => l.cuerpo.includes('TU TAREA AHORA'));
    assert.ok(union.cuerpo.includes('borrador gemini') && union.cuerpo.includes('borrador mimo'));
    assert.ok(union.cuerpo.includes('Eres un asistente apícola.'), 'conserva las reglas del asistente');

    // Con fotos: solo las IA que ven imágenes (Gemini, MiMo y Nemotron VL) y la unión sin la imagen.
    simular();
    r = await consultarEquipo(conFoto, ['g-clave']);
    assert.equal(leer(r), 'RESPUESTA FINAL');
    assert.equal(llamadas.length, 4);
    const unionFoto = llamadas.find((l) => l.cuerpo.includes('TU TAREA AHORA'));
    assert.ok(!unionFoto.cuerpo.includes('AAAABASE64'), 'la unión no reenvía la imagen');
    assert.ok(unionFoto.cuerpo.includes('[foto adjunta]'));

    // Una IA caída no rompe nada.
    simular({ mimo: 500 });
    r = await consultarEquipo(texto, ['g-clave']);
    assert.equal(leer(r), 'RESPUESTA FINAL');

    // Si falla la unión, se entrega el borrador de Gemini.
    simular({ unionGemini: 500 });
    r = await consultarEquipo(texto, ['g-clave']);
    assert.equal(r.status, 200);
    assert.equal(leer(r), 'borrador gemini');

    // Sin ninguna clave, error claro.
    for (const k of ['GEMINI_API_KEY', 'XIAOMI_API_KEY', 'OPENROUTER_API_KEY']) delete process.env[k];
    r = await consultarEquipo(texto, []);
    assert.equal(r.status, 500);
  } finally {
    globalThis.fetch = fetchOriginal;
    for (const k of Object.keys(process.env)) if (!(k in guardado)) delete process.env[k];
    Object.assign(process.env, guardado);
  }
});
