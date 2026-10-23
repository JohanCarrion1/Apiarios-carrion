// POST /api/mp-crear-preferencia  { pedido: "PED-001" }  + Authorization: Bearer <ID token>
// GET  /api/mp-crear-preferencia  → { configurado: boolean } (para mostrar u ocultar el botón)
//
// El navegador NO decide precios: el servidor lee el pedido del cliente, vuelve a
// calcular el total con el catálogo y solo entonces crea el cobro en Mercado Pago.

import {
  mpConfigurado, siteUrl, leerJson, uidDelToken, leerPedido, itemsDesdeCatalogo, crearPreferencia,
} from './_mercadopago.js';

export const config = { maxDuration: 30 };

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');

  if (req.method === 'GET') {
    res.status(200).json({ configurado: mpConfigurado() });
    return;
  }
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }
  if (!mpConfigurado()) {
    res.status(503).json({ error: 'no_configurado', mensaje: 'Mercado Pago aún no está activo en esta tienda.' });
    return;
  }

  const body = leerJson(req);
  const numero = String(body?.pedido || '');
  if (!/^PED-\d+$/.test(numero)) {
    res.status(400).json({ error: 'pedido_invalido', mensaje: 'Número de pedido inválido.' });
    return;
  }

  const idToken = String(req.headers.authorization || '').replace(/^Bearer\s+/i, '');
  const uid = await uidDelToken(idToken);
  if (!uid) {
    res.status(401).json({ error: 'sin_sesion', mensaje: 'Inicia sesión para pagar.' });
    return;
  }

  try {
    const pedido = await leerPedido(numero, idToken);
    if (!pedido || pedido.clienteUid !== uid) {
      res.status(404).json({ error: 'pedido_no_encontrado', mensaje: 'No encontramos ese pedido.' });
      return;
    }
    if (pedido.metodoPago !== 'mercadopago' || pedido.estado !== 'pendiente_pago') {
      res.status(409).json({ error: 'pedido_no_pagable', mensaje: 'Este pedido ya no se puede pagar con Mercado Pago.' });
      return;
    }

    const { items, total } = await itemsDesdeCatalogo(pedido.productos);
    if (Math.abs(total - Number(pedido.total)) > 0.01) {
      res.status(409).json({
        error: 'total_distinto',
        mensaje: 'Los precios cambiaron desde que armaste el carrito. Vuelve a armar el pedido.',
      });
      return;
    }

    const base = siteUrl(req);
    if (!base) {
      res.status(500).json({ error: 'sin_sitio', mensaje: 'No se pudo determinar la URL del sitio (SITE_URL).' });
      return;
    }
    const pref = await crearPreferencia({ items, pedido, numero, uid, base });
    res.status(200).json({ url: pref.url, preferencia: pref.id });
  } catch (e) {
    console.error('[MP] Error al crear la preferencia:', e?.message);
    const mensaje = e?.status ? 'Mercado Pago no pudo iniciar el pago. Intenta de nuevo.' : e?.message || 'No se pudo iniciar el pago.';
    res.status(e?.status ? 502 : 400).json({ error: 'preferencia_fallida', mensaje });
  }
}
