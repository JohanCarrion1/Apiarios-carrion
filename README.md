# 🐝 Apiarios Carrión

Sistema integral de gestión apícola para el control y administración de apiarios, colmenas y producción de miel.

**Demo:** [apiarios-carrion.vercel.app](https://apiarios-carrion.vercel.app)

---

## ✨ Funcionalidades

### 🏡 Gestión de Apiarios
- Dashboard con métricas en tiempo real
- Mapa interactivo con ubicación de cada apiario
- Selección y gestión de múltiples apiarios

### 🐝 Control de Colmenas
- Registro y seguimiento de colmenas
- Inspecciones con historial y fotos
- Estado de cría, fecundadores y reinas

### 🍯 Crianza de Reinas
- Formulario de crianza de reinas fecundadas
- Seguimiento de fecundadores
- Inspecciones detalladas

### 📅 Calendario y Eventos
- Calendario de actividades apícolas
- Registro de floraciones
- Notificaciones y alertas

### 🛒 Tienda y Pedidos
- Catálogo de productos (miel, reinas fecundadas, etc.)
- Pasarela de pago con Yape
- Panel de administración de pedidos
- Sistema de cotizaciones

### 🤖 Asistente con IA
- Chat con IA para resolver dudas apícolas
- Integración con Gemini API

### 📦 Inventario y Cajas Trampa
- Control de inventario
- Sección de cajas trampa

---

## 🛠️ Tecnologías

| Categoría | Tecnología |
|-----------|-----------|
| Frontend | React + TypeScript + Vite |
| Backend | Firebase (Firestore + Auth) |
| IA | Google Gemini API |
| Mapas | Leaflet / Map tiles API |
| Hosting | Vercel |
| Estilos | Tailwind CSS |

---

## 🚀 Instalación

```bash
# Clonar el repo
git clone https://github.com/JohanCarrion1/Apiarios-carrion-.git
cd Apiarios-carrion-

# Instalar dependencias
npm install

# Configurar variables de entorno: crea un archivo `.env` en la raíz
# (está en .gitignore: nunca lo subas) con las variables de la tabla de abajo.

# Ejecutar en desarrollo
npm run dev
```

### Variables de entorno

En producción se configuran en Vercel → Project → Settings → Environment Variables (y hay que volver a desplegar). Las que llevan prefijo `VITE_` viajan al navegador; **las demás son solo de servidor y no deben llevar `VITE_`**.

| Variable | Dónde | Para qué |
|---|---|---|
| `GEMINI_API_KEY` | servidor | Asistente IA y análisis de fotos (https://aistudio.google.com/apikey). Varias claves separadas por coma: si una agota su cuota se prueba la siguiente |
| `MAPBOX_ACCESS_TOKEN` | servidor | Geocodificación inversa (`/api/geocode`), token público `pk.*` |
| `VITE_MAPBOX_ACCESS_TOKEN` | cliente | Tiles satélite del mapa (el mismo token `pk.*`) |
| `VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN`, `VITE_FIREBASE_PROJECT_ID`, `VITE_FIREBASE_STORAGE_BUCKET`, `VITE_FIREBASE_MESSAGING_SENDER_ID`, `VITE_FIREBASE_APP_ID` | cliente | Configuración de Firebase (Consola de Firebase → Configuración del proyecto → Tus apps) |
| `VITE_CLOUDINARY_CLOUD_NAME`, `VITE_CLOUDINARY_UPLOAD_PRESET`, `VITE_CLOUDINARY_PRODUCTS_UPLOAD_PRESET` | cliente | Subida de imágenes |
| `VITE_CONTACT_EMAIL`, `VITE_LEGAL_CONTACT_EMAIL`, `VITE_WHATSAPP_NUMBER`, `VITE_WHATSAPP_LABEL` | cliente | Contacto de la tienda |
| `VITE_YAPE_TITULAR` | cliente | Nombre que se muestra como "A nombre de…" en el pago con Yape (por defecto: Johan Carrión) |
| `VITE_OWNER_EMAILS`, `VITE_ADMIN_EMAILS` | cliente | Correos con rol de dueño / administrador |
| `MP_ACCESS_TOKEN`, `MP_WEBHOOK_SECRET`, `FIREBASE_SERVICE_ACCOUNT`, `SITE_URL` | servidor | Mercado Pago y su webhook; ver `MERCADOPAGO.md` |

---

## 📁 Estructura del Proyecto

```
├── api/              # Endpoints serverless (Gemini, geocode, map tiles)
├── public/           # Assets estáticos
├── scripts/          # Scripts de migración y bootstrap
├── src/
│   ├── components/   # Componentes React
│   ├── pages/        # Vistas principales
│   └── ...
├── firestore.rules   # Reglas de seguridad de Firestore
└── package.json
```

---

## 📄 Licencia

Proyecto privado — Todos los derechos reservados.

---

Hecho con 🍯 por [JohanCarrion1](https://github.com/JohanCarrion1)
