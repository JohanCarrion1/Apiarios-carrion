import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined;

export const supabaseConfigurado = Boolean(url && key);

export const supabase: SupabaseClient | null = supabaseConfigurado
  ? createClient(url as string, key as string, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, flowType: 'pkce' },
    })
  : null;

export const loginSupabaseGoogle = async (): Promise<void> => {
  if (!supabase) throw new Error('Supabase no está configurado');
  const { error } = await supabase.auth.signInWithOAuth({
    provider: 'google',
    options: { redirectTo: window.location.origin },
  });
  if (error) throw error;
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
