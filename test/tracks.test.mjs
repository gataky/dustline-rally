import { gameTest, assert, BUILT, PHONE, catchCopies, copied, fillSeason, finish, fits, newSeason, press, racing, reload, seasonsAre, show, text } from './helpers.mjs';

const enterCode = async (p, code) => { await p.fill('#code', code); await p.keyboard.press('Enter'); };

gameTest('workshop: make, drive, keep and share tracks', async (open) => {
  const p = await open(); await catchCopies(p);
  await press(p, 'tracks'); await press(p, 'workshop');
  await p.click('[data-k=country][data-v=jp]'); await p.click('[data-k=twisty][data-v="5"]');
  assert.equal(await p.getAttribute('[data-k=country].on', 'data-v'), 'jp');
  await press(p, 'make'); await p.waitForSelector('#tries');
  const first = await p.evaluate(() => Tracks.tries.map((s) => [s.id, s.name]));
  assert.deepEqual([0, 1].map((i) => new Set(first.map((x) => x[i])).size), [6, 6], 'six different tracks with different names');

  await p.click('#tries [data-a=drive]'); await finish(p);
  assert.ok(await p.evaluate(() => {
    const goals = GOALS.filter((g) => Save.d.goals[g.id]).reduce((n, g) => n + g.pay, 0);
    return Save.d.credits === goals && !!Save.d.best[Tracks.tries[0].id] && medalCount().drove === 0;
  }), 'a track pays nothing but goals, and is not part of the season');
  await press(p, 'keep');
  assert.ok(await p.evaluate(() => UI.screen() === 'tracks' && Tracks.mine.length === 1), 'kept from the results');
  await press(p, 'share');
  const message = await copied(p);
  assert.match(message, /Beat my .*Code: T/);
  const mine = await p.evaluate(() => Save.d.tracks[0]);

  await press(p, 'workshop'); await press(p, 'make');
  await p.waitForFunction((id) => Tracks.tries.length === 6 && Tracks.tries[0].id !== id, first[0][0]);
  await p.click('#tries [data-a=drive]'); await finish(p);
  const lost = await p.evaluate(() => Tracks.tries[0].id);
  await reload(p);
  assert.ok(await p.evaluate(([kept, gone]) => Save.d.best[kept] && Save.ghost(kept) && !Save.d.best[gone] && !localStorage['dustline.ghost.' + gone], [mine.id, lost]), 'after a reload only the kept track has a time and a ghost');

  // a friend, on a phone, pastes the whole message
  const q = await open({ url: BUILT, viewport: PHONE });
  await press(q, 'tracks');
  await q.fill('#code', 'nonsense p'); await q.keyboard.press('p');
  assert.equal(await q.evaluate(() => UI.screen()), 'tracks', 'typing P is not the Back key');
  await q.keyboard.press('Enter'); assert.match(await text(q), /typing mistake/);
  await enterCode(q, message); await q.waitForFunction(() => Tracks.mine.length === 1);
  assert.deepEqual(await q.evaluate(() => Save.d.tracks[0]), mine, 'the identical track');
  await enterCode(q, message); assert.equal(await q.evaluate(() => Tracks.mine.length), 1, 'the same code twice makes no copy');
  await press(q, 'workshop'); assert.ok(await fits(q));
  await q.evaluate(() => { document.querySelector('[data-a=make]').click(); setTimeout(() => document.querySelector('.back').click(), 30); });
  await q.waitForTimeout(2500);
  assert.ok(await q.evaluate(() => UI.screen() === 'tracks' && !Tracks.tries.length), 'leaving the workshop stops the work');
  await press(q, 'askdrop'); await press(q, 'drop');
  assert.ok(await q.evaluate(() => !Tracks.mine.length && !Save.d.tracks.length), 'deleted');
});

gameTest('a season code gives a friend the same season', async (open) => {
  const p = await open(), q = await open(); await catchCopies(p);
  await fillSeason(p); await newSeason(p); await press(p, 'share');
  const message = await copied(p);
  await p.evaluate(() => UI.ACTIONS.tracks()); await enterCode(p, message); assert.match(await text(p), /already have/);
  await q.evaluate(() => UI.ACTIONS.tracks()); await enterCode(q, message); assert.match(await text(q), /Finish season 1 first/);
  await fillSeason(q); await q.evaluate(() => UI.ACTIONS.tracks()); await enterCode(q, message); await seasonsAre(q, 2);
  const stages = (x) => x.evaluate(() => Save.d.seasons);
  assert.deepEqual(await stages(q), await stages(p));
});

gameTest('daily stage: pays once a day and counts the days in a row', async (open) => {
  const p = await open({ viewport: PHONE, day: '2027-01-05T12:00:00' });
  await press(p, 'daily');
  const id = await p.evaluate(() => Tracks.day.id);
  await press(p, 'drive'); await finish(p);
  const credits = await p.evaluate(() => Save.d.credits);
  assert.ok(credits >= 150 && await p.evaluate(() => !!Save.d.daily['2027-01-05']));
  await press(p, 'drive'); await finish(p);
  assert.equal(await p.evaluate(() => Save.d.credits), credits, 'a second run pays nothing');

  await p.clock.setFixedTime(new Date('2027-01-06T00:01:00')); await show(p, 'daily');
  assert.ok(await p.evaluate((old) => Tracks.day.id !== old && Tracks.streak() === 1 && !Save.d.best[old], id), 'a new day, a new stage');
  await press(p, 'drive'); await finish(p); assert.equal(await p.evaluate(() => Tracks.streak()), 2);
  await p.clock.setFixedTime(new Date('2027-01-08T12:00:00')); assert.equal(await p.evaluate(() => Tracks.streak()), 0, 'a missed day ends the streak');
  await p.evaluate(() => UI.startStage(Tracks.today().id)); await racing(p); await p.keyboard.press('Escape'); await press(p, 'quit');
  assert.equal(await p.evaluate(() => UI.screen()), 'daily', 'leaving the stage goes back to the daily stage');
  await p.evaluate(() => Save.reset());
  assert.ok(await p.evaluate(() => !Object.keys(localStorage).some((k) => /ghost/.test(k)) && !Object.keys(Save.d.daily).length && !Tracks.day), 'erasing clears it');
});
