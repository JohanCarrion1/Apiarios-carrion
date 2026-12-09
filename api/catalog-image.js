import { env } from './_mercadopago.js';

const imagenCatalogo = /^[a-f0-9-]{36}\/productos\/(?:[a-z0-9_-]+\/){0,3}[a-z0-9_-]+\.(?:jpe?g|png|webp)$/i;
const imagenes = new Set(['image/jpeg', 'image/png', 'image/webp']);
const maxBytes = 4 * 1024 * 1024;

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    return res.status(405).json({ error: 'Método no permitido.' });
  }
  const ruta = req.query?.path;
  if (typeof ruta !== 'string' || ruta.length > 250 || !imagenCatalogo.test(ruta)) {
    return res.status(404).json({ error: 'Imagen no disponible.' });
  }

  const origen = (env('SUPABASE_URL') || env('VITE_SUPABASE_URL')).replace(/\/+$/, '');
  const apikey = env('SUPABASE_PUBLISHABLE_KEY') || env('VITE_SUPABASE_PUBLISHABLE_KEY');
  if (!origen || !apikey) return res.status(503).json({ error: 'Catálogo no disponible.' });

  try {
    const upstream = await fetch(`${origen}/storage/v1/object/fotos/${ruta}`, {
      method: req.method,
      headers: { apikey },
      redirect: 'error',
      signal: AbortSignal.timeout(8000),
    });
    const tipo = upstream.headers.get('content-type')?.split(';')[0];
    if (!upstream.ok || !imagenes.has(tipo) || Number(upstream.headers.get('content-length')) > maxBytes) {
      await upstream.body?.cancel();
      return res.status(404).json({ error: 'Imagen no disponible.' });
    }

    let data;
    if (req.method === 'GET') {
      if (!upstream.body) return res.status(404).json({ error: 'Imagen no disponible.' });
      const reader = upstream.body.getReader();
      const partes = [];
      let bytes = 0;
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        bytes += value.length;
        if (bytes > maxBytes) {
          await reader.cancel();
          return res.status(404).json({ error: 'Imagen no disponible.' });
        }
        partes.push(value);
      }
      data = Buffer.concat(partes, bytes);
    }

    res.setHeader('Content-Type', tipo);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'public, max-age=300, s-maxage=3600');
    return data ? res.status(200).send(data) : res.status(200).end();
  } catch {
    return res.status(502).json({ error: 'No se pudo cargar la imagen.' });
  }
}
