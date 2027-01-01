import { gameTest, assert, BUILT, PHONE, catchCopies, copied, newSeason, press, reload, seasonsAre, show } from './helpers.mjs';

gameTest('deleting seasons', async (open) => {
  const p = await open({ url: BUILT, viewport: PHONE });
  const numbers = () => p.evaluate(() => Seasons.list.map((s) => s.n).join());
  const win = () => p.evaluate(() => {
    for (const s of Seasons.latest().stages) { Save.d.best[s.id] = { t: parOf(s), splits: [1, 2], medal: 3, car: 'pikku' }; Save.d.paidMedal[s.id] = 3; Save.setGhost(s.id, { data: 'g' }); }
    for (const c of COUNTRIES) Save.d.paidRally[rallyKey(c, Seasons.latest())] = 1;
    Save.d.credits = 500; Save.store();
  });
  for (let i = 0; i < 3; i++) { await win(); await newSeason(p); }
  await p.evaluate(() => { for (const q of Save.d.seasons) delete q.n; Save.store(); }); // as older versions saved them
  await reload(p); await catchCopies(p);
  assert.equal(await numbers(), '1,2,3,4', 'seasons saved without a number get theirs');
  const third = () => p.evaluate(() => { const s = Seasons.list.find((q) => q.n === 3); return JSON.stringify([s.pace, s.stages.map((x) => [x.id, rivalTime(x, 0)]), seasonBoard(s).rows]); });
  const was = await third(), key = await p.evaluate(() => Seasons.list[1].key);

  await show(p, 'rallies'); await press(p, 'seasons');
  assert.deepEqual(await p.$$eval('[data-a=askseason]', (b) => b.map((x) => x.dataset.v)), ['4', '3', '2'], 'season 1 has no Delete');
  await press(p, 'askseason', 2);
  await p.waitForFunction(() => document.activeElement.textContent === 'Keep it'); // the safe button is the one Enter presses
  assert.ok(await p.evaluate(() => { const r = document.querySelector('.dlg').getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth; }), 'the question fits a phone');
  await press(p, 'seasons');
  assert.equal(await numbers(), '1,2,3,4', 'Keep it keeps it');

  await press(p, 'askseason', 2); await press(p, 'share');
  const code = await copied(p);
  assert.match(code, /Code: S/, 'its code can be copied first');
  await press(p, 'dropseason');
  assert.equal(await numbers(), '1,3,4');
  assert.ok(await p.evaluate((k) => !JSON.stringify(Save.d).includes(k) && !Object.keys(localStorage).some((x) => x.includes(k)) && !localStorage['dustline.save.v1'].includes(k), key), 'nothing of season 2 is left');
  assert.ok(await p.evaluate(() => Save.d.credits === 500 && medalCount(Seasons.list[0]).drove === 21 && !!Save.ghost('fi1')), 'credits and season 1 are untouched');
  assert.equal(await third(), was, 'season 3 keeps its number, rivals and standings');
  await reload(p);
  assert.equal(await numbers(), '1,3,4'); assert.equal(await third(), was);

  await show(p, 'rallies');
  const current = () => p.evaluate(() => Seasons.cur.n);
  await press(p, 'sprev'); assert.equal(await current(), 3);
  await press(p, 'sprev'); assert.equal(await current(), 1, 'the arrows skip the gap');
  assert.ok(await p.isDisabled('[data-a=sprev]'));
  await press(p, 'snext'); assert.equal(await current(), 3);

  await press(p, 'seasons'); await press(p, 'askseason', 4); await press(p, 'dropseason');
  assert.ok(await p.evaluate(() => Seasons.canStart() && Seasons.cur.n === 3), 'with the newest gone, another can be started');
  await p.evaluate(() => UI.ACTIONS.tracks());
  await p.fill('#code', code); await p.keyboard.press('Enter'); await seasonsAre(p, 3);
  assert.ok(await p.evaluate((k) => Seasons.latest().key === k && Seasons.latest().n === 4 && medalCount().drove === 0, key), 'the code brings the deleted stages back, as season 4');

  for (const n of [4, 3]) { await show(p, 'seasons'); await press(p, 'askseason', n); await press(p, 'dropseason'); }
  assert.ok(await p.evaluate(() => Seasons.list.length === 1 && Seasons.cur.n === 1 && !Save.d.seasons.length), 'down to season 1');
});
