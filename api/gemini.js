import { datosDelToken, firestoreAdmin, env } from './_mercadopago.js';

const MODELOS = ['gemini-3.6-flash', 'gemini-3.8-flash', 'gemini-3.5-flash-lite'];

// Proveedores alternativos (API compatible con OpenAI) que el usuario puede elegir en la app.
const PROVEEDORES = {
  mistral: {
    url: 'https://api.mistral.ai/v1/chat/completions',
    envKey: 'MISTRAL_API_KEY',
    modelo: 'mistral-small-latest',
  },
  deepseek: {
    url: 'https://api.deepseek.com/chat/completions',
    envKey: 'DEEPSEEK_API_KEY',
    modelo: 'deepseek-flash',
    extra: { thinking: { type: 'disabled' } },
  },
  grok: {
    url: 'https://api.x.ai/v1/chat/completions',
    envKey: 'XAI_API_KEY',
    modelo: 'grok-4.7',
  },
  openrouter: {
    url: 'https://openrouter.ai/api/v1/chat/completions',
    envKey: 'OPENROUTER_API_KEY',
    // Modelo de respaldo; normalmente llega el modelo elegido en body.modelo.
    modelo: 'openrouter/free',
  },
  opencode: {
    url: 'https://opencode.ai/zen/v1/chat/completions',
    envKey: 'OPENCODE_API_KEY',
    // Modelo de respaldo; normalmente llega el modelo elegido en body.modelo.
    modelo: 'big-pickle',
  },
};

// Convierte el cuerpo formato Gemini a mensajes formato OpenAI.
const aMensajesOpenAI = (body) => {
  const mensajes = [];
  const system = (body.systemInstruction?.parts || [])
    .map((p) => p.text || '')
    .filter(Boolean)
    .join('\n\n');
  if (system) mensajes.push({ role: 'system', content: system });
  for (const c of body.contents || []) {
    const role = c.role === 'model' ? 'assistant' : 'user';
    const partes = [];
    for (const p of c.parts || []) {
      if (p.text) partes.push({ type: 'text', text: p.text });
      else if (p.inline_data)
        partes.push({
          type: 'image_url',
          image_url: {
            url: 'data:' + (p.inline_data.mime_type || 'image/jpeg') + ';base64,' + p.inline_data.data,
          },
        });
      else if (p.file_data) partes.push({ type: 'image_url', image_url: { url: p.file_data.file_uri } });
    }
    const texto = partes.filter((x) => x.type === 'text').map((x) => x.text).join('');
    const imagenes = partes.filter((x) => x.type === 'image_url');
    mensajes.push({
      role,
      content:
        imagenes.length > 0
          ? [...(texto ? [{ type: 'text', text: texto }] : []), ...imagenes]
          : texto,
    });
  }
  return mensajes;
};

// Llama a un proveedor OpenAI-compatible y devuelve la respuesta reconvertida a
// formato Gemini, para que el frontend no cambie su forma de leerla.
async function llamarOpenAICompatible(prov, body, modeloElegido) {
  const key = String(process.env[prov.envKey] || '').trim();
  if (!key) return { status: 500, data: { error: 'falta ' + prov.envKey + ' en Vercel' } };
  const payload = {
    model: modeloElegido || prov.modelo,
    messages: aMensajesOpenAI(body),
    temperature: body.generationConfig?.temperature ?? 0.7,
    max_tokens: body.generationConfig?.maxOutputTokens ?? 4096,
    ...(prov.extra || {}),
  };
  if (body.generationConfig?.responseMimeType === 'application/json')
    payload.response_format = { type: 'json_object' };
  try {
    const r = await fetch(prov.url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + key },
      body: JSON.stringify(payload),
    });
    const data = await r.json().catch(() => ({}));
    if (!r.ok) {
      const msg = typeof data?.error === 'string' ? data.error : data?.error?.message;
      console.error('[IA] ' + prov.envKey + ' respondio ' + r.status + ':', msg);
      return { status: r.status, data: { error: msg || 'Error del proveedor de IA.' } };
    }
    const crudo = data?.choices?.[0]?.message?.content;
    const texto = Array.isArray(crudo)
      ? crudo.map((p) => (typeof p === 'string' ? p : p?.text || '')).join('')
      : String(crudo || '');
    if (!texto) {
      console.error('[IA] ' + prov.envKey + ' respondio 200 sin texto:', JSON.stringify(data).slice(0, 300));
      return {
        status: 502,
        data: { error: 'La IA devolvio una respuesta vacia. Reintenta o prueba otra IA.' },
      };
    }
    return {
      status: 200,
      data: { candidates: [{ content: { parts: [{ text: texto }] } }] },
    };
  } catch (e) {
    console.error('[IA] ' + prov.envKey + ' no respondio:', e?.message);
    return {
      status: 502,
      data: {
        error: 'La IA no respondio (' + prov.envKey + '). Puede estar lenta o saturada: prueba otra o reintenta.',
      },
    };
  }
}

export const config = { maxDuration: 60 };

const urlGemini = (key, modelo) =>
  `https://generativelanguage.googleapis.com/v1beta/models/${modelo}:generateContent?key=${encodeURIComponent(key)}`;

const listaDeClaves = () =>
  String(process.env.GEMINI_API_KEY || '')
    .split(/[\s,]+/)
    .map((k) => k.trim())
    .filter(Boolean);

const DUENO_POR_DEFECTO = 'carrionvegajohanedinson@gmail.com';

const listaEnv = (k) => env(k).toLowerCase().split(/[\s,;]+/).filter(Boolean);

async function esAdministrador(email) {
  if (!email) return false;
  if (email === DUENO_POR_DEFECTO) return true;
  if (['ADMIN_EMAILS', 'VITE_ADMIN_EMAILS', 'VITE_OWNER_EMAILS'].some((k) => listaEnv(k).includes(email))) return true;
  try {
    const admin = await firestoreAdmin();
    if (!admin) return false;
    const snap = await admin.db.collection('config').doc('admins').get();
    const emails = snap.exists ? snap.data().emails : [];
    return Array.isArray(emails) && emails.map((e) => String(e).toLowerCase()).includes(email);
  } catch {
    return false;
  }
}

const MAX_POR_MINUTO = 10;
const MAX_POR_DIA = 200;
const MAX_TURNOS = 60;
const MAX_BYTES = 8 * 1024 * 1024;

async function consumirCupo(uid) {
  const admin = await firestoreAdmin();
  if (!admin) return true;

  const ref = admin.db.collection('aiUsage').doc(uid);
  const ahora = Date.now();

  return admin.db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    const d = snap.exists ? snap.data() : {};
    const minuto = d.minuto && ahora - d.minuto.inicio.toMillis() < 60000
      ? { inicio: d.minuto.inicio, n: (d.minuto.n || 0) + 1 }
      : { inicio: admin.FieldValue.serverTimestamp(), n: 1 };
    const dia = d.dia && ahora - d.dia.inicio.toMillis() < 86400000
      ? { inicio: d.dia.inicio, n: (d.dia.n || 0) + 1 }
      : { inicio: admin.FieldValue.serverTimestamp(), n: 1 };

    if (minuto.n > MAX_POR_MINUTO || dia.n > MAX_POR_DIA) return false;
    tx.set(ref, { minuto, dia }, { merge: true });
    return true;
  });
}

const convieneRotar = (status, data) => {
  if (status === 429 || status >= 500) return true;
  if (status === 403) {
    const msg = JSON.stringify(data || {}).toLowerCase();
    return msg.includes('quota') || msg.includes('exhausted') || msg.includes('rate');
  }
  return false;
};

const sinPensar = (body) => {
  try {
    const o = JSON.parse(body);
    if (o?.generationConfig?.thinkingConfig) delete o.generationConfig.thinkingConfig;
    return JSON.stringify(o);
  } catch {
    return body;
  }
};

export async function llamarGemini(keys, body) {
  let ultimo = { status: 502, data: { error: 'Error de conexión con Gemini.' } };
  for (const key of keys) {
    for (const modelo of MODELOS) {
      let cuerpo = body;
      for (let intento = 0; intento < 2; intento += 1) {
        try {
          const r = await fetch(urlGemini(key, modelo), {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: cuerpo,
          });
          const data = await r.json().catch(() => ({}));
          ultimo = { status: r.status, data };
          if (r.status === 400 && intento === 0 && JSON.stringify(data).toLowerCase().includes('thinking')) {
            cuerpo = sinPensar(cuerpo);
            continue;
          }
          if (r.status === 404) break;
          if (!convieneRotar(r.status, data)) return ultimo;
        } catch (e) {
          console.error('[GEMINI] sin respuesta:', e?.message);
          ultimo = { status: 502, data: { error: 'Gemini no respondio. Reintenta o prueba otra IA.' } };
        }
        break;
      }
      if (ultimo.status !== 404) break;
    }
  }
  return ultimo;
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');

  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }

  const bytes = Number(req.headers['content-length'] || 0);
  if (bytes > MAX_BYTES) {
    res.status(413).json({ error: 'El mensaje es demasiado grande.' });
    return;
  }

  const idToken = String(req.headers.authorization || '').replace(/^Bearer\s+/i, '');
  const sesion = await datosDelToken(idToken);
  const uid = sesion?.uid;
  if (!uid) {
    res.status(401).json({ error: 'sin_sesion', mensaje: 'Inicia sesión para usar el asistente.' });
    return;
  }

  let body = req.body;
  if (typeof body === 'string') {
    try { body = JSON.parse(body); } catch { body = null; }
  }
  if (!body || !Array.isArray(body.contents) || body.contents.length === 0) {
    res.status(400).json({ error: "Falta el campo 'contents'." });
    return;
  }
  if (body.contents.length > MAX_TURNOS) {
    res.status(400).json({ error: 'Historial demasiado largo. Empieza una conversación nueva.' });
    return;
  }

  // Proveedor de IA elegido por el usuario en la app (por defecto, Gemini).
  const esProveedor = (v) =>
    v === 'mistral' || v === 'deepseek' || v === 'grok' || v === 'openrouter' || v === 'opencode';
  const proveedor = esProveedor(body.proveedor) ? body.proveedor : 'gemini';
  const modelo = typeof body.modelo === 'string' ? body.modelo : '';
  // Copias del mismo modelo en otros gateways, por si falla el principal.
  const alternos = [];
  if (Array.isArray(body.alternos)) {
    for (const a of body.alternos) {
      if (esProveedor(a?.proveedor) && typeof a?.modelo === 'string' && a.modelo) {
        alternos.push({ proveedor: a.proveedor, modelo: a.modelo });
      }
    }
  }
  delete body.proveedor;
  delete body.modelo;
  delete body.alternos;

  let puedeUsar = true;
  try {
    const admin = sesion.verificado && (await esAdministrador(sesion.email));
    puedeUsar = admin ? true : await consumirCupo(uid);
  } catch (e) {
    console.error('[GEMINI] Error al comprobar el cupo:', e?.message);
  }
  if (!puedeUsar) {
    res.status(429).json({
      error: 'limite',
      mensaje: 'Alcanzaste el límite del asistente. Intenta más tarde.',
    });
    return;
  }

  if (proveedor !== 'gemini') {
    const intentos = [{ proveedor, modelo }, ...alternos];
    let ultimo = null;
    for (const intento of intentos) {
      const r = await llamarOpenAICompatible(PROVEEDORES[intento.proveedor], body, intento.modelo);
      if (r.status === 200) {
        res.status(200).json(r.data);
        return;
      }
      ultimo = r;
    }
    res.status(ultimo ? ultimo.status : 500).json(
      ultimo ? ultimo.data : { error: 'Error del proveedor de IA.' }
    );
    return;
  }

  const keys = listaDeClaves();
  if (keys.length === 0) {
    res.status(500).json({ error: 'El asistente no está configurado (falta GEMINI_API_KEY en Vercel).' });
    return;
  }

  const { status, data } = await llamarGemini(keys, JSON.stringify(body));
  res.status(status).json(data);
}