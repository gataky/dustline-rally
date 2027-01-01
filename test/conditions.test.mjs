import { gameTest, assert, PHONE, finish, fits, press, racing, reload, show, text } from './helpers.mjs';

gameTest('the forecast tells the truth, and the right tyres are worth it', async (open) => {
  const p = await open();
  const r = await p.evaluate(() => {
    const n = {}, came = {}; for (let seed = 1; seed < 6000; seed++) { const q = Cond.plan(STAGES[seed % 21], seed); n[q.chance] = (n[q.chance] || 0) + 1; came[q.chance] = (came[q.chance] || 0) + q.comes; }
    const time = (id, plan) => Object.fromEntries(TYRES.map((t) => [t.id, Cond.time(STAGE_BY_ID[id], Gen.LOOK[id.slice(0, 2)].car, plan, t.id)]));
    const dry = { base: 'clear', to: 'rain', comes: false, at: 0.1, tod: 'day', late: 'day' }, out = { share: Object.keys(n).map((k) => [+k, came[k] / n[k]]), runs: {} };
    for (const id of ['fi1', 'it2', 'ke1', 'ma1', 'jp1']) { out.runs[id] = time(id, dry); out.runs[id + ' rain'] = time(id, { ...dry, comes: true }); }
    out.runs.se1 = time('se1', dry); out.runs.wa1 = time('wa1', { ...dry, base: 'rain', to: 'clear' });
    return out;
  });
  for (const [said, was] of r.share) assert.ok(Math.abs(said - was) < 0.04, `forecast ${said}, came ${was}`);
  const best = { fi1: 'gravel', it2: 'hard', ke1: 'gravel', ma1: 'gravel', jp1: 'hard', se1: 'snow', wa1: 'wet' };
  for (const [id, runs] of Object.entries(r.runs)) {
    const want = best[id] || 'wet', order = Object.entries(runs).sort((a, b) => a[1].t - b[1].t);
    assert.ok(Object.values(runs).every((x) => x.done), id + ': every kind of tyre gets to the finish');
    assert.equal(order[0][0], want, id); assert.ok(order[3][1].t / order[0][1].t > 1.05, id + ': the worst costs at least 5%');
  }
});

gameTest('rain, fading light, tyre wear and the order on the road', async (open) => {
  const p = await open({ viewport: PHONE });
  const seed = await p.evaluate(() => { Rally.begin(Seasons.cur, 0); const e = Save.d.event; for (let s = 1; ; s++) { const q = Cond.plan(Rally.stages(e)[0], s); if (q.comes && q.to === 'rain' && q.late === 'dusk' && q.at > 0.3) { e.seed = s; Save.store(); return s; } } });
  await show(p, 'event'); let t = await text(p);
  assert.match(t, /SS1 forecast.*Dry now\. Chance of rain: \d\d%.*Starts in daylight, ends in dusk.*You start /s); assert.ok(await fits(p));
  await press(p, 'newtyres', 'wet'); await press(p, 'newtyres', 'gravel');
  assert.deepEqual(await p.evaluate(() => Save.d.event.sets), [{ type: 'gravel', wear: 0, dmg: 0 }], 'an unused set is only swapped');
  await press(p, 'runevent'); await racing(p);
  const now = () => p.evaluate(() => ({ wet: G.run.cond.wet, rain: wx.kind, dark: G.W.tod.dark || 0, grip: Cond.grip(G.run.cond, SURF.gravel) }));
  await p.evaluate(() => __dbg.sim(1)); await p.evaluate(() => __dbg.tick(0.016)); const a = await now(); assert.ok(a.wet === 0 && a.rain === 'clear' && a.dark === 0);
  await p.evaluate(() => { while (G.run.cond.p < 0.8) __dbg.sim(0.5); __dbg.tick(0.016); }); const b = await now();
  assert.ok(b.wet === 1 && b.rain === 'rain' && b.dark > 0.25 && b.grip < a.grip * 0.9, JSON.stringify([a, b]));
  assert.equal(await p.textContent('#toast'), 'Rain');
  await finish(p);
  const e = await p.evaluate(() => JSON.parse(JSON.stringify(Save.d.event))), board = await p.$$eval('.board tr:not(.you) .t', (c) => c.map((x) => x.textContent));
  assert.equal(e.seed, seed); assert.ok(e.sets[0].wear > 0.2 && e.sets[0].wear < 0.5); assert.equal(e.rivals[0].length, 7);
  assert.deepEqual(await p.evaluate((r) => r.filter((x) => x !== null).sort((x, y) => x - y).map((x) => fmtTime(x)), e.rivals[0]), board.filter((x) => x !== 'Out'), 'the results show what the rivals did in this weather');

  await press(p, 'event'); assert.match(await text(p), /\d+% worn.*Fit a new set/s);
  await p.evaluate(() => { Save.d.event.dmg.tyres = 0.5; }); await press(p, 'newtyres', 'hard');
  assert.ok(await p.evaluate(() => { const q = Save.d.event; return q.sets.length === 2 && q.fit === 1 && q.dmg.tyres === 0 && q.sets[0].dmg === 0.5; }), 'damage stays with the old set');
  await press(p, 'oldtyres', '0'); assert.ok(await p.evaluate(() => Save.d.event.fit === 0 && Save.d.event.dmg.tyres === 0.5));
  await press(p, 'oldtyres', '1'); await p.evaluate(() => { Save.d.event.sets[1].wear = 0.1; UI.show('event'); });
  assert.equal(await p.$('[data-a=newtyres]'), null, 'no third set'); assert.ok(await p.evaluate(() => !Rally.fitNew('wet')));
  assert.ok(await fits(p)); await reload(p); assert.equal(await p.evaluate(() => Rally.ev.sets.length), 2);

  // who leads goes first, sweeps the stones, and has less grip for it
  const g = await p.evaluate(() => { const e2 = Rally.ev; e2.times = [1]; const first = Rally.place(e2, 1); e2.times = [999]; const last = Rally.place(e2, 1); const grip = (place) => Cond.grip({ plan: {}, tyre: TYRE.gravel, wear: 0, use: 0, p: 0, wet: 0, place }, SURF.gravel); return [first.pos, last.pos, grip(0), grip(1)]; });
  assert.deepEqual(g.slice(0, 2), [1, 8]); assert.ok(g[2] < g[3]);
});

gameTest('a rally begun in the version before tyres goes on', async (open) => {
  const p = await open();
  await p.evaluate(() => { Save.d.event = { key: 's1', ci: 0, car: 'pikku', tune: {}, times: [50], dmg: { engine: 0.2, chassis: 0, tyres: 0, pull: 0 }, free: 3, late: 30, started: false, resets: 0, repairs: 0 }; Save.store(); });
  await reload(p); await p.evaluate(() => UI.act('event'));
  assert.match(await text(p), /SS2 forecast.*Gravel tyres, on the car/s); assert.ok(await p.evaluate(() => Rally.total(Rally.ev) === 80 && Rally.board(Rally.ev).rows.length === 8));
  await press(p, 'runevent'); await finish(p); await press(p, 'event'); await press(p, 'runevent'); await finish(p);
  await press(p, 'eventend'); assert.match(await text(p), /Final classification/);
});
