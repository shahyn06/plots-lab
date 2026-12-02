/* Plots Lab — offline service worker.
   Stale-while-revalidate: the app opens instantly from the cache (works offline),
   and each visit quietly fetches a fresh copy for the next open. So a new release
   reaches users without anyone having to clear anything.
   Bump VERSION on every release: it also clears the old caches on activate. */
const VERSION = "v15";
const CACHE = "plots-lab-" + VERSION;
const ASSETS = [
  "./", "./index.html", "./manifest.webmanifest", "./icon.svg",
  "./icons/apple-touch-icon.png", "./icons/icon-192.png", "./icons/icon-512.png", "./icons/maskable-512.png",
  "./fonts/caveat.woff2", "./fonts/inter.woff2", "./fonts/jetbrains-mono.woff2", "./fonts/stix-two-math.woff2"
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE).then((cache) => cache.addAll(ASSETS)).then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  const isNav = req.mode === "navigate";
  // Share links look like index.html?f=sin(x): store and match them under the plain
  // page URL, otherwise a shared link would miss the cache and fail offline.
  const key = isNav ? new Request(url.origin + url.pathname) : req;

  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const hit = await cache.match(key);
    const refresh = fetch(req).then((res) => {
      if (res && (res.ok || res.type === "opaque")) cache.put(key, res.clone());
      return res;
    }).catch(() => null);
    if (hit) { event.waitUntil(refresh); return hit; }
    const res = await refresh;
    if (res) return res;
    if (isNav) { const fallback = await cache.match("./index.html"); if (fallback) return fallback; }
    return Response.error();
  })());
});
