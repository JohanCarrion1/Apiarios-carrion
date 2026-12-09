import { env, leerJson, bearerToken, datosDelToken, leerPedido, itemsDesdeCatalogo, rpcServidor } from './_mercadopago.js';
import { evaluarComprobante, PROMPT_COMPROBANTE } from './_comprobante.js';

export const config = { maxDuration: 60 };

const MODELOS = ['gemini-3.6-flash', 'gemini-3.8-flash', 'gemini-3.5-flash-lite'];

const MAX_BYTES_IMAGEN = 4 * 1024 * 1024;
const MIMES = new Set(['image/jpeg', 'image/png', 'image/webp']);

function urlComprobante(valor, uid) {
  const base = env('VITE_SUPABASE_URL') || env('SUPABASE_URL');
  if (!base || typeof valor !== 'string' || /%2f|%5c|\\/i.test(valor)) return null;
  try {
    const url = new URL(valor);
    if (url.protocol !== 'https:' || url.origin !== new URL(base).origin ||
        url.search || url.hash || url.username || url.password) return null;
    const privado = `/storage/v1/object/authenticated/comprobantes/${encodeURIComponent(uid)}/`;
    if (url.pathname.startsWith(privado) && /^[a-f0-9-]+\.(?:jpg|png|webp)$/i.test(url.pathname.slice(privado.length))) {
      return url.href;
    }
    const publico = `/storage/v1/object/public/fotos/${encodeURIComponent(uid)}/comprobantes/`;
    if (url.pathname.startsWith(publico) && /^PED-\d+\/\d{4}-\d{2}-\d{2}\/[a-z0-9-]+\.(?:jpg|webp)$/i.test(url.pathname.slice(publico.length))) {
      url.pathname = url.pathname.replace('/object/public/fotos/', '/object/authenticated/fotos/');
      return url.href;
    }
    return null;
  } catch {
    return null;
  }
}

async function descargarComprobante(archivo, token) {
  const headers = {
    apikey: env('VITE_SUPABASE_PUBLISHABLE_KEY') || env('SUPABASE_PUBLISHABLE_KEY'),
    Authorization: `Bearer ${token}`,
  };
  const r = await fetch(archivo, { headers, redirect: 'error', signal: AbortSignal.timeout(12000) });
  const mime = r.headers.get('content-type')?.split(';')[0].trim().toLowerCase();
  if (!r.ok || !MIMES.has(mime) || Number(r.headers.get('content-length')) > MAX_BYTES_IMAGEN || !r.body) {
    await r.body?.cancel();
    return null;
  }
  const reader = r.body.getReader();
  const partes = [];
  let bytes = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > MAX_BYTES_IMAGEN) {
        await reader.cancel();
        return null;
      }
      partes.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  return bytes ? { datos: Buffer.concat(partes).toString('base64'), mime } : null;
}

async function leerConIA(imagen, mime) {
  const key = env('GEMINI_API_KEY');
  if (!key) return null;
  const signal = AbortSignal.timeout(25000);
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
          signal,
        }
      );
      if (!r.ok) continue;
      const data = await r.json();
      const texto = data?.candidates?.[0]?.content?.parts?.map((p) => p.text || '').join('') || '';
      const parsed = JSON.parse(texto.replace(/^```json|```$/g, '').trim());
      if (parsed && typeof parsed === 'object') return parsed;
    } catch {
      if (signal.aborted) return null;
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
  const idToken = bearerToken(req);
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
    const archivo = urlComprobante(pedido.comprobantePago?.url, sesion.uid);
    if (!archivo) {
      res.status(400).json({ error: 'comprobante_invalido', mensaje: 'El comprobante no es válido.' });
      return;
    }

    const cupo = await rpcServidor('srv_consumir_cupo', { p_uid: `comp:${sesion.uid}`, p_max_min: 4, p_max_dia: 20 }, idToken);
    if (!cupo.configurado || typeof cupo.valor !== 'boolean') {
      res.status(200).json({ estado: 'revisar', mensaje: 'Pedido registrado. Lo revisaremos manualmente.' });
      return;
    }
    if (!cupo.valor) {
      res.status(429).json({ error: 'demasiados', mensaje: 'Demasiados intentos. Espera un minuto e intenta de nuevo.' });
      return;
    }

    let totalCatalogo;
    try {
      totalCatalogo = (await itemsDesdeCatalogo(pedido.productos)).total;
    } catch {
      totalCatalogo = undefined;
    }

    const imagen = await descargarComprobante(archivo, idToken);
    const extraido = imagen ? await leerConIA(imagen.datos, imagen.mime) : null;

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
    }, idToken);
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
