// Hands a font profile made on this device to Safari at a real address. Nothing else goes through here.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));
self.addEventListener("fetch", (e) => {
  if (new URL(e.request.url).pathname.startsWith("/your-font/")) e.respondWith(caches.open("your-font").then((c) => c.match(e.request, { ignoreSearch: true })).then((r) => r ?? Response.redirect("/make/")));
});
