import { auth } from '../lib/authSupabaseShim';

export interface ResultadoVerificacion {
  estado: 'ok' | 'revisar' | 'rechazado';
  mensaje?: string;
  motivos?: string[];
}

export async function verificarComprobante(numeroPedido: string): Promise<ResultadoVerificacion> {
  try {
    const user = auth?.currentUser;
    if (!user) return { estado: 'revisar' };
    const idToken = await user.getIdToken();
    const r = await fetch('/api/verificar-comprobante', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${idToken}` },
      body: JSON.stringify({ pedido: numeroPedido }),
    });
    const data = await r.json().catch(() => ({}));
    if (data?.estado === 'ok' || data?.estado === 'revisar' || data?.estado === 'rechazado') return data as ResultadoVerificacion;
    return { estado: 'revisar' };
  } catch {
    return { estado: 'revisar' };
  }
}
