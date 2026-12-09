import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';

const { outputFiles } = await build({
  entryPoints: [new URL('../src/utils/planInspecciones.ts', import.meta.url).pathname],
  bundle: true,
  format: 'esm',
  platform: 'node',
  write: false,
});
const { planInspecciones, agregarVisitas, completarVisitas } = await import(
  'data:text/javascript;base64,' + Buffer.from(outputFiles[0].text).toString('base64')
);

const hoy = new Date('2026-12-08T12:00:00');
const colonias = [
  { id: 'A', code: 'C-2', status: 'saludable' },
  { id: 'B', code: 'C-10', status: 'saludable' },
  { id: 'C', code: 'N-1', status: 'sin_reina', entityType: 'nucleo' },
  { id: 'D', code: 'C-11', status: 'saludable' },
];
const inspecciones = [
  { id: '2', hiveId: 'A', date: '2026-11-01', honey: 2, varroa: 2.2 },
  { id: '1', hiveId: 'A', date: '2026-10-22', honey: 1, varroa: 1 },
  { id: 'x', hiveId: 'A', date: 'fecha errónea' },
  { id: '3', hiveId: 'D', date: '2026-12-08', honey: 0, honeyArc: true, varroa: 1 },
];

test('prioriza alertas, distingue falta de historial y conserva las dos inspecciones recientes', () => {
  const plan = planInspecciones(colonias, inspecciones, [], 30, hoy);
  assert.deepEqual(plan.map((r) => [r.colonia.id, r.estado]), [
    ['C', 'prioritaria'], ['A', 'vencida'], ['B', 'sin_registro'], ['D', 'al_dia'],
  ]);
  assert.deepEqual([plan[1].ultima.id, plan[1].anterior.id, plan[1].dias], ['2', '1', 37]);
});

test('programa el lote sin duplicados y completa visitas vencidas al inspeccionar', () => {
  const plan = planInspecciones(colonias, inspecciones, [], 30, hoy);
  assert.deepEqual(agregarVisitas([], plan, '2026-12-07', hoy), []);
  const tareas = agregarVisitas([], [...plan.slice(0, 2), plan[0]], '2026-12-08', hoy);
  assert.equal(tareas.length, 2);
  assert.equal(tareas[0].title, 'Inspeccionar núcleo N-1');
  assert.equal(tareas[0].priority, 'alta');
  assert.strictEqual(agregarVisitas(tareas, plan.slice(0, 2), '2026-12-10', hoy), tareas);

  const conFutura = agregarVisitas(tareas, plan.slice(2, 3), '2026-12-10', hoy);
  const completadas = completarVisitas(completarVisitas(conFutura, 'C', hoy), 'B', hoy);
  assert.equal(completadas.find((t) => t.hiveId === 'C').completed, true);
  assert.equal(completadas.find((t) => t.hiveId === 'B').completed, false);
  assert.equal(planInspecciones(colonias, inspecciones, completadas, 30, hoy)[1].visita.dueDate, '2026-12-08');
});
