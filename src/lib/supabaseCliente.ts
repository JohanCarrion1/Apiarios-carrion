import { verificarClaveNueva } from './passwordSecurity';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined;

export const supabaseConfigurado = Boolean(url && key);
export const claveSesionSupabase = url ? `sb-${new URL(url).hostname.split('.')[0]}-auth-token` : '';

const fetchConRespaldo: typeof fetch = async (entrada, init) => {
  try {
    return await fetch(entrada, init);
  } catch (error) {
    const direccion = typeof entrada === 'string' ? entrada : entrada instanceof URL ? entrada.href : '';
    if (error instanceof TypeError && url && direccion.startsWith(url) && typeof window !== 'undefined') {
      return fetch(`${window.location.origin}/sb${direccion.slice(url.length)}`, init);
    }
    throw error;
  }
};

export const supabase: SupabaseClient | null = supabaseConfigurado
  ? createClient(url as string, key as string, {
      auth: { storageKey: claveSesionSupabase, persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, flowType: 'pkce' },
      global: { fetch: fetchConRespaldo },
    })
  : null;

const GOOGLE_CLIENT_ID: string =
  (import.meta.env.VITE_GOOGLE_CLIENT_ID as string | undefined) ||
  '859382943349-22l0rjpgihclib30nq66eikqfrdmksuj.apps.googleusercontent.com';

type GoogleId = {
  initialize: (c: Record<string, unknown>) => void;
  prompt: (cb?: (n: { isNotDisplayed: () => boolean; isSkippedMoment: () => boolean; isDismissedMoment: () => boolean }) => void) => void;
  cancel: () => void;
};
const googleId = (): GoogleId | undefined =>
  (window as unknown as { google?: { accounts?: { id?: GoogleId } } }).google?.accounts?.id;

let cargaGoogle: Promise<void> | null = null;
const cargarGoogle = (): Promise<void> => {
  if (googleId()) return Promise.resolve();
  if (!cargaGoogle) {
    cargaGoogle = new Promise((ok, mal) => {
      const el = document.createElement('script');
      el.src = 'https://accounts.google.com/gsi/client';
      el.async = true;
      el.onload = () => ok();
      el.onerror = () => {
        cargaGoogle = null;
        mal(new Error('No se pudo cargar Google'));
      };
      document.head.appendChild(el);
    });
  }
  return cargaGoogle;
};

const sha256Hex = async (t: string): Promise<string> => {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t));
  return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, '0')).join('');
};

const googleRedirect = async (): Promise<void> => {
  if (!supabase) throw new Error('Supabase no está configurado');
  const { error } = await supabase.auth.signInWithOAuth({
    provider: 'google',
    options: { redirectTo: window.location.origin },
  });
  if (error) throw error;
};

const loginGoogleDirecto = async (): Promise<void> => {
  if (!supabase) throw new Error('Supabase no está configurado');
  try {
    await cargarGoogle();
  } catch {
    return googleRedirect();
  }
  const gid = googleId();
  if (!gid || !window.isSecureContext || !crypto?.subtle) return googleRedirect();

  const nonce = crypto.randomUUID() + crypto.randomUUID();
  const nonceHash = await sha256Hex(nonce);

  await new Promise<void>((ok, mal) => {
    let terminado = false;
    const fin = (f: () => void) => {
      if (terminado) return;
      terminado = true;
      f();
    };
    gid.initialize({
      client_id: GOOGLE_CLIENT_ID,
      nonce: nonceHash,
      use_fedcm_for_prompt: true,
      auto_select: false,
      cancel_on_tap_outside: false,
      callback: async (r: { credential?: string }) => {
        if (!r.credential) return fin(() => mal(new Error('Google no devolvió credencial')));
        const { error } = await supabase!.auth.signInWithIdToken({
          provider: 'google',
          token: r.credential,
          nonce,
        });
        fin(() => (error ? mal(error) : ok()));
      },
    });
    gid.prompt((n) => {
      if (n.isNotDisplayed() || n.isSkippedMoment()) {
        fin(() => googleRedirect().then(ok, mal));
      } else if (n.isDismissedMoment()) {
        setTimeout(() => fin(() => ok()), 600);
      }
    });
  });
};

const NONCE_CLAVE = 'google_nonce';

const loginGoogleServidor = async (): Promise<boolean> => {
  if (!window.isSecureContext || !crypto?.subtle) return false;
  try {
    const r = await fetch('/api/google-auth?paso=estado', { cache: 'no-store' });
    const d = (await r.json()) as { ok?: boolean };
    if (!d.ok) return false;
  } catch {
    return false;
  }
  const nonce = crypto.randomUUID() + crypto.randomUUID();
  const hash = await sha256Hex(nonce);
  try {
    sessionStorage.setItem(NONCE_CLAVE, nonce);
  } catch {
    return false;
  }
  window.location.assign(`/api/google-auth?paso=inicio&n=${hash}`);
  return new Promise<boolean>(() => undefined);
};

export const loginSupabaseGoogle = async (): Promise<void> => {
  if (!supabase) throw new Error('Supabase no está configurado');
  if (await loginGoogleServidor()) return;
  return loginGoogleDirecto();
};

if (supabase && typeof window !== 'undefined' && window.location.hash.startsWith('#google_')) {
  const parametros = new URLSearchParams(window.location.hash.slice(1));
  const token = parametros.get('google_token');
  history.replaceState(null, '', window.location.pathname + window.location.search);
  let nonce = '';
  try {
    nonce = sessionStorage.getItem(NONCE_CLAVE) || '';
    sessionStorage.removeItem(NONCE_CLAVE);
  } catch {
    nonce = '';
  }
  if (token && nonce) {
    void supabase.auth.signInWithIdToken({ provider: 'google', token, nonce }).then(({ error }) => {
      if (error) console.error('[AUTH] Google (servidor) falló:', error.message);
    });
  } else if (parametros.get('google_error')) {
    console.warn('[AUTH] Google (servidor):', parametros.get('google_error'));
  }
}

export const loginSupabaseCorreo = async (email: string, password: string): Promise<void> => {
  if (!supabase) throw new Error('Supabase no está configurado');
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) throw error;
};

export const registrarSupabaseCorreo = async (email: string, password: string): Promise<void> => {
  if (!supabase) throw new Error('Supabase no está configurado');
  await verificarClaveNueva(password);
  const { error } = await supabase.auth.signUp({ email, password, options: { emailRedirectTo: window.location.origin } });
  if (error) throw error;
};

export const cerrarSesionSupabase = async (): Promise<void> => {
  if (supabase) await supabase.auth.signOut();
};
