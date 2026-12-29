// Pages are never cached: they hold private data and must reflect the account's current state.
// Only build assets (content-hashed) and the offline page are kept.
const CACHE = "dayroll-v1";
const SHELL = ["/offline.html", "/icons/icon.svg", "/icons/icon-192.png", "/icons/badge-96.png"];

self.addEventListener("install", (e) => e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting())));
self.addEventListener("activate", (e) =>
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())));

self.addEventListener("fetch", (e) => {
  const { request } = e;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== location.origin) return;
  if (request.mode === "navigate") {
    e.respondWith(fetch(request).catch(() => caches.match("/offline.html")));
  } else if (url.pathname.startsWith("/_next/static/") || url.pathname.startsWith("/icons/")) {
    e.respondWith(
      caches.match(request).then((hit) => hit ?? fetch(request).then((res) => {
        if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(request, copy)); }
        return res;
      })),
    );
  }
});

self.addEventListener("push", (e) => {
  let m = {};
  try { m = e.data.json(); } catch { m = { title: "DayRoll", body: e.data ? e.data.text() : "" }; }
  e.waitUntil(self.registration.showNotification(m.title || "DayRoll", { body: m.body || "", icon: "/icons/icon-192.png", badge: "/icons/badge-96.png", tag: m.tag, data: { href: m.href || "/" } }));
});

self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  const target = new URL(e.notification.data?.href || "/", location.origin);
  if (target.origin !== location.origin) return;
  e.waitUntil(self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((list) => {
    const open = list.find((c) => new URL(c.url).origin === location.origin);
    return open ? open.focus().then((c) => c.navigate(target.href)) : self.clients.openWindow(target.href);
  }));
});
