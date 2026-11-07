import { randomBytes } from 'node:crypto';

const CLIENT_ID_POR_DEFECTO = '859382943349-22l0rjpgihclib30nq66eikqfrdmksuj.apps.googleusercontent.com';

const clientId = () => process.env.GOOGLE_CLIENT_ID || CLIENT_ID_POR_DEFECTO;
const secreto = () => process.env.GOOGLE_CLIENT_SECRET || '';
const origen = (req) => `https://${req.headers['x-forwarded-host'] || req.headers.host}`;
const cookie = (valor, edad) => `g_state=${valor}; Path=/api/google-auth; HttpOnly; Secure; SameSite=Lax; Max-Age=${edad}`;
const leerCookie = (req) => /(?:^|;\s*)g_state=([^;]+)/.exec(req.headers.cookie || '')?.[1] || '';

export default async function handler(req, res) {
  if (req.method !== 'GET') { res.status(405).json({ error: 'Method not allowed' }); return; }
  const q = req.query || {};
  const base = origen(req);
  const redirectUri = `${base}/api/google-auth`;

  if (q.paso === 'estado') {
    res.setHeader('Cache-Control', 'no-store');
    res.status(200).json({ ok: Boolean(secreto()) });
    return;
  }

  if (q.paso === 'inicio') {
    if (!secreto()) { res.redirect(302, '/#google_error=sin_configurar'); return; }
    const nonce = String(q.n || '');
    if (!/^[a-f0-9]{64}$/.test(nonce)) { res.redirect(302, '/#google_error=solicitud'); return; }
    const estado = randomBytes(16).toString('hex');
    res.setHeader('Set-Cookie', cookie(estado, 600));
    const url = new URL('https://accounts.google.com/o/oauth2/v2/auth');
    url.search = new URLSearchParams({
      client_id: clientId(),
      redirect_uri: redirectUri,
      response_type: 'code',
      scope: 'openid email profile',
      state: estado,
      nonce,
      prompt: 'select_account',
    }).toString();
    res.redirect(302, url.toString());
    return;
  }

  res.setHeader('Set-Cookie', cookie('', 0));
  if (q.error || !q.code) { res.redirect(302, '/#google_error=cancelado'); return; }
  const esperado = leerCookie(req);
  if (!esperado || esperado !== String(q.state || '')) { res.redirect(302, '/#google_error=estado'); return; }

  try {
    const r = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        code: String(q.code),
        client_id: clientId(),
        client_secret: secreto(),
        redirect_uri: redirectUri,
        grant_type: 'authorization_code',
      }).toString(),
    });
    const datos = await r.json().catch(() => null);
    if (!r.ok || !datos?.id_token) { res.redirect(302, '/#google_error=intercambio'); return; }
    res.redirect(302, `/#google_token=${encodeURIComponent(datos.id_token)}`);
  } catch {
    res.redirect(302, '/#google_error=red');
  }
}
