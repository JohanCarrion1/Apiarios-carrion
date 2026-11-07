# Mercado Pago (Checkout Pro) — puesta en marcha

1. Crea tu cuenta de vendedor en Mercado Pago Perú y una aplicación en https://www.mercadopago.com.pe/developers/panel/app (producto: Checkout Pro).
2. Copia el **Access Token** (TEST- para probar, APP_USR- para cobrar de verdad).
3. En Vercel > Settings > Environment Variables agrega `MP_ACCESS_TOKEN` y vuelve a desplegar.
4. En el panel de MP > Webhooks configura `https://TU-DOMINIO/api/mp-webhook` (evento "Pagos") y copia la clave secreta a `MP_WEBHOOK_SECRET`.
5. Para que el pedido pase solo a "pagado": agrega `SUPABASE_SERVER_SECRET` (el mismo secreto que está guardado en la base, tabla `server_config`). Sin esto, confirmas manualmente en /admin/pedidos.
6. Asegúrate de tener `VITE_SUPABASE_URL` y `VITE_SUPABASE_PUBLISHABLE_KEY` en Vercel.

Seguridad: el servidor recalcula el total con los precios del catálogo; el cliente nunca decide el monto. El webhook solo confía en la consulta directa a la API de MP.
Pruebas: `npm run test:mp`.
