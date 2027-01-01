// The website in dist/site, as phones install it, and the page opened straight from a file.
import { gameTest, assert, BUILT, SOURCE, drive, finish, press, racing, show, text } from './helpers.mjs';
import { IPHONE, PIXEL, site } from './site.mjs';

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
