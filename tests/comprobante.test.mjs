import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluarComprobante, nombreCoincide, fechaLima } from '../api/_comprobante.js';

const ahora = Date.parse('2026-11-10T13:25:00Z');
const pedido = { total: 600, fechaCreacion: '2026-11-10T13:20:00Z' };
const bueno = {
  esYape: true, legible: true, monto: 600, destinatario: 'Johan Carrión*', celularDestino: '*** *** 305',
  fecha: '2026-11-10T08:19', operacion: '00041214', sospechaEdicion: false,
};
const ev = (extra, ped = pedido, extras = {}) =>
  evaluarComprobante({ extraido: { ...bueno, ...extra }, pedido: ped, titular: 'Johan Carrión', celular: '+51 941 668 305', totalCatalogo: 600, ahora, ...extras });

test('comprobante correcto queda ok', () => {
  assert.equal(ev({}).estado, 'ok');
});
test('monto menor se rechaza', () => {
  const r = ev({ monto: 2.3 });
  assert.equal(r.estado, 'rechazado');
  assert.ok(r.rechazar);
});
test('monto mayor pasa a revisión, no rechazo', () => {
  const r = ev({ monto: 700 });
  assert.equal(r.estado, 'revisar');
  assert.equal(r.rechazar, false);
});
test('destinatario distinto se rechaza', () => {
  assert.equal(ev({ destinatario: 'Armando Oso*' }).estado, 'rechazado');
});
test('celular de destino distinto se rechaza', () => {
  assert.equal(ev({ celularDestino: '*** *** 229' }).estado, 'rechazado');
});
test('comprobante de un día anterior se rechaza', () => {
  assert.equal(ev({ fecha: '2026-11-08T07:24' }).estado, 'rechazado');
});
test('fecha futura se rechaza', () => {
  assert.equal(ev({ fecha: '2026-11-11T07:24' }).estado, 'rechazado');
});
test('no es Yape se rechaza', () => {
  assert.equal(ev({ esYape: false }).estado, 'rechazado');
});
test('ilegible o sin operación va a revisión', () => {
  assert.equal(ev({ legible: false }).estado, 'revisar');
  assert.equal(ev({ operacion: null }).estado, 'revisar');
});
test('sospecha de edición va a revisión', () => {
  assert.equal(ev({ sospechaEdicion: true, razonSospecha: 'fuente distinta' }).estado, 'revisar');
});
test('total alterado frente al catálogo se rechaza', () => {
  assert.equal(ev({}, pedido, { totalCatalogo: 900 }).estado, 'rechazado');
});
test('nombres enmascarados de Yape', () => {
  assert.equal(nombreCoincide('Johan Carrión', 'Johan Carri*'), true);
  assert.equal(nombreCoincide('Johan Carrión', 'Johan C*'), true);
  assert.equal(nombreCoincide('Johan Carrión', 'Armando Oso*'), false);
});
test('fechaLima interpreta hora de Perú', () => {
  assert.equal(fechaLima('2026-11-10T08:19'), Date.parse('2026-11-10T13:19:00Z'));
});
