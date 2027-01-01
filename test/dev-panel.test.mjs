import { gameTest, assert, BUILT, PHONE, fits, press, racing, reload, screenIs, seasonsAre } from './helpers.mjs';

const dev = (p, what) => press(p, 'dev', what);

gameTest('developer panel: everything it does can be undone', async (open) => {
  const p = await open();
  await p.evaluate(() => { Save.d.credits = 42; Save.d.best.fi1 = { t: 99, splits: [30, 60], medal: 0, car: 'pikku' }; Save.setGhost('fi1', { data: 'REAL' }); Save.store(); });
  const save = () => p.evaluate(() => Object.assign({}, Save.d, { stamp: 0 })), real = await save();

  await p.keyboard.press('Backquote'); await screenIs(p, 'dev');
  await dev(p, 'rally'); assert.ok(await p.evaluate(() => rallyPos(COUNTRIES[0]) > 0 && Save.d.best.fi1.t === 99), 'finishes a rally and keeps the driven time');
  await dev(p, 'mid'); await dev(p, 'almost'); assert.ok(await p.evaluate(() => medalCount().drove === 20 && !Seasons.canStart() && [3, 4, 5].includes(rallyPos(COUNTRIES[2]))), 'all but one stage, mid-table');
  await p.keyboard.press('Backquote'); await screenIs(p, 'title');

  await p.evaluate(() => UI.startStage('jp3')); await racing(p); await p.keyboard.press('Escape'); await press(p, 'devopen');
  await p.click('.back'); assert.ok(await p.evaluate(() => UI.screen() === 'pause' && G.state === 'paused' && !G.attract), 'back to the paused stage');
  await press(p, 'settings'); await p.click('.back'); assert.equal(await p.evaluate(() => UI.screen()), 'pause');
  await press(p, 'devopen'); await dev(p, 'stage'); await screenIs(p, 'results');
  assert.ok(await p.evaluate(() => !!document.querySelector('[data-a=champ]') && !!Save.ghost('jp3') && Seasons.canStart()), 'finishing the stage gives a real result');

  await p.keyboard.press('Backquote'); await dev(p, 'next'); await seasonsAre(p, 2);
  await p.evaluate(() => Dev.open()); await dev(p, 'win'); await dev(p, 'season');
  assert.ok(await p.evaluate(() => seasonBoard().pos === 1 && seasonBoard().complete && Seasons.cur.n === 2), 'makes and wins the next season');
  await dev(p, 'clear'); assert.ok(await p.evaluate(() => medalCount().drove === 0 && medalCount(Seasons.list[0]).drove === 21), 'clears only the season on screen');
  await dev(p, 'credits'); await dev(p, 'cars'); assert.ok(await p.evaluate(() => Save.d.credits > 10000 && CARS.every((c) => Save.d.owned[c.id])));
  await dev(p, 'wx1'); assert.ok(await p.evaluate(() => { Rally.begin(Seasons.cur, 0); const all = [0, 1, 2].every((n) => Rally.plan(Save.d.event, n).comes); Rally.retire(); return all; }), 'the weather can be made to change'); await dev(p, 'wx0');
  await dev(p, 'auto1'); await p.evaluate(() => UI.startStage('fi1')); await racing(p);
  await p.waitForFunction(() => G.run.t > 2 && G.run.car.speed > 20); // the robot drives
  await p.evaluate(() => { while (G.run.state !== 'done') __dbg.sim(5); }); await screenIs(p, 'results');
  assert.notEqual(await p.evaluate(() => Save.ghost('fi1').data), 'REAL');

  await p.evaluate(() => Dev.open()); await dev(p, 'restore');
  assert.deepEqual(await save(), real, 'Restore brings the save back');
  assert.deepEqual(await p.evaluate(() => [Save.ghost('fi1').data, Seasons.list.length, !!G.auto, Object.keys(localStorage).sort()]), ['REAL', 1, false, ['dustline.ghost.fi1', 'dustline.save.v1']]);
  await reload(p); assert.equal(await p.evaluate(() => Save.d.credits), 42);
});

gameTest('developer panel: hidden in the built page until #dev', async (open) => {
  const p = await open({ url: BUILT, viewport: PHONE });
  assert.equal(await p.$('[data-a=devopen]'), null);
  await p.keyboard.press('Backquote'); assert.equal(await p.evaluate(() => UI.screen()), 'title');
  await p.evaluate(() => { location.hash = 'dev'; }); await press(p, 'devopen'); await dev(p, 'season');
  assert.ok(await fits(p));
});

gameTest('developer panel: with no room for a backup it changes nothing', async (open) => {
  const p = await open();
  const r = await p.evaluate(() => {
    Save.setGhost('fi1', { data: 'g'.repeat(1500000) }); Save.store();
    for (let size = 1500000; size > 10;) try { localStorage.setItem('fill' + Math.random(), 'y'.repeat(size)); } catch (e) { size = Math.floor(size / 2); }
    UI.show('dev'); document.querySelector('[data-v=credits]').click();
    return [Save.d.credits, !!Save.ghost('fi1')];
  });
  assert.deepEqual(r, [0, true]);
  assert.match(await p.textContent('#toast'), /No room/);
});
