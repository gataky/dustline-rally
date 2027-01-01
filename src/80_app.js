'use strict';
// ---------- installed app ----------
// Only the published site (dist/site) has a version in its head and a service worker. From a file, none of this runs.
const App = (() => {
  const tag = document.querySelector('meta[name="dustline-version"]');
  // update: a new version, downloaded and waiting. install: 'ask' when the browser can show its own question, 'ios' when the player has to do it
  const A = { version: tag ? tag.content : '', offline: false, update: null, install: '' };
  let taking = false, looked = 0;
  const redraw = () => { if (UI.screen() === 'title') UI.show('title'); };
  UI.ACTIONS.update = () => { if (!A.update) return; taking = true; UI.toast('Updating'); A.update.postMessage('update'); };
  // keep the screen on while there is a car to watch. Called every frame; the browser lets go by itself when the game is hidden
  let lock = null, wanted = false, asking = false;
  A.awake = (on) => {
    if (on === wanted && (!on || lock || asking)) return;
    wanted = on;
    if (!on) { if (lock) { lock.release().catch(() => { /* already gone */ }); lock = null; } return; }
    if (!navigator.wakeLock || document.hidden || asking) return;
    asking = true;
    navigator.wakeLock.request('screen').then((l) => {
      asking = false; if (!wanted) { l.release().catch(() => { /* already gone */ }); return; }
      lock = l; l.addEventListener('release', () => { if (lock === l) lock = null; });
    }, () => { setTimeout(() => { asking = false; }, 10000); }); // refused, as with a low battery: do not keep asking
  };
  const inApp = navigator.standalone === true || matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches;
  let question = null;
  if (A.version && !inApp) {
    if (/iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)) A.install = 'ios';
    window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); question = e; A.install = 'ask'; redraw(); });
    window.addEventListener('appinstalled', () => { question = null; A.install = ''; redraw(); });
  }
  UI.ACTIONS.install = () => { if (question) { question.prompt(); question = null; A.install = ''; redraw(); } else UI.show('install'); };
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
