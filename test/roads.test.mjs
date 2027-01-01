// Share codes and the daily stage only work while the game keeps making the same roads from them, and medal times only
// make sense while the cars drive as they did when the times were set. Nothing else would notice if that changed.
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { gameTest, assert, fillSeason, newSeason, root, seasonsAre } from './helpers.mjs';

const FILE = root + 'test/known-roads.json';
const known = () => JSON.parse(readFileSync(FILE, 'utf8'));
const HELP = 'The generator makes different roads now, so codes people have shared stop working. If that is meant, run: UPDATE_ROADS=1 npm test';

gameTest('old share codes and daily stages still give the same roads', async (open) => {
  const p = await open();
  const plain = (q) => ({ id: q.id, name: q.name, script: q.script, par: q.par, tod: q.tod, weather: q.weather });
  if (process.env.UPDATE_ROADS) {
    const fresh = await p.evaluate(() => ({
      codes: COUNTRIES.map((c, i) => Tracks.make({ country: c.id, length: i % 4, twisty: 1 + i % 5, jumps: [null, 0, 8][i % 3], hairpins: [null, 6, 0][i % 3], tod: null }, 1000 + i * 7919)).map((r) => ({ code: r.code, row: r })),
      days: ['2026-12-31', '2027-01-05', '2027-03-14', '2027-07-01', '2028-02-29'].map((date) => ({ date, row: Tracks.daily(date) })),
    }));
    for (const x of fresh.codes.concat(fresh.days)) x.row = plain(x.row);
    writeFileSync(FILE, JSON.stringify(fresh, null, 1) + '\n');
  }
  const { codes, days } = known();
  const now = await p.evaluate(([c, d]) => ({ codes: c.map((code) => Tracks.fromCode(Codes.read('Beat my time! Code: ' + code.toLowerCase() + '.'))), days: d.map((date) => Tracks.daily(date)) }), [codes.map((x) => x.code), days.map((x) => x.date)]);
  const same = (got, want, what) => {
    assert.ok(got, `${what} gives no road. ${HELP}`);
    const { par, ...rest } = plain(got), { par: wanted, ...others } = want;
    assert.deepEqual(rest, others, `${what} gives another road. ${HELP}`);
    assert.ok(Math.abs(par - wanted) < 0.011, `${what}: the reference time went from ${wanted} to ${par}. ${HELP}`);
  };
  codes.forEach((x, i) => same(now.codes[i], x.row, 'code ' + x.code));
  days.forEach((x, i) => same(now.days[i], x.row, 'the daily stage of ' + x.date));

  const wrong = await p.evaluate((code) => {
    const bad = [];
    for (let i = 1; i < code.length; i++) if (code[i] !== '-') for (const ch of Codes.ABC) if (ch !== code[i]) { const q = Codes.read(code.slice(0, i) + ch + code.slice(i + 1)); if (q && Tracks.fromCode(q)) bad.push(i + ch); }
    return bad;
  }, codes[0].code);
  assert.ok(wrong.length <= 3, 'codes with one wrong character are refused, all but a rare one (of 434): ' + wrong);
});

gameTest('an old season code still gives the same 21 stages', async (open) => {
  const p = await open(), file = root + 'test/season2.json';
  if (process.env.UPDATE_ROADS) { await fillSeason(p); await newSeason(p); writeFileSync(file, JSON.stringify(await p.evaluate(() => Save.d.seasons))); return; }
  const old = JSON.parse(readFileSync(file, 'utf8'));
  const code = await p.evaluate((rows) => { Seasons.sync(rows); const c = Codes.season(Seasons.latest()); Seasons.sync([]); return c; }, old);
  await fillSeason(p);
  await p.evaluate((c) => { UI.ACTIONS.tracks(); document.getElementById('code').value = c; }, code);
  await p.press('#code', 'Enter'); await seasonsAre(p, 2);
  assert.deepEqual(await p.evaluate(() => Save.d.seasons), old, HELP);
});

gameTest('the cars still drive as they did when the reference times were set', async (open) => {
  const p = await open();
  const moved = await p.evaluate(() => STAGES.map((s) => { const r = Gen.drive(s, Gen.LOOK[s.country.id].car); return { id: s.id, was: PARS[s.id], now: r.done ? Math.round(r.t * 100) / 100 : null }; }).filter((x) => x.now === null || Math.abs(x.now - x.was) > 0.011));
  assert.deepEqual(moved, [], 'The handling changed, so medal times no longer fit. If that is meant, run: node tools/gen.js --retime all');
});

gameTest('the track tool still runs', async () => {
  const out = execFileSync(process.execPath, ['tools/gen.js', '--country', 'fi', '--seed', '12', '--count', '1'], { cwd: root, encoding: 'utf8' });
  assert.match(out, /^Track/m);
});
