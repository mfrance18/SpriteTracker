// Bump VERSION whenever the precache list below changes (new theme image, etc.)
// so old cached assets get cleaned up on the next visit.
var VERSION = "v1";
var STATIC_CACHE = "sprite-checklist-static-" + VERSION;
var RUNTIME_CACHE = "sprite-checklist-runtime-" + VERSION;

// Small, same-origin files precached up front so the whole app (every theme
// included) works offline from the first visit.
var PRECACHE_URLS = [
  "./",
  "./index.html",
  "./manifest.json",
  "./icons/apple-touch-icon.png",
  "./icons/favicon-32.png",
  "./icons/icon-192.png",
  "./icons/icon-512.png",
  "./images/christmas_bg.webp",
  "./images/crimsonred_bg.webp",
  "./images/dreamypink_bg.webp",
  "./images/easter_bg.webp",
  "./images/forestgreen_bg.webp",
  "./images/goldenyellow_bg.webp",
  "./images/halloween_bg.webp",
  "./images/july4th_bg.webp",
  "./images/logo_christmas.webp",
  "./images/logo_crimsonred.webp",
  "./images/logo_dreamypink.webp",
  "./images/logo_easter.webp",
  "./images/logo_forestgreen.webp",
  "./images/logo_goldenyellow.webp",
  "./images/logo_halloween.webp",
  "./images/logo_july4th.webp",
  "./images/logo_midnightviolet.webp",
  "./images/logo_oceanblue.webp",
  "./images/logo_stpatricks.webp",
  "./images/logo_sunsetorange.webp",
  "./images/logo_thanksgiving.webp",
  "./images/logo_valentinesday.webp",
  "./images/midnightviolet_bg.webp",
  "./images/oceanblue_bg.webp",
  "./images/stpatricks_bg.webp",
  "./images/sunsetorange_bg.webp",
  "./images/thanksgiving_bg.webp",
  "./images/valentinesday_bg.webp"
];

// Hostnames whose GET responses get cached the first time they're actually
// requested (sprite images, Google Fonts) — too many files to precache all
// of up front, so they become available offline after being viewed once.
var RUNTIME_CACHE_HOSTS = [
  "raw.githubusercontent.com",
  "fonts.googleapis.com",
  "fonts.gstatic.com"
];

self.addEventListener("install", function (event) {
  event.waitUntil(
    caches.open(STATIC_CACHE).then(function (cache) {
      return Promise.all(
        PRECACHE_URLS.map(function (url) {
          return cache.add(url).catch(function (err) {
            console.warn("[sw] precache failed for", url, err);
          });
        })
      );
    }).then(function () {
      return self.skipWaiting();
    })
  );
});

self.addEventListener("activate", function (event) {
  event.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(
        keys
          .filter(function (k) { return k !== STATIC_CACHE && k !== RUNTIME_CACHE; })
          .map(function (k) { return caches.delete(k); })
      );
    }).then(function () {
      return self.clients.claim();
    })
  );
});

self.addEventListener("fetch", function (event) {
  var req = event.request;
  if (req.method !== "GET") return; // never intercept writes (Supabase POST/PATCH etc.)

  var url;
  try { url = new URL(req.url); } catch (e) { return; }

  // Never touch Supabase (auth + data) calls — always hit the network directly.
  if (url.hostname.indexOf("supabase.co") !== -1) return;

  var isNavigation = req.mode === "navigate" ||
    (req.headers.get("accept") || "").indexOf("text/html") !== -1;

  // The app page itself: network-first, so an online visit always gets the
  // latest shipped version; fall back to the cached copy when offline.
  if (isNavigation && url.origin === self.location.origin) {
    event.respondWith(
      fetch(req).then(function (res) {
        var copy = res.clone();
        caches.open(STATIC_CACHE).then(function (cache) { cache.put(req, copy); });
        return res;
      }).catch(function () {
        return caches.match(req).then(function (cached) {
          return cached || caches.match("./index.html");
        });
      })
    );
    return;
  }

  // Same-origin static assets (icons, theme images, manifest): cache-first.
  if (url.origin === self.location.origin) {
    event.respondWith(
      caches.match(req).then(function (cached) {
        if (cached) return cached;
        return fetch(req).then(function (res) {
          if (res && res.ok) {
            var copy = res.clone();
            caches.open(STATIC_CACHE).then(function (cache) { cache.put(req, copy); });
          }
          return res;
        });
      })
    );
    return;
  }

  // Cross-origin sprite images / fonts: cache-first, cached opportunistically
  // on first successful fetch. These responses are opaque (no-cors), so their
  // status can't be inspected — cache whatever comes back if fetch succeeds.
  if (RUNTIME_CACHE_HOSTS.indexOf(url.hostname) !== -1) {
    event.respondWith(
      caches.match(req).then(function (cached) {
        if (cached) return cached;
        return fetch(req).then(function (res) {
          var copy = res.clone();
          caches.open(RUNTIME_CACHE).then(function (cache) { cache.put(req, copy); });
          return res;
        }).catch(function () {
          return cached;
        });
      })
    );
    return;
  }

  // Anything else: no interception, let it hit the network as normal.
});
