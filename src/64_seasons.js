'use strict';
// ---------- seasons ----------
// Season 1 is the 21 stages in 21_scripts.js. Every later season is 21 generated stages kept in the save, script and
// all, so changing the generator never changes a stage somebody has already driven.
// A stage id is never used twice: times, ghosts and scenery all hang on it.
const SEASON_KEEN = 0.025, SEASON_KEENEST = 0.9; // rivals gain 2.5% a season, up to 10%
// how fast the rivals are, chosen for each season. Medals do not depend on it
const LEVELS = { easy: ['Easy', 1.08], normal: ['Normal', 1], hard: ['Hard', 0.95] };
const levelOf = (sn) => (Object.keys(LEVELS).includes(Save.d.levels[sn.key]) ? Save.d.levels[sn.key] : 'normal');
const paceOf = (sn) => (sn ? sn.pace * LEVELS[levelOf(sn)][1] : 1);
const PLACES = { // first and second halves of made-up place names
  fi: [['Koivu', 'Kuusi', 'Hirvi', 'Karhu', 'Musta', 'Kivi', 'Halla', 'Savu', 'Kettu', 'Joutsen', 'Haapa', 'Pitkä', 'Hauki', 'Honka'], ['lampi', 'kangas', 'järvi', 'mäki', 'niemi', 'koski', 'salo', 'harju', 'vaara', 'lahti', 'saari']],
  it: [['Borgo ', 'Colle ', 'Vigna ', 'Passo ', 'Pieve ', 'Monte ', 'Poggio '], ['San Rocco', 'Sant\u2019Elmo', 'Santa Lucia', 'dei Pini', 'della Torre', 'degli Olivi', 'del Sole', 'dei Cervi', 'del Vento', 'della Luna', 'del Lupo']],
  ke: [['Mto wa ', 'Bonde la ', 'Kilima cha ', 'Njia ya ', 'Ziwa la '], ['Simba', 'Tembo', 'Twiga', 'Chui', 'Duma', 'Kifaru', 'Nyati', 'Kiboko', 'Mbuni', 'Swala']],
  se: [['Frost', 'Snö', 'Varg', 'Ren', 'Björn', 'Norr', 'Sten', 'Gran', 'Tall', 'Älg', 'Silver', 'Lång', 'Svart'], ['viken', 'berget', 'mossen', 'sjön', 'dalen', 'åsen', 'heden', 'skogen', 'forsen']],
  wa: [['Coed ', 'Bwlch ', 'Cwm ', 'Nant ', 'Llyn ', 'Moel '], ['yr Eryr', 'y Gigfran', 'y Ddraig', 'y Gwynt', 'y Garreg', 'yr Onnen', 'y Felin', 'y Bont', 'y Niwl']],
  ma: [['Oued ', 'Bab ', 'Erg ', 'Ksar ', 'Tizi ', 'Aïn '], ['Zitoun', 'Nakhla', 'Ghazal', 'Rih', 'Qamar', 'Chems', 'Hamra', 'Jamal']],
  jp: [['Momiji', 'Tsuki', 'Kaze', 'Kitsune', 'Tanuki', 'Take', 'Matsu', 'Yuki', 'Kumo', 'Hoshi', 'Ryu', 'Taka'], [' Ridge', ' Valley', ' Touge', ' Pass', ' Hairpins', ' Forest']],
};
const SKIES = { // [time of day, weather]; the three stages of a rally get different ones
  fi: [['day', 'clear'], ['sunset', 'clear'], ['day', 'fog'], ['dusk', 'clear'], ['day', 'rain'], ['night', 'clear']],
  it: [['day', 'clear'], ['sunset', 'clear'], ['dusk', 'clear'], ['day', 'rain'], ['night', 'clear']],
  ke: [['day', 'clear'], ['sunset', 'clear'], ['dusk', 'clear'], ['day', 'rain']],
  se: [['day', 'clear'], ['day', 'snow'], ['night', 'snow'], ['night', 'clear'], ['dusk', 'snow']],
  wa: [['day', 'rain'], ['day', 'fog'], ['dusk', 'rain'], ['day', 'clear'], ['night', 'rain']],
  ma: [['day', 'clear'], ['sunset', 'clear'], ['sunset', 'sand'], ['day', 'sand'], ['night', 'clear']],
  jp: [['day', 'clear'], ['sunset', 'clear'], ['dusk', 'rain'], ['night', 'clear'], ['night', 'rain'], ['day', 'fog']],
};
const SKY_LINE = { rain: 'Wet all the way.', fog: 'Misty. Trust the notes.', snow: 'Snow is falling.', sand: 'Sand in the air.', day: 'Clear skies.', sunset: 'Into the low sun.', dusk: 'The light is going.', night: 'Headlights on.' };

function makeSeason(n, key, rows) {
  const sn = { n, key, rallies: COUNTRIES.map(() => []), stages: [], pace: Math.max(SEASON_KEENEST, 1 - SEASON_KEEN * (n - 1)) };
  COUNTRIES.forEach((c, ci) => c.stages.forEach((first, si) => {
    const no = ci * 3 + si;
    const s = rows ? Object.assign({ id: key + '-' + first.id, country: c, ci, si, no: (n - 1) * 21 + no }, rows[no]) : first;
    s.season = sn; sn.rallies[ci].push(s); sn.stages.push(s); STAGE_BY_ID[s.id] = s;
  }));
  return sn;
}
function stageLine(tr, sky, rnd) {
  const many = (k, one, more) => k && (k === 1 ? one : (['', '', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine'][k] || 'a lot of') + ' ' + more);
  const marks = (...t) => tr.marks.filter((m) => t.includes(m.t)).length;
  const has = [many(tr.notes.filter((q) => q.hp).length, 'a hairpin', 'hairpins'), many(marks('jump'), 'a crest', 'crests'), many(marks('ford'), 'a ford', 'fords'),
    many(marks('bridge', 'gorge'), 'a bridge', 'bridges'), many(tr.zones.filter((z) => z.t === 'village').length, 'a village', 'villages')].filter(Boolean);
  while (has.length > 2) has.splice(Math.floor(rnd() * has.length), 1);
  const t = has.join(' and ') || 'bend after bend';
  return t[0].toUpperCase() + t.slice(1) + '. ' + SKY_LINE[sky[1] === 'clear' ? sky[0] : sky[1]];
}

const Seasons = {
  list: [makeSeason(1, 's1', null)], cur: null, busy: false,
  latest() { return this.list[this.list.length - 1]; },
  // rebuild the list from the saved seasons, and go to the newest one unless the list is as long as it was
  sync(saved) {
    const had = this.list.length, was = this.cur;
    this.list.length = 1;
    // a season keeps its number when an earlier one is deleted: the rivals' speed hangs on it
    for (const q of Array.isArray(saved) ? saved : []) if (q && q.key && q.stages && q.stages.length === 21) { q.n = q.n || this.latest().n + 1; this.list.push(makeSeason(q.n, q.key, q.stages)); }
    this.cur = (this.list.length === had && this.list.find((sn) => sn.key === was.key)) || this.latest();
  },
  at(step) { return this.list[this.list.indexOf(this.cur) + step]; }, // the season before (-1) or after (1) the one on screen
  // forget everything driven in a season
  clear(sn) {
    for (const s of sn.stages) { delete Save.d.best[s.id]; delete Save.d.paidMedal[s.id]; try { localStorage.removeItem(GHOST_KEY + s.id); localStorage.removeItem(FRIEND_KEY + s.id); } catch (e) { /* storage blocked */ } }
    for (const c of COUNTRIES) for (const part of [Save.d.paidRally, Save.d.events, Save.d.paidEvent, Save.d.grudge]) delete part[rallyKey(c, sn)];
    if (Save.d.event && Save.d.event.key === sn.key) Save.d.event = null;
    if (sn.n === 1) Save.d.open = 0;
    delete Save.d.plain[sn.key]; // a fresh start gets the rivals with characters
    Save.store();
  },
  // delete a generated season, stages and all. Season 1 is part of the game and stays
  drop(sn) {
    if (sn.n === 1 || this.busy) return;
    this.clear(sn);
    delete Save.d.levels[sn.key];
    Save.d.seasons = Save.d.seasons.filter((q) => q.key !== sn.key); this.sync(Save.d.seasons); Save.store();
  },
  canStart() { return !this.busy && seasonBoard(this.latest()).complete; },
  // generate the next season a stage at a time, so the page keeps drawing. Nothing is saved unless all 21 work out.
  // code: a friend's season from Codes.read, to get the same stages
  async start(onProgress, code) {
    if (!this.canStart()) return null;
    this.busy = true;
    try {
      const after = this.latest(), n = code ? code.n : after.n + 1, seed = code ? code.seed : Math.floor(Math.random() * 4294967296), key = 's' + n + '.' + seed.toString(36);
      const used = new Set(this.list.flatMap((sn) => sn.stages.map((s) => s.name))), rows = [];
      for (let no = 0; no < 21; no++) {
        onProgress(no / 21, COUNTRIES[Math.floor(no / 3)].name);
        await new Promise((r) => setTimeout(r, 0));
        rows.push(seasonStage(n, key, seed, no, used));
      }
      if (code && Codes.seasonSum(rows) !== code.road) return null; // this version of the game makes other roads from it
      if (this.latest() !== after) return null; // a newer save arrived from the account meanwhile
      const saved = Save.d.seasons.concat([{ n: after.n + 1, key, stages: rows }]);
      Save.d.levels[key] = levelOf(after); // carry on as hard as before
      Save.d.seasons = saved; this.sync(saved); Save.store();
      return this.cur;
    } finally { this.busy = false; }
  },
};
Seasons.cur = Seasons.list[0];

// one generated stage, as it is saved
function seasonStage(n, key, seed, no, used) {
  const ci = Math.floor(no / 3), si = no % 3, c = COUNTRIES[ci], rnd = mulberry32(hash2(no, n, seed));
  // the order of skies is the same for all three stages of the rally, so each gets its own
  const skies = SKIES[c.id].slice(), deal = mulberry32(hash2(ci, n + 7, seed));
  for (let i = skies.length - 1; i > 0; i--) { const j = Math.floor(deal() * (i + 1)); [skies[i], skies[j]] = [skies[j], skies[i]]; }
  const sky = skies[si], base = { id: key + '-' + c.stages[si].id, country: c, tod: sky[0], weather: sky[1] };
  const length = Math.round([Gen.LENGTHS.short, Gen.LENGTHS.medium, Gen.LENGTHS.long][si] * Math.min(1.25, 1 + 0.04 * (n - 1)));
  const twisty = clamp(3 + Math.floor((n - 2) / 2) + [-1, 0, 0, 1][Math.floor(rnd() * 4)], 1, 5);
  let t = null;
  for (let k = 0; k < 12 && !t; k++) t = Gen.makeTrack({ country: c.id, length, twisty: k < 6 ? twisty : 3 }, Math.floor(rnd() * 1e9), base);
  if (!t) throw new Error('no drivable track for ' + base.id);
  const [a, b] = PLACES[c.id];
  // no name twice in the whole career, and no two in a rally that start alike
  let name = '', start = '';
  for (let k = 0; !name || used.has(name) || used.has(key + start); k++) { start = a[Math.floor(rnd() * a.length)]; name = start + b[Math.floor(rnd() * b.length)] + (k > 200 ? ' ' + n : ''); }
  used.add(name); used.add(key + start);
  return { script: t.script, par: t.time, name, tod: sky[0], weather: sky[1], blurb: stageLine(t.tr, sky, rnd) };
}
