import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined;

export const supabaseConfigurado = Boolean(url && key);

export const supabase: SupabaseClient | null = supabaseConfigurado
  ? createClient(url as string, key as string, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, flowType: 'pkce' },
    })
  : null;

const GOOGLE_CLIENT_ID: string =
  (import.meta.env.VITE_GOOGLE_CLIENT_ID as string | undefined) ||
  '859382943349-22l0rjpgihclib30nq66eikqfrdmksuj.apps.googleusercontent.com';

type GoogleId = {
  initialize: (c: Record<string, unknown>) => void;
  renderButton: (el: HTMLElement, o: Record<string, unknown>) => void;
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

export const loginSupabaseGoogle = async (): Promise<void> => {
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

export const loginSupabaseCorreo = async (email: string, password: string): Promise<void> => {
  if (!supabase) throw new Error('Supabase no está configurado');
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) throw error;
};

export const registrarSupabaseCorreo = async (email: string, password: string): Promise<void> => {
  if (!supabase) throw new Error('Supabase no está configurado');
  const { error } = await supabase.auth.signUp({ email, password, options: { emailRedirectTo: window.location.origin } });
  if (error) throw error;
};

export const cerrarSesionSupabase = async (): Promise<void> => {
  if (supabase) await supabase.auth.signOut();
};

export const montarBotonGoogle = async (
  contenedor: HTMLElement,
  alTerminar: (error?: unknown) => void
): Promise<boolean> => {
  if (!supabase || !window.isSecureContext || !crypto?.subtle) return false;
  try {
    await cargarGoogle();
  } catch {
    return false;
  }
  const gid = googleId();
  if (!gid) return false;

  const nonce = crypto.randomUUID() + crypto.randomUUID();
  const nonceHash = await sha256Hex(nonce);
  gid.initialize({
    client_id: GOOGLE_CLIENT_ID,
    nonce: nonceHash,
    use_fedcm_for_prompt: true,
    auto_select: false,
    callback: async (r: { credential?: string }) => {
      if (!r.credential) return alTerminar(new Error('Google no devolvió credencial'));
      const { error } = await supabase!.auth.signInWithIdToken({ provider: 'google', token: r.credential, nonce });
      alTerminar(error ?? undefined);
    },
  });

  const ancho = Math.max(200, Math.round(contenedor.clientWidth));
  const alto = Math.max(40, Math.round(contenedor.clientHeight));
  const anchoBoton = Math.min(400, ancho);
  contenedor.innerHTML = '';
  const caja = document.createElement('div');
  caja.style.transformOrigin = 'top left';
  caja.style.transform = `scale(${ancho / anchoBoton}, ${alto / 40})`;
  contenedor.appendChild(caja);
  gid.renderButton(caja, { type: 'standard', size: 'large', theme: 'outline', text: 'continue_with', width: anchoBoton });
  return true;
};
