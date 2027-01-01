// Shared by all tests. They open the real game in a browser, press its buttons and let the robot drive.
// Code inside page.evaluate() runs in the game, so it can use the game's own names: Save, Seasons, UI, G and so on.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import playwright from 'playwright-core';

export { assert, playwright };
export const root = fileURLToPath(new URL('..', import.meta.url));
export const SOURCE = new URL('../index.html', import.meta.url).href; // the page used while developing
export const BUILT = new URL('../dist/dustline-rally.html', import.meta.url).href; // everything in one file
export const PHONE = { width: 375, height: 740 };

const browsers = {};
const browser = (name) => (browsers[name] = browsers[name] || playwright[name].launch());
test.after(async () => { for (const b of Object.values(browsers)) await (await b).close(); });

// Behind the menus the game keeps driving a demo. Drawing it takes most of the computer's time in a test, so there it gets
// one frame in six. Stages, replays and everything else run at full speed.
const calmMenus = () => {
  const raf = window.requestAnimationFrame.bind(window); let skip = 0;
  const idle = () => { try { return G.state === 'attract'; } catch (e) { return false; } }; // false while the page is loading
  // only the game's own loop, frame() in 90_main.js: Playwright waits for frames too
  window.requestAnimationFrame = (fn) => raf(fn.name !== 'frame' ? fn : function next(t) { if (idle() && ++skip % 6) raf(next); else fn(t); });
};

// A test of the game. open(options) gives a page with the game running; each has its own empty storage.
// The test also fails on any error in the page. A failed test leaves pictures in test/failed/.
export function gameTest(name, run) {
  test(name, async () => {
    const contexts = [], pages = [], errors = [];
    const open = async ({ engine = 'chromium', url = SOURCE, day, init, save, help = true, blockNetwork = false, ...context } = {}) => {
      const c = await (await browser(engine)).newContext({ viewport: { width: 1000, height: 800 }, acceptDownloads: true, ...context });
      contexts.push(c);
      const page = await c.newPage(); pages.push(page);
      page.setDefaultTimeout(60000);
      page.on('pageerror', (e) => errors.push(String(e.stack || e).slice(0, 500)));
      if (blockNetwork) await page.route(/^https?:/, (r) => { errors.push('asked for ' + r.request().url()); return r.abort(); });
      await page.addInitScript(calmMenus);
      if (init) await page.addInitScript(init);
      if (save) await page.addInitScript((s) => { if (!localStorage.getItem('dustline.save.v1')) localStorage.setItem('dustline.save.v1', s); }, JSON.stringify(save));
      if (day) await page.clock.setFixedTime(new Date(day));
      await page.goto(url); await ready(page);
      if (help) await page.evaluate(() => { Save.d.seen.help = 1; }); // skip "How to drive"
      return page;
    };
    try {
      await run(open);
      assert.deepEqual(errors, [], 'errors in the page');
    } catch (e) {
      mkdirSync(root + 'test/failed', { recursive: true });
      for (const [i, p] of pages.entries()) await p.screenshot({ path: `${root}test/failed/${name.replace(/[^a-z0-9]+/gi, '-')}-${i + 1}.png`, timeout: 5000 }).catch(() => {});
      if (errors.length) e.message += '\nErrors in the page: ' + errors.join('\n');
      throw e;
    } finally {
      for (const c of contexts) await c.close();
    }
  });
}

// ----- waiting -----
export const ready = (page) => page.waitForFunction(() => window.__dbg && G.state === 'attract');
export const racing = (page) => page.waitForFunction(() => G.state === 'race');
export const screenIs = (page, name) => page.waitForFunction((n) => UI.screen() === n, name);
export const reload = async (page) => { await page.reload(); await ready(page); };

// ----- doing -----
// press a button by its action, and its value when there are several
export const press = (page, action, value) => page.click(`[data-a="${action}"]` + (value === undefined ? '' : `[data-v="${value}"]`));
export const show = (page, name, arg) => page.evaluate(([n, a]) => UI.show(n, a === null ? undefined : a), [name, arg === undefined ? null : arg]);
export const text = (page) => page.textContent('#ui');
// let the robot drive the stage that is on, to the results screen
export async function finish(page) {
  await racing(page);
  await page.evaluate(() => { for (let i = 0; i < 80 && G.run.state !== 'done'; i++) __dbg.sim(5); });
  await screenIs(page, 'results');
}
export async function drive(page, stageId) {
  await page.evaluate((id) => UI.startStage(id), stageId);
  await finish(page);
}
// give every stage of the newest season a time, as a share of its reference time
export const fillSeason = (page, share = 1) => page.evaluate((m) => {
  for (const s of Seasons.latest().stages) Save.d.best[s.id] = { t: parOf(s) * m, splits: [1, 2], medal: 3, car: 'pikku' };
  Save.store();
}, share);
// make the next season with the button on the Rallies screen
export async function newSeason(page) {
  await show(page, 'rallies');
  const n = await page.evaluate(() => Seasons.list.length);
  await press(page, 'newseason');
  await seasonsAre(page, n + 1);
}
export const seasonsAre = (page, n) => page.waitForFunction((k) => Seasons.list.length === k && !Seasons.busy, n, { timeout: 150000 });
// a player with season 1 done, except for fi1, and a ready-made season 2: quicker than making one
export const withSeasonTwo = (page) => page.evaluate((rows) => {
  Save.d.seasons = JSON.parse(rows); Seasons.sync(Save.d.seasons);
  for (const s of STAGES.slice(1)) Save.d.best[s.id] = { t: parOf(s), splits: [1, 2], medal: 3, car: 'pikku' };
  delete Save.d.best.fi1; Save.store();
}, readFileSync(root + 'test/season2.json', 'utf8'));
// what the game copies to the clipboard ends up in window.copied
export const catchCopies = (page) => page.evaluate(() => {
  window.copied = '';
  Object.defineProperty(navigator, 'clipboard', { value: { writeText: async (t) => { window.copied = t; } }, configurable: true });
});
export async function copied(page) { await page.waitForFunction(() => window.copied); return page.evaluate(() => { const t = window.copied; window.copied = ''; return t; }); }
// the file that an action saves
export async function download(page, action) {
  const [d] = await Promise.all([page.waitForEvent('download'), action()]);
  return { name: d.suggestedFilename(), text: readFileSync(await d.path(), 'utf8') };
}
// open a file with the button on the screen, and wait for the answer
export async function openFile(page, body) {
  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), press(page, 'openfile')]);
  await chooser.setFiles({ name: 'file.txt', mimeType: 'text/plain', buffer: Buffer.from(body) });
  await page.waitForFunction(() => ['nofile', 'progress'].includes(UI.screen()));
}

// ----- checking -----
export const fits = (page) => page.evaluate(() => {
  const e = document.querySelector('.scroll') || document.querySelector('.dlg');
  return e.scrollWidth <= e.clientWidth + 1 && document.documentElement.scrollWidth <= innerWidth;
});
