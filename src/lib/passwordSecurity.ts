export const MIN_REGISTRATION_PASSWORD = 12;

export async function verificarClaveNueva(password: string, fetchFn: typeof fetch = fetch): Promise<void> {
  if ([...password].length < MIN_REGISTRATION_PASSWORD) {
    throw new Error(`Usa al menos ${MIN_REGISTRATION_PASSWORD} caracteres para crear tu cuenta.`);
  }

  let filtrada: boolean;
  try {
    const bytes = new TextEncoder().encode(password);
    const hash = await crypto.subtle.digest('SHA-1', bytes);
    const hex = Array.from(new Uint8Array(hash), (byte) => byte.toString(16).padStart(2, '0')).join('').toUpperCase();
    const prefijo = hex.slice(0, 5);
    const sufijo = hex.slice(5);
    const respuesta = await fetchFn(`https://api.pwnedpasswords.com/range/${prefijo}`, {
      headers: { 'Add-Padding': 'true' },
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      signal: AbortSignal.timeout(7000),
    });
    if (!respuesta.ok) throw new Error('respuesta inválida');
    const coincidencias = (await respuesta.text()).match(/^[A-F0-9]{35}:\d+(?=\r?$)/gm);
    if (!coincidencias?.length) throw new Error('respuesta vacía');
    filtrada = coincidencias.some((fila) => fila.startsWith(sufijo + ':') && Number(fila.slice(36)) > 0);
  } catch {
    throw new Error('No pudimos verificar la contraseña. Comprueba tu conexión e inténtalo de nuevo.');
  }

  if (filtrada) throw new Error('Esta contraseña aparece en filtraciones. Elige una distinta.');
}
