import { env, leerJson, datosDelToken, leerPedido, itemsDesdeCatalogo, rpcServidor } from './_mercadopago.js';
import { evaluarComprobante, PROMPT_COMPROBANTE } from './_comprobante.js';

export const config = { maxDuration: 60 };

const MODELOS = ['gemini-3.6-flash', 'gemini-3.8-flash', 'gemini-3.5-flash-lite'];

const urlPublicaPermitida = (url) => {
  const base = (env('VITE_SUPABASE_URL') || env('SUPABASE_URL')).replace(/\/+$/, '');
  return !!base && String(url || '').startsWith(`${base}/storage/v1/object/public/fotos/`);
};

async function leerConIA(imagen, mime) {
  const key = env('GEMINI_API_KEY');
  if (!key) return null;
  for (const modelo of MODELOS) {
    try {
      const r = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${modelo}:generateContent?key=${encodeURIComponent(key)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ role: 'user', parts: [{ text: PROMPT_COMPROBANTE }, { inline_data: { mime_type: mime, data: imagen } }] }],
            generationConfig: { temperature: 0, responseMimeType: 'application/json', maxOutputTokens: 600 },
          }),
          signal: AbortSignal.timeout(25000),
        }
      );
      if (!r.ok) continue;
      const data = await r.json();
      const texto = data?.candidates?.[0]?.content?.parts?.map((p) => p.text || '').join('') || '';
      const parsed = JSON.parse(texto.replace(/^```json|```$/g, '').trim());
      if (parsed && typeof parsed === 'object') return parsed;
    } catch {
      continue;
    }
  }
  return null;
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }
  const body = leerJson(req);
  const numero = String(body?.pedido || '');
  if (!/^PED-\d+$/.test(numero)) {
    res.status(400).json({ error: 'pedido_invalido', mensaje: 'Número de pedido inválido.' });
    return;
  }
  const idToken = String(req.headers.authorization || '').replace(/^Bearer\s+/i, '');
  const sesion = await datosDelToken(idToken);
  if (!sesion) {
    res.status(401).json({ error: 'sin_sesion', mensaje: 'Inicia sesión para continuar.' });
    return;
  }

  try {
    const pedido = await leerPedido(numero, idToken);
    if (!pedido || pedido.clienteUid !== sesion.uid) {
      res.status(404).json({ error: 'pedido_no_encontrado', mensaje: 'No encontramos ese pedido.' });
      return;
    }
    if (pedido.metodoPago !== 'yape' || pedido.estado !== 'pendiente_pago') {
      res.status(409).json({ error: 'no_aplica', mensaje: 'Este pedido no admite verificación.' });
      return;
    }
    const url = pedido.comprobantePago?.url;
    if (!urlPublicaPermitida(url)) {
      res.status(400).json({ error: 'comprobante_invalido', mensaje: 'El comprobante no es válido.' });
      return;
    }

    const cupo = await rpcServidor('srv_consumir_cupo', { p_uid: `comp:${sesion.uid}`, p_max_min: 4, p_max_dia: 20 });
    if (cupo.configurado && cupo.valor === false) {
      res.status(429).json({ error: 'demasiados', mensaje: 'Demasiados intentos. Espera un minuto e intenta de nuevo.' });
      return;
    }

    let totalCatalogo;
    try {
      totalCatalogo = (await itemsDesdeCatalogo(pedido.productos)).total;
    } catch {
      totalCatalogo = undefined;
    }

    let extraido = null;
    const img = await fetch(url, { signal: AbortSignal.timeout(15000) });
    if (img.ok) {
      const buf = Buffer.from(await img.arrayBuffer());
      if (buf.length > 0 && buf.length <= 4 * 1024 * 1024) {
        extraido = await leerConIA(buf.toString('base64'), img.headers.get('content-type') || pedido.comprobantePago?.mime || 'image/jpeg');
      }
    }

    const evaluacion = extraido
      ? evaluarComprobante({
          extraido,
          pedido,
          titular: env('VITE_YAPE_TITULAR') || 'Johan Carrión',
          celular: env('VITE_WHATSAPP_LABEL') || env('VITE_WHATSAPP_NUMBER'),
          totalCatalogo,
        })
      : { estado: 'revisar', motivos: ['No se pudo analizar el comprobante automáticamente.'], rechazar: false };

    const verificacion = {
      estado: evaluacion.estado,
      motivos: evaluacion.motivos,
      monto: Number.isFinite(Number(extraido?.monto)) ? Number(extraido.monto) : null,
      destinatario: extraido?.destinatario ?? null,
      fecha: extraido?.fecha ?? null,
      operacion: extraido?.operacion ? String(extraido.operacion).replace(/\D/g, '') || null : null,
    };

    const motivoRechazo = evaluacion.rechazar ? `Verificación automática: ${evaluacion.motivos[0]}` : null;
    const guardado = await rpcServidor('srv_pedido_verificacion', {
      p_numero: numero,
      p_verif: verificacion,
      p_rechazar: evaluacion.rechazar,
      p_motivo: motivoRechazo,
    });
    if (!guardado.configurado) {
      res.status(200).json({ estado: 'revisar', mensaje: 'Pedido registrado. Lo revisaremos manualmente.' });
      return;
    }
    const r = guardado.valor || {};
    if (r.resultado === 'rechazado') {
      res.status(200).json({ estado: 'rechazado', mensaje: r.motivo || motivoRechazo, motivos: evaluacion.motivos });
      return;
    }
    res.status(200).json({ estado: evaluacion.estado, motivos: evaluacion.motivos });
  } catch (e) {
    console.error('[COMPROBANTE]', e?.message);
    res.status(200).json({ estado: 'revisar', mensaje: 'Pedido registrado. Lo revisaremos manualmente.' });
  }
}
