import { gameTest, assert, PHONE, finish, fits, press, racing, reload, show, text } from './helpers.mjs';

gameTest('rally mode from start to finish', async (open) => {
  const p = await open();
  await show(p, 'rally', 0); await press(p, 'event'); await press(p, 'beginevent'); await press(p, 'runevent'); await racing(p);
  assert.ok(await p.evaluate(() => !document.getElementById('h-dmg').hidden && Save.d.event.started));
  await p.evaluate(() => { const a = G.run.car.a; hurtCar(G.run, 200, -Math.cos(a), -Math.sin(a), FX); hurtCar(G.run, 285, -Math.sin(a), Math.cos(a), FX); });
  const d = await p.evaluate(() => ({ ...G.run.dmg, slower: G.run.car.spec.power < CAR_BY_ID.pikku.power }));
  assert.ok(d.engine > 0.3 && d.chassis > 0.3 && d.tyres === 0 && d.pull !== 0 && d.slower, 'the nose holds the engine and the side the steering');

  await p.keyboard.press('Escape'); assert.equal(await p.$('[data-a=restart]'), null, 'no second try');
  await press(p, 'quit'); assert.match(await text(p), /left SS1/);
  await reload(p); await p.evaluate(() => { Save.d.seen.help = 1; UI.show('rally', 0); });
  await press(p, 'event'); await press(p, 'runevent'); await finish(p);
  assert.deepEqual(await p.evaluate(() => [Save.d.event.late, Save.d.event.times.length]), [30, 1], 'starting again costs 30 seconds');

  await p.evaluate(() => { Save.d.event.dmg = { engine: 0.9, chassis: 0.3, tyres: 0.5, pull: 0.05 }; }); await press(p, 'event');
  const t = await text(p);
  for (const words of [/Engine: 90% damaged/, /32% less power, 11% lower top speed\. Cuts out/, /Steering: 30% damaged/, /Pulls to the right/, /Tyres: 50% damaged/, /11% less grip/]) assert.match(t, words);
  for (const part of ['engine', 'chassis', 'tyres', 'engine']) await press(p, 'repair', part);
  const e = await p.evaluate(() => Save.d.event);
  assert.ok(Math.abs(e.dmg.engine - 0.2) < 1e-6 && e.dmg.chassis === 0 && e.dmg.pull === 0);
  assert.deepEqual([e.free, e.late], [0, 40], 'three free repairs, then 10 seconds each');
  await p.setViewportSize(PHONE); assert.ok(await fits(p)); await p.setViewportSize({ width: 1000, height: 800 });

  await press(p, 'runevent'); await racing(p);
  assert.ok(await p.evaluate(() => Math.abs(G.run.dmg.engine - 0.2) < 1e-6), 'damage carries over');
  await p.keyboard.press('r'); await p.waitForFunction(() => G.run.resets === 1); await finish(p);
  await press(p, 'event'); await press(p, 'runevent'); await finish(p);
  assert.ok(await p.evaluate(() => !Save.d.event && Object.keys(Save.d.events).length === 1 && !!Save.d.goals.event), 'finished and recorded');
  await press(p, 'eventend'); assert.match(await p.textContent('.rtime .big'), /\d:\d\d/);
  await press(p, 'rally'); assert.match(await text(p), /Best: P/);

  await press(p, 'event'); await press(p, 'beginevent'); await press(p, 'runevent'); await racing(p); await p.keyboard.press('Escape'); await press(p, 'quit');
  await press(p, 'retire'); assert.ok(await p.evaluate(() => !!Save.d.event), 'retiring asks first');
  await press(p, 'retire'); assert.ok(await p.evaluate(() => !Save.d.event && UI.screen() === 'rally'));
  await p.evaluate(() => UI.startStage('fi1')); await racing(p);
  assert.ok(await p.evaluate(() => !G.run.dmg && document.getElementById('h-dmg').hidden), 'normal stages have no damage');
});

gameTest('a wrecked engine cuts out, but the car always finishes', async (open) => {
  const p = await open();
  const run = (engine) => p.evaluate((v) => {
    const r = makeRun(buildWorld(STAGE_BY_ID.fi2), 'pikku', 0), inp = { steer: 0, thr: 0, brk: 0, hb: false };
    fitCar(r, null, { engine: v, chassis: 0, tyres: 0, pull: 0 });
    let cuts = 0, was = false;
    for (let n = 0; r.state !== 'done' && n < 120 * 300; n++) { botDrive(r, 0.9, inp); stepRun(r, inp, null); if (r.car.cut && !was) cuts++; was = r.car.cut; }
    return { done: r.state === 'done', t: r.finishT, cuts };
  }, engine);
  const [sound, some, bad, wreck] = [await run(0), await run(0.6), await run(0.75), await run(1)];
  assert.deepEqual([sound.cuts, some.cuts], [0, 0], 'never up to 60%');
  assert.ok(bad.cuts > 2 && wreck.cuts > bad.cuts, 'more often when worse');
  assert.ok([sound, some, bad, wreck].every((r) => r.done) && wreck.t > some.t && some.t > sound.t);
  assert.deepEqual(await run(1), wreck, 'the same every time');

  await p.evaluate(() => { Rally.begin(Seasons.cur, 0); UI.ACTIONS.runevent(); }); await racing(p);
  await p.evaluate(() => { G.run.dmg.engine = 1; fitCar(G.run, null, G.run.dmg); G.auto = 0.9; G.run.count = 0; });
  await p.waitForFunction(() => G.run.cuts && G.run.cuts.n > 0 && /cutting out/.test(document.getElementById('toast').textContent));
  assert.deepEqual(await p.$$eval('#h-dmg b', (b) => b.slice(0, 2).map((x) => x.style.width)), ['100%', '0%'], 'the bars show damage');
});
