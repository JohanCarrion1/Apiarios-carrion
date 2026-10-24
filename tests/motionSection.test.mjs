

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const leer = (ruta) => readFileSync(new URL(ruta, import.meta.url), 'utf8');
const app = leer('../src/App.tsx');
const motionSrc = leer('../src/lib/motion.ts');

describe('cambio de sección directo, sin animación', () => {
  test('las secciones del dashboard son <section> normales', () => {
    assert.ok(!app.includes('<motion.section'), 'no debería haber <motion.section>');
    assert.ok(!app.includes('</motion.section>'), 'no debería haber </motion.section>');

    const secciones = app.match(/^ *<section$/gm) ?? [];
    assert.ok(secciones.length >= 11, `se esperaban 11 secciones, hay ${secciones.length}`);
  });

  test('sin variants de sección en App.tsx', () => {
    assert.ok(!app.includes('sectionSlideVariants'), 'no debería usar variants de sección');

    const inicio = app.search(/^ *<section$/m);
    const fin = app.indexOf('<motion.footer', inicio);
    assert.ok(inicio >= 0 && fin > inicio, 'no se encontró el bloque de secciones');
    const bloque = app.slice(inicio, fin);
    assert.ok(!bloque.includes('variants='), 'las secciones no deberían llevar variants');
    assert.ok(!bloque.includes('animate='), 'las secciones no deberían llevar animate');
    assert.ok(!bloque.includes('exit='), 'las secciones no deberían llevar exit');
  });

  test('sin AnimatePresence alrededor del bloque de secciones', () => {
    assert.ok(!app.includes('popLayout'), 'popLayout murió con la transición');
  });

  test('motion.ts ya no exporta nada de transición de secciones', () => {
    for (const prohibido of [
      'sectionSlideVariants',
      'EASE_PUSH',
      'DUR_SECTION',
      'BAJADA_NUEVA',
      'HUNDIMIENTO_VIEJA',
      'HOLD_SECTION',
    ]) {
      assert.ok(!motionSrc.includes(prohibido), `motion.ts no debería contener ${prohibido}`);
    }
  });

  test('el resto de animaciones de la app sigue intacto', () => {
    for (const presente of ['toastVariants', 'modalVariants', 'drawerVariants', 'sheetVariants']) {
      assert.ok(motionSrc.includes(`export const ${presente}`), `${presente} debería seguir exportado`);
      assert.ok(app.includes('AnimatePresence'), 'AnimatePresence sigue para modales y toasts');
    }
  });
});
