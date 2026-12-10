// Minimal service worker: it exists so the browser can offer "install app".
// It caches nothing, so the arena always loads the current deployment.
self.addEventListener("install", () => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const target = event.notification?.data?.url;
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((list) => {
      const existing = list.find((client) => client.url.includes(new URL("./", self.location.href).pathname));
      if (existing) return existing.focus();
      return self.clients.openWindow(target || new URL("./", self.location.href).href);
    }),
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith("/api/")) return;
  event.respondWith(fetch(req, { cache: "no-store" }));
});
