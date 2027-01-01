import { gameTest, assert, PHONE, fits, racing } from './helpers.mjs';

gameTest('results show the gap to gold and to the rivals', async (open) => {
  const p = await open({ viewport: PHONE });
  await p.evaluate(() => UI.startStage('fi1')); await racing(p);
  // finish in a given time: gold is 47.40, and the quickest rival does 46.35
  const at = async (t) => {
    await p.evaluate((s) => { G.run.finishT = s; G.run.state = 'done'; UI.show('results', bankRun(G.run)); }, t);
    return [await p.textContent('.gap'), await p.textContent('.rtime .sub')];
  };
  let [line, chips] = await at(47);
  assert.equal(line, 'Gold time beaten by 0.40 s, 0.65 s behind A. Virtanen');
  assert.match(chips, /Gold medal.*P2 of 8/, 'gold in second place'); assert.ok(await fits(p));
  [line] = await at(46); assert.equal(line, 'Gold time beaten by 1.40 s, 0.35 s ahead of A. Virtanen');
  [line] = await at(50); assert.equal(line, '2.60 s off the gold time, 3.65 s behind A. Virtanen');
  [line, chips] = await at(99); assert.equal(line, '51.60 s off the gold time, 52.65 s behind A. Virtanen'); assert.match(chips, /P8 of 8/);
});
