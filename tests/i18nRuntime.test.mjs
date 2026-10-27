import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';

const out = await build({ entryPoints: ['src/i18n/runtimeTranslator.ts'], bundle: true, write: false, format: 'esm', platform: 'node' });
const mod = await import('data:text/javascript;base64,' + Buffer.from(out.outputFiles[0].text).toString('base64'));
const t = mod.traducirTexto;

test('traduce textos exactos y conserva espacios', () => {
  assert.equal(t('Colmenas'), 'Hives');
  assert.equal(t('  Cerrar Sesión '), '  Log Out ');
  assert.equal(t('Título *'), 'Title *');
  assert.equal(t('Nombre del lugar *'), 'Place name *');
});
test('plurales, fechas y emoji', () => {
  assert.equal(t('3 colmenas'), '3 hives');
  assert.equal(t('1 colmena'), '1 hive');
  assert.equal(t('14 de octubre de 2026'), 'October 14, 2026');
  assert.equal(t('lunes 14 de octubre'), 'Monday, October 14');
  assert.equal(t('🌸 Calendario de floración'), '🌸 Calendario de floración'.replace('Calendario de floración', 'Bloom calendar'));
  assert.equal(t('Hoy · Mañana'), 'Today · Tomorrow');
});
test('lo desconocido queda igual', () => {
  assert.equal(t('C-04'), 'C-04');
  assert.equal(t('Texto nunca visto'), 'Texto nunca visto');
});
