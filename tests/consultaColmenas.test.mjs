import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { resolve } from 'node:path';

const { outputFiles } = await build({
  entryPoints: [resolve(import.meta.dirname, '../src/utils/consultaColmenas.ts')],
  bundle: true, format: 'esm', platform: 'node', write: false,
});
const { resumenColonias, serieMediciones, historialColonia } = await import(
  'data:text/javascript;base64,' + Buffer.from(outputFiles[0].text).toString('base64')
);

test('comparador conserva el cero y separa colonias, fechas y registros sin medición', () => {
  const colonias = [{ id: 'a', code: 'C-01' }, { id: 'b', code: 'N-01' }];
  const resultado = resumenColonias(colonias, [
    { hiveId: 'a', date: '2026-12-08', varroa: 0 },
    { hiveId: 'a', date: '2026-11-11', varroa: 9 },
    { hiveId: 'a', date: 'fecha incorrecta', varroa: 4 },
    { hiveId: 'a', date: '2026-12-12', varroa: 6 },
    { hiveId: 'b', date: '2026-12-09' },
    { hiveId: 'b', date: '2026-12-08', varroa: 1.5 },
  ], [
    { hiveId: 'a', date: '2026-12-08', honeyKg: 0 },
    { hiveId: 'a', date: '2026-12-10', honeyKg: 1.25 },
    { hiveId: 'b', date: '2026-10-01', honeyKg: 7 },
  ], 30, '2026-12-11');

  assert.deepEqual(resultado.map((x) => x.mielKg), [1.25, null]);
  assert.deepEqual(resultado.map((x) => x.inspecciones.length), [1, 2]);
  const puntos = serieMediciones(resultado, 'varroa');
  assert.equal(puntos.length, 1);
  assert.equal(puntos[0].colonia0, 0);
  assert.equal(puntos[0].colonia1, 1.5);
});

test('ficha ordena fuentes por fecha y excluye notas del apiario y de otras colonias', () => {
  const eventos = historialColonia('actual',
    [{ id: 'i', hiveId: 'actual', date: '2026-12-03', queenSeen: false, varroa: 0 }],
    [{ id: 't', hiveId: 'actual', startDate: '2026-12-04', endDate: '2026-12-06', waitingDays: 2 }],
    [{ id: 'c', hiveId: 'otra', date: '2026-12-10', honeyKg: 3 }],
    [{ id: 'r', hiveId: 'actual', fecha: '2026-12-07', razon: 'recambio' }],
    [
      { id: 'n', colonyId: 'actual', date: '2026-12-08', text: 'Observación de campo' },
      { id: 'g', date: '2026-12-09', text: 'Nota general' },
    ],
  );

  assert.deepEqual(eventos.map((x) => x.categoria), ['nota', 'reina', 'tratamiento', 'inspeccion']);
  assert.equal(eventos[0].nota, 'Observación de campo');
  assert.ok(eventos[2].datos.some((dato) => dato.startsWith('Fin de la espera registrada')));
  assert.ok(eventos[3].datos.includes('Varroa · 0 %'));
  assert.ok(eventos[3].datos.includes('Reina no observada'));
});
