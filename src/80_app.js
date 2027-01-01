'use strict';
// ---------- installed app ----------
// Only the published site (dist/site) has a version in its head and a service worker. From a file, none of this runs.
const App = (() => {
  const tag = document.querySelector('meta[name="dustline-version"]');
  const A = { version: tag ? tag.content : '', offline: false, update: null }; // update: a new version, downloaded and waiting
  let taking = false, looked = 0;
  const redraw = () => { if (UI.screen() === 'title') UI.show('title'); };
  UI.ACTIONS.update = () => { if (!A.update) return; taking = true; UI.toast('Updating'); A.update.postMessage('update'); };
  if (!A.version || !('serviceWorker' in navigator)) return A;
  const sw = navigator.serviceWorker;
  sw.addEventListener('controllerchange', () => { if (taking) location.reload(); });
  sw.ready.then(() => { A.offline = true; });
  window.addEventListener('load', async () => {
    try {
      const reg = await sw.register('sw.js');
      // with no controller this is the first visit: nothing to update from
      const waiting = () => { if (reg.waiting && sw.controller) { A.update = reg.waiting; redraw(); } };
      const watch = (w) => w && w.addEventListener('statechange', waiting);
      waiting(); watch(reg.installing);
      reg.addEventListener('updatefound', () => watch(reg.installing));
      // an installed game can stay open for days: look again when the player comes back to it
      looked = Date.now();
      document.addEventListener('visibilitychange', () => { if (!document.hidden && Date.now() - looked > 36e5) { looked = Date.now(); reg.update().catch(() => { /* offline */ }); } });
    } catch (e) { /* no service worker here: the game just needs a connection to open */ }
  });
  // ask the browser not to clear an installed game's progress when space runs low
  if (navigator.storage && navigator.storage.persist && matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches) navigator.storage.persist().catch(() => { /* it may say no */ });
  return A;
})();
