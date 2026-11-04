

import { useEffect, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  doc,
  getDoc,
  setDoc,
  onSnapshot,
  serverTimestamp,
} from 'firebase/firestore';
import { db, isFirebaseAvailable } from '../lib/firebase';
import { isEmailAdmin } from '../lib/adminAccess';
import { USA_SUPABASE } from '../lib/backend';
import { supabase } from '../lib/supabaseCliente';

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

const USERS_COLLECTION = 'users';

const docFor = (uid: string) => doc(db!, USERS_COLLECTION, uid);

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

export const ensureUserProfile = async (user: User): Promise<UserProfile | null> => {
  if (USA_SUPABASE) {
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
  }
  if (!isFirebaseAvailable() || !db || !user) return null;
  const uid = user.uid;
  try {
    const ref = docFor(uid);
    const snap = await getDoc(ref);
    const role: UserProfile['role'] = isEmailAdmin(user.email) ? 'admin' : 'user';
    const base = {
      userId: uid,
      email: user.email || '',
      displayName: user.displayName || '',
      photoURL: user.photoURL || '',
      role,
      lastLogin: serverTimestamp(),
    };
    if (!snap.exists()) {
      await setDoc(ref, {
        uid,
        email: user.email || '',
        displayName: user.displayName || '',
        photoURL: user.photoURL || '',
        role,
        apiario: null,
        createdAt: serverTimestamp(),
        lastLogin: serverTimestamp(),
      });
    } else {
      await setDoc(
        ref,
        {
          role,
          lastLogin: serverTimestamp(),
          displayName: user.displayName || '',
          photoURL: user.photoURL || '',
        },
        { merge: true }
      );
    }
    return profileFrom({ ...(snap.exists() ? snap.data() : {}), ...base }, uid);
  } catch (error) {
    console.warn('[PROFILE] No se pudo inicializar el perfil:', error);
    return null;
  }
};

export const getUserProfile = async (uid: string): Promise<UserProfile | null> => {
  if (USA_SUPABASE) {
    try {
      return profileFrom(await sbLeerPerfil(uid), uid);
    } catch {
      return null;
    }
  }
  if (!isFirebaseAvailable() || !db) return null;
  try {
    const snap = await getDoc(docFor(uid));
    return snap.exists() ? profileFrom(snap.data(), uid) : null;
  } catch (error) {
    console.warn('[PROFILE] Error leyendo perfil:', error);
    return null;
  }
};

export const saveUserApiario = async (
  uid: string,
  apiario: UserApiaryMeta
): Promise<void> => {
  if (USA_SUPABASE) {
    await sbParchePerfil(uid, { apiario });
    return;
  }
  if (!isFirebaseAvailable() || !db) return;
  await setDoc(docFor(uid), { apiario }, { merge: true });
};

export function useProfile(uid?: string | null) {
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [status, setStatus] = useState<'loading' | 'ready' | 'offline'>('loading');

  useEffect(() => {
    if (USA_SUPABASE) {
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
    }
    if (!uid || !db || !isFirebaseAvailable()) {
      setProfile(null);
      setStatus('offline');
      return;
    }
    let alive = true;
    setStatus('loading');
    const unsub = onSnapshot(
      docFor(uid),
      (snap) => {
        if (!alive) return;
        setProfile(snap.exists() ? profileFrom(snap.data(), uid) : null);
        setStatus('ready');
      },
      (error) => {
        console.warn('[PROFILE] Error en suscripción al perfil:', error);
        if (!alive) return;
        setStatus('offline');
      }
    );
    return () => {
      alive = false;
      unsub();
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

export const saveTermsAccepted = async (
  uid: string,
  email?: string
): Promise<boolean> => {
  writeCache(uid);
  if (USA_SUPABASE) {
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
  }
  if (!isFirebaseAvailable() || !db) return false;
  try {
    await setDoc(
      docFor(uid),
      {
        termsAcceptedAt: serverTimestamp(),
        termsVersion: TERMS_VERSION,
        ...(email ? { email } : {}),
      },
      { merge: true }
    );
    return true;
  } catch (error) {
    console.warn('[TERMS] No se pudo guardar en Firestore, se conserva solo en local:', error);
    return false;
  }
};

export const syncTermsFromFirestore = async (
  uid: string
): Promise<{ accepted: boolean; version: number | null }> => {
  if (USA_SUPABASE) {
    try {
      const d = await sbLeerPerfil(uid);
      const accepted = Boolean(d?.termsAcceptedAt);
      const version = typeof d?.termsVersion === 'number' ? d.termsVersion : null;
      if (accepted && version === TERMS_VERSION) writeCache(uid);
      return { accepted, version };
    } catch {
      return { accepted: readCache(uid), version: null };
    }
  }
  if (!isFirebaseAvailable() || !db) return { accepted: readCache(uid), version: null };
  try {
    const snap = await getDoc(docFor(uid));
    const accepted = Boolean(snap.data()?.termsAcceptedAt);
    const version = typeof snap.data()?.termsVersion === 'number' ? snap.data()!.termsVersion : null;
    if (accepted && version === TERMS_VERSION) writeCache(uid);
    return { accepted, version };
  } catch (error) {
    console.warn('[TERMS] Error leyendo el consentimiento:', error);
    return { accepted: readCache(uid), version: null };
  }
};

export const saveIaAvisoAceptado = async (uid: string): Promise<void> => {
  if (USA_SUPABASE) {
    if (uid) await sbParchePerfil(uid, { iaAvisoAceptadoAt: new Date().toISOString() }).catch(() => undefined);
    return;
  }
  if (!isFirebaseAvailable() || !db || !uid) return;
  try {
    await setDoc(docFor(uid), { iaAvisoAceptadoAt: serverTimestamp() }, { merge: true });
  } catch (error) {
    console.warn('[IA] No se pudo guardar el aviso aceptado en la nube:', error);
  }
};

export const iaAvisoAceptadoEnNube = async (uid: string): Promise<boolean> => {
  const p = await getUserProfile(uid);
  return Boolean(p?.iaAvisoAceptadoAt);
};
