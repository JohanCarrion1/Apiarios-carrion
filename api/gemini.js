// ============================================================
// Proxy del Asistente Apícola IA para VERCEL (Google Gemini)
// ============================================================
// La clave GEMINI_API_KEY vive solo en servidor y nunca llega al navegador.
// PROTECCIÓN: exige inicio de sesión (token de Firebase) y limita el uso
// por usuario (10 mensajes/minuto, 200 por día) para que nadie consuma la
// cuota del servidor.

import { uidDelToken, firestoreAdmin } from './_mercadopago.js';

const GEMINI_MODEL = 'gemini-3.5-flash';

export const config = { maxDuration: 60 };

const urlGemini = (key) =>
  `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent?key=${encodeURIComponent(key)}`;

const listaDeClaves = () =>
  String(process.env.GEMINI_API_KEY || '')
    .split(/[\s,]+/)
    .map((k) => k.trim())
    .filter(Boolean);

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

async function llamarGemini(keys, body) {
  let ultimo = { status: 502, data: { error: 'Error de conexión con Gemini.' } };
  for (const key of keys) {
    try {
      const r = await fetch(urlGemini(key), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body,
      });
      const data = await r.json().catch(() => ({}));
      ultimo = { status: r.status, data };
      if (!convieneRotar(r.status, data)) return ultimo;
    } catch {
      ultimo = { status: 502, data: { error: 'Error de conexión con Gemini.' } };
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
  const uid = await uidDelToken(idToken);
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

  let puedeUsar = true;
  try {
    puedeUsar = await consumirCupo(uid);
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

  const keys = listaDeClaves();
  if (keys.length === 0) {
    res.status(500).json({ error: 'El asistente no está configurado (falta GEMINI_API_KEY en Vercel).' });
    return;
  }

  const { status, data } = await llamarGemini(keys, JSON.stringify(body));
  res.status(status).json(data);
}