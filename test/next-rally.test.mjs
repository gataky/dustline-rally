import { gameTest, assert, PHONE, drive, fits, press, racing, screenIs, show, text } from './helpers.mjs';

gameTest('the next country starts on its own screen, where the car can be changed', async (open) => {
  const p = await open({ viewport: PHONE });
  assert.ok(await p.$('.tmenu [data-a=drive][data-v=fi1]'), 'a new player with one car goes straight to the first stage');
  await p.evaluate(() => { for (const id of ['fi1', 'fi2']) Save.d.best[id] = { t: parOf(STAGE_BY_ID[id]), splits: [1, 2], medal: 3, car: 'pikku' }; Save.d.owned.volpe = 1; UI.show('title'); });
  assert.ok(await p.$('.tmenu [data-a=drive][data-v=fi3]'), 'within a country the next stage starts at once');
  await drive(p, 'fi2'); assert.match(await text(p), /Next stage/); assert.ok(await p.$('.acts [data-a=drive][data-v=fi3]'));

  await drive(p, 'fi3'); assert.match(await text(p), /Next rallyItaly/); await press(p, 'rally', '1'); await screenIs(p, 'rally');
  assert.match(await text(p), /Italy.*Pikku 1300.*Rally mode.*Classification/s); assert.ok(await fits(p));
  const top = (q) => p.evaluate((s) => document.querySelector(s).getBoundingClientRect().top, q);
  assert.ok(await top('.carpick') < await top('.about [data-a=event]') && await top('.about [data-a=event]') < await top('.stages'), 'on a phone the car and rally mode come first');

  await press(p, 'garage'); await press(p, 'gnext'); await press(p, 'gselect'); await p.click('.back'); await screenIs(p, 'rally'); assert.match(await text(p), /Italy.*Volpe GT/s);
  const first = await p.evaluate(() => stagesOf(COUNTRIES[1])[0].id);
  await press(p, 'drive', first); await racing(p); assert.deepEqual(await p.evaluate(() => [G.W.stage.id, G.run.car.spec.id]), [first, 'volpe']);

  await show(p, 'title'); await press(p, 'rally', '1'); await screenIs(p, 'rally'); assert.match(await text(p), /Italy/, 'Continue on the title screen does the same');
  await p.setViewportSize({ width: 1000, height: 800 }); assert.ok(await p.evaluate(() => document.querySelector('.carpick').getBoundingClientRect().left > document.querySelector('.stages').getBoundingClientRect().right), 'beside the stages on a wide screen');
});
