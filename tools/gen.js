#!/usr/bin/env node
// Track generator for Dustline Rally. Run "node tools/gen.js --help" for the options.
//
// The generator itself is src/24_gen.js, which the game also uses to make new seasons. This tool shows
// maps of its tracks and can put one in the game as a season 1 stage.
'use strict';
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const srcFile = (f) => path.join(ROOT, 'src', f);

// ---------- the game's own code, run without a screen ----------
function loadGame() {
  const files = ['00_util.js', '10_vox.js', '11_cars.js', '12_stack.js', '13_models.js', '20_tracks.js', '21_scripts.js', '22_countries.js', '23_pars.js', '24_gen.js', '30_world.js', '40_sim.js'];
  const code = files.map((f) => fs.readFileSync(srcFile(f), 'utf8')).join('\n');
  const ctx = { createImageData: (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }), putImageData() {} };
  const doc = { createElement: () => ({ getContext: () => ctx }) }; // models draw to a canvas nobody looks at
  return new Function('document', code + '\nreturn { STAGES, STAGE_BY_ID, COUNTRIES, PARS, SURFS, Gen };')(doc);
}
const game = loadGame(), { LOOK, LENGTHS, describe } = game.Gen;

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

const clock = (t) => Math.floor(t / 60) + ':' + (t % 60).toFixed(2).padStart(5, '0');

// the track is tried out as the country's stage of about that length
function makeTrack(opt, seed) { return game.Gen.makeTrack(opt, seed, game.STAGE_BY_ID[opt.country + (opt.length < 8400 ? 1 : opt.length < 10500 ? 2 : 3)]); }

// ---------- maps ----------
const SURF_COL = { tarmac: '#8d93a3', gravel: '#c2a878', dirt: '#cf7440', sand: '#e6c27c', snow: '#ffffff', ice: '#6fc3f2', mud: '#a07a52', cobble: '#d9a7c7' };
function mapSvg(tr) {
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
function writeMaps(opt, tracks, flags) {
  const c = game.COUNTRIES.find((q) => q.id === opt.country), used = new Set();
  for (const t of tracks) for (let i = t.tr.startI; i < t.tr.finishI; i++) used.add(game.SURFS[t.tr.surf[i]].key);
  const key = [['#46d98a', 'Start'], ['#ff5a5a', 'Finish'], ['#ffd23f', 'Checkpoint'], ['#ff5a1f', 'Jump'], ['#b98cff', 'Bridge'], ['#3d8bff', 'Ford']].map((k) => `<li><i style="background:${k[0]}"></i>${k[1]}</li>`)
    .concat([...used].map((k) => `<li><i class="r" style="background:${SURF_COL[k]}"></i>${game.SURFS.find((s) => s.key === k).name}</li>`)).join('');
  const cards = tracks.map((t) => `<article>${mapSvg(t.tr)}<h2>Track ${t.seed}</h2><p>${(t.tr.length / 7500).toFixed(2)} km, reference time ${clock(t.time)}<br>${describe(t.tr)}</p>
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
  const ids = game.STAGES.map((s) => s.id);

  if (o.retime) {
    if (Object.keys(o).length > 1) fail('--retime does not go with other options.');
    const list = o.retime === 'all' ? ids : [o.retime];
    if (!ids.includes(list[0])) fail(`there is no stage "${o.retime}". Stages: ${ids.join(', ')}.`);
    let pars = fs.readFileSync(srcFile('23_pars.js'), 'utf8');
    for (const id of list) {
      const r = game.Gen.drive(game.STAGE_BY_ID[id], LOOK[id.slice(0, 2)].car);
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
    const t = makeTrack(opt, seed);
    if (!t) fail(none);
    // scenery is placed differently in every stage, so drive the track again in the one it is going into
    const r = game.Gen.drive(Object.assign({}, game.STAGE_BY_ID[o.save], { script: t.script }), LOOK[o.country].car);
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
    const t = makeTrack(opt, seed + i);
    if (!t) { console.log(`Track ${seed + i}  skipped: nothing drivable`); continue; }
    tracks.push(t); console.log(`Track ${t.seed}  ${(t.tr.length / 7500).toFixed(2)} km  ${clock(t.time)}  ${describe(t.tr)}`);
  }
  if (!tracks.length) fail(none);
  writeMaps(opt, tracks, flags);
  console.log('\nOpen dist/tracks.html to compare the maps.');
}
main();
