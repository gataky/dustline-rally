#!/usr/bin/env node
// Track generator for Dustline Rally. Run "node tools/gen.js --help" for the options.
//
// It strings together bends, straights and features to suit a country, backs up whenever the road
// comes too close to itself, then has the game's own robot driver complete the stage. Only stages
// it finishes without a hit or a rescue are offered. The same options and seed always give the same track.
'use strict';
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const srcFile = (f) => path.join(ROOT, 'src', f);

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
const LEAD = 200, RUNOUT = 420, STEP = 4; // the straights the game adds before the start and after the finish

const HELP = `Make new stages for Dustline Rally.

  node tools/gen.js --country fi                 six Finnish tracks to compare
  node tools/gen.js --country jp --twisty 5      as twisty as it gets
  node tools/gen.js --country fi --seed 12 --save fi1
                                                 put track 12 in the game as stage fi1

Options
  --country   ${Object.keys(LOOK).join(', ')}
  --length    short, medium, long, or a number of units from 3000 to 20000 (default medium)
  --twisty    1 (fast and open) to 5 (tight and busy), default 3
  --jumps     how many jumps      (default: typical for the country)
  --hairpins  how many hairpins   (default: typical for the country)
  --count     how many tracks to make, 1 to 24 (default 6)
  --seed      number of the first track (default: random). The same seed and options repeat a track.
  --save ID   replace a stage, such as fi1, with the track for --seed, and update its reference time
  --retime ID recalculate the reference time of a stage you edited by hand, or "all"

Maps of the tracks are written to dist/tracks.html.`;

function fail(msg) { console.error('Error: ' + msg); process.exit(1); }

// ---------- options ----------
function readArgs(argv) {
  const o = {}, known = ['country', 'length', 'twisty', 'jumps', 'hairpins', 'count', 'seed', 'save', 'retime'];
  for (let i = 0; i < argv.length; i++) {
    const m = /^--([a-z]+)(?:=(.*))?$/.exec(argv[i]);
    if (!m) fail(`did not understand "${argv[i]}". Try --help.`);
    if (m[1] === 'help') { console.log(HELP); process.exit(0); }
    if (!known.includes(m[1])) fail(`there is no option --${m[1]}. Try --help.`);
    const v = m[2] !== undefined ? m[2] : argv[++i];
    if (v === undefined || v === '' || v.startsWith('--')) fail(`--${m[1]} needs a value.`);
    o[m[1]] = v;
  }
  return o;
}
function whole(o, key, lo, hi, dflt) {
  if (o[key] === undefined) return dflt;
  const n = Number(o[key]);
  if (!Number.isInteger(n) || n < lo || n > hi) fail(`--${key} must be a whole number from ${lo} to ${hi}.`);
  return n;
}

// ---------- the game's own code, run without a screen ----------
function loadGame() {
  const files = ['00_util.js', '10_vox.js', '11_cars.js', '12_stack.js', '13_models.js', '20_tracks.js', '21_scripts.js', '22_countries.js', '23_pars.js', '30_world.js', '40_sim.js'];
  const code = files.map((f) => fs.readFileSync(srcFile(f), 'utf8')).join('\n');
  const ctx = { createImageData: (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }), putImageData() {} };
  const doc = { createElement: () => ({ getContext: () => ctx }) }; // models draw to a canvas nobody looks at
  return new Function('document', code + '\nreturn { STAGES, STAGE_BY_ID, COUNTRIES, PARS, SURFS, CARS, buildTrack, botTime, mulberry32 };')(doc);
}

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
function makeScript(opt, seed, mulberry32) {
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
function drive(game, id, script, carId) {
  const base = game.STAGE_BY_ID[id];
  return game.botTime(Object.assign({}, base, { script }), carId, SKILL);
}
function makeTrack(game, opt, seed) {
  const id = opt.country + (opt.length < 8400 ? 1 : opt.length < 10500 ? 2 : 3);
  for (let k = 0; k < 12; k++) {
    const script = makeScript(opt, seed + k * 1000003, game.mulberry32);
    if (!script) continue;
    const r = drive(game, id, script, LOOK[opt.country].car);
    if (!r.done || r.hits || r.resets) continue;
    // the car every player starts with has to manage it as well
    if (LOOK[opt.country].car !== 'pikku') { const p = drive(game, id, script, 'pikku'); if (!p.done || p.resets) continue; }
    return { seed, script, time: Math.round(r.t * 100) / 100, tr: trackOf(game, opt.country, script) };
  }
  return null;
}
function trackOf(game, country, script) { const c = game.COUNTRIES.find((q) => q.id === country); return game.buildTrack(script, c.surf, c.width); }
function describe(tr) {
  const n = (t) => tr.marks.filter((m) => m.t === t).length, z = (t) => tr.zones.filter((m) => m.t === t).length;
  const out = [], say = (k, one, many) => { if (k) out.push(k + ' ' + (k > 1 ? many : one)); };
  say(tr.arcs.length, 'bend', 'bends'); say(tr.notes.filter((q) => q.hp).length, 'hairpin', 'hairpins'); say(n('jump'), 'jump', 'jumps');
  say(n('bridge') + n('gorge'), 'bridge', 'bridges'); say(n('ford'), 'ford', 'fords'); say(z('village'), 'village', 'villages');
  return out.join(', ');
}
const clock = (t) => Math.floor(t / 60) + ':' + (t % 60).toFixed(2).padStart(5, '0');

// ---------- maps ----------
const SURF_COL = { tarmac: '#8d93a3', gravel: '#c2a878', dirt: '#cf7440', sand: '#e6c27c', snow: '#ffffff', ice: '#6fc3f2', mud: '#a07a52', cobble: '#d9a7c7' };
function mapSvg(game, tr) {
  const [x0, y0, x1, y1] = tr.bbox, w = x1 - x0, h = y1 - y0, pad = Math.max(w, h) * 0.06, u = Math.max(w, h) / 100;
  const f = (v) => v.toFixed(0), pt = (i) => f(tr.x[i]) + ' ' + f(tr.y[i]);
  let body = '';
  for (let i = tr.startI; i < tr.finishI;) {
    let j = i; const s = tr.surf[i]; while (j < tr.finishI && tr.surf[j] === s) j++;
    let d = 'M' + pt(i); for (let k = i + 2; k < j; k += 2) d += 'L' + pt(k); d += 'L' + pt(j);
    body += `<path d="${d}" fill="none" stroke="${SURF_COL[game.SURFS[s].key] || '#fff'}" stroke-width="${f(u * 1.7)}" stroke-linejoin="round" stroke-linecap="round"/>`;
    i = j;
  }
  const dot = (i, c, r) => `<circle cx="${f(tr.x[i])}" cy="${f(tr.y[i])}" r="${f(u * r)}" fill="${c}" stroke="#11131a" stroke-width="${f(u * 0.4)}"/>`;
  const col = { jump: '#ff5a1f', split: '#ffd23f', bridge: '#b98cff', gorge: '#b98cff', ford: '#3d8bff' };
  for (const m of tr.marks) if (col[m.t]) body += dot(m.i, col[m.t], 1.5);
  body += dot(tr.startI, '#46d98a', 2.4) + dot(tr.finishI, '#ff5a5a', 2.4);
  return `<svg viewBox="${f(x0 - pad)} ${f(y0 - pad)} ${f(w + pad * 2)} ${f(h + pad * 2)}" role="img" aria-label="Track map">${body}</svg>`;
}
function writeMaps(game, opt, tracks, flags) {
  const c = game.COUNTRIES.find((q) => q.id === opt.country), used = new Set();
  for (const t of tracks) for (let i = t.tr.startI; i < t.tr.finishI; i++) used.add(game.SURFS[t.tr.surf[i]].key);
  const key = [['#46d98a', 'Start'], ['#ff5a5a', 'Finish'], ['#ffd23f', 'Checkpoint'], ['#ff5a1f', 'Jump'], ['#b98cff', 'Bridge'], ['#3d8bff', 'Ford']].map((k) => `<li><i style="background:${k[0]}"></i>${k[1]}</li>`)
    .concat([...used].map((k) => `<li><i class="r" style="background:${SURF_COL[k]}"></i>${game.SURFS.find((s) => s.key === k).name}</li>`)).join('');
  const cards = tracks.map((t) => `<article>${mapSvg(game, t.tr)}<h2>Track ${t.seed}</h2><p>${(t.tr.length / 7500).toFixed(2)} km, reference time ${clock(t.time)}<br>${describe(t.tr)}</p>
<label>To use it (change ${c.stages[0].id} to the stage to replace)<input readonly onfocus="this.select()" value="node tools/gen.js ${flags} --seed ${t.seed} --save ${c.stages[0].id}"></label>
<label>Track script<textarea readonly rows="3" onfocus="this.select()">${t.script}</textarea></label></article>`).join('\n');
  const html = `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>New tracks: ${c.name}</title>
<style>body{margin:0;padding:24px;background:#11131a;color:#f3f0e6;font:16px/1.45 system-ui,sans-serif}h1{margin:0 0 8px;font-size:28px}h2{margin:12px 0 2px;font-size:20px}p{margin:0 0 12px;color:#b9beca}
ul{display:flex;flex-wrap:wrap;gap:6px 18px;margin:0 0 20px;padding:0;list-style:none}li{display:flex;align-items:center;gap:7px}li i{width:12px;height:12px;border-radius:50%}li i.r{width:22px;height:6px;border-radius:3px}
main{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,340px),1fr));gap:18px}article{background:#1b1e28;border-radius:6px;padding:16px;min-width:0}svg{display:block;width:100%;height:320px}
label{display:block;margin-top:10px;font-size:14px;color:#b9beca}input,textarea{box-sizing:border-box;width:100%;margin-top:4px;padding:8px;background:#11131a;color:#f3f0e6;border:1px solid #3a4050;border-radius:4px;font:13px ui-monospace,Menlo,monospace;resize:vertical}</style>
<h1>New tracks: ${c.name}</h1><ul>${key}</ul><main>${cards}</main></html>`;
  fs.mkdirSync(path.join(ROOT, 'dist'), { recursive: true });
  fs.writeFileSync(path.join(ROOT, 'dist', 'tracks.html'), html);
}

// ---------- changing the game ----------
function replaceOnce(text, re, to, what) {
  if ((text.match(new RegExp(re.source, 'g')) || []).length !== 1) fail(`could not find ${what}. Nothing was changed.`);
  return text.replace(re, to);
}
const withTime = (text, id, t) => replaceOnce(text, new RegExp(`("${id}"\\s*:\\s*)[\\d.]+`), (_, a) => a + t, `the time for ${id} in src/23_pars.js`);

function main() {
  const o = readArgs(process.argv.slice(2));
  if (!Object.keys(o).length) { console.log(HELP); return; }
  const game = loadGame(), ids = game.STAGES.map((s) => s.id);

  if (o.retime) {
    if (Object.keys(o).length > 1) fail('--retime does not go with other options.');
    const list = o.retime === 'all' ? ids : [o.retime];
    if (!ids.includes(list[0])) fail(`there is no stage "${o.retime}". Stages: ${ids.join(', ')}.`);
    let pars = fs.readFileSync(srcFile('23_pars.js'), 'utf8');
    for (const id of list) {
      const r = drive(game, id, game.STAGE_BY_ID[id].script, LOOK[id.slice(0, 2)].car);
      if (!r.done) fail(`the robot driver could not finish ${id}. No times were changed.`);
      const t = Math.round(r.t * 100) / 100; pars = withTime(pars, id, t);
      console.log(`${id}  ${clock(game.PARS[id])} -> ${clock(t)}${r.hits || r.resets ? '  (the robot driver hit something: check the track)' : ''}`);
    }
    fs.writeFileSync(srcFile('23_pars.js'), pars);
    return;
  }

  if (!LOOK[o.country]) fail(`--country must be one of ${Object.keys(LOOK).join(', ')}.`);
  const opt = { country: o.country, twisty: whole(o, 'twisty', 1, 5, 3), jumps: whole(o, 'jumps', 0, 20), hairpins: whole(o, 'hairpins', 0, 12), save: o.save };
  opt.length = LENGTHS[o.length || 'medium'] || whole(o, 'length', 3000, 20000);
  const seed = whole(o, 'seed', 0, 999999999, 1 + Math.floor(Math.random() * 99999));
  const flags = ['country', 'length', 'twisty', 'jumps', 'hairpins'].filter((k) => o[k] !== undefined).map((k) => `--${k} ${o[k]}`).join(' ');
  const none = 'no drivable track came out of these options. Try another seed, a longer stage, or fewer jumps and hairpins.';

  if (o.save) {
    if (!ids.includes(o.save)) fail(`there is no stage "${o.save}". Stages: ${ids.join(', ')}.`);
    if (o.save.slice(0, 2) !== o.country) fail(`${o.save} is not a stage in the country "${o.country}".`);
    if (o.seed === undefined) fail('--save needs --seed, so it is clear which track to use.');
    if (o.count !== undefined) fail('--save takes one track, so leave out --count.');
    const t = makeTrack(game, opt, seed);
    if (!t) fail(none);
    // scenery is placed differently in every stage, so drive the track again in the one it is going into
    const r = drive(game, o.save, t.script, LOOK[o.country].car);
    if (!r.done || r.hits || r.resets) fail(`track ${seed} puts scenery in the way when used as ${o.save}. Try another stage or another track. Nothing was changed.`);
    t.time = Math.round(r.t * 100) / 100;
    const scripts = replaceOnce(fs.readFileSync(srcFile('21_scripts.js'), 'utf8'), new RegExp(`("${o.save}"\\s*:\\s*")[^"]*`), (_, a) => a + t.script, `${o.save} in src/21_scripts.js`);
    const pars = withTime(fs.readFileSync(srcFile('23_pars.js'), 'utf8'), o.save, t.time);
    fs.writeFileSync(srcFile('21_scripts.js'), scripts); fs.writeFileSync(srcFile('23_pars.js'), pars);
    console.log(`Track ${seed} is now stage ${o.save}: ${describe(t.tr)}, reference time ${clock(t.time)}.
Refresh index.html to drive it.

If you have already driven ${o.save}, clear its old best time and ghost in the browser console:
  delete Save.d.best.${o.save}; localStorage.removeItem(GHOST_KEY + '${o.save}'); Save.store(); location.reload()

To undo: git checkout src/21_scripts.js src/23_pars.js (this also drops any other uncommitted changes in them)`);
    return;
  }

  const count = whole(o, 'count', 1, 24, 6), tracks = [];
  for (let i = 0; i < count; i++) {
    const t = makeTrack(game, opt, seed + i);
    if (!t) { console.log(`Track ${seed + i}  skipped: nothing drivable`); continue; }
    tracks.push(t); console.log(`Track ${t.seed}  ${(t.tr.length / 7500).toFixed(2)} km  ${clock(t.time)}  ${describe(t.tr)}`);
  }
  if (!tracks.length) fail(none);
  writeMaps(game, opt, tracks, flags);
  console.log('\nOpen dist/tracks.html to compare the maps.');
}
main();
