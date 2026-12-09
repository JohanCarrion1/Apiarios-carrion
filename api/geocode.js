

export const config = { maxDuration: 15 };

const MAPBOX_REVERSE = (lng, lat, token) =>
  `https://api.mapbox.com/geocoding/v5/mapbox.places/${encodeURIComponent(
    lng
  )},${encodeURIComponent(lat)}.json?access_token=${encodeURIComponent(
    token
  )}&language=es&limit=1&types=address,place,locality,neighborhood,region,country`;

function direccionDesdeFeatures(features) {
  if (!Array.isArray(features) || features.length === 0) return null;
  const f = features[0];
  if (f.place_name) return String(f.place_name);
  if (f.text) return String(f.text);
  return null;
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');

  if (req.method === 'OPTIONS') {
    res.status(204).end();
    return;
  }

  if (req.method !== 'GET') {
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }

  const latRaw = req.query?.lat;
  const lngRaw = req.query?.lng;
  const lat = typeof latRaw === 'string' && latRaw.trim() ? Number(latRaw) : NaN;
  const lng = typeof lngRaw === 'string' && lngRaw.trim() ? Number(lngRaw) : NaN;
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
    res.status(400).json({ error: 'Faltan lat y lng numéricos válidos.' });
    return;
  }
  if (lat < -90 || lat > 90 || lng < -180 || lng > 180) {
    res.status(400).json({ error: 'Coordenadas fuera de rango.' });
    return;
  }

  const token = String(process.env.MAPBOX_ACCESS_TOKEN || '').trim();
  if (!token) {
    res.status(500).json({
      error:
        'Geocodificación no configurada (falta MAPBOX_ACCESS_TOKEN en Vercel).',
    });
    return;
  }

  try {
    const r = await fetch(MAPBOX_REVERSE(lng, lat, token), {
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(8000),
    });
    const data = await r.json().catch(() => ({}));

    if (!r.ok) {
      res.status(r.status === 429 ? 429 : 502).json({
        error: 'Mapbox no pudo resolver la dirección.',
      });
      return;
    }

    const address = direccionDesdeFeatures(data.features);
    if (!address) {
      res.status(404).json({ error: 'No se encontró dirección para esas coordenadas.' });
      return;
    }

    res.status(200).json({
      address,
      lat,
      lng,
      place_name: data.features?.[0]?.place_name,
      place_type: data.features?.[0]?.place_type,
    });
  } catch (err) {
    console.error('[geocode] Error al llamar a Mapbox:', err?.message || err);
    res.status(502).json({ error: 'Error de conexión con Mapbox.' });
  }
}
