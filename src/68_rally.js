'use strict';
// ---------- rally mode ----------
// The three stages of a rally in a row, once each, with damage that stays. Save.d.event is the one under way:
// { key: season, ci, car, tune, times, dmg, free: repairs left, late: seconds added, started: inside a stage, .. }
const EVENT_PAY = [4000, 3000, 2200, 1500, 1000, 600, 300, 150];
const REPAIR = 0.35, REPAIRS = 3, LATE_REPAIR = 10, LATE_LEAVE = 30, LATE_RESET = 5;
const Rally = {
  get ev() { const e = Save.d.event; return e && this.season(e) ? e : null; },
  season(e) { return Seasons.list.find((sn) => sn.key === e.key); },
  stages(e) { return this.season(e).rallies[e.ci]; },
  next(e) { return this.stages(e)[e.times.length] || null; },
  begin(sn, ci) {
    const car = Save.d.car;
    Save.d.event = { key: sn.key, ci, car, tune: Object.assign({}, Save.d.tune[car]), times: [], dmg: { engine: 0, chassis: 0, tyres: 0, pull: 0 }, free: REPAIRS, late: 0, started: false, resets: 0, repairs: 0 };
    Save.store();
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
  // standings after the stages driven so far
  board(e) {
    const done = this.stages(e).slice(0, e.times.length);
    const rows = RIVALS.map((r, i) => ({ name: r.name, flag: r.flag, t: done.reduce((a, s) => a + rivalTime(s, i), 0) }));
    rows.push({ name: 'You', you: true, t: this.total(e) });
    rows.sort((a, b) => a.t - b.t); rows.forEach((r, i) => { r.pos = i + 1; r.gap = r.t - rows[0].t; });
    return { rows, pos: rows.find((r) => r.you).pos };
  },
  // a stage of the rally is done. add pays prize money. Returns the final result after the last stage
  finish(run, add) {
    const e = this.ev; if (!e) return null;
    const sn = this.season(e), c = COUNTRIES[e.ci];
    e.times.push(run.finishT); e.dmg = Object.assign({}, run.dmg); e.resets += run.resets; e.started = false; e.free = REPAIRS;
    if (this.next(e)) return null;
    const b = this.board(e), key = rallyKey(c, sn), was = Save.d.events[key], paid = Save.d.paidEvent[key] || 9;
    const end = { t: this.total(e), pos: b.pos, rows: b.rows, late: e.late, times: e.times, ci: e.ci, iron: b.pos === 1 && !e.resets && !e.repairs, best: !was || this.total(e) < was.t };
    if (b.pos < paid) { add('Rally mode P' + b.pos, EVENT_PAY[b.pos - 1] - (paid <= 8 ? EVENT_PAY[paid - 1] : 0)); Save.d.paidEvent[key] = b.pos; }
    Save.d.events[key] = { t: Math.min(end.t, was ? was.t : Infinity), pos: Math.min(b.pos, was ? was.pos : 9), iron: end.iron || !!(was && was.iron) };
    Save.d.event = null;
    return end;
  },
};
