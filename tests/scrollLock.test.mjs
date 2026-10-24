

import { describe, test, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { transformSync } from 'esbuild';

const rutaCore = new URL('../src/hooks/scrollLockCore.ts', import.meta.url);

let instancias = 0;

/** Compila el core y devuelve una INSTANCIA NUEVA de módulo (estado a cero). */
async function cargarCore() {
  const ts = readFileSync(rutaCore, 'utf8');
  const { code } = transformSync(ts, {
    loader: 'ts',
    format: 'esm',
    target: 'es2022',
    sourcefile: 'scrollLockCore.ts',
  });
  instancias += 1;
  const fuente = `// instancia ${instancias}\n${code}`;
  return import('data:text/javascript,' + encodeURIComponent(fuente));
}

function estiloDom() {
  return new Proxy(
    {},
    {
      get: (obj, clave) => (clave in obj ? obj[clave] : ''),
      set: (obj, clave, valor) => {
        obj[clave] = valor;
        return true;
      },
    },
  );
}

function instalarDom({ scrollY = 0, innerWidth = 1000, clientWidth = 1000 } = {}) {
  const html = { style: estiloDom(), clientWidth };
  const body = { style: estiloDom() };
  const scrolls = [];
  globalThis.document = { documentElement: html, body };
  globalThis.window = {
    scrollY,
    innerWidth,
    scrollTo: (x, y) => scrolls.push({ x, y }),
  };
  return { html, body, scrolls };
}

afterEach(() => {
  delete globalThis.document;
  delete globalThis.window;
});

describe('scrollLockCore', () => {
  test('un solo bloqueo congela el fondo y lo restaura con su scroll', async () => {
    const core = await cargarCore();
    const dom = instalarDom({ scrollY: 123 });

    const liberar = core.adquirirScrollLock();

    assert.equal(core.scrollLocksActivos(), 1, 'debe contar un bloqueo activo');
    assert.equal(dom.html.style.overflow, 'hidden');
    assert.equal(dom.body.style.overflow, 'hidden');
    assert.equal(dom.scrolls.length, 0, 'no debe mover el scroll al abrir');

    liberar();

    assert.equal(core.scrollLocksActivos(), 0);
    assert.equal(dom.html.style.overflow, '', 'html debe quedar limpio');
    assert.equal(dom.body.style.overflow, '', 'body debe quedar limpio');
    assert.deepEqual(dom.scrolls, [{ x: 0, y: 123 }], 'debe volver al scroll original');
  });

  test('compensa el gutter de la barra de scroll y lo devuelve', async () => {
    const core = await cargarCore();
    const dom = instalarDom({ innerWidth: 1040, clientWidth: 1000 });

    const liberar = core.adquirirScrollLock();
    assert.equal(dom.body.style.paddingRight, '40px', 'debe compensar la barra');

    liberar();
    assert.equal(dom.body.style.paddingRight, '', 'debe devolver el padding previo');
  });

  test('el guardado previo sobrevive a un overflow heredado no vacío', async () => {
    const core = await cargarCore();
    const dom = instalarDom();
    // Caso de partida con estilos ya puestos por CSS en línea.
    dom.html.style.overflow = 'clip';
    dom.body.style.overflow = 'visible';

    const liberar = core.adquirirScrollLock();
    assert.equal(dom.html.style.overflow, 'hidden');

    liberar();
    assert.equal(dom.html.style.overflow, 'clip', 'debe restaurar el valor heredado');
    assert.equal(dom.body.style.overflow, 'visible');
  });

  describe('dos bloqueos solapados (el bug del scroll congelado)', () => {
    test('limpiando primero el que se abrió primero', async () => {
      const core = await cargarCore();
      const dom = instalarDom();

      const primero = core.adquirirScrollLock();
      const segundo = core.adquirirScrollLock();
      assert.equal(core.scrollLocksActivos(), 2);

      primero();
      assert.equal(dom.html.style.overflow, 'hidden', 'sigue habiendo uno activo');

      segundo();
      assert.equal(core.scrollLocksActivos(), 0);
      assert.equal(
        dom.html.style.overflow,
        '',
        'con el orden FIFO el documento debe quedar DESBLOQUEADO: si da "hidden" es que se reintrodujo el guardado de estilos por instancia',
      );
      assert.equal(dom.body.style.overflow, '');
    });

    test('limpiando primero el que se abrió último (orden inverso)', async () => {
      const core = await cargarCore();
      const dom = instalarDom();

      const primero = core.adquirirScrollLock();
      const segundo = core.adquirirScrollLock();

      segundo();
      assert.equal(dom.html.style.overflow, 'hidden', 'el primero sigue bloqueando');

      primero();
      assert.equal(dom.html.style.overflow, '', 'el orden de limpieza no debe importar');
      assert.equal(dom.body.style.overflow, '');
      assert.equal(core.scrollLocksActivos(), 0);
    });

    test('tres bloqueos anidados se liberan solo cuando el último sale', async () => {
      const core = await cargarCore();
      const dom = instalarDom();

      const a = core.adquirirScrollLock();
      const b = core.adquirirScrollLock();
      const c = core.adquirirScrollLock();
      assert.equal(core.scrollLocksActivos(), 3);

      a();
      b();
      assert.equal(dom.html.style.overflow, 'hidden', 'aún queda uno activo');
      assert.equal(core.scrollLocksActivos(), 1);

      c();
      assert.equal(dom.html.style.overflow, '');
      assert.equal(core.scrollLocksActivos(), 0);
    });
  });

  test('un cleanup repetido no deja el contador en negativo', async () => {
    const core = await cargarCore();
    const dom = instalarDom();

    const liberar = core.adquirirScrollLock();
    liberar();
    assert.doesNotThrow(() => liberar(), 'el cleanup debe ser idempotente');
    assert.equal(core.scrollLocksActivos(), 0, 'jamás debe quedar en negativo');
    assert.equal(dom.html.style.overflow, '');

    const otro = core.adquirirScrollLock();
    assert.equal(dom.html.style.overflow, 'hidden');
    otro();
    assert.equal(dom.html.style.overflow, '', 'los ciclos posteriores deben seguir funcionando');
    assert.equal(core.scrollLocksActivos(), 0);
  });

  test('nunca se registra un bloqueo sin liberación si el caller no la usa', async () => {
    const core = await cargarCore();
    instalarDom();

    core.adquirirScrollLock();
    assert.equal(core.scrollLocksActivos(), 1);
  });

  describe('barrerLockesHuerfanos', () => {
    test('limpia el overflow residual cuando nadie tiene el bloqueo', async () => {
      const core = await cargarCore();
      const dom = instalarDom();
      // Resto de un overlay desmontado sin cleanup.
      dom.html.style.overflow = 'hidden';
      dom.body.style.overflow = 'hidden';
      dom.body.style.paddingRight = '40px';

      core.barrerLockesHuerfanos();

      assert.equal(dom.html.style.overflow, '');
      assert.equal(dom.body.style.overflow, '');
      assert.equal(dom.body.style.paddingRight, '');
    });

    test('NO toca nada si hay un bloqueo legítimamente activo', async () => {
      const core = await cargarCore();
      const dom = instalarDom();

      const liberar = core.adquirirScrollLock();
      core.barrerLockesHuerfanos();

      assert.equal(dom.html.style.overflow, 'hidden', 'no debe desbloquear un modal abierto');
      assert.equal(dom.body.style.overflow, 'hidden');

      liberar();
      assert.equal(dom.html.style.overflow, '');
    });

    test('es inocuo cuando todo está limpio', async () => {
      const core = await cargarCore();
      const dom = instalarDom();
      assert.doesNotThrow(() => core.barrerLockesHuerfanos());
      assert.equal(dom.html.style.overflow, '');
      assert.equal(core.scrollLocksActivos(), 0);
    });
  });
});
