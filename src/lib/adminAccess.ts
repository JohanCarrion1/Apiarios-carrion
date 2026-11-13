

import { useSyncExternalStore } from 'react';
import { supabase } from './supabaseCliente';
import { ADMIN_EMAILS, OWNER_EMAIL, DEFAULT_OWNER_EMAIL } from '../config';

export const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export type AdminListStatus = 'loading' | 'ready' | 'offline';

export interface AdminUserRef {
  uid: string;
  email: string | null;
}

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

const envSeed: string[] = normalizeEmails(ADMIN_EMAILS);

const envOwner: string = (OWNER_EMAIL || '').trim().toLowerCase();

let emails: string[] = [...envSeed];
let ownerEmail: string = envOwner;
let status: AdminListStatus = 'loading';
let errorMessage: string | null = null;
let docExists = false;
let boundUserId: string | null = null;

const listeners = new Set<() => void>();

export interface AdminListSnapshot {
  emails: string[];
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

export const getAdminOwnerEmail = (): string => ownerEmail;

export const isAdminOwner = (email: string | null | undefined): boolean => {
  const e = (email || '').trim().toLowerCase();
  if (!e) return false;

  return ownerEmail ? e === ownerEmail : e === envOwner;
};

export const canManageAdmins = (email: string | null | undefined): boolean =>
  isAdminOwner(email);

export const isEmailAdmin = (email: string | null | undefined): boolean => {
  const e = (email || '').toLowerCase();

  return emails.includes(e) || envSeed.includes(e);
};

const snapshot = (): Readonly<AdminListSnapshot> => cachedSnapshot;

function useSnapshot(): AdminListSnapshot {
  return useSyncExternalStore(subscribeAdminAccess, snapshot, snapshot);
}

export function useAdminList(): AdminListSnapshot {
  return useSnapshot();
}

async function refrescarAdminsSupabase(): Promise<boolean> {
  if (!supabase) return false;
  for (let intento = 0; intento < 2; intento++) {
    const { data, error } = await supabase.rpc('admin_listar');
    if (!error && data) {
      const lista = data as { emails?: string[]; owner?: string };
      emails = normalizeEmails([...(lista.emails || []), ...envSeed]);
      ownerEmail = (lista.owner || '').trim().toLowerCase() || envOwner || DEFAULT_OWNER_EMAIL;
      docExists = true;
      status = 'ready';
      emit();
      return true;
    }
    if (error?.code === '42501') break;
    if (intento === 0) await new Promise((r) => setTimeout(r, 800));
  }
  return false;
}

export function setupAdminAccess(user: AdminUserRef | null): void {
  const userKey = user ? `${user.uid}|${(user.email || '').toLowerCase()}` : '';
  if (boundUserId === userKey) return;
  boundUserId = userKey;

  if (user && user.email) {
    const correo = user.email.toLowerCase();
    emails = [...envSeed];
    if (correo === DEFAULT_OWNER_EMAIL && !emails.includes(correo)) emails = normalizeEmails([...emails, correo]);
    ownerEmail = envOwner || DEFAULT_OWNER_EMAIL;
    const yaEsAdmin = emails.includes(correo);
    status = yaEsAdmin ? 'ready' : 'loading';
    errorMessage = null;
    emit();
    void refrescarAdminsSupabase().then((ok) => {
      if (boundUserId !== userKey || ok || status === 'ready') return;
      status = 'ready';
      emit();
    });
    return;
  }

  status = 'loading';
  docExists = false;
  errorMessage = null;
  emit();
}

export const validateAdminEmail = (raw: string): string | null => {
  const email = (raw || '').trim().toLowerCase();
  if (!email) return 'Escribe un correo para agregar.';
  if (!EMAIL_REGEX.test(email)) return 'El correo no tiene un formato válido.';
  if (emails.includes(email)) return 'Ese correo ya es administrador.';
  return null;
};

const OWNER_ONLY_MESSAGE = 'Solo la cuenta predeterminada puede agregar o quitar administradores.';

export async function addAdminEmail(email: string, actor: AdminUserRef): Promise<void> {
  if (!EMAIL_REGEX.test(email)) throw new Error('Formato de correo inválido.');
  if (!supabase) throw new Error('Supabase no está disponible.');
  if (!isAdminOwner(actor.email)) throw new Error(OWNER_ONLY_MESSAGE);
  const { error } = await supabase.rpc('admin_agregar', { p_email: email });
  if (error) throw new Error(error.message);
  await refrescarAdminsSupabase();
}

export async function removeAdminEmail(email: string, actor: AdminUserRef): Promise<void> {
  const target = email.trim().toLowerCase();
  if (!supabase) throw new Error('Supabase no está disponible.');
  if (!isAdminOwner(actor.email)) throw new Error(OWNER_ONLY_MESSAGE);
  if (target === ownerEmail || target === envOwner) throw new Error('La cuenta predeterminada no se puede eliminar.');
  const { error } = await supabase.rpc('admin_quitar', { p_email: target });
  if (error) throw new Error(error.message);
  emails = emails.filter((e) => e !== target);
  emit();
  await refrescarAdminsSupabase();
}
