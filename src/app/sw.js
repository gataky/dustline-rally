'use strict';
// Service worker of the published game: keeps one whole version on the device, so it opens without a connection.
// build.mjs fills in VERSION. A new version downloads in the background and waits until the player takes it
// (the Update button, see 80_app.js) or has closed the game everywhere.
const VERSION = '__VERSION__', CACHE = 'dustline-' + VERSION;
const FILES = ['manifest.webmanifest', 'icon-192.png', 'icon-512.png', 'icon-180.png'];

self.addEventListener('install', (e) => e.waitUntil((async () => {
  const cache = await caches.open(CACHE);
  // the version in the address gets past copies of the old page that servers on the way may still hold
  const get = async (url) => { const r = await fetch(url + '?v=' + VERSION, { cache: 'reload' }); if (!r.ok) throw new Error(url + ': ' + r.status); return r; };
  const page = await get('./');
  if (!(await page.clone().text()).includes('content="' + VERSION + '"')) throw new Error('the page is not version ' + VERSION + ' yet'); // the browser tries again later
  await cache.put('./', page);
  for (const f of FILES) await cache.put(f, await get(f));
})()));

self.addEventListener('activate', (e) => e.waitUntil((async () => {
  // other games on the same address have caches too: leave those alone
  for (const k of await caches.keys()) if (k.startsWith('dustline-') && k !== CACHE) await caches.delete(k);
  await self.clients.claim();
})()));

self.addEventListener('message', (e) => { if (e.data === 'update') self.skipWaiting(); });

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url), home = new URL('./', self.location);
  if (e.request.method !== 'GET' || url.origin !== home.origin || !url.pathname.startsWith(home.pathname)) return;
  const name = url.pathname.slice(home.pathname.length), key = name === '' || name === 'index.html' ? './' : name;
  e.respondWith((async () => (await (await caches.open(CACHE)).match(key)) || fetch(e.request))());
});
