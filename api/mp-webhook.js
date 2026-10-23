// POST /api/mp-webhook — notificaciones de pago de Mercado Pago.
//
// No se confía en el contenido de la notificación: solo se toma el id del pago y
// se consulta a Mercado Pago. Si el pago está aprobado y el monto coincide con el
// pedido, el pedido pasa a "pagado" (requiere FIREBASE_SERVICE_ACCOUNT; sin ella se
// avisa en los logs y el administrador confirma el pago a mano en /admin/pedidos).

import { env, mpConfigurado, leerJson, firmaValida, leerPago, firestoreAdmin } from './_mercadopago.js';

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

    const admin = await firestoreAdmin();
    if (!admin) {
      console.warn(`[MP] Pago ${dataId} (${pago.status}) del pedido ${numero}: sin FIREBASE_SERVICE_ACCOUNT, confírmalo a mano en /admin/pedidos.`);
      res.status(200).json({ ok: true, persistido: false });
      return;
    }

    const ref = admin.db.collection('pedidos').doc(numero);
    const resultado = await admin.db.runTransaction(async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists) return 'pedido_inexistente';
      const ped = snap.data();
      if (ped.metodoPago !== 'mercadopago') return 'metodo_distinto';
      const ahora = new Date().toISOString();

      if (pago.status !== 'approved') {
        tx.update(ref, { mpPaymentId: String(pago.id), mpStatus: String(pago.status), updatedAt: admin.FieldValue.serverTimestamp() });
        return `estado_${pago.status}`;
      }
      if (ped.estado === 'pagado' || ped.estado === 'completado') return 'ya_pagado';
      // El monto cobrado debe cubrir el total del pedido (evita pagos manipulados).
      if (Number(pago.transaction_amount) + 0.01 < Number(ped.total)) {
        tx.update(ref, { mpPaymentId: String(pago.id), mpStatus: 'monto_menor', updatedAt: admin.FieldValue.serverTimestamp() });
        return 'monto_menor';
      }
      // Inventario: baja una sola vez (stockMovimientos evita descontar doble).
      const previos = Array.isArray(ped.stockMovimientos) ? ped.stockMovimientos : [];
      const movimientos = [];
      if (previos.length === 0) {
        const porId = new Map();
        for (const l of Array.isArray(ped.productos) ? ped.productos : []) {
          porId.set(l.id, (porId.get(l.id) || 0) + (Number(l.cantidad) || 0));
        }
        const refs = [...porId.keys()].map((id) => admin.db.collection('products').doc(id));
        const snaps = refs.length ? await tx.getAll(...refs) : [];
        for (const ps of snaps) {
          if (!ps.exists) continue;
          const prod = ps.data();
          if (prod.categoria === 'Material biológico') continue;
          const actual = Number(prod.stock) || 0;
          const quitar = Math.min(actual, porId.get(ps.id) || 0);
          if (quitar <= 0) continue;
          movimientos.push({ id: ps.id, cantidad: quitar });
          tx.update(ps.ref, { stock: actual - quitar, updatedAt: admin.FieldValue.serverTimestamp() });
        }
      }
      tx.update(ref, {
        ...(previos.length === 0 ? { stockMovimientos: movimientos } : {}),
        estado: 'pagado',
        mpPaymentId: String(pago.id),
        mpStatus: 'approved',
        historial: [
          ...(Array.isArray(ped.historial) ? ped.historial : []),
          { estado: 'pagado', descripcion: `Pago aprobado en Mercado Pago (ID ${pago.id})`, at: ahora, actor: 'mercadopago' },
        ],
        updatedAt: admin.FieldValue.serverTimestamp(),
      });
      return 'pagado';
    });

    console.log(`[MP] Pago ${dataId} → pedido ${numero}: ${resultado}`);
    res.status(200).json({ ok: true, resultado });
  } catch (e) {
    console.error('[MP] Error en el webhook:', e?.message);
    // 500 = Mercado Pago reintenta la notificación más tarde.
    res.status(500).json({ error: 'webhook_fallido' });
  }
}
