'use strict';
// ---------- the rivals: strengths, retirements, and the one with a score to settle ----------
// RIVALS in 22_countries.js gives the names and their plain speed. A season somebody had already driven in before this
// was added keeps those plain rivals (Save.d.plain), so finished results never change.
// Everything here comes from the season and the stage, so a stage gives the same rival times however often it is driven.
const LADDER = [1.075, 1.09, 1.15, 1.23, 1.32, 1.42, 1.55]; // from the best on a surface to the worst, as a share of the reference time
// who is best on what, as places in RIVALS
const FAVOURITES = {
  gravel: [0, 3, 2, 4, 1, 5, 6], tarmac: [1, 6, 0, 3, 4, 2, 5], dirt: [2, 0, 5, 1, 3, 4, 6],
  snow: [3, 0, 4, 1, 6, 2, 5], mud: [4, 0, 3, 2, 1, 6, 5], sand: [5, 2, 0, 1, 6, 3, 4],
};
// swing: how much the times jump about. crash: chance of not finishing a rally. wet, dark, last: change in rain, after
// sunset and on a rally's last stage; less is quicker. gamble: fits the tyres nobody expects, more often than not
const NATURE = [
  { swing: 0.02, crash: 0.03, text: 'Quick everywhere, and hardly ever makes a mistake.', before: 'Just drive your own rally.', lost: 'Well driven. It will not happen twice.', won: 'As expected.' },
  { swing: 0.05, crash: 0.14, wet: 0.05, text: 'Brilliant in the dry. Hates the rain, and sometimes the scenery.', before: 'I hope you brought a fast car this time.', lost: 'My tyres. It was the tyres.', won: 'You were behind me? I did not notice.' },
  { swing: 0.02, crash: 0.02, last: -0.05, text: 'Starts calmly and flies on the last stage.', before: 'A rally is long. We will see at the end.', lost: 'You kept something for the end. Good.', won: 'The last stage is where it counts.' },
  { swing: 0.04, crash: 0.08, dark: -0.03, text: 'Likes the cold, and is quicker after dark.', before: 'I drive better when you cannot see me.', lost: 'Too much daylight.', won: 'You lifted. I did not.' },
  { swing: 0.04, crash: 0.08, wet: -0.03, text: 'Waits for rain. The muddier, the better.', before: 'Looks like rain to me.', lost: 'Too dry by half.', won: 'Lovely weather for it.' },
  { swing: 0.06, crash: 0.16, gamble: true, text: 'A gambler. Picks the tyres nobody expects.', before: 'I have a feeling about today.', lost: 'You win some.', won: 'I told you I had a feeling.' },
  { swing: 0.09, crash: 0.25, text: 'Flat out or in a ditch. Can win anything on a good day.', before: 'No brakes today.', lost: 'I saw the ditch too late.', won: 'See? No brakes.' },
];
const SURF_NAME = { gravel: 'gravel', tarmac: 'tarmac', dirt: 'red dirt', snow: 'snow', mud: 'mud', sand: 'sand' };
function aboutRival(i) {
  const on = (test) => Object.keys(FAVOURITES).filter((k) => test(FAVOURITES[k].indexOf(i))).map((k) => SURF_NAME[k]).join(', ').replace(/, ([^,]*)$/, ' and $1');
  const best = on((n) => n === 0), slow = on((n) => n >= 5);
  return NATURE[i].text + (best ? ' Best on ' + best + '.' : '') + (slow ? ' Slow on ' + slow + '.' : '');
}
const QUICKEST = 1.012; // no rival beats this share of the reference time on Normal in season 1
const GRUDGE_PAY = 500, MOST_OUT = 2;
const lively = (sn) => !sn || !(Save.d.plain || {})[sn.key];
const dice = (sn, ...n) => hashf(n[0] * 31 + (n[2] || 0), n[1] * 57 + 11, strSeed(sn ? sn.key : 'free'));

function rivalTime(stage, ri) {
  const r = RIVALS[ri], p = parOf(stage), sn = stage.season, home = r.flag === stage.country.id ? -0.025 : 0; // every driver has a home rally
  if (!lively(sn)) return p * (r.pace + (hashf(ri * 7 + 1, stage.no * 13 + 5, 99) - 0.5) * 0.05 + home) * paceOf(sn);
  const q = NATURE[ri], spot = FAVOURITES[stage.country.surf].indexOf(ri);
  let pace = LADDER[spot] + home + (hashf(ri * 7 + 1, stage.no * 13 + 5, 41) - 0.5) * 2 * q.swing;
  if (q.wet && stage.weather === 'rain') pace += q.wet;
  if (q.dark && (stage.tod === 'dusk' || stage.tod === 'night')) pace += q.dark;
  if (q.last && sn) pace += stage.si === 2 ? q.last : stage.si === 0 ? -q.last / 2 : 0;
  return p * Math.max(QUICKEST, pace) * paceOf(sn);
}
// where each rival goes off in a rally: the stage (0 to 2), or 9 for a driver who finishes
function rallyOuts(sn, ci) {
  const out = RIVALS.map(() => 9); if (!lively(sn)) return out;
  let n = 0;
  RIVALS.forEach((r, i) => { if (n < MOST_OUT && dice(sn, i, ci) < NATURE[i].crash) { out[i] = Math.floor(dice(sn, i, ci, 7) * 3); n++; } });
  return out;
}
const rivalOut = (stage, ri) => !!stage.season && rallyOuts(stage.season, stage.ci)[ri] <= stage.si;
// put rows in order and number them: those who are out come last
function rank(rows) {
  rows.sort((a, b) => (a.out ? 1 : 0) - (b.out ? 1 : 0) || a.t - b.t);
  rows.forEach((r, i) => { r.pos = i + 1; r.gap = r.out ? 0 : r.t - rows[0].t; });
  return rows;
}

// ----- the grudge match: one rival for each rally, to beat over its three stages -----
const Grudge = {
  // whoever finished next to you in the rally before, the quicker one if there is one. At home: the local driver
  pick(sn, ci) {
    const b = ci > 0 && rallyBoard(COUNTRIES[ci - 1], sn), me = b && b.complete ? b.rows.findIndex((r) => r.you) : -1;
    const near = me < 0 ? null : b.rows[me - 1] || (b.rows[me + 1] && !b.rows[me + 1].out ? b.rows[me + 1] : null);
    return near ? RIVALS.findIndex((r) => r.name === near.name) : Math.max(0, RIVALS.findIndex((r) => r.flag === COUNTRIES[ci].id));
  },
  of(sn, ci) {
    if (!lively(sn)) return null;
    const g = Save.d.grudge[rallyKey(COUNTRIES[ci], sn)];
    return g && RIVALS[g.r] ? g : { r: this.pick(sn, ci), won: 0 };
  },
  // how you stand against them: { r, rival, done, complete, gap (above 0: you are behind), out, won }
  state(sn, ci) {
    const g = this.of(sn, ci); if (!g) return null;
    const b = rallyBoard(COUNTRIES[ci], sn), s = { r: g.r, rival: RIVALS[g.r], nature: NATURE[g.r], won: !!g.won, done: b ? b.done : 0, complete: !!(b && b.complete) };
    if (b) { const you = b.rows.find((r) => r.you), them = b.rows.find((r) => r.name === s.rival.name); s.out = !!them.out; s.gap = s.out ? 0 : you.t - them.t; s.ahead = you.pos < them.pos; }
    return s;
  },
  // after a stage of the championship. Fixes who it is at the first stage, and pays once
  check(stage, add) {
    const sn = stage.season, key = rallyKey(stage.country, sn); if (!lively(sn)) return null;
    const g = Save.d.grudge[key] = this.of(sn, stage.ci), s = this.state(sn, stage.ci);
    if (s.complete && s.ahead && !g.won) { g.won = 1; s.just = s.won = true; add('Beat ' + s.rival.name, GRUDGE_PAY); }
    return s;
  },
  wins: () => Object.values(Save.d.grudge).filter((g) => g.won).length,
};
