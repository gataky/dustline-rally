import { gameTest, assert, BUILT, PHONE, drive, fillSeason, fits, newSeason, press, reload, show, text } from './helpers.mjs';

gameTest('a second season: made, driven, kept, and back to the first', async (open) => {
  const p = await open();
  await press(p, 'rallies');
  assert.equal(await p.$('[data-a=newseason]'), null, 'a fresh save is not offered a new season');
  assert.match(await text(p), /open season 2/);

  await fillSeason(p);
  const old = await p.evaluate(() => { UI.show('title'); Save.d.credits = 777; Save.d.owned.volpe = 1; return { best: JSON.stringify(Save.d.best), pos: seasonBoard().pos }; });
  assert.equal(old.pos, 1, 'season 1 won');
  assert.ok(await p.$('.btn.go[data-a=newseason]'), 'the title offers season 2');
  await newSeason(p);
  const now = await p.evaluate(() => ({ n: Seasons.cur.n, credits: Save.d.credits, volpe: Save.d.owned.volpe, best: JSON.stringify(Save.d.best), open: [unlocked(0), unlocked(1)], ids: Seasons.cur.stages.map((s) => s.id) }));
  assert.equal(now.n, 2);
  assert.deepEqual([now.credits, now.volpe, now.best], [777, 1, old.best], 'credits, cars and times are kept');
  assert.deepEqual(now.open, [true, false], 'countries open from the start again');

  await drive(p, now.ids[0]);
  const run = await p.evaluate((id) => ({ t: Save.d.best[id].t, ghost: !!Save.ghost(id), next: document.querySelector('.acts .btn.go').dataset.v }), now.ids[0]);
  assert.ok(run.t > 20 && run.ghost, 'time and ghost are saved');
  assert.equal(run.next, now.ids[1], 'the next stage is in season 2');

  await reload(p);
  assert.deepEqual(await p.evaluate((id) => [Seasons.cur.n, Seasons.cur.stages.map((s) => s.id), Save.d.best[id].t], now.ids[0]), [2, now.ids, run.t], 'all there after a reload');

  await press(p, 'rallies'); await press(p, 'seasons'); await press(p, 'season', 1);
  assert.ok(await p.evaluate(() => Seasons.cur.n === 1 && rallyPos(COUNTRIES[0]) > 0), 'the archive goes back to season 1 and its results');
  const before = await p.evaluate(() => Save.d.best.fi1.t);
  await p.evaluate(() => { Save.d.seen.help = 1; });
  await drive(p, 'fi1');
  const after = await p.evaluate(() => ({ t: Save.d.best.fi1.t, next: document.querySelector('.acts .btn.go').dataset.v, two: Object.keys(Save.d.best).filter((k) => k.startsWith('s2')).length }));
  assert.ok(after.t <= before && after.next === 'fi2' && after.two === 1, 'driving in season 1 leaves season 2 alone');

  await p.evaluate(() => Save.reset());
  assert.ok(await p.evaluate(() => Seasons.list.length === 1 && !Object.keys(localStorage).some((k) => k.startsWith('dustline.ghost'))), 'erasing clears seasons and ghosts');
});

gameTest('three seasons in the built page, on a phone', async (open) => {
  const p = await open({ url: BUILT, viewport: PHONE });
  await fillSeason(p, 1.12);
  for (let i = 0; i < 2; i++) { await newSeason(p); await fillSeason(p); }
  assert.equal(await p.evaluate(() => new Set(Seasons.list.flatMap((s) => s.stages.map((x) => x.name))).size), 63, 'no stage name twice');
  for (const s of ['rallies', 'seasons', 'champ']) { await show(p, s); assert.ok(await fits(p), s + ' fits'); }
});

gameTest('a save from the first version still opens', async (open) => {
  const p = await open({ save: { v: 1, credits: 5, owned: { pikku: 1 }, car: 'pikku', paint: {}, best: { fi1: { t: 50, splits: [1, 2], medal: 1, car: 'pikku' } }, paidMedal: { fi1: 1 }, paidRally: {}, seen: {}, scoreV: 3, open: 2, set: { camV: 2 }, stats: { runs: 5, dist: 9 }, stamp: 5 } });
  assert.ok(await p.evaluate(() => Seasons.list.length === 1 && Save.d.best.fi1.t === 50 && unlocked(2) && !unlocked(3)));
  assert.ok(await p.evaluate(() => Save.d.stats.runs === 5 && Save.d.stats.resets === 0 && !!Save.d.tune && !!Save.d.goals), 'newer parts of the save are filled in');
  for (const s of ['title', 'rallies', 'garage', 'records', 'settings']) await show(p, s, 'title');
});

gameTest('full storage: progress is saved by dropping one old ghost', async (open) => {
  const p = await open();
  const r = await p.evaluate(() => {
    const ghosts = () => Object.keys(localStorage).filter((k) => k.startsWith('dustline.ghost')).length;
    for (const s of Seasons.list[0].stages) Save.setGhost(s.id, { data: 'x'.repeat(200000) });
    const before = ghosts();
    for (let size = 100000; size > 10;) try { localStorage.setItem('fill' + size + Math.random(), 'y'.repeat(size)); } catch (e) { size = Math.floor(size / 2); }
    Save.d.paint.test = 'z'.repeat(50000); Save.store();
    return { ok: Save.ok, saved: JSON.parse(localStorage['dustline.save.v1']).paint.test.length, lost: before - ghosts() };
  });
  assert.deepEqual(r, { ok: true, saved: 50000, lost: 1 });
});

gameTest('a season that cannot be made leaves the save alone', async (open) => {
  const p = await open();
  await fillSeason(p);
  const r = await p.evaluate(async () => {
    const real = Gen.makeTrack, log = console.error;
    Gen.makeTrack = () => null; console.error = () => {};
    UI.show('rallies'); document.querySelector('[data-a=newseason]').click();
    await new Promise((done) => setTimeout(done, 800));
    Gen.makeTrack = real; console.error = log;
    return [Seasons.list.length, Save.d.seasons.length, Seasons.canStart()];
  });
  assert.deepEqual(r, [1, 0, true], 'and it can be tried again');
});
