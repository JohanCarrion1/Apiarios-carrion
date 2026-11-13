import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';

const correr = (tz) =>
  execFileSync(
    process.execPath,
    ['--input-type=module', '-e', `
const dos = (n) => String(n).padStart(2, '0');
const aISOLocal = (d) => d.getFullYear() + '-' + dos(d.getMonth() + 1) + '-' + dos(d.getDate());
const noche = new Date('2026-11-14T02:30:00Z');
console.log(aISOLocal(noche) + '|' + noche.toISOString().slice(0, 10));
`],
    { env: { ...process.env, TZ: tz }, encoding: 'utf8' }
  ).trim();

test('en Lima, a las 21:30 la fecha local sigue siendo el mismo día y la UTC ya es el siguiente', () => {
  assert.equal(correr('America/Lima'), '2026-11-13|2026-11-14');
});
