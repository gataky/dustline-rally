'use strict';
// ---------- tracks outside the championship ----------
// The workshop's tracks, the player's own collection, the daily stage, and the codes that share tracks and seasons.
// These stages have no season: stage.free is 'mine' or 'daily'. The player's tracks pay nothing; the daily pays once.
const TRACK_LENGTHS = [['Short', Gen.LENGTHS.short], ['Medium', Gen.LENGTHS.medium], ['Long', Gen.LENGTHS.long], ['Epic', 16000]];
const TODS = ['day', 'sunset', 'dusk', 'night'], WEATHERS = ['clear', 'rain', 'snow', 'fog', 'sand'];

// ----- codes -----
// A letter and 14 characters of 5 bits each, as T1234-56789-ABCDE. T is a track: what was asked for and the seed that
// gave it, not the road itself. S is a season: its number and seed. Both end in a check for typing mistakes and a check
// on the finished road, because changing the generator can turn an old code into a different road. A track from the
// editor has a longer code starting with E, which holds every piece of it (67_editor.js).
const Codes = {
  ABC: '0123456789ABCDEFGHJKMNPQRSTVWXYZ', // no I, L, O or U
  pack(fields) { return fields.reduce((n, [v, bits]) => (n << BigInt(bits)) | BigInt(v), 0n); },
  unpack(n, sizes) { const out = []; for (const bits of sizes.slice().reverse()) { out.unshift(Number(n & ((1n << BigInt(bits)) - 1n))); n >>= BigInt(bits); } return out; },
  sum(text, bits) { const h = strSeed(text); return ((h ^ (h >>> 15)) >>> 0) % (1 << bits); },
  write(letter, n) { let s = ''; for (let i = 0; i < 14; i++) { s = this.ABC[Number(n & 31n)] + s; n >>= 5n; } s = letter + s; return s.slice(0, 5) + '-' + s.slice(5, 10) + '-' + s.slice(10); },
  // track recipe: { country, length (place in TRACK_LENGTHS), twisty, jumps, hairpins (null: typical), tod, weather, seed }
  recipe(r) { return this.pack([[COUNTRIES.findIndex((c) => c.id === r.country), 3], [r.length, 3], [r.twisty, 3], [r.jumps == null ? 31 : r.jumps, 5], [r.hairpins == null ? 15 : r.hairpins, 4], [TODS.indexOf(r.tod) * 5 + WEATHERS.indexOf(r.weather), 5], [r.seed, 30]]); },
  track(r, script) { const n = this.recipe(r); return this.write('T', (n << 17n) | this.pack([[this.sum('T' + n, 7), 7], [this.sum(script, 10), 10]])); },
  season(sn) {
    const m = /^s(\d+)\.([0-9a-z]+)$/.exec(sn.key), n = this.pack([[+m[1], 10], [parseInt(m[2], 36), 32]]);
    return this.write('S', (n << 28n) | this.pack([[this.sum('S' + n, 10), 10], [this.seasonSum(sn.stages), 18]]));
  },
  seasonSum(stages) { return this.sum(stages.map((s) => s.script).join('|'), 18); },
  // find a code anywhere in some text; null when there is none or it has a typing mistake
  read(text) {
    const re = /(?:^|[^0-9A-Z])([TS][0-9A-Z]{4}-?[0-9A-Z]{5}-?[0-9A-Z]{5})(?![0-9A-Z])/g, up = String(text).toUpperCase();
    for (let m; (m = re.exec(up));) {
      const s = m[1].replace(/-/g, '').replace(/O/g, '0').replace(/[IL]/g, '1'); let n = 0n, ok = true;
      for (const ch of s.slice(1)) { const v = this.ABC.indexOf(ch); if (v < 0) ok = false; else n = (n << 5n) | BigInt(v); }
      if (!ok) continue;
      if (s[0] === 'S') {
        const [num, seed, typo, road] = this.unpack(n, [10, 32, 10, 18]);
        if (num > 1 && typo === this.sum('S' + (n >> 28n), 10)) return { season: { n: num, seed, road } };
      } else {
        const [ci, length, twisty, jumps, hairpins, sky, seed, typo, road] = this.unpack(n, [3, 3, 3, 5, 4, 5, 30, 7, 10]);
        if (typo !== this.sum('T' + (n >> 17n), 7) || !COUNTRIES[ci] || !TRACK_LENGTHS[length] || twisty < 1 || twisty > 5 || sky > 19) continue;
        return { track: { country: COUNTRIES[ci].id, length, twisty, jumps: jumps === 31 ? null : jumps, hairpins: hairpins === 15 ? null : hairpins, tod: TODS[Math.floor(sky / 5)], weather: WEATHERS[sky % 5], seed }, road };
      }
    }
    return Editor.read(up);
  },
};

const Tracks = {
  mine: [], tries: [], day: null, trial: null, // trial: the editor's track, not kept yet; the player's tracks, the workshop's latest, and today's stage
  // a stage the game can load, from the plain data that is saved
  stage(row, free) {
    const ci = COUNTRIES.findIndex((c) => c.id === row.country);
    return STAGE_BY_ID[row.id] = Object.assign({}, row, { country: COUNTRIES[ci], ci, si: 0, no: strSeed(row.id) & 0x7fff, season: null, free });
  },
  sync(d) {
    this.mine = d.tracks.map((row) => this.stage(row, 'mine'));
    this.day = d.day ? this.stage(d.day, 'daily') : null;
    this.prune();
  },
  isMine(id) { return this.mine.some((s) => s.id === id); },
  // times and ghosts of tracks that are gone: workshop tries nobody kept, deleted tracks, earlier days
  prune() {
    const keep = new Set(this.mine.concat(this.tries, this.day || [], this.trial || []).map((s) => s.id)), gone = (id) => /^t\./.test(id) && !keep.has(id);
    for (const part of [Save.d.best, Save.d.paidMedal]) for (const id of Object.keys(part)) if (gone(id)) delete part[id];
    try { for (const k of Object.keys(localStorage)) for (const head of [GHOST_KEY, FRIEND_KEY]) if (k.startsWith(head) && gone(k.slice(head.length))) localStorage.removeItem(k); } catch (e) { /* storage blocked */ }
  },
  // the saved form of a track; r is a recipe as in Codes
  row(r, script, par) {
    const n = Codes.recipe(r), c = COUNTRIES.find((q) => q.id === r.country), rnd = mulberry32(strSeed('name' + n)), [a, b] = PLACES[r.country];
    return { id: this.idOf(r), country: r.country, script, par, tod: r.tod, weather: r.weather, code: Codes.track(r, script),
      name: a[Math.floor(rnd() * a.length)] + b[Math.floor(rnd() * b.length)], blurb: stageLine(buildTrack(script, c.surf, c.width), [r.tod, r.weather], rnd) };
  },
  idIn(got) { return got.built ? Editor.idOf(got.built) : this.idOf(got.track); }, // the id of the track in a code that was read
  idOf(r) { return 't.' + Codes.recipe(r).toString(36); },
  options(r) { return { country: r.country, length: TRACK_LENGTHS[r.length][1], twisty: r.twisty, jumps: r.jumps == null ? undefined : r.jumps, hairpins: r.hairpins == null ? undefined : r.hairpins }; },
  base(r) { return { id: this.idOf(r), country: COUNTRIES.find((c) => c.id === r.country), tod: r.tod, weather: r.weather }; },
  // make one new track: ask is a recipe without a seed, and tod null for any sky. null when nothing drivable came out
  make(ask, seed) {
    const rnd = mulberry32(seed), sky = ask.tod ? [ask.tod, ask.weather] : SKIES[ask.country][Math.floor(rnd() * SKIES[ask.country].length)];
    const r = Object.assign({}, ask, { tod: sky[0], weather: sky[1] });
    const t = Gen.makeTrack(this.options(r), Math.floor(rnd() * 1e9), (used) => this.base(Object.assign(r, { seed: used })));
    return t && this.row(r, t.script, t.time);
  },
  // six to choose from. going() turns false when the player has left the screen
  async makeTries(ask, onProgress, going) {
    const rows = [], names = new Set(this.mine.map((s) => s.name));
    for (let i = 0, spare = 6; i < 6; i++) {
      onProgress(i / 6);
      await new Promise((ok) => setTimeout(ok, 0));
      if (!going()) return false;
      const row = this.make(ask, Math.floor(Math.random() * 4294967296));
      if (row && names.has(row.name) && spare-- > 0) { i--; continue; } // a name comes from the seed, so try another
      if (row && !rows.some((q) => q.id === row.id)) { rows.push(row); names.add(row.name); }
    }
    this.tries = rows.map((row) => this.stage(row, 'mine')); this.prune(); Save.store();
    return true;
  },
  // rebuild a track from its code; null when this version of the game makes a different road from it
  fromCode(got) {
    if (got.built) return Editor.fromCode(got);
    const r = got.track, script = Gen.makeScript(this.options(r), r.seed);
    if (!script || Codes.sum(script, 10) !== got.road) return null;
    const run = Gen.drive(Object.assign(this.base(r), { script }), Gen.LOOK[r.country].car);
    return run.done ? this.row(r, script, Math.round(run.t * 100) / 100) : null;
  },
  keep(row) {
    if (this.isMine(row.id)) return false;
    const plain = {}; for (const k of ['id', 'country', 'script', 'par', 'tod', 'weather', 'code', 'name', 'blurb']) plain[k] = typeof row[k] === 'object' ? row[k].id : row[k];
    Save.d.tracks.unshift(plain); this.mine.unshift(this.stage(plain, 'mine')); Save.store();
    return true;
  },
  drop(id) { Save.d.tracks = Save.d.tracks.filter((q) => q.id !== id); this.mine = this.mine.filter((s) => s.id !== id); this.tries = this.tries.filter((s) => s.id !== id); this.prune(); Save.store(); },

  // ----- the daily stage: the player's own calendar date picks it, so a date is the same road for everybody -----
  date(ago) { const t = new Date(); t.setDate(t.getDate() - (ago || 0)); return t.getFullYear() + '-' + String(t.getMonth() + 1).padStart(2, '0') + '-' + String(t.getDate()).padStart(2, '0'); },
  daily(date) {
    const [y, m, d] = date.split('-').map(Number), dayNo = Math.round(Date.UTC(y, m - 1, d) / 864e5), rnd = mulberry32(strSeed('daily ' + date));
    const ask = { country: COUNTRIES[dayNo % 7].id, length: Math.floor(rnd() * 3), twisty: 2 + Math.floor(rnd() * 3), jumps: null, hairpins: null, tod: null };
    let row = null; while (!row) row = this.make(ask, Math.floor(rnd() * 4294967296));
    return Object.assign(row, { date });
  },
  today() {
    const date = this.date();
    if (!this.day || this.day.date !== date) { Save.d.day = this.daily(date); this.day = this.stage(Save.d.day, 'daily'); this.prune(); Save.store(); }
    return this.day;
  },
  // days in a row, counting today once it is driven
  streak() { const h = Save.d.daily; let n = 0, ago = h[this.date()] ? 0 : 1; while (h[this.date(ago)]) { n++; ago++; } return n; },
};
