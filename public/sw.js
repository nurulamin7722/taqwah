/*
 * Service worker for the installable app.
 *
 * Registered as /sw.js?v=<build id>, so every deploy is a new worker. It installs next to the
 * old one and waits; the page shows "New version available" and sends SKIP_WAITING when the
 * person agrees (or right away if they have not started using the page yet).
 *
 * Caching:
 *   /_next/static/*        cache-first (file names are content-hashed), one cache per build
 *   page navigations       network-first. A page is saved for offline use only when the
 *                          server allows storing it (no "no-store"), so signed-in, personal
 *                          pages are never kept on the device. No network + no saved copy
 *                          shows /offline.html.
 *   icons, images, fonts   stale-while-revalidate, capped
 *   /api/*, RSC, non-GET   never touched
 */
'use strict';

const VERSION = new URL(self.location.href).searchParams.get('v') || 'dev';
const PREFIX = 'pwa-';
const STATIC_CACHE = `${PREFIX}static-${VERSION}`;
const PAGE_CACHE = `${PREFIX}pages-${VERSION}`;
const ASSET_CACHE = `${PREFIX}assets`;
const OFFLINE_URL = '/offline.html';
const PRECACHE = [OFFLINE_URL, '/manifest.webmanifest', '/icons/icon-192.png', '/icons/icon-512.png'];
const PAGE_LIMIT = 30;
const ASSET_LIMIT = 150;
/** With a saved copy on hand, wait this long for the network before using it. */
const NAV_TIMEOUT_MS = 5000;

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(STATIC_CACHE).then((cache) =>
      Promise.all(
        PRECACHE.map((url) =>
          fetch(url, { cache: 'no-store' })
            .then((res) => (res.ok && !res.redirected ? cache.put(url, res) : null))
            .catch(() => null),
        ),
      ),
    ),
  );
  // No skipWaiting here: the page decides when to switch, so nobody loses a half-filled form.
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const keep = [STATIC_CACHE, PAGE_CACHE, ASSET_CACHE];
      const names = await caches.keys();
      await Promise.all(names.filter((n) => n.startsWith(PREFIX) && !keep.includes(n)).map((n) => caches.delete(n)));
      if (self.registration.navigationPreload) await self.registration.navigationPreload.enable().catch(() => {});
      await self.clients.claim();
    })(),
  );
});

self.addEventListener('message', (event) => {
  const type = event.data && event.data.type;
  if (type === 'SKIP_WAITING') self.skipWaiting();
  if (type === 'CLEAR_PAGES') {
    event.waitUntil(
      caches
        .keys()
        .then((names) => Promise.all(names.filter((n) => n.startsWith(`${PREFIX}pages-`)).map((n) => caches.delete(n))))
        .then(() => event.ports[0] && event.ports[0].postMessage('ok')),
    );
  }
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith('/api/') || url.pathname === '/sw.js') return;
  // React Server Component payloads differ per request: always network.
  if (req.headers.get('RSC') === '1' || url.searchParams.has('_rsc')) return;

  if (req.mode === 'navigate') {
    event.respondWith(navigate(event));
  } else if (url.pathname.startsWith('/_next/static/')) {
    event.respondWith(cacheFirst(req));
  } else if (url.pathname.startsWith('/icons/') || /\.(png|jpe?g|svg|webp|avif|gif|ico|woff2?)$/.test(url.pathname)) {
    event.respondWith(staleWhileRevalidate(event, req));
  }
});

/** Only keep pages the server says may be stored, and never sign-in redirects or errors. */
function storable(res) {
  if (!res.ok || res.type !== 'basic' || res.redirected) return false;
  const cc = (res.headers.get('Cache-Control') || '').toLowerCase();
  return !cc.includes('no-store') && !cc.includes('private');
}

async function navigate(event) {
  const req = event.request;
  const pages = await caches.open(PAGE_CACHE);
  const network = (async () => {
    const res = (await event.preloadResponse) || (await fetch(req));
    if (storable(res)) event.waitUntil(pages.put(req, res.clone()).then(() => trim(PAGE_CACHE, PAGE_LIMIT)));
    return res;
  })();
  event.waitUntil(network.catch(() => null));

  const saved = await pages.match(req);
  try {
    if (!saved) return await network;
    return await Promise.race([network, new Promise((resolve) => setTimeout(() => resolve(saved), NAV_TIMEOUT_MS))]);
  } catch {
    if (saved) return saved;
    const offline = await caches.match(OFFLINE_URL);
    return offline || new Response('You are offline.', { status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
  }
}

async function cacheFirst(req) {
  const cache = await caches.open(STATIC_CACHE);
  const hit = await cache.match(req);
  if (hit) return hit;
  const res = await fetch(req);
  if (res.ok) cache.put(req, res.clone());
  return res;
}

async function staleWhileRevalidate(event, req) {
  const cache = await caches.open(ASSET_CACHE);
  const hit = await cache.match(req);
  const fresh = fetch(req)
    .then(async (res) => {
      if (res.ok && res.type === 'basic') {
        await cache.put(req, res.clone());
        await trim(ASSET_CACHE, ASSET_LIMIT);
      }
      return res;
    })
    .catch(() => null);
  event.waitUntil(fresh);
  return hit || (await fresh) || new Response('', { status: 504 });
}

async function trim(name, max) {
  const cache = await caches.open(name);
  const keys = await cache.keys();
  for (let i = 0; i < keys.length - max; i++) await cache.delete(keys[i]);
}
