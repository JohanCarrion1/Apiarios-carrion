# Mercado Pago (Checkout Pro) — puesta en marcha

1. Crea tu cuenta de vendedor en Mercado Pago Perú y una aplicación en https://www.mercadopago.com.pe/developers/panel/app (producto: Checkout Pro).
2. Copia el **Access Token** (TEST- para probar, APP_USR- para cobrar de verdad).
3. En Vercel > Settings > Environment Variables agrega `MP_ACCESS_TOKEN` y vuelve a desplegar.
4. En el panel de MP > Webhooks configura `https://TU-DOMINIO/api/mp-webhook` (evento "Pagos") y copia la clave secreta a `MP_WEBHOOK_SECRET`. Esta variable es obligatoria para que el checkout se habilite.
5. Configura en Vercel los secretos de servidor `SUPABASE_SERVER_SECRET` y `SUPABASE_MP_SECRET_KEY`. El primero corresponde al secreto verificado en `server_config`. Para el segundo, crea una clave secreta de Supabase dedicada al webhook (prefijo `sb_secret_`). Mantén ambas variables fuera del cliente. El checkout se habilita cuando todas las credenciales están configuradas.
6. Si usas un dominio personalizado, configura `SITE_URL` con su origen HTTPS, sin rutas. Por defecto se usa `https://apiarios-carrion.vercel.app`.
7. Asegúrate de tener `VITE_SUPABASE_URL` y `VITE_SUPABASE_PUBLISHABLE_KEY` en Vercel.

El servidor calcula el total con los precios del catálogo. El webhook valida la firma y consulta el pago directamente en Mercado Pago antes de confirmar el importe en soles.
Pruebas: `npm run test:mp`.

## Comprobantes de Yape

Ejecuta `supabase/migrations/20261209043657_private_yape_receipts.sql` antes de desplegar la versión que sube comprobantes al nuevo bucket. Comprueba con una cuenta de cliente que puede subir su imagen y con una cuenta administradora que puede abrirla en **Pedidos**. El asistente de verificación usa la sesión del cliente para leer el archivo.

Los comprobantes históricos se leen con una sesión autorizada desde el bucket privado `fotos`. Sus referencias existentes se conservan. La ruta pública del catálogo solo lee imágenes de la carpeta `productos`.
