'use strict';
// ---------- track editor: roads built piece by piece ----------
// A draft is { country, tod, weather, name: [a, b] (places in PLACES), pieces: [numbers] }. Each piece is a number from
// 0 to 127, which is what share codes hold. So the lists below may grow at the end, but never change.
const ED_ANGLES = [20, 30, 45, 60, 90, 120, 150, 165], ED_RADII = [38, 54, 82, 124, 185, 290]; // radii for 1 to 6 in the pace notes
const ED_STRAIGHTS = [40, 80, 150, 225, 300];
const ED_FEATURES = ['crest', 'bridge', 'ford', 'ravine', 'village', 'crowd', 'special'];
const ED_BEND = 0, ED_STRAIGHT = 96, ED_FEATURE = 104; // where each kind of piece starts
const ED_MIN = 1500, ED_MAX = 20000, ED_MOST = 200;    // shortest and longest road, and the most pieces
const ED_SPECIAL = { se: ['Ice', 'tice w60 s260 tsnow w50'], it: ['Cobbles', 'w42 tcobble s240 ttarmac w46'] };

const Editor = {
  bend: (dir, angle, sev) => ED_BEND + (dir > 0 ? 48 : 0) + angle * 6 + sev - 1, // dir -1 left, 1 right; angle a place in ED_ANGLES; sev 1 to 6
  // the features a country has: only crossings its scenery was made for
  features(country) { const cross = Gen.LOOK[country].cross; return ED_FEATURES.filter((f) => (f === 'bridge' ? cross.includes('b') : f === 'ford' ? cross.includes('f') : f === 'ravine' ? cross.includes('g') : f === 'special' ? !!ED_SPECIAL[country] : true)); },
  // is this a piece that exists in this country?
  known(n, country) { return Number.isInteger(n) && n >= 0 && (n < 96 || (n >= ED_STRAIGHT && n < ED_STRAIGHT + ED_STRAIGHTS.length) || (n >= ED_FEATURE && this.features(country).includes(ED_FEATURES[n - ED_FEATURE]))); },
  good(d) { return !!d && typeof d === 'object' && !!Gen.LOOK[d.country] && TODS.includes(d.tod) && WEATHERS.includes(d.weather) && SKIES[d.country].some((k) => k[0] === d.tod && k[1] === d.weather) && Array.isArray(d.name) && d.name.length === 2 && !!PLACES[d.country][0][d.name[0]] && !!PLACES[d.country][1][d.name[1]] && Array.isArray(d.pieces) && d.pieces.length <= ED_MOST && d.pieces.every((n) => this.known(n, d.country)); },
  fresh(country) { return { country, tod: 'day', weather: SKIES[country].some((k) => k.join() === 'day,clear') ? 'clear' : 'rain', name: this.newName(country), pieces: [] }; },
  newName: (country) => PLACES[country].map((l) => Math.floor(Math.random() * l.length)),
  nameOf: (d) => PLACES[d.country][0][d.name[0]] + PLACES[d.country][1][d.name[1]],
  // the piece in the track script's own words, see 20_tracks.js
  words(n, country) {
    if (n < 96) return (n >= 48 ? 'r' : 'l') + ED_ANGLES[Math.floor((n % 48) / 6)] + ',' + ED_RADII[n % 6];
    if (n < ED_FEATURE) return 's' + ED_STRAIGHTS[n - ED_STRAIGHT];
    const town = Gen.LOOK[country].town || ['', ''];
    return { crest: 's90 j s170', bridge: 's60 s60 b s90', ford: 's60 s60 f s90', ravine: 's165 g s170', village: (country === 'it' ? '' : town[0]) + ' v240 s240 ' + (country === 'it' ? '' : town[1]), crowd: 'x110 s120', special: (ED_SPECIAL[country] || ['', 's120'])[1] }[ED_FEATURES[n - ED_FEATURE]].trim();
  },
  label(n, country) {
    if (n < 96) return (n >= 48 ? 'Right ' : 'Left ') + (n % 6 + 1) + ', ' + ED_ANGLES[Math.floor((n % 48) / 6)] + '°';
    if (n < ED_FEATURE) return 'Straight, ' + Math.round(ED_STRAIGHTS[n - ED_STRAIGHT] / 7.5) + ' m';
    const f = ED_FEATURES[n - ED_FEATURE]; return f === 'special' ? ED_SPECIAL[country][0] : f[0].toUpperCase() + f.slice(1);
  },
  // steps of road in some words, counted the way buildTrack does
  steps(words) { let n = 0; for (const t of words.split(' ')) { const p = t.slice(1).split(','); if (t[0] === 's') n += Math.max(1, Math.round(+p[0] / STEP)); else if (t[0] === 'l' || t[0] === 'r') n += Math.max(1, Math.round(+p[0] * Math.PI / 180 * +p[1] / STEP)); } return n; },
  // the whole road: its script, and the step at which each piece starts (one more at the end)
  build(d) {
    const parts = d.pieces.map((n) => this.words(n, d.country)), at = [Math.round(LEAD_IN / STEP)]; for (const w of parts) at.push(at[at.length - 1] + this.steps(w));
    const total = at[at.length - 1] + Math.round(LEAD_OUT / STEP), out = ['s' + LEAD_IN]; let splits = 0;
    parts.forEach((w, i) => { if (splits < 2 && at[i] >= total * [0.34, 0.68][splits]) { out.push('c'); splits++; } out.push(w); });
    out.push('s' + LEAD_OUT);
    return { script: out.join(' '), at, length: total * STEP };
  },
  // a look at the road without driving it: { ok, why, bad: piece that is in the way or -1, .. and what build gives }
  check(d) {
    const b = this.build(d), c = COUNTRIES.find((q) => q.id === d.country), tr = buildTrack(b.script, c.surf, c.width), r = Object.assign(b, { tr, bad: -1, why: '', ok: false });
    const close = this.touches(tr);
    if (close >= 0) { const i = close - tr.startI, past = i > b.at[d.pieces.length]; if (!past) r.bad = Math.max(0, b.at.findIndex((s, k) => i <= b.at[k + 1])); r.why = past ? 'The run-out after the finish hits an earlier part of the road. Turn the end away from it.' : 'Piece ' + (r.bad + 1) + ' comes too close to an earlier part of the road.'; }
    else if (b.length > ED_MAX) r.why = 'The road is too long.';
    else if (b.length < ED_MIN) r.why = 'The road is still too short. ' + Math.ceil((ED_MIN - b.length) / 7.5) + ' m to go.';
    else r.ok = true;
    return r;
  },
  // the first step of road that comes too near to older road, or -1. Same distance as in 24_gen.js, and a bend may not touch itself
  touches(tr) {
    for (let i = 25; i < tr.n; i++) for (let j = 0; j < i - 24; j += 2) {
      const dx = tr.x[i] - tr.x[j], dy = tr.y[i] - tr.y[j], far = j < i - 100 ? 120 : 60; if (dx * dx + dy * dy < far * far) return i;
    }
    return -1;
  },
  // let the robot drive it. { row: a track to keep } or { bad: piece, why }
  tryOut(d) {
    const c = this.check(d); if (!c.ok) return c;
    const base = { id: this.idOf(d), country: COUNTRIES.find((q) => q.id === d.country), tod: d.tod, weather: d.weather, script: c.script }, car = Gen.LOOK[d.country].car;
    const pieceAt = (fi) => { const i = fi - c.tr.startI; let k = 0; while (k < d.pieces.length - 1 && i >= c.at[k + 1]) k++; return k; };
    const fail = (r, how) => { const k = pieceAt(r.bad); return { bad: k, why: how + ' at piece ' + (k + 1) + ' (' + this.label(d.pieces[k], d.country).toLowerCase() + '). Try a gentler corner there, or more straight before it.' }; };
    const r = botTime(base, car, 0.9); if (!r.done || r.hits || r.resets) return fail(r, r.hits ? 'The robot hit something' : 'The robot left the road');
    const p = car === 'pikku' ? r : botTime(base, 'pikku', 0.9); if (!p.done || p.resets) return fail(p, 'The Pikku left the road');
    return { row: this.row(d, c, Math.round(r.t * 100) / 100) };
  },
  row(d, c, par) { return { id: this.idOf(d), country: d.country, script: c.script, par, tod: d.tod, weather: d.weather, code: this.write(d, c.script), name: this.nameOf(d), blurb: stageLine(c.tr, [d.tod, d.weather], mulberry32(1)) }; },
  // from everything but the name. Longer than the id of any generated track, so the two never meet
  idOf(d) { const s = [d.country, d.tod, d.weather].concat(d.pieces).join(' '), h = (x) => strSeed(x).toString(36).padStart(7, '0'); return 't.e' + h('a' + s) + h(s + 'b'); },

  // ----- codes: E, then 5 bits a character -----
  bits: (v, n) => v.toString(2).padStart(n, '0'),
  write(d, script) {
    let b = this.bits(COUNTRIES.findIndex((c) => c.id === d.country), 3) + this.bits(TODS.indexOf(d.tod) * 5 + WEATHERS.indexOf(d.weather), 5) + this.bits(d.name[0], 4) + this.bits(d.name[1], 4) + this.bits(d.pieces.length, 8) + d.pieces.map((n) => this.bits(n, 7)).join('');
    b += this.bits(Codes.sum('E' + b, 14), 14) + this.bits(Codes.sum(script, 10), 10); while (b.length % 5) b += '0';
    return ('E' + b.match(/.{5}/g).map((x) => Codes.ABC[parseInt(x, 2)]).join('')).match(/.{1,5}/g).join('-');
  },
  // find a code in text that is already in capitals
  read(up) {
    const re = /(?:^|[^0-9A-Z])(E[0-9A-Z]{4}(?:-?[0-9A-Z]){6,400})(?![0-9A-Z])/g;
    for (let m; (m = re.exec(up));) {
      const s = m[1].replace(/-/g, '').replace(/O/g, '0').replace(/[IL]/g, '1').slice(1); let b = '', ok = true;
      for (const ch of s) { const v = Codes.ABC.indexOf(ch); if (v < 0) ok = false; else b += this.bits(v, 5); }
      const at = (i, n) => parseInt(b.slice(i, i + n), 2), end = 24 + at(16, 8) * 7;
      if (!ok || b.length !== Math.ceil((end + 24) / 5) * 5 || at(end, 14) !== Codes.sum('E' + b.slice(0, end), 14)) continue;
      const c = COUNTRIES[at(0, 3)], sky = at(3, 5), d = { country: c && c.id, tod: TODS[Math.floor(sky / 5)], weather: WEATHERS[sky % 5], name: [at(8, 4), at(12, 4)], pieces: [] };
      for (let i = 24; i < end; i += 7) d.pieces.push(at(i, 7));
      if (this.good(d)) return { built: d, road: at(end + 14, 10) };
    }
    return null;
  },
  // null when this version of the game makes another road from it, or one that cannot be driven
  fromCode(got) { const t = this.tryOut(got.built); return t.row && Codes.sum(t.row.script, 10) === got.road ? t.row : null; },
  draftOf(code) { const got = this.read(String(code)); return got && got.built; },
};
const LEAD_IN = 120, LEAD_OUT = 80; // straights the editor adds after the start and before the finish
