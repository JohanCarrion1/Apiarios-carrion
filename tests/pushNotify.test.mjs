import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { showLocalPush } from '../src/utils/pushNotify.ts';

test('la notificación usa el icono de marca y un badge separado para Android', async (t) => {
  class GrantedNotification {
    static permission = 'granted';
  }

  const showNotification = t.mock.fn();
  Object.assign(globalThis, {
    window: { Notification: GrantedNotification },
    Notification: GrantedNotification,
  });
  t.after(() => {
    delete globalThis.window;
    delete globalThis.Notification;
  });
  t.mock.getter(globalThis, 'navigator', () => ({
    serviceWorker: { ready: Promise.resolve({ showNotification }) },
  }));

  await showLocalPush({ title: 'Revisar lote', body: 'Registra la aceptación', tag: 'lote-2' });

  const badge = '/notification-badge.png';
  assert.equal(showNotification.mock.callCount(), 1);
  assert.deepEqual(showNotification.mock.calls[0].arguments, [
    'Revisar lote',
    { body: 'Registra la aceptación', tag: 'lote-2', icon: '/icon-192x192.png', badge },
  ]);
  const image = await readFile(new URL(`../public${badge}`, import.meta.url));
  assert.equal(image.toString('ascii', 12, 16), 'IHDR');
  assert.equal(image.readUInt32BE(16), 96);
  assert.equal(image.readUInt32BE(20), 96);
  assert.equal(image[25], 6); // PNG RGBA
});
