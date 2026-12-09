

export const config = {
  maxDuration: 15,
  runtime: 'nodejs',
};

const STYLE = 'mapbox/satellite-v9';

export default async function handler(req, res) {
  if (req.method === 'OPTIONS') {
    res.status(204).end();
    return;
  }
  if (req.method !== 'GET') {
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }

  const q = req.query || {};
  const entero = (v) => typeof v === 'string' && /^\d+$/.test(v) ? Number(v) : NaN;
  const z = entero(q.z);
  const x = entero(q.x);
  const y = entero(typeof q.y === 'string' ? q.y.replace(/\.(png|jpg|jpeg|webp)$/i, '') : undefined);

  if (!Number.isFinite(z) || !Number.isFinite(x) || !Number.isFinite(y)) {
    res.status(400).json({ error: 'Faltan z, x, y válidos' });
    return;
  }
  if (z > 22 || x >= 2 ** z || y >= 2 ** z) {
    res.status(400).json({ error: 'Coordenadas de tile fuera de rango' });
    return;
  }

  const token = String(process.env.MAPBOX_ACCESS_TOKEN || '').trim();
  if (!token) {
    res.status(500).json({ error: 'Falta MAPBOX_ACCESS_TOKEN' });
    return;
  }

  const url =
    `https://api.mapbox.com/styles/v1/${STYLE}/tiles/${z}/${x}/${y}` +
    `?access_token=${encodeURIComponent(token)}`;

  try {
    const r = await fetch(url, { signal: AbortSignal.timeout(8000) });
    if (!r.ok) {
      await r.body?.cancel();
      console.error('[map-tiles] Mapbox respondió HTTP', r.status);
      res.status(r.status === 429 ? 429 : 502).json({ error: 'Mapbox no pudo entregar el mapa.' });
      return;
    }
    const ct = r.headers.get('content-type')?.split(';')[0];
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(ct)) {
      await r.body?.cancel();
      res.status(502).json({ error: 'Formato de mapa inesperado.' });
      return;
    }
    const buf = Buffer.from(await r.arrayBuffer());
    res.setHeader('Content-Type', ct);
    res.setHeader('Cache-Control', 'public, max-age=86400, s-maxage=86400');
    res.status(200).send(buf);
  } catch (err) {
    console.error('[map-tiles]', err?.message || err);
    res.status(502).json({ error: 'Error al obtener tile de Mapbox' });
  }
}
