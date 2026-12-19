// =========================================================================
// sw.js  -  the service worker: what lets the installed app open offline.
//
// A service worker is a small script the browser keeps running next to the
// page. It sits between the page and the internet: every file the page asks
// for goes through the "fetch" handler below. Here it does one thing:
//
//   Network first, saved copy second. When you are online every file comes
//   fresh from the web site, as usual, and a copy is put in the browser's
//   cache. When you are offline (or the site does not answer), the saved
//   copy is used, so the dashboard still opens with the prices from the
//   last time you were online.
//
// It only works on a real web address (https://, or http://localhost).
// Opened from disk (file://) the browser never starts it, and js/pwa.js
// does not even try, so the dashboard works there exactly as before.
//
// Private files are never saved here: see NEVER_CACHE. Your holdings and
// watchlists live in the browser's localStorage, not in this cache.
// To start the cache over (for example after a big change), raise VERSION.
// =========================================================================
const VERSION = "v1";
const CACHE = "dashboard-" + VERSION;

// Files that must never be put in the cache: the Refresh key and other private files.
const NEVER_CACHE = /(^|\/)(refresh_helper_config\.js|anthropic_key\.txt|portfolio\.json)$/;
// Other web sites whose files the page needs (styles, charts, fonts). Others are left alone.
const CDN_HOSTS = ["cdn.tailwindcss.com", "cdn.jsdelivr.net", "fonts.googleapis.com", "fonts.gstatic.com"];

// Install: save the page and every file it loads, read from dashboard.html itself,
// so this list never needs updating by hand when a js/ file is added.
self.addEventListener("install", event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    const page = await fetch("dashboard.html", { cache: "no-store" });
    if (!page.ok) return;
    await cache.put("dashboard.html", page.clone());
    const html = await page.text();
    const files = [...html.matchAll(/<(?:script|link)\b[^>]*>/g)].map(m => m[0])
      .filter(tag => !/rel="preconnect"/.test(tag)) // only a hint to connect early, not a file
      .map(tag => (tag.match(/(?:src|href)="([^"#]+)"/) || [])[1]).filter(Boolean)
      .concat(["manifest.webmanifest", "icons/icon-192.png", "icons/icon-512.png"])
      .filter(url => !NEVER_CACHE.test(url) && (!/^https?:/.test(url) || CDN_HOSTS.includes(new URL(url).hostname)));
    // One by one, so a missing optional file (such as data.js on the demo) does not stop the rest.
    await Promise.all(files.map(async url => {
      try {
        const res = await fetch(url, { cache: "no-store", mode: /^https?:/.test(url) ? "no-cors" : "same-origin",
                                       signal: AbortSignal.timeout(15000) }); // a slow file does not hold up the rest
        if (res.ok || res.type === "opaque") await cache.put(url, res);
      } catch (e) { /* offline or missing: skipped, fetched again next time */ }
    }));
    self.skipWaiting(); // use this version straight away instead of after every tab is closed
  })());
});

// Activate: remove caches of older versions and take charge of the open pages.
self.addEventListener("activate", event => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(names.filter(n => n.startsWith("dashboard-") && n !== CACHE).map(n => caches.delete(n)));
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", event => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  const sameSite = url.origin === self.location.origin;
  // Only this site and the CDNs above. The Refresh helper (127.0.0.1) and everything else go
  // straight to the network, untouched.
  if (!sameSite && !CDN_HOSTS.includes(url.hostname)) return;
  if (sameSite && NEVER_CACHE.test(url.pathname)) return;
  event.respondWith(networkFirst(req, sameSite));
});

async function networkFirst(req, sameSite) {
  const cache = await caches.open(CACHE);
  try {
    const res = await fetch(req);
    if (res.ok || res.type === "opaque") cache.put(req, res.clone());
    return res;
  } catch (e) {
    // Offline: the saved copy. "?demo" and other ? parts are ignored for the page itself.
    const saved = await cache.match(req, { ignoreSearch: sameSite && req.mode === "navigate" })
      || (req.mode === "navigate" ? await cache.match("dashboard.html") : undefined);
    if (saved) return saved;
    throw e;
  }
}
