

import { useSyncExternalStore } from 'react';
import {
  doc,
  setDoc,
  getDoc,
  onSnapshot,
  runTransaction,
  serverTimestamp,
  type FirestoreError,
} from 'firebase/firestore';
import { db } from './firebase';
import { ADMIN_EMAILS, OWNER_EMAIL, DEFAULT_OWNER_EMAIL } from '../config';

export const ADMINS_COLLECTION = 'config';
export const ADMINS_DOCUMENT_ID = 'admins';
export const ADMINS_DOC_PATH = `${ADMINS_COLLECTION}/${ADMINS_DOCUMENT_ID}`;

/** Regex de email razonable (sin espacios, con @ y dominio). */
export const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export type AdminListStatus = 'loading' | 'ready' | 'offline';

export interface AdminUserRef {
  uid: string;
  email: string | null;
}

/** Normaliza una lista de correos: minúsculas, sin espacios, únicas, válidas. */
export const normalizeEmails = (raw: string[] | undefined | null): string[] => {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const e of raw || []) {
    if (typeof e !== 'string') continue;
    const email = e.trim().toLowerCase();
    if (!email || seen.has(email) || !EMAIL_REGEX.test(email)) continue;
    seen.add(email);
    out.push(email);
  }
  return out.sort((a, b) => a.localeCompare(b));
};

/** Semilla inicial: la lista que venía de VITE_ADMIN_EMAILS. */
const envSeed: string[] = normalizeEmails(ADMIN_EMAILS);

/** Propietario de respaldo (VITE_OWNER_EMAILS) si el documento aún no lo tiene. */
const envOwner: string = (OWNER_EMAIL || '').trim().toLowerCase();

let emails: string[] = [...envSeed];
let ownerEmail: string = envOwner;
let status: AdminListStatus = 'loading';
let errorMessage: string | null = null;
let docExists = false;
let firestoreConfirmed = false;
let unsubscribe: (() => void) | null = null;
let boundUserId: string | null = null;

const listeners = new Set<() => void>();

export interface AdminListSnapshot {
  emails: string[];
  /** Correo de la cuenta propietaria: la única que administra la lista. */
  ownerEmail: string;
  status: AdminListStatus;
  error: string | null;
}

let cachedSnapshot: Readonly<AdminListSnapshot> = Object.freeze({
  emails: [...emails],
  ownerEmail,
  status,
  error: errorMessage,
});

const replaceSnapshot = (): void => {
  cachedSnapshot = Object.freeze({
    emails: [...emails],
    ownerEmail,
    status,
    error: errorMessage,
  });
};

const emit = (): void => {
  replaceSnapshot();
  listeners.forEach((l) => {
    try {
      l();
    } catch (err) {
      console.error('[ADMIN] Error en listener del store de admins:', err);
    }
  });
};

export const subscribeAdminAccess = (cb: () => void): (() => void) => {
  listeners.add(cb);
  return () => {
    listeners.delete(cb);
  };
};

export const getAdminEmails = (): string[] => emails;
export const getAdminListStatus = (): AdminListStatus => status;
export const getAdminListError = (): string | null => errorMessage;
export const hasAdminDocument = (): boolean => docExists;
export const isFirestoreAdminConfirmed = (): boolean => firestoreConfirmed;

/** Correo de la cuenta propietaria vigente. */
export const getAdminOwnerEmail = (): string => ownerEmail;

export const isAdminOwner = (email: string | null | undefined): boolean => {
  const e = (email || '').trim().toLowerCase();
  if (!e) return false;

  return ownerEmail ? e === ownerEmail : e === envOwner;
};

/** ¿Puede este correo administrar la lista de administradores? */
export const canManageAdmins = (email: string | null | undefined): boolean =>
  isAdminOwner(email);

/** ¿Este correo está en la lista vigente de administradores? */
export const isEmailAdmin = (email: string | null | undefined): boolean => {
  const e = (email || '').toLowerCase();

  return emails.includes(e) || envSeed.includes(e);
};

const snapshot = (): Readonly<AdminListSnapshot> => cachedSnapshot;

function useSnapshot(): AdminListSnapshot {
  return useSyncExternalStore(subscribeAdminAccess, snapshot, snapshot);
}

/** Hook reactivo para componentes: lista de admins + estado de carga. */
export function useAdminList(): AdminListSnapshot {
  return useSnapshot();
}

let creatingDoc = false;
const adminsRef = () => doc(db!, ADMINS_COLLECTION, ADMINS_DOCUMENT_ID);

const isPermissionDenied = (err: unknown): boolean =>
  !!(err && (err as FirestoreError).code === 'permission-denied');

export function setupAdminAccess(user: AdminUserRef | null): void {
  if (unsubscribe) {
    unsubscribe();
    unsubscribe = null;
  }

  const userKey = user ? `${user.uid}|${(user.email || '').toLowerCase()}` : '';
  if (boundUserId === userKey) return;
  boundUserId = userKey;

  if (!db || !user || !user.email) {
    status = 'loading';
    docExists = false;
    firestoreConfirmed = false;
    errorMessage = null;
    emit();
    return;
  }

  const ref = adminsRef();
  unsubscribe = onSnapshot(
    ref,
    (snap) => {
      docExists = snap.exists();
      if (snap.exists()) {
        const data = snap.data() as { emails?: string[]; ownerEmail?: string } | undefined;
        if (Array.isArray(data?.emails)) {
          emails = normalizeEmails(data!.emails);
          status = 'ready';
          firestoreConfirmed = true;
          errorMessage = null;
        } else {
          status = 'ready';
          firestoreConfirmed = true;
        }

        const owner = (data?.ownerEmail || '').trim().toLowerCase();
        ownerEmail = owner || envOwner;
      } else {
        if ((user.email || '').toLowerCase() === DEFAULT_OWNER_EMAIL && !creatingDoc) {
          creatingDoc = true;
          setDoc(ref, {
            emails: [DEFAULT_OWNER_EMAIL],
            ownerEmail: DEFAULT_OWNER_EMAIL,
            updatedAt: serverTimestamp(),
            updatedBy: user.uid,
          })
            .catch((e) => {
              console.warn('[ADMIN] No se pudo crear config/admins:', e);
              creatingDoc = false;
              const code = (e as FirestoreError)?.code || 'error';
              errorMessage =
                code === 'permission-denied'
                  ? 'Firestore rechazó crear config/admins (permission-denied): las reglas publicadas en Firebase no son las nuevas de firestore.rules, o tu correo no está verificado.'
                  : `No se pudo crear config/admins (${code}).`;
              emit();
            });
        }
        // Documento no existe aún: mantiene la semilla en espera.
        emails = [...envSeed];
        ownerEmail = envOwner;

        status = 'offline';
        firestoreConfirmed = false;
        errorMessage = null;
      }
      emit();
    },
    (err) => {
      console.error('[ADMIN] Error escuchando config/admins:', err);
      if (isPermissionDenied(err)) {
        status = 'offline';
        emails = [...envSeed];
        ownerEmail = envOwner;
        errorMessage = 'Acceso restringido a administradores de la tienda.';
      } else {
        errorMessage = err.message || String(err);
        if (status === 'loading') status = 'offline';
      }
      emit();
    }
  );
  console.log('[ADMIN] Listener de admins activo para', user.email);
}

/** Valida formato y devuelve mensaje de error en español, o null si es válido. */
export const validateAdminEmail = (raw: string): string | null => {
  const email = (raw || '').trim().toLowerCase();
  if (!email) return 'Escribe un correo para agregar.';
  if (!EMAIL_REGEX.test(email)) return 'El correo no tiene un formato válido.';
  if (emails.includes(email)) return 'Ese correo ya es administrador.';
  return null;
};

/** Mensaje para cuando alguien sin permiso de propiedad intenta gestionar la lista. */
const OWNER_ONLY_MESSAGE = 'Solo la cuenta predeterminada puede agregar o quitar administradores.';

export async function addAdminEmail(email: string, actor: AdminUserRef): Promise<void> {
  if (!db) throw new Error('Firestore no está disponible.');
  if (!EMAIL_REGEX.test(email)) throw new Error('Formato de correo inválido.');

  if (!isAdminOwner(actor.email)) throw new Error(OWNER_ONLY_MESSAGE);

  if (!(await getDoc(adminsRef())).exists() && (actor.email || '').toLowerCase() === DEFAULT_OWNER_EMAIL) {
    await setDoc(adminsRef(), {
      emails: [DEFAULT_OWNER_EMAIL],
      ownerEmail: DEFAULT_OWNER_EMAIL,
      updatedAt: serverTimestamp(),
      updatedBy: actor.uid,
    });
  }

  await runTransaction(db, async (tx) => {
    const ref = adminsRef();
    const snap = await tx.get(ref);
    if (!snap.exists()) throw new Error('El documento de admins aún no existe.');

    const current = normalizeEmails(snap.data().emails);
    const next = normalizeEmails([...current, email]);
    if (next.length === current.length) throw new Error('Ese correo ya es administrador.');

    tx.update(ref, {
      emails: next,
      updatedAt: serverTimestamp(),
      updatedBy: actor.uid,
    });
  });

  // Reflect inmediato en la UI (la snapshot lo confirmará luego).
  emails = normalizeEmails([...emails, email]);
  emit();
}

export async function removeAdminEmail(email: string, actor: AdminUserRef): Promise<void> {
  if (!db) throw new Error('Firestore no está disponible.');
  const target = email.trim().toLowerCase();
  const selfEmail = (actor.email || '').trim().toLowerCase();

  if (!isAdminOwner(actor.email)) throw new Error(OWNER_ONLY_MESSAGE);

  if (target === ownerEmail || target === envOwner) {
    throw new Error('La cuenta predeterminada no se puede eliminar.');
  }

  await runTransaction(db, async (tx) => {
    const ref = adminsRef();
    const snap = await tx.get(ref);
    if (!snap.exists()) throw new Error('El documento de admins aún no existe.');

    const current = normalizeEmails(snap.data().emails);
    if (!current.includes(target)) throw new Error('Ese correo no está en la lista.');
    if (current.length === 1) throw new Error('Debe quedar al menos un administrador.');
    if (selfEmail === target && current.length === 1) {
      throw new Error('No puedes quitarte a ti mismo si eres el único administrador.');
    }

    const next = current.filter((e) => e !== target);
    tx.update(ref, {
      emails: next,
      updatedAt: serverTimestamp(),
      updatedBy: actor.uid,
    });
  });

  emails = emails.filter((e) => e !== target);
  emit();
}