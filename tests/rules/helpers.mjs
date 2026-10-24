

import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { initializeTestEnvironment } from '@firebase/rules-unit-testing';
import firebase from 'firebase/compat/app';
import 'firebase/compat/firestore';
import 'firebase/compat/storage';

const aqui = dirname(fileURLToPath(import.meta.url));
export const RAIZ = join(aqui, '..', '..');

export const REGLAS_FIRESTORE = readFileSync(join(RAIZ, 'firestore.rules'), 'utf8');
export const REGLAS_STORAGE = readFileSync(join(RAIZ, 'storage.rules'), 'utf8');

export const PROJECT_ID = 'demo-apiar-reglas';

export const ADMIN = { uid: 'uid-admin', email: 'admin@apiar.com' };
export const USUARIO_A = { uid: 'uid-a', email: 'ana@correo.com' };
export const USUARIO_B = { uid: 'uid-b', email: 'bruno@correo.com' };

export const ADMIN_SECUNDARIO = { uid: 'uid-admin-2', email: 'segundo@apiar.com' };

export const CARRIL = 'PED-2026';
export const BUCKET = `gs://${PROJECT_ID}.appspot.com`;

export async function crearEntorno() {
  if (!firebase.apps.length) {
    firebase.initializeApp({ projectId: PROJECT_ID, storageBucket: BUCKET });
  }
  return initializeTestEnvironment({
    projectId: PROJECT_ID,
    firestore: { rules: REGLAS_FIRESTORE },
    storage: { rules: REGLAS_STORAGE },
  });
}

export function sembrar(entorno, fn) {
  return entorno.withSecurityRulesDisabled((ctx) => fn(ctx.firestore()));
}

export function sembrarAdmins(entorno, emails = [ADMIN.email], ownerEmail = ADMIN.email) {
  return sembrar(entorno, (db) =>
    db.doc('config/admins').set({
      emails,
      ownerEmail,
      updatedAt: firebase.firestore.Timestamp.now(),
      updatedBy: ADMIN.uid,
    })
  );
}

export function comoAdmin(entorno) {
  return entorno.authenticatedContext(ADMIN.uid, { email: ADMIN.email });
}
export function comoAdminSecundario(entorno) {
  return entorno.authenticatedContext(ADMIN_SECUNDARIO.uid, { email: ADMIN_SECUNDARIO.email });
}
export function como(entorno, usuario) {
  return entorno.authenticatedContext(usuario.uid, { email: usuario.email });
}
export function comoAnonimo(entorno) {
  return entorno.unauthenticatedContext();
}

export const fs = firebase.firestore;

export { firebase };
