// The installed game: it opens without a connection, and changes to a new version. One file for each browser uses this, so
// that both run at once.
import { gameTest, assert, drive, press, ready, show, text } from './helpers.mjs';
import { VERSION, site } from './site.mjs';

const NEXT = 'abcdef1';

export function testUpdates(engine, device) {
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
