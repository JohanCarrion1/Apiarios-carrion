

import { onRequest } from "firebase-functions/v2/https";
import { defineSecret } from "firebase-functions/params";

const GEMINI_MODEL = "gemini-3.5-flash";
const GEMINI_API_KEY = defineSecret("GEMINI_API_KEY");

function urlGemini(key) {
  return `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent?key=${encodeURIComponent(
    key
  )}`;
}

/** Divide el secreto en claves individuales (admite comas, espacios o saltos). */
function listaDeClaves() {
  return String(GEMINI_API_KEY.value() || "")
    .split(/[\s,]+/)
    .map((k) => k.trim())
    .filter(Boolean);
}

function convieneRotar(status, data) {
  if (status === 429 || status >= 500) return true;
  if (status === 403) {
    const msg = JSON.stringify(data || {}).toLowerCase();
    return msg.includes("quota") || msg.includes("exhausted") || msg.includes("rate");
  }
  return false;
}

/** Envía el body probando las claves en orden hasta que una responda. */
async function llamarGemini(keys, body) {
  let ultimo = { status: 502, data: { error: "Error de conexión con Gemini." } };
  for (const key of keys) {
    try {
      const r = await fetch(urlGemini(key), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body,
      });
      const data = await r.json().catch(() => ({}));
      ultimo = { status: r.status, data };
      if (!convieneRotar(r.status, data)) return ultimo;
    } catch {
      // Fallo de red con esta clave: se intenta la siguiente.
      ultimo = { status: 502, data: { error: "Error de conexión con Gemini." } };
    }
  }
  return ultimo;
}

export const gemini = onRequest(
  {
    region: "us-central1",

    cors: false,
    secrets: [GEMINI_API_KEY],
    timeoutSeconds: 120,
    memory: "256MiB",
  },
  async (req, res) => {
    if (req.method !== "POST") {
      res.status(405).json({ error: "Method not allowed" });
      return;
    }

    const body = req.body && typeof req.body === "object" ? req.body : {};
    if (!Array.isArray(body.contents) || body.contents.length === 0) {
      res.status(400).json({ error: "Falta el campo 'contents'." });
      return;
    }

    const keys = listaDeClaves();
    if (keys.length === 0) {
      res.status(500).json({ error: "El asistente no está configurado (falta la clave de Gemini)." });
      return;
    }

    const { status, data } = await llamarGemini(keys, JSON.stringify(body));
    res.status(status).json(data);
  }
);
