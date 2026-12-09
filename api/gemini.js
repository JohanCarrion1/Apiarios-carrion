import { bearerToken, datosDelToken, rpcServidor, env } from './_mercadopago.js';

const MODELOS = ['gemini-3.6-flash', 'gemini-3.8-flash', 'gemini-3.5-flash-lite'];

export const PROVEEDORES = {
  'nemotron-ultra': {
    url: 'https://openrouter.ai/api/v1/chat/completions',
    envKey: 'OPENROUTER_API_KEY',
    modelo: 'nvidia/nemotron-3-ultra-550b-a55b:free',
  },
  'nemotron-vl': {
    url: 'https://openrouter.ai/api/v1/chat/completions',
    envKey: 'OPENROUTER_API_KEY',
    modelo: 'nvidia/nemotron-3.5-super-vl:free',
    vision: true,
  },
  'nemotron-lightning': {
    url: 'https://openrouter.ai/api/v1/chat/completions',
    envKey: 'OPENROUTER_API_KEY',
    modelo: 'nvidia/nemotron-3.5-lightning:free',
  },
  mimo: {
    url: () =>
      String(process.env.XIAOMI_BASE_URL || 'https://api.xiaomimimo.com/v1').trim().replace(/\/+$/, '') +
      '/chat/completions',
    envKey: 'XIAOMI_API_KEY',
    vision: true,
    modelo: () => String(process.env.XIAOMI_MODEL || 'mimo-v2.6-pro').trim(),
  },
};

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

export async function llamarOpenAICompatible(prov, body, modeloElegido, limiteMs = 0) {
  const key = String(process.env[prov.envKey] || '').trim();
  if (!key) return { status: 500, data: { error: 'falta ' + prov.envKey + ' en Vercel' } };
  const payload = {
    model: modeloElegido || (typeof prov.modelo === 'function' ? prov.modelo() : prov.modelo),
    messages: aMensajesOpenAI(body),
    temperature: body.generationConfig?.temperature ?? 0.7,
    max_tokens: body.generationConfig?.maxOutputTokens ?? 4096,
    ...(prov.extra || {}),
  };
  if (body.generationConfig?.responseMimeType === 'application/json')
    payload.response_format = { type: 'json_object' };
  try {
    const r = await fetch(typeof prov.url === 'function' ? prov.url() : prov.url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + key },
      body: JSON.stringify(payload),
      ...(limiteMs > 0 ? { signal: AbortSignal.timeout(limiteMs) } : {}),
    });
    const data = await r.json().catch(() => ({}));
    if (!r.ok) {
      console.error('[IA] ' + prov.envKey + ' respondió HTTP ' + r.status);
      return { status: r.status, data: { error: 'El proveedor de IA no pudo responder.' } };
    }
    const crudo = data?.choices?.[0]?.message?.content;
    const texto = Array.isArray(crudo)
      ? crudo.map((p) => (typeof p === 'string' ? p : p?.text || '')).join('')
      : String(crudo || '');
    if (!texto) {
      console.error('[IA] ' + prov.envKey + ' respondió sin texto.');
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

async function esAdministrador(email, idToken) {
  if (!email) return false;
  if (email === DUENO_POR_DEFECTO) return true;
  if (['ADMIN_EMAILS', 'VITE_ADMIN_EMAILS', 'VITE_OWNER_EMAILS'].some((k) => listaEnv(k).includes(email))) return true;
  try {
    const r = await rpcServidor('srv_es_admin', { p_email: email }, idToken);
    return r.configurado && r.valor === true;
  } catch {
    return false;
  }
}

const MAX_POR_MINUTO = 10;
const MAX_POR_DIA = 200;
const MAX_TURNOS = 60;
const MAX_BYTES = 8 * 1024 * 1024;

async function consumirCupo(uid, idToken) {
  try {
    const r = await rpcServidor('srv_consumir_cupo', { p_uid: uid, p_max_min: MAX_POR_MINUTO, p_max_dia: MAX_POR_DIA }, idToken);
    return r.configurado && typeof r.valor === 'boolean' ? r.valor : null;
  } catch (e) {
    console.error('[IA] No se pudo comprobar el cupo:', e?.message);
    return null;
  }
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

export async function llamarGemini(keys, body, limiteMs = 30000) {
  const signal = AbortSignal.timeout(limiteMs);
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
            signal,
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
          if (signal.aborted) return { status: 504, data: { error: 'Gemini tardó demasiado.' } };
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

const EQUIPO_ESPERA_MS = 15000;
const EQUIPO_GRACIA_MS = 2500;
const EQUIPO_UNION_MS = 10000;

const textoDe = (data) =>
  (data?.candidates?.[0]?.content?.parts || []).map((p) => p.text || '').join('').trim();

const hayImagenes = (body) =>
  (body.contents || []).some((c) => (c.parts || []).some((p) => p.inline_data || p.file_data));

const respuestaGemini = (texto) => ({
  status: 200,
  data: { candidates: [{ content: { parts: [{ text: texto }] } }] },
});

export function armarUnion(body, borradores) {
  const sistema = (body.systemInstruction?.parts || []).map((p) => p.text || '').filter(Boolean).join('\n\n');
  const charla = (body.contents || [])
    .slice(-8)
    .map((c) => {
      const t = (c.parts || [])
        .map((p) => p.text || (p.inline_data || p.file_data ? '[foto adjunta]' : ''))
        .join(' ')
        .slice(0, 1500);
      return (c.role === 'model' ? 'Asistente: ' : 'Usuario: ') + t;
    })
    .join('\n');
  const json = body.generationConfig?.responseMimeType === 'application/json';
  const instruccion =
    (sistema ? sistema + '\n\n' : '') +
    '=== TU TAREA AHORA ===\n' +
    'Varios asistentes especializados respondieron a la última petición del usuario. Eres el coordinador: ' +
    'junta sus borradores en UNA sola respuesta final, como si la hubiera escrito un único asistente experto.\n' +
    '- Quédate con lo que coincide entre varios borradores; si se contradicen, elige lo más prudente y coherente con los datos de la conversación.\n' +
    '- Suma los detalles útiles que solo aparezcan en un borrador, sin repetir ni alargar sin necesidad.\n' +
    '- No inventes nada que no esté en la conversación o en los borradores.\n' +
    '- Al unir, prioriza lo que se apoye en los datos e inspecciones registradas del sistema; descarta de los borradores cualquier cifra o afirmación que los contradiga.\n' +
    '- Nunca menciones los borradores, ni que hay varias IA, modelos o un equipo. Responde directo al usuario, en su idioma, respetando las reglas y el formato de arriba.\n' +
    (json ? '- Devuelve UN solo objeto JSON con exactamente los mismos campos que pide el formato de arriba.\n' : '');
  const usuario =
    'Conversación reciente:\n' + charla +
    '\n\nBorradores:\n' +
    borradores.map((b, i) => '--- Borrador ' + (i + 1) + ' ---\n' + b.texto).join('\n\n') +
    '\n\nEscribe ahora la respuesta final única.';
  return {
    systemInstruction: { parts: [{ text: instruccion }] },
    contents: [{ role: 'user', parts: [{ text: usuario }] }],
    generationConfig: body.generationConfig,
  };
}

export async function consultarEquipo(body, keys) {
  const conImagenes = hayImagenes(body);
  const candidatos = [];
  if (keys.length > 0) {
    candidatos.push({
      id: 'gemini',
      run: () => llamarGemini(keys, JSON.stringify(body), EQUIPO_ESPERA_MS),
    });
  }
  for (const [id, prov] of Object.entries(PROVEEDORES)) {
    if (conImagenes && !prov.vision) continue;
    if (!String(process.env[prov.envKey] || '').trim()) continue;
    candidatos.push({ id, run: () => llamarOpenAICompatible(prov, body, '', EQUIPO_ESPERA_MS) });
  }
  if (candidatos.length === 0) {
    return { status: 500, data: { error: 'No hay ninguna IA configurada en Vercel (falta GEMINI_API_KEY).' } };
  }

  const borradores = [];
  let ultimoError = null;
  await new Promise((resolve) => {
    let pendientes = candidatos.length;
    let gracia = null;
    let tope = null;
    const fin = () => {
      clearTimeout(gracia);
      clearTimeout(tope);
      resolve();
    };
    tope = setTimeout(fin, EQUIPO_ESPERA_MS);
    for (const c of candidatos) {
      Promise.resolve()
        .then(() => c.run())
        .then((r) => {
          const texto = r.status === 200 ? textoDe(r.data) : '';
          if (texto) borradores.push({ id: c.id, texto });
          else ultimoError = r;
        })
        .catch((e) => {
          console.error('[EQUIPO] ' + c.id + ' falló:', e?.message);
        })
        .finally(() => {
          pendientes -= 1;
          if (pendientes === 0) fin();
          else if (borradores.length >= 2 && !gracia) gracia = setTimeout(fin, EQUIPO_GRACIA_MS);
        });
    }
  });

  if (borradores.length === 0) {
    return ultimoError || { status: 502, data: { error: 'Ninguna IA respondió. Reintenta en un momento.' } };
  }
  if (borradores.length === 1) return respuestaGemini(borradores[0].texto);

  const cuerpoUnion = armarUnion(body, borradores);
  let union = null;
  if (keys.length > 0) {
    union = await llamarGemini(keys, JSON.stringify(cuerpoUnion), EQUIPO_UNION_MS);
  } else {
    const prov = PROVEEDORES.mimo && process.env[PROVEEDORES.mimo.envKey]
      ? PROVEEDORES.mimo
      : Object.values(PROVEEDORES).find((p) => String(process.env[p.envKey] || '').trim());
    if (prov) union = await llamarOpenAICompatible(prov, cuerpoUnion, '', EQUIPO_UNION_MS);
  }
  const final = union && union.status === 200 ? textoDe(union.data) : '';
  if (final) return respuestaGemini(final);
  console.error('[EQUIPO] No se pudo unir; se devuelve el mejor borrador.');
  const mejor = borradores.find((b) => b.id === 'gemini') || borradores[0];
  return respuestaGemini(mejor.texto);
}

const MIMES_IMAGEN = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/heic', 'image/heif', 'image/bmp']);

function urlFotoPermitida(valor) {
  if (typeof valor !== 'string' || valor.length > 2048 || /%2f|%5c|\\/i.test(valor)) return false;
  try {
    const url = new URL(valor);
    if (url.protocol !== 'https:' || url.username || url.password || url.hash) return false;
    if (url.origin === 'https://res.cloudinary.com') return /^\/[^/]+\/image\/upload\/.+/.test(url.pathname);
    const base = env('VITE_SUPABASE_URL') || env('SUPABASE_URL');
    return Boolean(base) && url.origin === new URL(base).origin &&
      /^\/storage\/v1\/object\/public\/fotos\/.+/.test(url.pathname);
  } catch {
    return false;
  }
}

function normalizarPeticion(entrada) {
  if (!Array.isArray(entrada?.contents) || !entrada.contents.length || entrada.contents.length > MAX_TURNOS) return null;
  const contents = [];
  for (const turno of entrada.contents) {
    if (!['user', 'model'].includes(turno?.role) || !Array.isArray(turno.parts) ||
        !turno.parts.length || turno.parts.length > 30) return null;
    const parts = [];
    for (const parte of turno.parts) {
      if (typeof parte?.text === 'string') {
        parts.push({ text: parte.text });
      } else if (MIMES_IMAGEN.has(parte?.inline_data?.mime_type) &&
          typeof parte.inline_data.data === 'string' && /^[A-Za-z0-9+/]+={0,2}$/.test(parte.inline_data.data)) {
        parts.push({ inline_data: { mime_type: parte.inline_data.mime_type, data: parte.inline_data.data } });
      } else if (MIMES_IMAGEN.has(parte?.file_data?.mime_type) && urlFotoPermitida(parte.file_data.file_uri)) {
        parts.push({ file_data: { mime_type: parte.file_data.mime_type, file_uri: parte.file_data.file_uri } });
      } else {
        return null;
      }
    }
    contents.push({ role: turno.role, parts });
  }

  const sistema = entrada.systemInstruction?.parts;
  if (sistema !== undefined && (!Array.isArray(sistema) || sistema.length > 10 ||
      !sistema.every((p) => typeof p?.text === 'string'))) return null;
  const opciones = entrada.generationConfig;
  const temperatura = opciones?.temperature;
  const maxTokens = opciones?.maxOutputTokens;
  return {
    contents,
    ...(sistema ? { systemInstruction: { parts: sistema.map(({ text }) => ({ text })) } } : {}),
    generationConfig: {
      temperature: Number.isFinite(temperatura) ? Math.max(0, Math.min(2, temperatura)) : 0.7,
      maxOutputTokens: Number.isInteger(maxTokens) ? Math.max(1, Math.min(4096, maxTokens)) : 4096,
      ...(opciones?.responseMimeType === 'application/json' ? { responseMimeType: 'application/json' } : {}),
      thinkingConfig: { thinkingBudget: 0 },
    },
  };
}

function responderProveedor(res, status, data) {
  if (status < 400) return res.status(status).json(data);
  return res.status(status === 429 ? 429 : status === 504 ? 504 : 502)
    .json({ error: 'El proveedor de IA no pudo responder. Intenta de nuevo más tarde.' });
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

  const idToken = bearerToken(req);
  const sesion = await datosDelToken(idToken);
  if (!sesion) {
    res.status(401).json({ error: 'sin_sesion', mensaje: 'Inicia sesión para usar el asistente.' });
    return;
  }

  const crudo = typeof req.body === 'string' ? req.body : JSON.stringify(req.body ?? null);
  if (Buffer.byteLength(crudo) > MAX_BYTES) {
    res.status(413).json({ error: 'El mensaje es demasiado grande.' });
    return;
  }

  let entrada;
  try {
    entrada = JSON.parse(crudo);
  } catch {
    res.status(400).json({ error: 'La solicitud debe ser JSON.' });
    return;
  }
  const body = normalizarPeticion(entrada);
  if (!body) {
    res.status(400).json({ error: 'Mensaje, historial o imágenes no válidos.' });
    return;
  }

  const proveedor = entrada.proveedor === 'equipo' || Object.hasOwn(PROVEEDORES, entrada.proveedor)
    ? entrada.proveedor : 'gemini';

  const admin = sesion.verificado && (await esAdministrador(sesion.email, idToken));
  const puedeUsar = admin ? true : await consumirCupo(sesion.uid, idToken);
  if (puedeUsar === null) {
    res.status(503).json({ error: 'cupo_no_disponible', mensaje: 'El asistente no está disponible en este momento.' });
    return;
  }
  if (!puedeUsar) {
    res.status(429).json({
      error: 'limite',
      mensaje: 'Alcanzaste el límite del asistente. Intenta más tarde.',
    });
    return;
  }

  if (proveedor === 'equipo') {
    const { status, data } = await consultarEquipo(body, listaDeClaves());
    responderProveedor(res, status, data);
    return;
  }

  if (proveedor !== 'gemini') {
    const { status, data } = await llamarOpenAICompatible(PROVEEDORES[proveedor], body, '', 30000);
    responderProveedor(res, status, data);
    return;
  }

  const keys = listaDeClaves();
  if (keys.length === 0) {
    res.status(500).json({ error: 'El asistente no está configurado (falta GEMINI_API_KEY en Vercel).' });
    return;
  }

  const { status, data } = await llamarGemini(keys, JSON.stringify(body));
  responderProveedor(res, status, data);
}