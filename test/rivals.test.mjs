import { gameTest, assert, PHONE, drive, fits, press, reload, show, text } from './helpers.mjs';

gameTest('rivals: each has a surface, some go off, and a rally always gives the same result', async (open) => {
  const p = await open({ viewport: PHONE });
  const r = await p.evaluate(() => {
    const quickest = COUNTRIES.map((c, ci) => { const t = RIVALS.map((q, i) => Seasons.cur.rallies[ci].reduce((a, s) => a + rivalTime(s, i), 0)); return RIVALS[t.indexOf(Math.min(...t))].name; });
    const twice = JSON.stringify(Seasons.cur.stages.map((s) => stageBoard(s, 50))) === JSON.stringify(Seasons.cur.stages.map((s) => stageBoard(s, 50)));
    // over many made-up seasons
    const key = Seasons.cur.key, outs = []; for (let k = 0; k < 60; k++) { Seasons.cur.key = 's9.' + k; for (let ci = 0; ci < 7; ci++) outs.push(rallyOuts(Seasons.cur, ci).filter((o) => o < 9).length); } Seasons.cur.key = key;
    return { quickest, twice, most: Math.max(...outs), share: outs.reduce((a, b) => a + b) / outs.length, slowest: Math.min(...Seasons.cur.stages.flatMap((s) => RIVALS.map((q, i) => rivalTime(s, i) / parOf(s)))) };
  });
  assert.ok(new Set(r.quickest).size >= 5, 'different drivers win in different countries: ' + r.quickest);
  assert.ok(r.twice && r.most === 2 && r.share > 0.4 && r.share < 1.3, JSON.stringify(r)); assert.ok(r.slowest > 1.01, 'the robot can still beat them all');

  // find a rally where somebody goes off, and drive all of it
  const ci = await p.evaluate(() => COUNTRIES.findIndex((c, i) => rallyOuts(Seasons.cur, i).some((o) => o < 9)));
  assert.ok(ci >= 0);
  const b = await p.evaluate((i) => { for (const s of Seasons.cur.rallies[i]) Save.d.best[s.id] = { t: parOf(s) * 1.9, splits: [1, 2], medal: 0, car: 'pikku' }; const q = rallyBoard(COUNTRIES[i], Seasons.cur); UI.show('rally', i); return { last: q.rows[7], you: q.pos, pts: seasonBoard().rows.find((x) => x.name === q.rows[7].name).pts }; }, ci);
  assert.ok(b.last.out && b.you < 8 && b.pts === 0, 'who is out comes last, without points'); assert.match(await text(p), /Out/); assert.ok(await fits(p));
  await show(p, 'rivals'); assert.match(await text(p), /Pryce[^.]*\.[^.]*\. Best on mud\. Slow on red dirt and sand/); assert.ok(await fits(p));
});

gameTest('a grudge match is picked, followed and paid once', async (open) => {
  const p = await open();
  await show(p, 'rally', 0); assert.match(await text(p), /Grudge match.*Virtanen.*500 credits/s, 'first the local driver');
  await drive(p, 'fi1'); assert.match(await text(p), /Grudge match: A. Virtanen is \d+\.\d\d s (ahead|behind) after 1 stage/);
  await p.evaluate(() => { Save.d.best.fi1.t = Save.d.best.fi2 = undefined; for (const id of ['fi1', 'fi2']) Save.d.best[id] = { t: parOf(STAGE_BY_ID[id]), splits: [1, 2], medal: 3, car: 'pikku' }; });
  await drive(p, 'fi3'); assert.match(await text(p), /You beat A. Virtanen over the rally/); assert.match(await text(p), /Beat A. Virtanen\+500/);
  const credits = await p.evaluate(() => Save.d.credits); await drive(p, 'fi3');
  assert.equal(await p.evaluate(() => Save.d.credits), credits + 150 + (await p.evaluate(() => (G.run.hits || G.run.resets ? 0 : 100))), 'a second win pays only for the stage');
  const next = await p.evaluate(() => { const b = rallyBoard(COUNTRIES[0]); return { who: Grudge.state(Seasons.cur, 1).rival.name, near: b.rows[1].name }; });
  assert.equal(next.who, next.near, 'then whoever finished next to you');
  await reload(p); assert.ok(await p.evaluate(() => Grudge.state(Seasons.cur, 0).won && Grudge.wins() === 1));
});

gameTest('a season driven before the rivals changed keeps its results', async (open) => {
  const best = Object.fromEntries(['fi1', 'fi2', 'fi3'].map((id) => [id, { t: 50, splits: [1, 2], medal: 2, car: 'pikku' }]));
  const p = await open({ save: { v: 1, credits: 5, owned: { pikku: 1 }, car: 'pikku', paint: {}, best, paidMedal: {}, paidRally: {}, seen: {}, scoreV: 3, open: 2, seasons: [], tracks: [], set: { camV: 2 }, stats: {}, stamp: 5 } });
  const plain = () => p.evaluate(() => [Save.d.plain, +rivalTime(STAGE_BY_ID.fi1, 0).toFixed(2), +rivalTime(STAGE_BY_ID.it1, 1).toFixed(2), rallyOuts(Seasons.cur, 1).every((o) => o === 9), Grudge.state(Seasons.cur, 0)]);
  const before = await plain(); assert.deepEqual(before.slice(0, 2), [{ s1: 1 }, 46.71], 'the time this rival had before');
  assert.ok(before[3] && before[4] === null); await show(p, 'rivals'); assert.match(await text(p), /keeps its old rival times/); await show(p, 'rally', 0);
  await p.evaluate(() => Save.store()); await reload(p); assert.deepEqual(await plain(), before);
  await p.evaluate(() => Seasons.clear(Seasons.cur)); assert.ok(await p.evaluate(() => lively(Seasons.cur)), 'starting over brings the new ones');
});
