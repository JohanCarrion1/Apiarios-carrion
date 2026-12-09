import { cleanupOutdatedCaches, createHandlerBoundToURL, precacheAndRoute } from "workbox-precaching";
import { NavigationRoute, registerRoute } from "workbox-routing";
import { NetworkFirst } from "workbox-strategies";
import { ExpirationPlugin } from "workbox-expiration";
import { clientsClaim, skipWaiting } from "workbox-core";

declare let self: any;

skipWaiting();
clientsClaim();

self.addEventListener("message", (event: MessageEvent) => {
  if (event.data && event.data.type === "SKIP_WAITING") self.skipWaiting();
});

self.addEventListener("notificationclick", (event: any) => {
  event.notification.close();
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((clientList: any[]) => {
      for (const client of clientList) {
        if (client.focus) return client.focus();
      }
      if (self.clients.openWindow) return self.clients.openWindow("/");
      return undefined;
    })
  );
});

cleanupOutdatedCaches();
precacheAndRoute(self.__WB_MANIFEST);

registerRoute(
  ({ url }) => url.hostname === "api.open-meteo.com",
  new NetworkFirst({
    cacheName: "weather-cache",
    plugins: [
      new ExpirationPlugin({
        maxEntries: 10,
        maxAgeSeconds: 1800, 
      }),
    ],
  })
);

const shellHandler = createHandlerBoundToURL("index.html");
const offlineHandler = createHandlerBoundToURL("offline.html");

registerRoute(
  new NavigationRoute(async (ctx) => {
    try {
      return await shellHandler(ctx);
    } catch (error) {
      try {
        return await offlineHandler(ctx);
      } catch (offlineError) {
        return Response.error();
      }
    }
  }, { denylist: [/^\/(?:api|sb)(?:\/|$)/] })
);