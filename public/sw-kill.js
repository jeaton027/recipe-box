/* KILL SWITCH - not registered by the app. If a deployed service worker
 * misbehaves, copy this file over public/sw.js and deploy. On each user's
 * next launch it replaces the bad worker, clears every cache, unregisters
 * itself, and reloads the app clean from the network. See docs/pwa.md.
 */

self.addEventListener("install", () => self.skipWaiting());

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const names = await caches.keys();
      await Promise.all(names.map((name) => caches.delete(name)));
      await self.registration.unregister();
      const clients = await self.clients.matchAll({ type: "window" });
      clients.forEach((client) => client.navigate(client.url));
    })()
  );
});
