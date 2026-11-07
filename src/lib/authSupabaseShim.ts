import type { Session } from '@supabase/supabase-js';
import { supabase } from './supabaseCliente';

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

if (supabase) {
  supabase.auth.onAuthStateChange((_evento, sesion) => aplicar(sesion));
  void supabase.auth.getSession().then(({ data }) => {
    if (!listo) aplicar(data.session);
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
