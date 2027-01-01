import { gameTest, assert, PHONE, fits, press, racing, screenIs, show, text } from './helpers.mjs';

// drive a lesson with the robot, which never uses the handbrake, unless told to pull it in the hairpins
const lesson = async (p, id, pull) => {
  await p.evaluate((v) => UI.act('startlesson', v), id); await racing(p);
  await p.evaluate((h) => {
    if (h) { const watch = G.run.watch; G.run.watch = (run, inp) => watch(run, Object.assign({}, inp, { hb: true })); }
    for (let i = 0; i < 80 && G.run.state !== 'done'; i++) __dbg.sim(5);
  }, !!pull);
  await screenIs(p, 'lessonend');
};

gameTest('driving school: lessons, tips, prize money and the goal', async (open) => {
  const p = await open({ viewport: PHONE, help: false });
  await press(p, 'drive'); assert.match(await text(p), /How to drive/, 'a new player is told how to drive');
  await press(p, 'school'); assert.match(await text(p), /0 of 6 passed/); assert.ok(await fits(p));
  await press(p, 'lesson', 'school-brakes'); assert.match(await text(p), /hit nothing/); assert.ok(await fits(p));
  await press(p, 'startlesson'); await racing(p);
  await p.waitForFunction(() => /Gas all the way/.test(document.getElementById('h-coach').textContent) && !document.getElementById('h-coach').hidden);
  assert.ok(await p.evaluate(() => G.run.car.spec.id === 'pikku' && !G.run.tune));
  await p.keyboard.press('Escape'); await press(p, 'quit'); assert.equal(await p.evaluate(() => UI.screen()), 'school', 'leaving goes back to the school');

  await p.evaluate(() => { Save.d.owned.sabre = 1; Save.d.car = 'sabre'; Save.d.tune.pikku = { engine: 3 }; });
  await lesson(p, 'school-brakes'); assert.match(await text(p), /Lesson passed.*\+250 credits/s); assert.ok(await fits(p));
  assert.ok(await p.evaluate(() => G.run.car.spec.id === 'pikku' && G.run.car.spec.power === CAR_BY_ID.pikku.power), 'always the plain Pikku');
  await press(p, 'startlesson'); await racing(p); await p.evaluate(() => { for (let i = 0; i < 80 && G.run.state !== 'done'; i++) __dbg.sim(5); }); await screenIs(p, 'lessonend');
  assert.equal(await p.evaluate(() => Save.d.credits), 250, 'pays once');

  await lesson(p, 'school-hairpins'); assert.match(await text(p), /Not yet.*handbrake in none of the three/s, 'quick, but without the handbrake');
  assert.ok(await p.evaluate(() => !Save.d.school.hairpins));
  await lesson(p, 'school-hairpins', true); assert.match(await text(p), /Lesson passed/);
  for (const id of ['notes', 'crests', 'ice', 'test']) { await lesson(p, 'school-' + id); assert.match(await text(p), /Lesson passed/, id); }
  assert.match(await text(p), /Goal: Licence/);
  assert.deepEqual(await p.evaluate(() => [Save.d.credits, Save.d.stats.runs, Object.keys(Save.d.best).length]), [6 * 250 + 500, 0, 0], 'lessons are not part of the championship or the records');
});

gameTest('driving school: the targets fit the cars, and a careful driver can pass', async (open) => {
  const p = await open();
  const r = await p.evaluate(() => School.stages.map((s) => { const a = botTime(s, 'pikku', 0.9), b = botTime(s, 'pikku', 0.5); return { id: s.id, off: Math.abs(a.t - s.par), clean: !a.hits && !a.resets, slow: b.done && !b.hits && b.t < School.target(s), slowT: b.t, target: School.target(s) }; }));
  for (const x of r) { assert.ok(x.off < 0.011, x.id + ': the reference time in 71_school.js is out of date'); assert.ok(x.clean && x.slow, JSON.stringify(x)); }
});
