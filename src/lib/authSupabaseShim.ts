import type { Session } from '@supabase/supabase-js';
import { claveSesionSupabase, supabase } from './supabaseCliente';

export interface UsuarioCompat {
  uid: string;
  email: string | null;
  displayName: string | null;
  photoURL: string | null;
  emailVerified: boolean;
  providerData: unknown[];
  getIdToken: () => Promise<string>;
}

const aUsuario = (s: Session | null): UsuarioCompat | null => {
  const u = s?.user;
  if (!u) return null;
  const meta = (u.user_metadata ?? {}) as Record<string, unknown>;
  return {
    uid: u.id,
    email: u.email ?? null,
    displayName: (meta.full_name as string) || (meta.name as string) || null,
    photoURL: (meta.avatar_url as string) || (meta.picture as string) || null,
    emailVerified: !!u.email_confirmed_at,
    providerData: [],
    getIdToken: async () => {
      const { data } = await supabase!.auth.getSession();
      return data.session?.access_token ?? '';
    },
  };
};

let actual: UsuarioCompat | null = null;
let listo = false;
const oyentes = new Set<(u: UsuarioCompat | null) => void>();

const aplicar = (s: Session | null) => {
  actual = aUsuario(s);
  listo = true;
  oyentes.forEach((cb) => {
    try {
      cb(actual);
    } catch (e) {
      console.error('[AUTH-SB] oyente falló', e);
    }
  });
};

function sesionLocalSinRed(): Session | null {
  if (typeof navigator === 'undefined' || navigator.onLine || !claveSesionSupabase) return null;
  try {
    const sesion = JSON.parse(localStorage.getItem(claveSesionSupabase) ?? 'null') as Session | null;
    return sesion?.user?.id && sesion.refresh_token ? sesion : null;
  } catch {
    return null;
  }
}

if (supabase) {
  // This identity unlocks only device data. Supabase still authenticates every network request.
  const local = sesionLocalSinRed();
  if (local) aplicar(local);
  supabase.auth.onAuthStateChange((evento, sesion) => {
    aplicar(evento === 'INITIAL_SESSION' ? sesion ?? sesionLocalSinRed() : sesion);
  });
  void supabase.auth.getSession().then(({ data }) => {
    if (!listo) aplicar(data.session ?? sesionLocalSinRed());
  });
}

export const authCompat = {
  get currentUser(): UsuarioCompat | null {
    return actual;
  },
  onAuthStateChanged(cb: (u: UsuarioCompat | null) => void): () => void {
    oyentes.add(cb);
    if (listo) queueMicrotask(() => cb(actual));
    return () => {
      oyentes.delete(cb);
    };
  },
};

export const auth = authCompat;
export type Usuario = UsuarioCompat;
