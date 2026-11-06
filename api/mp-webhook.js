

import { env, mpConfigurado, leerJson, firmaValida, leerPago, rpcServidor } from './_mercadopago.js';

export const config = { maxDuration: 30 };

export default async function handler(req, res) {
  if (req.method === 'GET') { res.status(200).send('ok'); return; }
  if (req.method !== 'POST') { res.status(405).json({ error: 'Method not allowed' }); return; }
  if (!mpConfigurado()) { res.status(200).json({ ok: true, ignorado: 'sin_configurar' }); return; }

  const body = leerJson(req) || {};
  const dataId = String(req.query?.['data.id'] || body?.data?.id || '');
  const tipo = String(req.query?.type || body?.type || req.query?.topic || '');
  if (tipo && tipo !== 'payment') { res.status(200).json({ ok: true, ignorado: tipo }); return; }
  if (!dataId) { res.status(200).json({ ok: true, ignorado: 'sin_id' }); return; }

  const valida = firmaValida({
    secret: env('MP_WEBHOOK_SECRET'),
    signature: req.headers['x-signature'],
    requestId: req.headers['x-request-id'],
    dataId,
  });
  if (!valida) { res.status(401).json({ error: 'firma_invalida' }); return; }

  try {
    const pago = await leerPago(dataId);
    if (!pago) { res.status(200).json({ ok: true, ignorado: 'pago_no_encontrado' }); return; }

    const numero = String(pago.external_reference || '');
    if (!/^PED-\d+$/.test(numero)) { res.status(200).json({ ok: true, ignorado: 'sin_pedido' }); return; }

    const r = await rpcServidor('srv_confirmar_pago', {
      p_numero: numero,
      p_status: String(pago.status),
      p_payment_id: String(pago.id),
      p_monto: Number(pago.transaction_amount) || 0,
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
