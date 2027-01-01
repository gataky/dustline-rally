import { gameTest, assert, PHONE, finish, fits, press, racing, show } from './helpers.mjs';

gameTest('upgrades and difficulty do not move the reference times', async (open) => {
  const p = await open();
  const times = () => p.evaluate(() => { const s = STAGE_BY_ID.fi1; return [parOf(s), botTime(s, 'pikku', 0.9).t, rivalTime(s, 0)]; }), plain = await times();
  await p.evaluate(() => { Save.d.credits = 2000; UI.show('garage'); });
  await press(p, 'tune', 'engine'); await press(p, 'tune', 'tyres');
  const r = await p.evaluate(() => ({ credits: Save.d.credits, tune: Save.d.tune.pikku, off: document.querySelectorAll('[data-a=tune]:disabled').length }));
  assert.deepEqual(r.tune, { engine: 1, tyres: 1 });
  assert.ok(r.credits >= 0 && r.credits < 2000 && r.off >= 1, 'paid for, and the next level costs too much');
  assert.deepEqual(await times(), plain);

  await p.evaluate(() => { Save.d.credits = 99999; UI.show('garage'); for (let i = 0; i < 9; i++) for (const q of PARTS) { const b = document.querySelector(`[data-a=tune][data-v=${q.id}]`); if (b) b.click(); } });
  assert.ok(await p.evaluate(() => PARTS.every((q) => Save.d.tune.pikku[q.id] === PART_MAX) && !!Save.d.goals.tuned), 'stops at the top level and reaches the goal');
  await p.evaluate(() => UI.startStage('fi1')); await racing(p);
  assert.ok(await p.evaluate(() => G.run.car.spec.power > CAR_BY_ID.pikku.power * 1.1 && !G.run.dmg), 'the car on the road has them');
  await finish(p);

  await show(p, 'rallies');
  const pace = {};
  for (const level of ['easy', 'normal', 'hard']) { await press(p, 'level', level); pace[level] = (await times())[2]; }
  assert.equal(pace.normal, plain[2]); assert.ok(pace.easy > pace.normal && pace.hard < pace.normal);
});

gameTest('menus fit phones', async (open) => {
  const p = await open({ viewport: PHONE });
  for (const s of ['rallies', 'garage', 'records', 'seasons']) { await show(p, s); assert.ok(await fits(p), s); }
  await p.setViewportSize({ width: 740, height: 360 }); await show(p, 'title'); await p.waitForTimeout(200);
  assert.ok(await p.evaluate(() => {
    const a = document.querySelector('.logo .plate').getBoundingClientRect(), b = document.querySelector('.tmenu .btn.go').getBoundingClientRect();
    return (a.right <= b.left || a.bottom <= b.top) && [...document.querySelectorAll('.tmenu button')].every((e) => e.getBoundingClientRect().bottom <= innerHeight);
  }), 'sideways: the title covers no buttons, and all are on the screen');
});
