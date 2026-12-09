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
- Guardado sin conexión y sincronización automática de inspecciones y fotos al volver la red
- Estado de cría, fecundadores y reinas

### 🍯 Crianza de Reinas
- Formulario de crianza de reinas fecundadas
- Seguimiento de fecundadores
- Inspecciones detalladas

### 📅 Calendario y Eventos
- Calendario de actividades apícolas
- Registro de floraciones
- Notificaciones y alertas
- Planificador en **Tareas** con prioridades, agenda por lotes y exportación CSV
- Comparación de cría, reservas y varroa entre las dos últimas inspecciones de cada colonia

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


## Verificar cambios

Con Node.js 24, ejecuta:

```sh
npm ci
npm test
npm run typecheck
npm run build
```

GitHub Actions también prueba en Chromium el guardado, cierre y sincronización de inspecciones sin conexión. Para repetir esa prueba localmente, instala Chromium con `npx playwright install chromium` y ejecuta `npm run test:offline`.

## 📄 Licencia

Proyecto privado — Todos los derechos reservados.