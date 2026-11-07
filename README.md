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
| Backend | Supabase (Postgres + Auth + Storage) |
| IA | Google Gemini API |
| Mapas | Leaflet / Map tiles API |
| Hosting | Vercel |
| Estilos | Tailwind CSS |


## 📁 Estructura del Proyecto

```
├── api/              # Endpoints serverless (Gemini, geocode, map tiles)
├── public/           # Assets estáticos
├── scripts/          # Scripts auxiliares
├── src/
│   ├── components/   # Componentes React
│   ├── pages/        # Vistas principales
│   └── ...
├── supabase-schema.sql # Esquema y políticas RLS de Supabase
└── package.json
```

---

## 📄 Licencia

Proyecto privado — Todos los derechos reservados.

---

Hecho con 🍯 por [JohanCarrion1](https://github.com/JohanCarrion1)
