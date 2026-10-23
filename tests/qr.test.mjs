/**
 * Pruebas del QR de colmenas, núcleos y fecundadores: enlace, lectura y búsqueda.
 *   npm run test:qr
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const dir = join(root, 'node_modules', '.cache', 'tests-qr');
mkdirSync(dir, { recursive: true });
const out = join(dir, 'm.mjs');
await build({ entryPoints: [join(root, 'src/services/qr.ts')], bundle: true, format: 'esm', platform: 'node', outfile: out, logLevel: 'silent' });
const Q = await import(out);

// El módulo del PDF depende del DOM (canvas), así que solo se verifica su
// contrato de geometría: los valores por defecto deben caber en una hoja A4.
const outPdf = join(dir, 'pdf.mjs');
await build({
  entryPoints: [join(root, 'src/lib/qrPdf.ts')],
  bundle: true,
  format: 'esm',
  platform: 'node',
  outfile: outPdf,
  external: ['jspdf', 'qrcode'],
  logLevel: 'silent',
});
const PDF = await import(outPdf);

const h = (id, code) => ({ id, code, status: 'saludable' });
const hives = [h('a1', 'C-52'), h('a2', 'C-07')];
const nuclei = [h('n1', 'N-19')];
const fecundadores = [{ id: 'f1', code: 'F-12', name: 'Baby nuc 12' }];

test('el enlace del QR se puede leer de vuelta', () => {
  const url = Q.enlaceUnidad(hives[0], 'https://x.app');
  assert.equal(url, 'https://x.app/dashboard?u=a1&c=C-52');
  assert.deepEqual(Q.parsearQR(url), { id: 'a1', code: 'C-52' });
  assert.equal(Q.resolverUnidad(url, hives, nuclei).unidad.id, 'a1');
});

test('resuelve por id, por código suelto y distingue núcleos', () => {
  assert.equal(Q.resolverUnidad('https://x.app/dashboard?u=n1&c=N-19', hives, nuclei).tipo, 'nucleo');
  assert.equal(Q.resolverUnidad(' c-07 ', hives, nuclei).unidad.id, 'a2');
  assert.equal(Q.resolverUnidad('N-19', hives, nuclei).tipo, 'nucleo');
});

test('si el id ya no existe usa el código; QR ajeno o vacío no resuelve', () => {
  assert.equal(Q.resolverUnidad('https://x.app/dashboard?u=zzz&c=C-52', hives, nuclei).unidad.id, 'a1');
  assert.equal(Q.resolverUnidad('https://otra.com/pagina', hives, nuclei), null);
  assert.equal(Q.resolverUnidad('', hives, nuclei), null);
  assert.equal(Q.resolverUnidad('C-99', hives, nuclei), null);
});

test('el QR de un fecundador usa el parámetro f y resuelve su unidad', () => {
  const url = Q.enlaceFecundador(fecundadores[0], 'https://x.app');
  assert.equal(url, 'https://x.app/dashboard?f=f1&c=F-12');
  assert.deepEqual(Q.parsearQR(url), { id: 'f1', code: 'F-12', fecundador: true });
  const r = Q.resolverUnidad(url, hives, nuclei, fecundadores);
  assert.equal(r.tipo, 'fecundador');
  assert.equal(r.unidad.id, 'f1');
});

test('el fecundador se busca después de colmenas y núcleos', () => {
  assert.equal(Q.resolverUnidad('f-12', hives, nuclei, fecundadores).tipo, 'fecundador');
  // Un código que no existe en ninguna lista sigue sin resolver
  assert.equal(Q.resolverUnidad('F-99', hives, nuclei, fecundadores), null);
  // Sin fecundadores no se resuelve (compatibilidad con el uso previo)
  assert.equal(Q.resolverUnidad('F-12', hives, nuclei), null);
  // Un QR de colmena/núcleo no se confunde con fecundador
  assert.equal(Q.resolverUnidad('https://x.app/dashboard?u=n1&c=N-19', hives, nuclei, fecundadores).tipo, 'nucleo');
  assert.equal(Q.resolverUnidad('C-52', hives, nuclei, fecundadores).tipo, 'colmena');
});

test('enlaceDeEntidad elige el parámetro correcto según el tipo', () => {
  assert.equal(Q.enlaceDeEntidad(fecundadores[0], 'fecundador', 'https://x.app'), 'https://x.app/dashboard?f=f1&c=F-12');
  assert.equal(Q.enlaceDeEntidad(hives[0], 'colmena', 'https://x.app'), 'https://x.app/dashboard?u=a1&c=C-52');
  assert.equal(Q.enlaceDeEntidad(nuclei[0], 'nucleo', 'https://x.app'), 'https://x.app/dashboard?u=n1&c=N-19');
});

test('el lote de QR por defecto cabe en una hoja A4 (3×3)', () => {
  const o = PDF.QR_PDF_DEFAULTS;
  const A4_W = 210;
  const A4_H = 297;
  // Ancho: margen + columnas × etiqueta + separaciones internas + margen
  const anchoUsado = o.margen * 2 + o.columnas * o.anchoEtiqueta + (o.columnas - 1) * o.gap;
  const altoUsado = o.margen * 2 + o.filas * o.altoEtiqueta + (o.filas - 1) * o.gap;
  assert.ok(anchoUsado <= A4_W, `ancho ${anchoUsado}mm debe caber en ${A4_W}mm`);
  assert.ok(altoUsado <= A4_H, `alto ${altoUsado}mm debe caber en ${A4_H}mm`);
  assert.equal(o.columnas, 3, '3 por fila');
  assert.equal(o.filas, 3, '3 por columna');
  assert.equal(o.columnas * o.filas, 9, 'la hoja lleva 9 etiquetas');
  assert.equal(o.anchoEtiqueta > 0 && o.altoEtiqueta > 0, true);
});
