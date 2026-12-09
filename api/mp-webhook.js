

import { env, mpConfigurado, leerJson, firmaValida, leerPago, rpcServidor } from './_mercadopago.js';

export const config = { maxDuration: 30 };

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method === 'GET') { res.status(200).send('ok'); return; }
  if (req.method !== 'POST') { res.status(405).json({ error: 'Method not allowed' }); return; }
  const secret = env('MP_WEBHOOK_SECRET');
  if (!mpConfigurado() || !secret) { res.status(503).json({ error: 'sin_configurar' }); return; }

  const body = leerJson(req) || {};
  const dataId = String(req.query?.['data.id'] || body?.data?.id || '');
  const tipo = String(req.query?.type || body?.type || req.query?.topic || '');
  if (tipo && tipo !== 'payment') { res.status(200).json({ ok: true, ignorado: tipo }); return; }
  if (!/^\d{1,30}$/.test(dataId)) { res.status(400).json({ error: 'id_invalido' }); return; }

  const valida = firmaValida({
    secret,
    signature: req.headers['x-signature'],
    requestId: req.headers['x-request-id'],
    dataId,
  });
  if (!valida) { res.status(401).json({ error: 'firma_invalida' }); return; }

  try {
    const pago = await leerPago(dataId);
    if (!pago) { res.status(200).json({ ok: true, ignorado: 'pago_no_encontrado' }); return; }

    const monto = Number(pago.transaction_amount);
    if (String(pago.id) !== dataId || pago.currency_id !== 'PEN' || !Number.isFinite(monto) || monto <= 0) {
      res.status(200).json({ ok: true, ignorado: 'pago_invalido' });
      return;
    }
    const numero = String(pago.external_reference || '');
    if (!/^PED-\d+$/.test(numero)) { res.status(200).json({ ok: true, ignorado: 'sin_pedido' }); return; }

    const r = await rpcServidor('srv_confirmar_pago', {
      p_numero: numero,
      p_status: String(pago.status),
      p_payment_id: String(pago.id),
      p_monto: monto,
    });
    if (!r.configurado) {
      console.warn(`[MP] Pago ${dataId} (${pago.status}) del pedido ${numero}: falta SUPABASE_SERVER_SECRET, confírmalo a mano en /admin/pedidos.`);
      res.status(200).json({ ok: true, persistido: false });
      return;
    }
    const resultado = r.valor;

    console.log(`[MP] Pago ${dataId} → pedido ${numero}: ${resultado}`);
    res.status(200).json({ ok: true, resultado });
  } catch (e) {
    console.error('[MP] Error en el webhook:', e?.message);
    res.status(500).json({ error: 'webhook_fallido' });
  }
}
