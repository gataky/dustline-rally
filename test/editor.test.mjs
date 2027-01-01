import { gameTest, assert, BUILT, PHONE, catchCopies, copied, download, finish, fits, openFile, press, racing, reload, show, text } from './helpers.mjs';

const ROAD = [99, 74, 98, 26, 104, 99, 84, 100, 36, 98, 105, 64, 16, 98, 99]; // bends, straights, a crest and a bridge
const pieces = (p) => p.evaluate(() => Save.d.draft.pieces);

gameTest('track editor: build, change, drive, keep, share and edit again', async (open) => {
  const p = await open({ viewport: PHONE }); await catchCopies(p);
  await press(p, 'tracks'); await press(p, 'editor'); assert.match(await text(p), /too short/); assert.ok(await fits(p));
  await press(p, 'edtab', 'straight'); await press(p, 'edadd', '99'); await press(p, 'edtab', 'bend'); await press(p, 'eddir', '1'); await press(p, 'edsev', '2'); await press(p, 'edadd', '73');
  assert.deepEqual(await pieces(p), [99, 73]); assert.match(await text(p), /2 of 2: Right 2, 90°/);
  await press(p, 'edmove', '-1'); await press(p, 'eddrop'); assert.deepEqual(await pieces(p), [73], 'Delete takes the piece at the cursor');
  await press(p, 'edundo'); assert.deepEqual(await pieces(p), [99, 73]);
  await press(p, 'edclear'); assert.equal((await pieces(p)).length, 2, 'Clear asks first'); await press(p, 'edclear');
  await p.evaluate((list) => { for (const n of list) UI.act('edadd', n); }, ROAD); assert.deepEqual(await pieces(p), ROAD);
  await reload(p); await p.evaluate(() => { Save.d.seen.help = 1; UI.act('editor'); }); assert.match(await text(p), /15 pieces/, 'the draft is kept'); assert.ok(await fits(p));
  // a tap on the map picks the piece there
  const spot = await p.evaluate(() => { const cv = document.getElementById('edmap'), c = Editor.check(Save.d.draft), i = c.tr.startI + Math.round((c.at[6] + c.at[7]) / 2), r = cv.getBoundingClientRect(); return [cv.view.x(c.tr.x[i]) * r.width / cv.width, cv.view.y(c.tr.y[i]) * r.height / cv.height]; });
  await p.click('#edmap', { position: { x: spot[0], y: spot[1] } }); assert.match(await text(p), /7 of 15/);

  await press(p, 'edtry'); await finish(p); const res = await text(p); assert.match(res, /Editor · /);
  await press(p, 'keep'); const mine = await p.evaluate(() => Save.d.tracks[0]);
  assert.ok(await p.evaluate((id) => !!Save.d.best[id] && !!Save.ghost(id), mine.id), 'the time came along'); assert.ok(await fits(p));
  await catchCopies(p); await press(p, 'share'); const message = await copied(p); assert.match(message, /Code: E/);
  const ghost = await download(p, () => press(p, 'sendghost'));

  await p.evaluate(() => { UI.act('editor'); UI.act('edclear'); UI.act('edclear'); UI.act('tracks'); });
  await press(p, 'edtrack'); assert.deepEqual(await pieces(p), ROAD, 'a kept track opens in the editor'); await press(p, 'edundo'); assert.deepEqual(await pieces(p), [], 'and Undo brings back the work before it');

  const q = await open({ url: BUILT, viewport: PHONE }); await press(q, 'tracks');
  await q.fill('#code', message); await q.keyboard.press('Enter'); await q.waitForFunction(() => Tracks.mine.length === 1);
  assert.deepEqual(await q.evaluate(() => Save.d.tracks[0]), mine, 'a friend gets the identical track');
  const r = await open(); await press(r, 'tracks'); await openFile(r, ghost.text); assert.match(await text(r), /Ghost ready/);
  await press(r, 'drive'); await racing(r); assert.ok(await r.evaluate(() => !!G.rival), 'and the ghost file brings the track too');
});

gameTest('track editor: roads that do not work are refused, with the place', async (open) => {
  const p = await open(); await p.evaluate(() => UI.act('editor'));
  const say = () => p.textContent('.edsay'), set = (list) => p.evaluate((l) => { UI.act('edclear'); UI.act('edclear'); for (const n of l) UI.act('edadd', n); }, list);
  await set([99, 74, 98, 74, 98, 74]); assert.equal((await pieces(p)).length, 6, 'a corner goes in although the run-out after it would hit the road'); assert.match(await say(), /run-out after the finish/); assert.ok(await p.isDisabled('#edtry'));
  await p.evaluate(() => { for (let i = 0; i < 9 && !/No room/.test(document.querySelector('.edsay').textContent); i++) UI.act('edadd', 99); });
  assert.match(await say(), /No room for that/); assert.ok(await p.evaluate(() => Editor.check(Save.d.draft).bad < 0), 'and it did not go in');
  // a piece put in earlier can push the rest into itself
  await p.evaluate(() => { const B = Editor.bend, d = Editor.fresh('fi'); d.pieces = [100, B(1, 4, 2), 98, B(1, 4, 2), 98, B(1, 4, 2), 100, 100]; window.c = Editor.check(d); });
  assert.ok(await p.evaluate(() => !c.ok && c.bad >= 5 && c.bad < 8 && /comes too close/.test(c.why)));
  const r = await p.evaluate(() => {
    const B = Editor.bend, F = (f) => 104 + ED_FEATURES.indexOf(f), d = Editor.fresh('fi'), out = [];
    d.pieces = [100, 100, 98, 100, 100, 100]; const real = botTime; window.botTime = (s, c, k) => ({ done: true, hits: 1, resets: 0, bad: 50 + 120, t: 9 }); out.push(Editor.tryOut(d)); window.botTime = real;
    // in every country a road with all its features can be driven, and comes back the same from its code
    for (const c of COUNTRIES) { const q = Editor.fresh(c.id); q.pieces = [99, B(1, 4, 2), 98, B(-1, 4, 2), 99, ...Editor.features(c.id).flatMap((f, i) => [F(f), B(i % 2 ? 1 : -1, 1, 5)]), 98]; const t = Editor.tryOut(q), got = t.row && Codes.read('x ' + t.row.code.toLowerCase().replace(/0/g, 'o')); out.push([c.id, !!t.row, !!got && JSON.stringify(Tracks.fromCode(got)) === JSON.stringify(t.row), !!got && Files.harmless(t.row)]); }
    return out;
  });
  assert.match(r[0].why, /hit something at piece 2 \(straight, 40 m\)/); assert.equal(r[0].bad, 1);
  for (const x of r.slice(1)) assert.deepEqual(x.slice(1), [true, true, true], x[0]);

  // codes with a typing mistake, and made-up ones
  const bad = await p.evaluate(() => { const d = Editor.fresh('fi'); d.pieces = [99, 74, 98, 26, 99, 100, 99]; const row = Editor.tryOut(d).row, code = row.code; let n = 0; for (let i = 1; i < code.length; i++) if (code[i] !== '-') for (const ch of 'A07Z') if (ch !== code[i]) { const got = Codes.read(code.slice(0, i) + ch + code.slice(i + 1)), t = got && Tracks.fromCode(got); if (t && t.script !== row.script) n++; } return [n, Codes.read('EVERYTHING-IS-FINE HERE'), Codes.read('E0000-00000-00000')]; });
  assert.ok(bad[0] === 0 && !bad[1] && !bad[2], JSON.stringify(bad));

  // another country drops what it does not have, and says so
  await p.evaluate(() => { UI.act('edclear'); UI.act('edclear'); for (const n of [99, 105, 99, 99]) UI.act('edadd', n); UI.act('edcountry', 'ke'); });
  assert.match(await say(), /1 piece does not exist in Kenya/); assert.deepEqual(await pieces(p), [99, 99, 99]);
  await press(p, 'edundo'); assert.deepEqual(await p.evaluate(() => [Save.d.draft.country, Save.d.draft.pieces.length]), ['fi', 4]);
  assert.ok(await p.evaluate(() => { const o = { save: JSON.parse(JSON.stringify(Save.d)) }, fine = !!Files.look(o); o.save.draft.pieces = ['<b>']; return fine && !Files.look(o); }), 'a draft in a progress file is checked');
});
