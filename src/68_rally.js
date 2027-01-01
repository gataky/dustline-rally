'use strict';
// ---------- rally mode ----------
// The three stages of a rally in a row, once each, with damage that stays, a forecast, and two sets of tyres.
// Save.d.event is the one under way: { key: season, ci, car, tune, times, dmg, free: repairs left, late: seconds added,
// started: inside a stage, seed: what the weather and the rivals do comes from this, sets: tyres, fit: which set is on,
// rivals: their time on each stage driven (null: out of the rally), pace: what the conditions do to a time, .. }
const EVENT_PAY = [4000, 3000, 2200, 1500, 1000, 600, 300, 150];
const REPAIR = 0.35, REPAIRS = 3, LATE_REPAIR = 10, LATE_LEAVE = 30, LATE_RESET = 5, TYRE_SETS = 2;
const Rally = {
  get ev() { const e = Save.d.event; return e && this.season(e) ? this.fix(e) : null; },
  season(e) { return Seasons.list.find((sn) => sn.key === e.key); },
  stages(e) { return this.season(e).rallies[e.ci]; },
  next(e) { return this.stages(e)[e.times.length] || null; },
  // a rally begun before there were tyres and forecasts, or one from a damaged file
  fix(e) {
    const good = (q) => q && TYRE[q.type] && q.wear >= 0 && q.dmg >= 0;
    if (!(e.seed >= 0)) e.seed = Math.floor(Math.random() * 4294967296);
    if (!Array.isArray(e.sets) || !e.sets.length || !e.sets.every(good) || !e.sets[e.fit]) { e.sets = [{ type: Cond.suits(this.stages(e)[0], Cond.plan(this.stages(e)[0], e.seed), false), wear: 0, dmg: 0 }]; e.fit = 0; }
    if (!Array.isArray(e.rivals) || e.rivals.length !== e.times.length || !e.rivals.every((r) => Array.isArray(r) && r.length === RIVALS.length)) e.rivals = e.times.map((t, n) => RIVALS.map((r, i) => rivalTime(this.stages(e)[n], i)));
    return e;
  },
  begin(sn, ci) {
    const car = Save.d.car;
    Save.d.event = { key: sn.key, ci, car, tune: Object.assign({}, Save.d.tune[car]), times: [], dmg: { engine: 0, chassis: 0, tyres: 0, pull: 0 }, free: REPAIRS, late: 0, started: false, resets: 0, repairs: 0 };
    this.fix(Save.d.event); Save.store();
  },
  // leaving a stage, or closing the game in one, costs time: the stage is driven from the start again
  enter() { const e = this.ev; if (e.started) e.late += LATE_LEAVE; e.started = true; Save.store(); },
  repair(part) {
    const e = this.ev; if (!e || e.started || !e.times.length || !(e.dmg[part] > 0)) return false;
    if (e.free > 0) e.free--; else e.late += LATE_REPAIR;
    e.dmg[part] = e.dmg[part] - REPAIR > 0.005 ? e.dmg[part] - REPAIR : 0; if (part === 'chassis') e.dmg.pull *= e.dmg.chassis > 0 ? 0.5 : 0;
    e.repairs++; Save.store(); return true;
  },
  retire() { Save.d.event = null; Save.store(); },
  total(e) { return e.times.reduce((a, t) => a + t, 0) + e.late; },

  // ----- conditions of a stage -----
  plan(e, n) { const q = Cond.plan(this.stages(e)[n], e.seed); if (Dev.on && Dev.change) q.comes = true; return q; },
  // the order on the road: drawn for the first stage, then the leader goes first. -1 is the player
  order(e, n) {
    if (n) return this.board(e, n).rows.filter((r) => !r.out).map((r) => (r.you ? -1 : RIVALS.findIndex((q) => q.name === r.name)));
    const rnd = mulberry32(hash2(91, e.ci, e.seed)), list = [-1, ...RIVALS.keys()];
    for (let i = list.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [list[i], list[j]] = [list[j], list[i]]; }
    return list;
  },
  // pos 1 is the first car on the road; place the same from 0 to 1
  place(e, n) { const o = this.order(e, n), at = o.indexOf(-1); return { pos: at === o.length - 1 ? 8 : at + 1, place: o.length > 1 ? at / (o.length - 1) : 0.5 }; },
  // what the conditions cost a driver who chose tyres for dry or for changed weather: robot times over the reference time
  measure(e) {
    const n = e.times.length, s = this.stages(e)[n], q = this.plan(e, n), car = Gen.LOOK[s.country.id].car;
    const pace = (type) => { const r = Cond.time(s, car, q, type); return r.done && !r.resets ? r.t / parOf(s) : null; };
    const as = Cond.suits(s, q, false), change = Cond.suits(s, q, true), a = pace(as) || pace(change) || 1, b = (change === as ? a : pace(change)) || a * 1.03;
    e.pace = [a, b]; e.paceFor = n; Save.store();
  },
  // the rivals' times on the stage being driven. null: out of the rally
  drive(e) {
    const n = e.times.length, s = this.stages(e)[n], q = this.plan(e, n), g = GROUND[SURF[s.country.surf]], order = this.order(e, n);
    if (e.paceFor !== n) this.measure(e);
    let out = n ? e.rivals[n - 1].filter((t) => t === null).length : 0;
    return RIVALS.map((r, i) => {
      if (n && e.rivals[n - 1][i] === null) return null;
      const rnd = mulberry32(hash2(i * 7 + n, e.ci + 40, e.seed)), nature = NATURE[i];
      if (rnd() < nature.crash / 3 && out < MOST_OUT + 1) { out++; return null; }
      const expects = (q.chance >= 0.5) !== (!!nature.gamble && rnd() < 0.6), place = order.indexOf(i) / Math.max(1, order.length - 1), wet = Cond.wetAt(q, 0.5);
      const road = g === 0 || (g === 3 && wet > 0.5) ? 0 : (g === 2 || wet > 0.5 ? place : 1 - place) * ROAD_COST * 0.28; // a share of grip is about a quarter of that in time on loose ground
      return rivalTime(s, i) * e.pace[expects ? 1 : 0] * (1 + road) * (1 + (rnd() - 0.5) * nature.swing);
    });
  },

  // ----- tyres: two sets for the whole rally -----
  // can a new set still be had? One that has not been used yet can be swapped for another kind
  canFit(e) { return !e.started && (e.sets.some((q) => !q.wear) || e.sets.length < TYRE_SETS); },
  swap(e, i) { e.sets[e.fit].dmg = e.dmg.tyres; e.fit = i; e.dmg.tyres = e.sets[i].dmg; }, // damage stays with the set it happened to
  fitNew(type) {
    const e = this.ev; if (!e || !TYRE[type] || !this.canFit(e)) return false;
    let i = e.sets[e.fit].wear ? e.sets.findIndex((q) => !q.wear) : e.fit;
    if (i < 0) { e.sets.push({ type, wear: 0, dmg: 0 }); i = e.sets.length - 1; }
    e.sets[i].type = type; if (i !== e.fit) this.swap(e, i);
    Save.store(); return true;
  },
  fitOld(i) { const e = this.ev; if (!e || e.started || !e.sets[i] || i === e.fit) return false; this.swap(e, i); Save.store(); return true; },
  // get a run ready for the next stage
  fitRun(run) { const e = this.ev, n = e.times.length, q = e.sets[e.fit]; Cond.fit(run, this.plan(e, n), q.type, q.wear, this.place(e, n).place); },

  // ----- results -----
  // standings after n stages, or all driven so far
  board(e, n) {
    n = n || e.times.length;
    const rows = RIVALS.map((r, i) => { const t = e.rivals.slice(0, n).map((s) => s[i]), at = t.indexOf(null); return { name: r.name, flag: r.flag, t: t.reduce((a, b) => a + b, 0), out: at < 0 ? '' : 'SS' + (at + 1) }; });
    rows.push({ name: 'You', you: true, t: e.times.slice(0, n).reduce((a, t) => a + t, 0) + e.late });
    rank(rows); return { rows, pos: rows.find((r) => r.you).pos };
  },
  // a stage of the rally is done. add pays prize money. Returns the final result after the last stage
  finish(run, add) {
    const e = this.ev; if (!e) return null;
    const sn = this.season(e), c = COUNTRIES[e.ci], set = e.sets[e.fit], rivals = this.drive(e), changed = this.plan(e, e.times.length).comes;
    e.rivals.push(rivals); e.times.push(run.finishT);
    this.stage = rank(RIVALS.map((r, i) => ({ name: r.name, flag: r.flag, t: rivals[i] || 0, out: rivals[i] === null ? 'Out' : '' })).concat({ name: 'You', you: true, t: run.finishT })); // this stage's times, for the results
    this.call = changed && rivals.every((t) => t === null || run.finishT < t); // won while the weather changed
    e.dmg = Object.assign({}, run.dmg); e.resets += run.resets; e.started = false; e.free = REPAIRS;
    set.wear = Math.min(1, set.wear + Cond.use(set.type, run.W.track.length));
    if (this.next(e)) return null;
    const b = this.board(e), key = rallyKey(c, sn), was = Save.d.events[key], paid = Save.d.paidEvent[key] || 9;
    const end = { t: this.total(e), pos: b.pos, rows: b.rows, late: e.late, times: e.times, ci: e.ci, iron: b.pos === 1 && !e.resets && !e.repairs, best: !was || this.total(e) < was.t };
    if (b.pos < paid) { add('Rally mode P' + b.pos, EVENT_PAY[b.pos - 1] - (paid <= 8 ? EVENT_PAY[paid - 1] : 0)); Save.d.paidEvent[key] = b.pos; }
    Save.d.events[key] = { t: Math.min(end.t, was ? was.t : Infinity), pos: Math.min(b.pos, was ? was.pos : 9), iron: end.iron || !!(was && was.iron) };
    Save.d.event = null;
    return end;
  },
};
