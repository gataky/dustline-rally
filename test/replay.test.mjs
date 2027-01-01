import { gameTest, assert, PHONE, drive, finish, fits, press, racing, show, text } from './helpers.mjs';

// a stand-in for the browser's "keep the screen on"
const fakeWakeLock = () => {
  window.locks = [];
  const request = async () => { const l = new EventTarget(); l.on = true; l.release = async () => { l.on = false; l.dispatchEvent(new Event('release')); }; window.locks.push(l); return l; };
  Object.defineProperty(navigator, 'wakeLock', { value: { request }, configurable: true });
};
const locked = (p, n) => p.waitForFunction((k) => window.locks.filter((l) => l.on).length === k, n);

gameTest('the screen stays on while driving, and only then', async (open) => {
  const p = await open({ init: fakeWakeLock });
  await p.evaluate(() => UI.startStage('fi1')); await racing(p); await locked(p, 1);
  await p.keyboard.press('Escape'); await locked(p, 0);
  await p.keyboard.press('Escape'); await locked(p, 1);
  const n = await p.evaluate(() => { locks.at(-1).release(); return locks.length; });
  await p.waitForFunction((k) => locks.length === k + 1, n); await locked(p, 1); // asked for again when the browser let go
  await finish(p); await locked(p, 0);
});

gameTest('replays', async (open) => {
  const p = await open(); await drive(p, 'fi1');
  const state = () => p.evaluate(() => [Save.d.best.fi1.t, Save.d.stats.runs, Save.d.credits]), was = await state();
  const replaying = () => p.waitForFunction(() => G.state === 'replay' && G.replay.t > 1.5 && G.run.car.speed > 40);
  await press(p, 'watch'); await replaying();
  await press(p, 'rpause'); const t = await p.evaluate(() => G.replay.t); await p.waitForTimeout(300); assert.equal(await p.evaluate(() => G.replay.t), t, 'paused');
  await press(p, 'rpause'); await press(p, 'rspeed'); await press(p, 'rspeed'); assert.equal(await p.evaluate(() => G.replay.speed), 4);
  const off = await p.evaluate(() => {
    const r = G.replay.rec, now = G.replay.t; let worst = 0; G.replay.speed = 1;
    for (let i = 10; i < r.length / 3 - 2; i++) { G.replay.t = i / 10 + 1e-6; stepReplay(1e-6); worst = Math.max(worst, Math.hypot(G.run.car.x - r[i * 3] / 2, G.run.car.y - r[i * 3 + 1] / 2)); }
    G.replay.t = now; G.replay.speed = 4; return worst;
  });
  assert.ok(off < 0.1, 'goes through every recorded point');
  await p.waitForFunction(() => G.replay.over); assert.match(await text(p), /Again/);
  assert.deepEqual(await state(), was, 'watching changes nothing');
  await press(p, 'rpause'); assert.ok(await p.evaluate(() => !G.replay.over && !G.replay.paused), 'Again starts over');
  await p.keyboard.press('Escape'); await p.waitForFunction(() => UI.screen() === 'rally' && G.state === 'attract' && !G.replay);

  await p.setViewportSize(PHONE); await show(p, 'rally', 0); assert.ok(await fits(p));
  await press(p, 'watch', 'fi1'); await replaying(); await press(p, 'endreplay');
  await p.evaluate(() => UI.ACTIONS.records());
  assert.ok(await p.evaluate(() => Save.d.stats.runs === 1 && Save.d.stats.top > 0 && !!Save.d.goals.first), 'the totals count');
});
