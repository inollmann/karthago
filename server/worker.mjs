/*
 * The service worker of the installed app, served as /sw.js.
 *
 * It only steps in when the server cannot be reached, and then shows a page
 * that says so. The app, the own home and the data of the modules are never
 * kept on the device: they stay behind the login.
 */
const CACHE = "karthago-offline-1"; // raise it when the page, its style or the logo changes
const at = (path) => new URL(path, self.registration.scope).href;
const PAGE = at("auth/offline");
const FILES = [PAGE, at("auth/login.css"), at("brand/karthago-logo-stacked.svg")];

self.addEventListener("install", (event) => {
  self.skipWaiting();
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(FILES.map((url) => new Request(url, { cache: "reload" })))));
});

self.addEventListener("activate", (event) => {
  const old = (key) => key.startsWith("karthago-") && key !== CACHE;
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter(old).map((key) => caches.delete(key))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  const saved = request.mode === "navigate" ? PAGE : FILES.includes(request.url) ? request.url : null;
  if (!saved) return;
  const fallback = async (otherwise) => (await caches.match(saved)) ?? otherwise;
  event.respondWith(
    fetch(request).then(
      // A proxy in front answers with 502 or 504 while Karthago is down
      (res) => (res.status === 502 || res.status === 504 ? fallback(res) : res),
      () => fallback(Response.error()),
    ),
  );
});
