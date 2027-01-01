// The website in dist/site, as phones install it.
import { createServer } from 'node:http';
import { existsSync, readFileSync } from 'node:fs';
import { extname, join } from 'node:path';
import { gameTest, assert, BUILT, SOURCE, drive, finish, playwright, press, racing, ready, root, show, text } from './helpers.mjs';

const SITE = root + 'dist/site', NEXT = 'abcdef1';
const VERSION = /VERSION = '(\w+)'/.exec(readFileSync(SITE + '/sw.js', 'utf8'))[1];
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
const PIXEL = playwright.devices['Pixel 7'], IPHONE = playwright.devices['iPhone 13'];

// serves the site under /dustline-rally/, as GitHub does. page and worker are the versions it claims to have
function site() {
  const s = { page: VERSION, worker: VERSION }, sockets = new Set();
  const server = createServer((req, res) => {
    const name = new URL(req.url, 'http://x').pathname.replace(/^\/dustline-rally\//, '') || 'index.html', path = join(SITE, name);
    if (name.startsWith('/') || !existsSync(path)) { res.writeHead(404); res.end(); return; }
    let body = readFileSync(path);
    if (name === 'index.html') body = body.toString().replace(`content="${VERSION}"`, `content="${s.page}"`);
    if (name === 'sw.js') body = body.toString().replace(VERSION, s.worker);
    res.writeHead(200, { 'content-type': TYPES[extname(path)], 'cache-control': 'max-age=600' }); res.end(body);
  });
  server.on('connection', (c) => { sockets.add(c); c.on('close', () => sockets.delete(c)); });
  s.start = () => new Promise((done) => server.listen(s.port || 0, '127.0.0.1', () => { s.port = server.address().port; s.url = `http://localhost:${s.port}/dustline-rally/`; done(s); }));
  s.stop = () => new Promise((done) => { server.close(done); for (const c of sockets) c.destroy(); });
  return s;
}

for (const [engine, device] of [['chromium', PIXEL], ['webkit', IPHONE]]) {
  gameTest(`installed app: offline play and updates (${engine})`, async (open) => {
    const s = await site().start();
    try {
      const p = await open({ engine, url: s.url, ...device });
      await p.waitForFunction(() => App.offline && navigator.serviceWorker.controller);
      assert.ok(await p.evaluate(() => !App.update && !Dev.on), 'first visit: no update, no developer panel');
      if (engine === 'chromium') {
        const cdp = await p.context().newCDPSession(p);
        assert.deepEqual((await cdp.send('Page.getInstallabilityErrors')).installabilityErrors, [], 'the browser can install it');
        assert.deepEqual((await cdp.send('Page.getAppManifest')).errors, []);
      }
      await p.evaluate(async () => { Save.d.credits = 321; Save.store(); await caches.open('another-game'); });
      await s.stop();
      await p.reload(); await ready(p); assert.equal(await p.evaluate(() => Save.d.credits), 321, 'reopens with no server, progress kept');
      await p.goto(s.url + 'index.html'); await ready(p);
      await p.evaluate(() => { Save.d.seen.help = 1; }); await drive(p, 'fi1');
      const credits = await p.evaluate(() => Save.d.credits);

      // a publish that is only half there: new worker, old page
      const next = site(); next.port = s.port; next.worker = NEXT; await next.start();
      try {
        await p.goto(s.url); await ready(p); await p.waitForTimeout(1500);
        assert.deepEqual(await p.evaluate(() => [!!App.update, App.version]), [false, VERSION], 'is not taken');
        next.page = NEXT; await p.reload(); await ready(p); await p.waitForFunction(() => App.update);
        assert.equal(await p.evaluate(() => App.version), VERSION, 'the new version waits');
        await show(p, 'title');
        await press(p, 'update'); await p.waitForFunction((v) => window.__dbg && App.version === v && G.state === 'attract', NEXT);
        await p.waitForFunction(async (v) => (await caches.keys()).sort().join() === 'another-game,dustline-' + v, NEXT); // only our old files are removed
        assert.deepEqual(await p.evaluate(() => [!!App.update, Save.d.credits]), [false, credits], 'updated, progress kept');
        await show(p, 'settings', 'title'); assert.match(await text(p), /Version abcdef1/);
      } finally { await next.stop(); }
      await p.reload(); await ready(p); assert.equal(await p.evaluate(() => App.version), NEXT, 'the new version opens offline');
    } finally { await s.stop(); }
  });
}

gameTest('iPhone: install steps, sharing, and room for the damage display', async (open) => {
  const s = await site().start();
  try {
    const p = await open({ engine: 'webkit', url: s.url, ...IPHONE });
    await show(p, 'title'); await press(p, 'install'); assert.match(await text(p), /Add to Home Screen/);
    await p.evaluate(() => {
      Object.defineProperty(navigator, 'canShare', { value: (d) => !!d.files, configurable: true });
      Object.defineProperty(navigator, 'share', { value: async (d) => { window.sent = [d.files[0].type, await d.files[0].text()]; }, configurable: true });
      UI.setTouch(true); UI.show('settings', 'title');
    });
    await press(p, 'saveprogress'); await p.waitForFunction(() => window.sent);
    assert.match((await p.evaluate(() => sent)).join(), /^text\/plain,Dustline Rally progress/, 'the file goes to the share menu');

    await p.evaluate(() => { Rally.begin(Seasons.cur, 0); UI.ACTIONS.runevent(); }); await racing(p);
    for (const [width, height] of [[390, 664], [844, 390], [667, 360]]) {
      await p.setViewportSize({ width, height }); await p.waitForTimeout(300);
      assert.deepEqual(await p.evaluate(() => {
        const box = (e) => e.getBoundingClientRect(), d = box(document.getElementById('h-dmg'));
        return [...document.querySelectorAll('.tb,#h-map,#h-pause,#h-reset,#h-tl,#h-tr')].filter((e) => { const q = box(e); return q.width && q.left < d.right && q.right > d.left && q.top < d.bottom && q.bottom > d.top; }).map((e) => e.id);
      }), [], `${width} x ${height}: it covers nothing`);
    }
  } finally { await s.stop(); }
});

gameTest('Android: the browser asks to install, and replays hide the driving buttons', async (open) => {
  const s = await site().start();
  try {
    const p = await open({ url: s.url, ...PIXEL });
    await p.evaluate(() => { App.install = ''; const e = new Event('beforeinstallprompt', { cancelable: true }); e.prompt = () => { window.asked = true; }; window.dispatchEvent(e); UI.show('title'); });
    await p.tap('[data-a=install]'); assert.ok(await p.evaluate(() => window.asked && !document.querySelector('[data-a=install]')));
    const buttons = () => p.evaluate(() => getComputedStyle(document.getElementById('touch')).display !== 'none' && !document.getElementById('touch').hidden);
    await drive(p, 'fi1'); await p.tap('[data-a=watch]'); await p.waitForFunction(() => G.state === 'replay'); assert.equal(await buttons(), false);
    await p.tap('[data-a=endreplay]'); await p.evaluate(() => UI.startStage('fi1')); await racing(p); assert.equal(await buttons(), true);
    await finish(p);
  } finally { await s.stop(); }
});

for (const [name, url] of [['source', SOURCE], ['built', BUILT]]) {
  gameTest(`${name} page: plays from a file with no network, fonts included`, async (open) => {
    const p = await open({ engine: 'webkit', url, blockNetwork: true });
    const fonts = await p.evaluate(async () => {
      for (const f of ['400 16px "Barlow Semi Condensed"', '500 16px "Barlow Semi Condensed"', '600 16px "Barlow Semi Condensed"', '700 16px "Barlow Semi Condensed"', '800 16px "Saira Extra Condensed"', '900 16px "Saira Extra Condensed"', '400 10px "Silkscreen"']) await document.fonts.load(f);
      return [...document.fonts].map((f) => f.status);
    });
    assert.deepEqual(fonts, Array(7).fill('loaded'));
    await drive(p, 'se1');
  });
}
