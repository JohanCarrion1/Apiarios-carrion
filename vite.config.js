import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { VitePWA } from "vite-plugin-pwa";

import gemini from "./api/gemini.js";
import catalogImage from "./api/catalog-image.js";
import geocode from "./api/geocode.js";
import mapTiles from "./api/map-tiles.js";

function securityHeaders() {
  return {
    "Strict-Transport-Security": "max-age=63072000; includeSubDomains; preload",
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": "SAMEORIGIN",
    "Referrer-Policy": "strict-origin-when-cross-origin",
    "Permissions-Policy": "camera=(self), microphone=(), geolocation=(self)",
  };
}

function apiPlugin(env) {
  const rutas = { "/api/gemini": gemini, "/api/geocode": geocode, "/api/map-tiles": mapTiles, "/api/catalog-image": catalogImage };
  const instalar = ({ middlewares }) => {
    // Vite loads .env for its config. Only expose these values to the local Node handlers.
    for (const name of [
      "GEMINI_API_KEY", "OPENROUTER_API_KEY", "XIAOMI_API_KEY", "XIAOMI_BASE_URL", "XIAOMI_MODEL",
      "ADMIN_EMAILS", "VITE_ADMIN_EMAILS", "VITE_OWNER_EMAILS", "MAPBOX_ACCESS_TOKEN",
      "VITE_SUPABASE_URL", "SUPABASE_URL", "VITE_SUPABASE_PUBLISHABLE_KEY", "SUPABASE_PUBLISHABLE_KEY",
      "SUPABASE_SERVER_SECRET",
    ]) {
      if (env[name] !== undefined) process.env[name] ??= env[name];
    }
    middlewares.use(async (req, res, next) => {
      const url = new URL(req.url || "", "http://localhost");
      const handler = Object.hasOwn(rutas, url.pathname) ? rutas[url.pathname] : null;
      if (!handler) return next();

      res.status = (code) => { res.statusCode = code; return res; };
      res.json = (data) => {
        res.setHeader("Content-Type", "application/json");
        res.end(JSON.stringify(data));
      };
      res.send = (data) => res.end(data);
      req.query = Object.fromEntries(url.searchParams);
      try {
        if (req.method === "POST") {
          const chunks = [];
          let bytes = 0;
          for await (const chunk of req.iterator({ destroyOnReturn: false })) {
            bytes += chunk.length;
            if (bytes > 8 * 1024 * 1024) {
              res.setHeader("Connection", "close");
              return res.status(413).json({ error: "El mensaje es demasiado grande." });
            }
            chunks.push(chunk);
          }
          req.body = Buffer.concat(chunks).toString("utf8");
        }
        await handler(req, res);
      } catch (error) {
        console.error("[API local]", error?.message);
        if (!res.headersSent) res.status(500).json({ error: "Error interno de la API." });
        else res.end();
      }
    });
  };
  return { name: "api-local", configureServer: instalar, configurePreviewServer: instalar };
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "");

  return {
    plugins: [
      react(),
      tailwindcss(),
      VitePWA({
        registerType: "autoUpdate",
        strategies: "injectManifest",
        srcDir: "src",
        filename: "sw.ts",
        injectRegister: false,
        includeAssets: ["icon-192x192.png", "icon-512x512.png", "apple-touch-icon.png"],
        manifest: false,
        injectManifest: {
          globPatterns: ["**/*.{js,css,html,ico,png,svg,woff2}"],
          globIgnores: ["**/sw.js", "**/workbox-*.js", "**/*.map"],
          maximumFileSizeToCacheInBytes: 4 * 1024 * 1024,
        },
      }),
      apiPlugin(env),
    ],
    server: {
      host: "0.0.0.0",
      port: 3000,
      strictPort: true,
      hmr: {
        port: 3000,
      },
      headers: securityHeaders(),
    },
    preview: {
      headers: securityHeaders(),
    },
  };
});
