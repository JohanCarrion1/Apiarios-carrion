/**
 * Pruebas del módulo financiero (libro de caja): totales, meses,
 * validación y la automatización "pedido pagado → ingreso".
 *   npm run test:finanzas
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';

// storage.ts toca localStorage/window: un stub mínimo basta para las funciones puras.
const mem = new Map();
globalThis.localStorage = {
  getItem: (k) => (mem.has(k) ? mem.get(k) : null),
  setItem: (k, v) => void mem.set(k, String(v)),
  removeItem: (k) => void mem.delete(k),
  key: (i) => [...mem.keys()][i] ?? null,
  get length() { return mem.size; },
};
globalThis.window = globalThis.window ?? { addEventListener() {}, removeEventListener() {}, dispatchEvent() {}, localStorage: globalThis.localStorage };

const root = resolve(import.meta.dirname, '..');
// Dentro del proyecto para que las dependencias externas (firebase) se resuelvan.
const dir = join(root, 'node_modules', '.cache', 'tests-finanzas');
mkdirSync(dir, { recursive: true });
const out = join(dir, 'm.mjs');
await build({ entryPoints: [join(root, 'src/services/finanzas.ts')], bundle: true, format: 'esm', platform: 'node', outfile: out, logLevel: 'silent', external: ['firebase', 'firebase/*', '@firebase/*'], define: { 'import.meta.env': '{}' } });
const F = await import(out);

const mov = (o) => F.crearMovimiento({ tipo: 'egreso', fecha: '2026-03-10', monto: '10', categoria: 'Insumos', descripcion: '', metodoPago: 'efectivo', ...o });

test('totales suman ingresos y egresos sin errores de coma flotante', () => {
  const t = F.totales([mov({ tipo: 'ingreso', monto: '0.1' }), mov({ tipo: 'ingreso', monto: '0.2' }), mov({ monto: '0.05' })]);
  assert.equal(t.ingresos, 0.3);
  assert.equal(t.egresos, 0.05);
  assert.equal(t.balance, 0.25);
});

test('porMes reparte por mes y año, y deja los meses vacíos en 0', () => {
  const movs = [
    mov({ tipo: 'ingreso', monto: '100', fecha: '2026-01-15' }),
    mov({ monto: '30', fecha: '2026-01-20' }),
    mov({ monto: '5', fecha: '2026-12-31' }),
    mov({ monto: '999', fecha: '2025-12-31' }),
  ];
  const p = F.porMes(movs, 2026);
  assert.equal(p.length, 12);
  assert.deepEqual([p[0].ingresos, p[0].egresos], [100, 30]);
  assert.equal(p[5].ingresos + p[5].egresos, 0);
  assert.equal(p[11].egresos, 5);
});

test('monto acepta coma decimal y validarBorrador rechaza lo inválido', () => {
  assert.equal(F.parseMonto('12,50'), 12.5);
  const base = { tipo: 'egreso', fecha: '2026-03-10', monto: '5', categoria: 'Cera', descripcion: '', metodoPago: 'yape' };
  assert.equal(F.validarBorrador(base), null);
  assert.ok(F.validarBorrador({ ...base, monto: '0' }));
  assert.ok(F.validarBorrador({ ...base, monto: 'abc' }));
  assert.ok(F.validarBorrador({ ...base, monto: '-3' }));
  assert.ok(F.validarBorrador({ ...base, fecha: '' }));
  assert.ok(F.validarBorrador({ ...base, categoria: '' }));
});

test('pedido pagado crea UN ingreso (idempotente) y se retira al rechazarlo', () => {
  const pedido = { numero: 'PED-001', total: 45.9, cliente: { nombre: 'Ana' } };
  const a = F.conIngresoDePedido([], pedido);
  assert.equal(a.length, 1);
  assert.equal(a[0].tipo, 'ingreso');
  assert.equal(a[0].monto, 45.9);
  assert.equal(a[0].origen.id, 'PED-001');
  const b = F.conIngresoDePedido(a, pedido);
  assert.equal(b, a, 'marcar pagado dos veces no duplica');
  assert.equal(F.sinIngresoDePedido(b, 'PED-001').length, 0);
  assert.equal(F.conIngresoDePedido([], { numero: 'PED-002', total: 0 }).length, 0, 'total 0 no genera ingreso');
});

test('registrarEstadoPedido persiste por usuario y no mezcla usuarios', () => {
  const pedido = { numero: 'PED-010', total: 20 };
  F.registrarEstadoPedido('u1', pedido, 'pagado');
  F.registrarEstadoPedido('u1', pedido, 'pagado');
  assert.equal(F.loadFinanzas('u1').length, 1);
  assert.equal(F.loadFinanzas('u2').length, 0);
  F.registrarEstadoPedido('u1', pedido, 'rechazado');
  assert.equal(F.loadFinanzas('u1').length, 0);
});

test('ordenarRecientes y años disponibles', () => {
  const l = F.ordenarRecientes([mov({ fecha: '2026-01-01' }), mov({ fecha: '2026-05-01' })]);
  assert.equal(l[0].fecha, '2026-05-01');
  const años = F.aniosDisponibles([mov({ fecha: '2024-02-02' })], new Date(2026, 5, 1));
  assert.deepEqual(años, [2026, 2024]);
});

test('resumen anual, acumulado y por método', () => {
  const movs = [
    mov({ tipo: 'ingreso', fecha: '2026-01-05', monto: '200', metodoPago: 'yape' }),
    mov({ fecha: '2026-01-06', monto: '50', metodoPago: 'yape' }),
    mov({ fecha: '2026-02-06', monto: '120', metodoPago: 'efectivo' }),
  ];
  const puntos = F.porMes(movs, 2026);
  const r = F.resumenAnual(movs, puntos);
  assert.equal(r.margen, 15); // (200-170)/200
  assert.equal(r.gastoPromedioMensual, 85);
  assert.equal(r.mejorMes, 0);
  assert.equal(r.mesMasCaro, 1);
  assert.equal(r.mayorGasto.monto, 120);
  assert.deepEqual(F.acumuladoPorMes(puntos).slice(0, 3), [150, 30, 30]);
  assert.deepEqual(F.porMetodo(movs, 'egreso').map((x) => x.metodo), ['efectivo', 'yape']);
  assert.equal(F.resumenAnual([], F.porMes([], 2026)).margen, null);
});

test('filtrarMovimientos ignora tildes y mayúsculas; CSV escapa comas', () => {
  const movs = [mov({ descripcion: 'Alimentación, azúcar', categoria: 'Alimentación/Azúcar' }), mov({ descripcion: 'Madera', metodoPago: 'yape' })];
  assert.equal(F.filtrarMovimientos(movs, { texto: 'ALIMENTACION' }).length, 1);
  assert.equal(F.filtrarMovimientos(movs, { metodo: 'yape' }).length, 1);
  const csv = F.movimientosACSV(movs);
  assert.ok(csv.includes('"Alimentación, azúcar"'));
  assert.ok(csv.startsWith('﻿Fecha,Tipo'));
  assert.ok(csv.includes('-10.00'));
});
