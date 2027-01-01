import { gameTest, assert, PHONE, download, drive, finish, fits, openFile, press, racing, reload, show, text, withSeasonTwo } from './helpers.mjs';

const DAY = '2027-02-02T12:00:00';
const tracks = (p) => p.evaluate(() => UI.ACTIONS.tracks());
const data = (file) => JSON.parse(file.text.slice(file.text.indexOf('{')));

gameTest('ghost files: a friend races your run', async (open) => {
  const p = await open({ day: DAY }), q = await open({ day: DAY, viewport: PHONE });
  await withSeasonTwo(p);
  const send = () => download(p, () => press(p, 'sendghost'));
  await drive(p, await p.evaluate(() => Seasons.latest().stages[0].id)); const fromSeasonTwo = await send();
  assert.match(fromSeasonTwo.name, /^dustline ghost .*\.txt$/); assert.ok(fromSeasonTwo.text.length < 40000);
  await drive(p, 'fi1'); const fromSeasonOne = await send();
  await tracks(p); await press(p, 'workshop'); await press(p, 'make'); await p.waitForSelector('#tries');
  await p.click('#tries [data-a=drive]'); await finish(p); await press(p, 'keep'); const fromTrack = await send();
  const today = await p.evaluate(() => Tracks.today().id);
  await drive(p, today); const fromDaily = await send();

  const open_ = async (x, file) => { await tracks(x); await openFile(x, file.text); };
  await open_(q, fromSeasonOne); assert.match(await text(q), /Ghost ready/); assert.ok(await fits(q));
  await press(q, 'drive'); await racing(q);
  assert.ok(await q.evaluate(() => G.rival && G.rival.name === 'A friend' && !G.ghost), 'the friend is on the road');
  await finish(q); assert.match(await text(q), /quicker|You beat/);
  await open_(q, fromSeasonTwo); assert.match(await text(q), /season you do not have\. Its code is S/); await press(q, 'title');
  await open_(q, fromTrack); assert.ok(await q.evaluate(() => Tracks.mine.length === 1 && !!Files.friend(Tracks.mine[0].id)), 'a track ghost brings its track');
  await open_(q, fromDaily); assert.ok(await q.evaluate((id) => Tracks.today().id === id && !!Files.friend(id) && Tracks.mine.length === 1, today), 'a daily ghost is for the daily stage');
  await tracks(q); assert.ok(await fits(q));

  const later = await open({ day: '2027-03-03T12:00:00' });
  await open_(later, fromDaily); assert.match(await text(later), /another day/);
});

gameTest('damaged and hostile files are refused', async (open) => {
  const p = await open(); await withSeasonTwo(p); await drive(p, 'fi1');
  const ghost = await download(p, () => press(p, 'sendghost')), progress = { text: await p.evaluate(() => Files.progressFile().text) };
  const q = await open();
  const refused = async (from, file, harm) => {
    const o = data(file); harm(o);
    await from(); await openFile(q, JSON.stringify(o));
    assert.match(await text(q), /did not work|not added/, String(harm));
  };
  for (const harm of [
    (o) => { o.name = '<img src=x onerror=alert(1)>'; }, (o) => { o.data = '1,1,1|AAAA'; }, (o) => { o.car = 'ufo'; }, (o) => { o.t = -3; },
    (o) => { o.stage = '<b>'; }, (o) => { o.stage = 'zz9'; }, (o) => { o.splits = ['x']; },
  ]) await refused(() => tracks(q), ghost, harm);
  for (const harm of [
    (o) => { o.save.credits = '9'; }, (o) => { o.save.car = 'ufo'; }, (o) => { o.save.best = []; }, (o) => { o.save.v = 9; },
    (o) => { o.save.seasons[0].stages.pop(); }, (o) => { o.save.seasons[0].stages[0].script = 'x'; }, (o) => { o.save.seasons[0].stages[0].name = '<b>'; },
  ]) await refused(() => show(q, 'settings', 'title'), progress, harm);
  await tracks(q); await openFile(q, 'hello'); assert.match(await text(q), /did not work/);
  assert.ok(await q.evaluate(() => !Object.keys(Save.d.best).length && Seasons.list.length === 1), 'nothing changed');
});

gameTest('a progress file moves everything to another device', async (open) => {
  const p = await open(), q = await open({ viewport: PHONE });
  await withSeasonTwo(p); await drive(p, 'fi1');
  await p.evaluate(() => { Save.d.name = 'Ann'; Save.d.tune.pikku = { engine: 2 }; Save.d.levels.s1 = 'hard'; Save.store(); UI.show('settings', 'title'); });
  const file = await download(p, () => press(p, 'saveprogress'));
  await show(q, 'settings', 'title'); assert.ok(await fits(q));
  await openFile(q, file.text); assert.match(await text(q), /Replace progress/);
  assert.equal(await q.evaluate(() => Seasons.list.length), 1, 'nothing is replaced before the answer');
  await press(q, 'takeprogress');
  const all = (x) => x.evaluate(() => [Save.d.best, Save.d.seasons, Save.d.tracks, Save.d.credits, Save.d.name, Save.d.tune, Save.d.levels, Object.keys(localStorage).filter((k) => /ghost|friend/.test(k)).sort().map((k) => [k, localStorage[k]])]);
  const mine = await all(p);
  assert.deepEqual(await all(q), mine);
  await reload(q); assert.deepEqual(await all(q), mine, 'after a reload too');
  await q.evaluate(() => { Save.d.seen.help = 1; }); await drive(q, await q.evaluate(() => Seasons.latest().stages[0].id));
  assert.ok(await p.evaluate(() => Files.harmless(PLACES) && STAGES.every((s) => Files.harmless(s.name) && Files.harmless(s.blurb)) && Files.harmless(Save.d)), 'no stage name or text is refused by our own check');
});
