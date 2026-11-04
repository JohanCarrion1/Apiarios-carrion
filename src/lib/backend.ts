const CLAVE = 'ac_backend';

const calcular = (): boolean => {
  try {
    const q = new URLSearchParams(window.location.search).get('backend');
    if (q === 'firebase' || q === 'supabase') localStorage.setItem(CLAVE, q);
    return localStorage.getItem(CLAVE) === 'supabase';
  } catch {
    return false;
  }
};

export const USA_SUPABASE: boolean = typeof window !== 'undefined' ? calcular() : false;

export const cambiarBackend = (destino: 'firebase' | 'supabase'): void => {
  try {
    localStorage.setItem(CLAVE, destino);
  } catch {
  }
  window.location.href = window.location.origin + '/';
};
