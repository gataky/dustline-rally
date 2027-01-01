'use strict';
// ---------- track generator ----------
// Strings together bends, straights and features to suit a country, backs up whenever the road comes too close
// to itself, then has the robot driver complete the stage. Only stages it finishes without a hit or a rescue are
// offered. The same options and seed always give the same track.
// Used by new seasons (64_seasons.js) and by tools/gen.js.
const Gen = (() => {
// Lengths and features per 10,000 units of road, measured from the 21 original stages.
// car: the one whose robot-driver time is used as the reference time (skill 0.9 gives the original times exactly)
const LOOK = {
  fi: { car: 'pikku', jumps: 8, hairpins: 1.3, straight: 1.1, bend: 1.0, cross: ['b'], village: 0.6 },
  it: { car: 'pikku', jumps: 0, hairpins: 3.8, straight: 1.0, bend: 0.85, cross: ['b'], village: 1.5, town: ['w42 tcobble', 'ttarmac w46'] },
  ke: { car: 'volpe', jumps: 3, hairpins: 0.7, straight: 1.5, bend: 1.15, cross: ['g', 'f', 'g', 'f'], village: 0.8 },
  se: { car: 'volpe', jumps: 2, hairpins: 1, straight: 1.1, bend: 1.0, cross: ['b'], village: 0.8, ice: true },
  wa: { car: 'tundra', jumps: 1.7, hairpins: 1.8, straight: 0.8, bend: 0.85, cross: ['b', 'f'], village: 0.8, town: ['ttarmac w42', 'tmud w46'] },
  ma: { car: 'tundra', jumps: 2.5, hairpins: 1.3, straight: 1.1, bend: 1.0, cross: ['g', 'f'], village: 1.3, town: ['tdirt w44', 'tsand w54'] },
  jp: { car: 'kestrel', jumps: 0, hairpins: 3.8, straight: 0.8, bend: 0.85, cross: ['b'], village: 0.9 },
};
const LENGTHS = { short: 7300, medium: 9400, long: 11600 }; // the originals' first, second and third stages
const SKILL = 0.9;
const GAP = 120;   // closest the road may come to an earlier part of itself, centre to centre
const LEAD = 200, RUNOUT = 420; // the straights buildTrack adds before the start and after the finish

// ---------- road being built ----------
class Road {
  constructor() { this.x = [0]; this.y = [0]; this.a = -Math.PI / 2; this.tokens = []; this.straight(LEAD); }
  get length() { return (this.x.length - 1) * STEP - LEAD; }
  mark() { return [this.x.length, this.a, this.tokens.length]; }
  back(m) { this.x.length = this.y.length = m[0]; this.a = m[1]; this.tokens.length = m[2]; }
  // add one step; false if it comes too close to older road
  step(d) {
    const n = this.x.length, x = this.x[n - 1] + Math.cos(this.a) * d, y = this.y[n - 1] + Math.sin(this.a) * d;
    this.x.push(x); this.y.push(y);
    for (let i = 0; i < n - 100; i += 3) { const dx = this.x[i] - x, dy = this.y[i] - y; if (dx * dx + dy * dy < GAP * GAP) return false; }
    return true;
  }
  straight(len) { for (let i = Math.max(1, Math.round(len / STEP)); i > 0; i--) if (!this.step(STEP)) return false; return true; }
  arc(dir, deg, r) { // same arithmetic as buildTrack in 20_tracks.js
    const tot = deg * Math.PI / 180, n = Math.max(1, Math.round(tot * r / STEP)), da = dir * tot / n, ch = 2 * r * Math.sin(Math.abs(da) / 2);
    for (let i = 0; i < n; i++) { this.a += da / 2; const ok = this.step(ch); this.a += da / 2; if (!ok) return false; }
    return true;
  }
  // lay a piece, or leave the road as it was
  add(piece) {
    const m = this.mark();
    for (const t of piece.split(' ')) {
      const p = t.slice(1).split(',');
      const ok = t[0] === 's' ? this.straight(+p[0]) : t[0] === 'l' ? this.arc(-1, +p[0], +p[1]) : t[0] === 'r' ? this.arc(1, +p[0], +p[1]) : true;
      if (!ok) { this.back(m); return false; }
      this.tokens.push(t);
    }
    return true;
  }
}

// ---------- one track ----------
function makeScript(opt, seed) {
  const look = LOOK[opt.country];
  for (let attempt = 0; attempt < 40; attempt++) {
    const s = tryScript(opt, look, mulberry32((seed * 7919 + attempt * 104729 + (Object.keys(LOOK).indexOf(opt.country) + 1) * 15485863) >>> 0));
    if (s) return s;
  }
  return null;
}
function tryScript(opt, look, rnd) {
  const L = opt.length, tw = (opt.twisty - 3) / 2; // -1 open .. 1 tight
  const num = (a, b) => Math.round(a + rnd() * (b - a));
  const flip = () => (rnd() < 0.5 ? -1 : 1);
  const per = (n) => { const v = n * L / 10000; return Math.floor(v) + (rnd() < v % 1 ? 1 : 0); };
  const bend = (dir, deg, r) => (dir < 0 ? 'l' : 'r') + deg + ',' + r;
  const rad = (a, b) => Math.max(34, Math.round(num(a, b) * look.bend * (1 - tw * 0.18)));
  const st = (a, b) => 's' + Math.max(16, Math.round(num(a, b) * look.straight * (1 - tw * 0.4)));
  const road = new Road();
  // turn back toward the general direction of travel, so the stage goes somewhere
  const steer = () => {
    let off = (road.a + Math.PI / 2) % (Math.PI * 2); if (off > Math.PI) off -= Math.PI * 2; if (off < -Math.PI) off += Math.PI * 2;
    return rnd() < 0.5 + Math.min(0.42, Math.abs(off) * 0.27) ? (off > 0 ? -1 : 1) : (off > 0 ? 1 : -1);
  };

  const filler = {
    flick: () => { let d = steer(), t = []; for (let i = num(2, 4 + Math.round(tw)); i > 0; i--, d = -d) t.push(bend(d, num(33, 58), rad(88, 132))); return t.join(' ') + ' ' + st(16, 60); },
    sweep: () => bend(steer(), num(14, 68), rad(180, 345)) + ' ' + st(18, 68),
    corner: () => bend(steer(), num(60, 110), rad(50, 78)) + ' ' + st(25, 72),
    square: () => bend(steer(), num(82, 96), Math.max(37, num(37, 47))) + ' ' + st(35, 75),
    long: () => bend(steer(), num(100, 165), rad(125, 180)) + ' ' + st(20, 55),
    fast: () => st(130, 270) + ' ' + bend(steer(), num(15, 45), rad(200, 340)) + ' ' + st(20, 60),
  };
  const weights = [['flick', 3 + tw * 1.6], ['sweep', 3 - tw * 1.4], ['corner', 2.4 + tw * 1.2], ['square', 1.1 + tw * 0.8], ['long', 0.7], ['fast', 1.5 - tw * 1.2]].filter((w) => w[1] > 0);
  const total = weights.reduce((t, w) => t + w[1], 0);
  const pick = () => { let r = rnd() * total; for (const w of weights) { r -= w[1]; if (r <= 0) return filler[w[0]](); } return filler.sweep(); };

  const [townIn, townOut] = look.town || ['', ''];
  const feature = {
    jump: () => `s${num(75, 150)} j s${num(105, 230)}`,
    hairpin: () => `s${num(55, 110)} ${bend(steer(), num(140, 168), num(35, 43))} s${num(70, 110)}`,
    village: () => { const n = num(20, 26) * 10; return `s50 ${townIn} v${n} s${n} ${townOut}`.replace(/ +/g, ' ').trim(); },
    corners: () => { const d = steer(), n = num(26, 32) * 10; return `s50 ${townIn} v${n} s130 ${bend(d, 90, 42)} s80 ${bend(-d, 90, 42)} s110 ${townOut}`.replace(/ +/g, ' ').trim(); },
    crowd: () => `s50 x110 ${filler.corner()}`,
    b: () => 's50 s70 b s80', f: () => 's50 s70 f s80', g: () => `s${num(150, 180)} g s${num(150, 195)}`,
    ice: () => { const d = flip(); return `s50 tice w60 s${num(200, 260)} ${bend(d, num(38, 52), num(200, 230))} s160 ${bend(-d, num(38, 55), num(195, 220))} s200 tsnow w50`; },
    split: () => 'c',
  };
  // spread the features along the stage, then add bends between them
  const list = [];
  const put = (name, n) => { for (let i = 0; i < n; i++) list.push([name, (i + 0.2 + rnd() * 0.6) / n]); };
  put('jump', opt.jumps !== undefined ? opt.jumps : per(look.jumps));
  put('hairpin', opt.hairpins !== undefined ? opt.hairpins : per(look.hairpins));
  const towns = per(look.village), crossings = Math.max(1, per(1.5));
  for (let i = 0; i < towns; i++) list.push([look.town && opt.country === 'it' && rnd() < 0.5 ? 'corners' : 'village', (i + 0.25 + rnd() * 0.5) / towns]);
  for (let i = 0; i < crossings; i++) list.push([look.cross[(i + num(0, 3)) % look.cross.length], (i + 0.2 + rnd() * 0.6) / crossings]);
  if (!towns || rnd() < 0.4) list.push(['crowd', 0.3 + rnd() * 0.4]);
  if (look.ice && L > 8500 && rnd() < 0.6) list.push(['ice', 0.35 + rnd() * 0.4]);
  list.sort((a, b) => a[1] - b[1]);
  // checkpoints go in by distance, whatever else is happening
  const splits = [0.34, 0.68];

  if (!road.add('s120')) return null;
  const history = []; // where to go back to when boxed in
  let next = 0, sp = 0, stuck = 0;
  const end = `s${num(50, 110)}`;
  while (road.length < L - 90 || next < list.length) {
    if (road.length > L * 1.12 || stuck > 60) return null;
    const m = road.mark(), was = [next, sp];
    const at = road.length / L;
    let ok = false;
    if (sp < 2 && at >= splits[sp] - 0.005) { ok = road.add('c'); sp++; }
    else if (next < list.length && at >= list[next][1] * 0.94) {
      const name = list[next][0];
      for (let k = 0; k < 6 && !ok; k++) ok = road.add(feature[name]());
      if (ok) next++;
      // two features in a row get a bend between them when there is room
      if (ok) road.add(pick());
    } else for (let k = 0; k < 8 && !ok; k++) ok = road.add(pick());
    if (ok) history.push([m, was]);
    else {
      stuck++;
      let h = null; for (let k = num(2, 6); k > 0 && history.length; k--) h = history.pop();
      if (!h) return null;
      road.back(h[0]); [next, sp] = h[1];
    }
  }
  if (sp < 2 || !road.add(end)) return null;
  const script = road.tokens.join(' ');
  return road.straight(RUNOUT) ? script : null; // the run-out has to fit too
}

// ---------- checks ----------
const drive = (stage, carId) => botTime(stage, carId, SKILL);
// base: the stage the track is for, or a function giving it for the seed that was used. Its id places the scenery
// and its weather changes the grip, so both count.
function makeTrack(opt, seed, base) {
  const car = LOOK[opt.country].car;
  for (let k = 0; k < 12; k++) {
    const used = seed + k * 1000003, script = makeScript(opt, used);
    if (!script) continue;
    const on = typeof base === 'function' ? base(used) : base, stage = Object.assign({}, on, { script }), r = drive(stage, car);
    if (!r.done || r.hits || r.resets) continue;
    // the car every player starts with has to manage it as well
    if (car !== 'pikku') { const p = drive(stage, 'pikku'); if (!p.done || p.resets) continue; }
    return { seed, script, time: Math.round(r.t * 100) / 100, tr: buildTrack(script, on.country.surf, on.country.width) };
  }
  return null;
}
function describe(tr) {
  const n = (t) => tr.marks.filter((m) => m.t === t).length, z = (t) => tr.zones.filter((m) => m.t === t).length;
  const out = [], say = (k, one, many) => { if (k) out.push(k + ' ' + (k > 1 ? many : one)); };
  say(tr.arcs.length, 'bend', 'bends'); say(tr.notes.filter((q) => q.hp).length, 'hairpin', 'hairpins'); say(n('jump'), 'jump', 'jumps');
  say(n('bridge') + n('gorge'), 'bridge', 'bridges'); say(n('ford'), 'ford', 'fords'); say(z('village'), 'village', 'villages');
  return out.join(', ');
}
return { LOOK, LENGTHS, drive, makeScript, makeTrack, describe };
})();
