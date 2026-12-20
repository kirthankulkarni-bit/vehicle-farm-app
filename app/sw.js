// Offline support: keep the app's own files so it opens with no signal.
// Network first (so updates show up), cached copy when offline.
// Only same-site files are cached; live Supabase data is never cached here.
const CACHE = "pvf-v9";
const SHELL = ["./", "index.html", "styles.css", "config.js", "store.js", "suggest.js", "extras.js", "app.js",
  "manifest.webmanifest", "icon.svg", "icon-192.png", "icon-512.png",
  "data/vehicles.json", "data/locations.json", "data/statuses.json", "data/cargo-categories.json",
  "vendor/leaflet/leaflet.js", "vendor/leaflet/leaflet.css", "vendor/supabase/supabase.js", "stickers.html", "vendor/qrcode/qrcode.js"];
self.addEventListener("install", e => { self.skipWaiting(); e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL))); });
self.addEventListener("activate", e => e.waitUntil(
  caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener("fetch", e => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== self.location.origin) return;
  e.respondWith(fetch(e.request).then(r => {
    if (r.ok) { const copy = r.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); }
    return r;
  }).catch(() => caches.match(e.request, { ignoreSearch: true })));
});
