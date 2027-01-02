import { gameTest, assert, playwright, press, racing, show, text } from './helpers.mjs';

const input = (p) => p.evaluate(() => { const i = {}; UI.readInput(i); return { steer: +i.steer.toFixed(3), thr: i.thr, brk: i.brk, hb: i.hb }; });
const set = (p, o) => p.evaluate((q) => { Object.assign(Save.d.set, { auto: 1, swap: 0, pads: 1, steer: 'buttons' }, q); UI.refresh(); }, o);
const box = (p, id) => p.evaluate((i) => { const q = document.getElementById(i).getBoundingClientRect(); return { l: q.left, r: q.right, t: q.top, b: q.bottom, x: q.left + q.width / 2, y: q.top + q.height / 2 }; }, id);

// real touches: fingers({ 1: [x, y] }) says which fingers are on the glass now
async function hand(p) {
  const cdp = await p.context().newCDPSession(p); let down = {};
  return async (now) => {
    const points = (o) => Object.entries(o).map(([id, [x, y]]) => ({ id: +id, x, y }));
    const gone = Object.fromEntries(Object.entries(down).filter(([id]) => !now[id])), added = Object.keys(now).some((id) => !down[id]);
    if (Object.keys(gone).length) await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: points(gone) }); // the fingers that lift
    else await cdp.send('Input.dispatchTouchEvent', { type: added ? 'touchStart' : 'touchMove', touchPoints: points(now) });
    down = now;
    await p.evaluate(() => new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok)))); // moves arrive with the next frame
  };
}
const begin = async (p) => { await p.evaluate(() => { UI.setTouch(true); UI.startStage('fi1'); }); await racing(p); };

gameTest('driving buttons: near is enough, and a thumb slides from one to the next', async (open) => {
  const p = await open({ ...playwright.devices['Pixel 7'] }); await begin(p); const touch = await hand(p);
  const left = await box(p, 't-left'), right = await box(p, 't-right'), brake = await box(p, 't-brake'), hb = await box(p, 't-hb');
  const at = async (x, y) => { await touch({ 1: [x, y] }); const i = await input(p); await touch({}); return i; };

  assert.equal((await at(left.x, left.t - 60)).steer, -1, 'above the arrow'); assert.equal((await at(left.l + 2, left.b + 10)).steer, -1, 'under its corner');
  assert.equal((await at(left.r + 3, left.y)).steer, -1); assert.equal((await at(right.l - 3, right.y)).steer, 1, 'in the gap between them');
  assert.equal((await at(brake.l - 12, brake.y)).brk, 1, 'beside the brake'); assert.equal((await at(hb.x, hb.t - 50)).hb, true, 'above the handbrake');
  assert.deepEqual(await input(p), { steer: 0, thr: 1, brk: 0, hb: false }, 'nothing stays pressed');

  await touch({ 1: [right.x, right.y] }); await touch({ 1: [right.x, right.y], 2: [brake.x, brake.y] });
  assert.deepEqual(await input(p), { steer: 1, thr: 0, brk: 1, hb: false }, 'two thumbs'); assert.ok(await p.evaluate(() => document.getElementById('t-brake').classList.contains('on')));
  await touch({ 1: [left.x, left.y], 2: [hb.x, hb.y] }); let i = await input(p); assert.deepEqual([i.steer, i.brk, i.hb], [-1, 0, true], 'both slide');
  const edge = (brake.t + hb.b) / 2; await touch({ 1: [left.x, left.y], 2: [brake.x, edge + 2] }); assert.equal((await input(p)).hb, true, 'no flicker on the line between them');
  await touch({ 1: [left.x, left.y], 2: [brake.x, brake.y] }); assert.equal((await input(p)).brk, 1);
  await touch({ 2: [brake.x, brake.y] }); i = await input(p); assert.deepEqual([i.steer, i.brk], [0, 1], 'lifting one thumb keeps the other');

  await p.evaluate(() => UI.pause()); await touch({}); await press(p, 'resume'); assert.deepEqual(await input(p), { steer: 0, thr: 1, brk: 0, hb: false }, 'a pause lets go of everything');

  await set(p, { swap: 1, auto: 0 }); const gas = await box(p, 't-gas'), l2 = await box(p, 't-left'), r2 = await box(p, 't-right'); assert.ok(gas.r < l2.l && l2.r < r2.l, 'swapped: pedals left, arrows still in order');
  await touch({ 1: [gas.x, gas.y] }); await touch({ 1: [gas.x, gas.y], 2: [r2.x, r2.y] }); i = await input(p); assert.deepEqual([i.steer, i.thr], [1, 1]); await touch({});
});

gameTest('driving buttons: the thumb slider steers a little or a lot', async (open) => {
  const p = await open({ ...playwright.devices['Pixel 7'] }); await begin(p); const touch = await hand(p);
  await set(p, { steer: 'slide' });
  const zone = await box(p, 't-steer'), x = zone.x, y = zone.t + 60, to = async (dx) => { await touch({ 1: [x + dx, y] }); return (await input(p)).steer; };
  assert.equal(await to(0), 0, 'the middle is where the thumb lands'); assert.equal(await to(3), 0);
  const a = await to(15), b = await to(30), c = await to(54); assert.ok(a > 0 && a < b && b < c && c === 1, [a, b, c].join());
  await to(90); const back = await to(70); assert.ok(back < 1 && back > 0, 'past full lock, turning back works at once'); assert.ok(await to(-40) < 0);
  // a little less lock than full must never steer more than full, at any speed
  await touch({}); await touch({ 1: [x, y] }); await to(53);
  const [almost, full] = await p.evaluate(() => { const fast = { state: 'run', car: { speed: 240 } }, real = G.run, i = {}, f = { steer: 1 }; G.run = fast; UI.readInput(i); G.run = real; softenSteer(fast, f); return [i.steer, f.steer]; });
  assert.ok(almost > 0.6 && almost < full, [almost, full].join());
  await touch({}); assert.equal((await input(p)).steer, 0);
});

gameTest('driving buttons: every size and side fits every phone, and covers nothing', async (open) => {
  const p = await open({ engine: 'webkit', viewport: { width: 390, height: 844 } });
  await p.evaluate(() => { UI.setTouch(true); Rally.begin(Seasons.cur, 0); UI.startStage('fi1', { event: true }); }); await racing(p);
  for (const [width, height] of [[320, 568], [375, 667], [390, 844], [430, 932], [568, 320], [667, 375], [844, 390], [932, 430], [820, 1180]]) {
    await p.setViewportSize({ width, height }); await p.waitForFunction((w) => innerWidth === w, width);
    const bad = await p.evaluate(() => {
      const out = [], rect = (e) => e.getBoundingClientRect(), hit = (a, b, m) => a.left < b.right + m && a.right > b.left - m && a.top < b.bottom + m && a.bottom > b.top - m;
      for (const auto of [1, 0]) for (const swap of [0, 1]) for (const pads of [1, 1.2, 1.4]) for (const steer of ['buttons', 'slide']) {
        Object.assign(Save.d.set, { auto, swap, pads, steer }); UI.refresh();
        const all = [...document.querySelectorAll('.tb,#t-slide,#h-map,#h-pause,#h-reset,#h-tl,#h-tr,#h-dmg')].map((e) => [e, rect(e)]).filter((x) => x[1].width), say = (t) => out.push([auto, swap, pads, steer, t].join(' '));
        for (const [i, [e, q]] of all.entries()) {
          if (e.id.startsWith('t-')) { const z = rect(e.parentElement); if (q.left < z.left - 1 || q.right > z.right + 1 || q.top < z.top - 1 || q.bottom > z.bottom) say(e.id + ' is outside its zone'); if (Math.min(q.width, q.height) < 60) say(e.id + ' is small'); }
          for (const [o, r] of all.slice(i + 1)) if (hit(q, r, 0)) say(e.id + ' is over ' + o.id);
        }
        for (const z of document.querySelectorAll('.zone')) for (const id of ['h-pause', 'h-reset']) if (hit(rect(z), rect(document.getElementById(id)), 0)) say('a zone covers ' + id);
      }
      return out;
    });
    assert.deepEqual(bad, [], `${width} x ${height}`);
  }
  // the settings, from the pause screen
  await p.evaluate(() => { Object.assign(Save.d.set, { auto: 1, swap: 0, pads: 1, steer: 'buttons' }); UI.pause(); }); await press(p, 'settings');
  for (const [k, v] of [['pads', '1.4'], ['swap', '1'], ['steer', 'slide']]) await p.click(`[data-k=${k}][data-v="${v}"]`);
  assert.deepEqual(await p.evaluate(() => [Save.d.set.pads, Save.d.set.swap, Save.d.set.steer, document.getElementById('touch').className]), [1.4, 1, 'slide', 'auto swap slide']);
  await show(p, 'help', 'fi1'); assert.match(await text(p), /Right thumb.*slide/s);
  await p.evaluate(() => { Object.assign(Save.d.set, { pads: 'x', steer: 7 }); UI.refresh(); }); assert.equal(await p.evaluate(() => document.getElementById('touch').style.getPropertyValue('--k')), '1', 'odd values from a file do no harm');
  await p.evaluate(() => { UI.setTouch(false); UI.show('settings'); }); assert.equal(await p.$('[data-k=pads]'), null, 'only where there is a touch screen');
});
