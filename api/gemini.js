import { datosDelToken, firestoreAdmin, env } from './_mercadopago.js';

const MODELOS = ['gemini-3.6-flash', 'gemini-3.8-flash', 'gemini-3.5-flash-lite'];

// Proveedores alternativos (API compatible con OpenAI) que el usuario puede elegir en la app.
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
  // Xiaomi MiMo (compatible con OpenAI). Con el Token Plan ($5 / 4M de tokens) la clave empieza con
  // "tp-" y la URL es regional: pon XIAOMI_BASE_URL (ej. https://token-plan-sgp.xiaomimimo.com/v1).
  // Con pago por uso la clave empieza con "sk-" y se usa la URL por defecto. El modelo se cambia con XIAOMI_MODEL.
  mimo: {
    url: () =>
      String(process.env.XIAOMI_BASE_URL || 'https://api.xiaomimimo.com/v1').trim().replace(/\/+$/, '') +
      '/chat/completions',
    envKey: 'XIAOMI_API_KEY',
    vision: true,
    modelo: () => String(process.env.XIAOMI_MODEL || 'mimo-v2.6-pro').trim(),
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

// ---------------------------------------------------------------------------
// Modo "equipo": consulta a todas las IA disponibles a la vez y une sus respuestas en una sola.
// ---------------------------------------------------------------------------
const EQUIPO_ESPERA_MS = 15000; // tope para recibir los borradores (corto para no dejar esperando)
const EQUIPO_GRACIA_MS = 2500; // con 2 respuestas listas, se espera un poco más a las demás y se sigue
const EQUIPO_UNION_MS = 10000; // tope para redactar la respuesta final

const textoDe = (data) =>
  (data?.candidates?.[0]?.content?.parts || []).map((p) => p.text || '').join('').trim();

const hayImagenes = (body) =>
  (body.contents || []).some((c) => (c.parts || []).some((p) => p.inline_data || p.file_data));

const conLimite = (promesa, ms, mensaje) =>
  Promise.race([
    promesa,
    new Promise((resolve) => setTimeout(() => resolve({ status: 504, data: { error: mensaje } }), ms)),
  ]);

const respuestaGemini = (texto) => ({
  status: 200,
  data: { candidates: [{ content: { parts: [{ text: texto }] } }] },
});

/** Texto que le pide al coordinador unir los borradores en una sola respuesta. */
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
      run: () => conLimite(llamarGemini(keys, JSON.stringify(body)), EQUIPO_ESPERA_MS, 'Gemini tardó demasiado.'),
    });
  }
  for (const [id, prov] of Object.entries(PROVEEDORES)) {
    if (conImagenes && !prov.vision) continue; // con fotos solo participan las IA que ven imágenes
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

  // Une los borradores: Gemini si está disponible; si no, MiMo; si no, la primera IA con clave.
  const cuerpoUnion = armarUnion(body, borradores);
  let union = null;
  if (keys.length > 0) {
    union = await conLimite(llamarGemini(keys, JSON.stringify(cuerpoUnion)), EQUIPO_UNION_MS, 'Gemini tardó demasiado.');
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
  const PROVEEDORES_VALIDOS = ['equipo', 'nemotron-ultra', 'nemotron-vl', 'nemotron-lightning', 'mimo'];
  const proveedor = PROVEEDORES_VALIDOS.includes(body.proveedor) ? body.proveedor : 'gemini';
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

  if (proveedor === 'equipo') {
    const { status, data } = await consultarEquipo(body, listaDeClaves());
    res.status(status).json(data);
    return;
  }

  if (proveedor !== 'gemini') {
    const { status, data } = await llamarOpenAICompatible(PROVEEDORES[proveedor], body, '');
    res.status(status).json(data);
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