

import { useEffect, useState } from 'react';
import { isEmailAdmin } from '../lib/adminAccess';
import { supabase } from '../lib/supabaseCliente';
import type { Usuario } from '../lib/authSupabaseShim';

const perfilCambios = new Set<() => void>();
const avisarPerfil = () => perfilCambios.forEach((f) => f());

const sbLeerPerfil = async (uid: string): Promise<any | null> => {
  if (!supabase) return null;
  const { data, error } = await supabase.from('app_docs').select('data').eq('collection', 'users').eq('id', uid).maybeSingle();
  if (error) throw new Error(error.message);
  return data ? data.data : null;
};

const sbParchePerfil = async (uid: string, parche: Record<string, unknown>): Promise<void> => {
  if (!supabase) return;
  const actual = (await sbLeerPerfil(uid)) ?? {};
  const { error } = await supabase
    .from('app_docs')
    .upsert({ collection: 'users', id: uid, user_id: uid, data: { ...actual, ...parche } }, { onConflict: 'collection,id' });
  if (error) throw new Error(error.message);
  avisarPerfil();
};

export interface UserApiaryMeta {
  nombre: string;
  ubicacion: string;
  altitud: string;
}

export interface UserProfile {
  uid: string;
  email: string;
  displayName?: string;
  photoURL?: string;
  role: 'admin' | 'user';
  apiario: UserApiaryMeta | null;
  createdAt?: unknown;
  lastLogin?: unknown;

  termsAcceptedAt?: unknown;

  termsVersion?: number;

  iaAvisoAceptadoAt?: unknown;
}

function profileFrom(data: any, uid: string): UserProfile | null {
  if (!data || typeof data !== 'object') return null;
  const apiario = data.apiario && typeof data.apiario === 'object'
    ? {
        nombre: String(data.apiario.nombre || ''),
        ubicacion: String(data.apiario.ubicacion || ''),
        altitud: String(data.apiario.altitud || ''),
      }
    : null;
  return {
    uid,
    email: String(data.email || ''),
    displayName: data.displayName ? String(data.displayName) : undefined,
    photoURL: data.photoURL ? String(data.photoURL) : undefined,
    role: data.role === 'admin' ? 'admin' : 'user',
    apiario,
    createdAt: data.createdAt,
    lastLogin: data.lastLogin,
    termsAcceptedAt: data.termsAcceptedAt ?? null,
    termsVersion: typeof data.termsVersion === 'number' ? data.termsVersion : undefined,
    iaAvisoAceptadoAt: data.iaAvisoAceptadoAt ?? null,
  };
}

export const ensureUserProfile = async (user: Usuario): Promise<UserProfile | null> => {
  if (!user) return null;
  try {
    const actual = await sbLeerPerfil(user.uid);
    const ahora = new Date().toISOString();
    const role: UserProfile['role'] = isEmailAdmin(user.email) ? 'admin' : 'user';
    const nuevo = {
      ...(actual ?? { apiario: null, createdAt: ahora }),
      uid: user.uid,
      email: user.email || '',
      displayName: user.displayName || '',
      photoURL: user.photoURL || '',
      role,
      lastLogin: ahora,
    };
    await sbParchePerfil(user.uid, nuevo);
    return profileFrom(nuevo, user.uid);
  } catch (error) {
    console.warn('[PROFILE] No se pudo inicializar el perfil:', error);
    return null;
  }
};

export const getUserProfile = async (uid: string): Promise<UserProfile | null> => {
  try {
    return profileFrom(await sbLeerPerfil(uid), uid);
  } catch {
    return null;
  }
};

export const saveUserApiario = async (uid: string, apiario: UserApiaryMeta): Promise<void> => {
  await sbParchePerfil(uid, { apiario });
};

export function useProfile(uid?: string | null) {
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [status, setStatus] = useState<'loading' | 'ready' | 'offline'>('loading');

  useEffect(() => {
    if (!uid) {
      setProfile(null);
      setStatus('offline');
      return;
    }
    let vivo = true;
    const cargar = () => {
      sbLeerPerfil(uid)
        .then((d) => {
          if (!vivo) return;
          setProfile(profileFrom(d, uid));
          setStatus('ready');
        })
        .catch(() => {
          if (vivo) setStatus('offline');
        });
    };
    setStatus('loading');
    cargar();
    perfilCambios.add(cargar);
    return () => {
      vivo = false;
      perfilCambios.delete(cargar);
    };
  }, [uid]);

  return { profile, status };
}

export const profileNeedsOnboarding = (p: UserProfile | null): boolean => {
  return !p || !p.apiario || !p.apiario.nombre;
};

export const TERMS_VERSION = 1;

const termsCacheKey = (uid: string) => `panal_v1_terms_${uid}`;

const readCache = (uid: string): boolean => {
  try {
    return localStorage.getItem(termsCacheKey(uid)) === 'accepted';
  } catch {
    return false;
  }
};

const writeCache = (uid: string): void => {
  try {
    localStorage.setItem(termsCacheKey(uid), 'accepted');
  } catch {
  }
};

export const hasAcceptedTermsCached = (uid: string): boolean => readCache(uid);

export const isTermsAccepted = (profile: UserProfile | null): boolean =>
  Boolean(profile?.termsAcceptedAt) && profile?.termsVersion === TERMS_VERSION;

export const saveTermsAccepted = async (uid: string, email?: string): Promise<boolean> => {
  writeCache(uid);
  try {
    await sbParchePerfil(uid, {
      termsAcceptedAt: new Date().toISOString(),
      termsVersion: TERMS_VERSION,
      ...(email ? { email } : {}),
    });
    return true;
  } catch {
    return false;
  }
};

export const syncTermsFromCloud = async (
  uid: string
): Promise<{ accepted: boolean; version: number | null }> => {
  try {
    const d = await sbLeerPerfil(uid);
    const accepted = Boolean(d?.termsAcceptedAt);
    const version = typeof d?.termsVersion === 'number' ? d.termsVersion : null;
    if (accepted && version === TERMS_VERSION) writeCache(uid);
    return { accepted, version };
  } catch {
    return { accepted: readCache(uid), version: null };
  }
};

export const saveIaAvisoAceptado = async (uid: string): Promise<void> => {
  if (uid) await sbParchePerfil(uid, { iaAvisoAceptadoAt: new Date().toISOString() }).catch(() => undefined);
};

export const iaAvisoAceptadoEnNube = async (uid: string): Promise<boolean> => {
  const p = await getUserProfile(uid);
  return Boolean(p?.iaAvisoAceptadoAt);
};
