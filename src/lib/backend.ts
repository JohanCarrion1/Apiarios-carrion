export const USA_SUPABASE: boolean = true;

export const cambiarBackend = (_destino: 'firebase' | 'supabase'): void => {
  window.location.href = window.location.origin + '/';
};
