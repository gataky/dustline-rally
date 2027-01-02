'use strict';
// ---------- saved progress and championship rules ----------
const SAVE_KEY = 'dustline.save.v1', GHOST_KEY = 'dustline.ghost.';
const MEDAL_NAMES = ['', 'Bronze', 'Silver', 'Gold'];
const MEDAL_PAY = [0, 300, 700, 1200];
const RALLY_PAY = [3000, 2200, 1600, 1100, 800, 400, 200, 100];
const UNLOCK_POS = 5;
function defaultSave() {
  return {
    v: 1, credits: 0, owned: { pikku: 1 }, car: 'pikku', paint: {}, best: {}, paidMedal: {}, paidRally: {}, seen: {}, scoreV: 3, open: 0, seasons: [], tracks: [], day: null, daily: {},
    tune: {}, levels: {}, goals: {}, event: null, events: {}, paidEvent: {}, name: '', plain: {}, grudge: {}, school: {}, draft: null,
    set: { vol: 0.8, music: 1, voice: 1, notes: 1, cam: 'fixed', camV: 2, auto: null, vib: 1, gfx: 1, mph: 0, ghost: 1, steer: 'buttons', pads: 1, swap: 0, assist: 1 },
    stats: { runs: 0, dist: 0, air: 0, hits: 0, time: 0, resets: 0, drift: 0, top: 0 }, stamp: 0,
  };
}
const Save = {
  d: defaultSave(), ok: true, cloud: null,
  load() {
    try {
      const s = localStorage.getItem(SAVE_KEY);
      if (s) this.merge(JSON.parse(s));
    } catch (e) { this.ok = false; }
  },
  merge(o) {
    if (!o || o.v !== 1) return;
    const d = defaultSave();
    for (const k in o) if (k === 'set' || k === 'stats') Object.assign(d[k], o[k]); else d[k] = o[k];
    if (!d.set.camV) { d.set.camV = 2; d.set.cam = 'fixed'; } // version 3 made the fixed view the default
    if (!o.plain) { // from before the rivals had characters: seasons already driven in keep the rivals they had
      d.plain = {}; const ids = Object.keys(d.best || {});
      if (ids.some((id) => STAGE_BY_ID[id] && STAGES.includes(STAGE_BY_ID[id]))) d.plain.s1 = 1;
      for (const q of Array.isArray(d.seasons) ? d.seasons : []) if (q && q.key && ids.some((id) => id.startsWith(q.key + '-'))) d.plain[q.key] = 1;
    }
    this.d = d; Seasons.sync(d.seasons); Tracks.sync(d);
    if (!(o.scoreV >= 3)) { // version 9 changed the handling: old times no longer compare, so they are cleared. Open rallies, cars and credits stay.
      let open = d.open || 0;
      try { for (let ci = 1; ci < COUNTRIES.length && unlocked(ci, Seasons.list[0]); ci++) open = Math.max(open, ci); } catch (e) { /* keep what we have */ }
      d.open = open; d.best = {}; d.scoreV = 3;
      try { for (const s of STAGES) localStorage.removeItem(GHOST_KEY + s.id); localStorage.setItem(SAVE_KEY, JSON.stringify(d)); } catch (e) { /* ignore */ }
    }
  },
  store() {
    this.d.stamp = Date.now();
    try { this.put(SAVE_KEY, JSON.stringify(this.d)); this.ok = true; } catch (e) { this.ok = false; }
    if (this.cloud) this.cloud.push();
  },
  // write to the browser's storage; when it is full, drop ghosts until it fits: oldest season first, then other tracks
  put(key, text) {
    for (;;) {
      try { localStorage.setItem(key, text); return; } catch (e) {
        if (!e || (e.name !== 'QuotaExceededError' && e.name !== 'NS_ERROR_DOM_QUOTA_REACHED')) throw e;
        let old = null;
        for (const stages of Seasons.list.map((sn) => sn.stages).concat([Tracks.tries, Tracks.mine.slice().reverse(), Tracks.day || []].map((q) => [].concat(q)))) { old = stages.find((s) => GHOST_KEY + s.id !== key && localStorage.getItem(GHOST_KEY + s.id) !== null); if (old) break; }
        if (!old) throw e;
        localStorage.removeItem(GHOST_KEY + old.id);
      }
    }
  },
  ghost(id) { try { const s = localStorage.getItem(GHOST_KEY + id); return s ? JSON.parse(s) : null; } catch (e) { return null; } },
  setGhost(id, g) { try { this.put(GHOST_KEY + id, JSON.stringify(g)); } catch (e) { /* storage full or blocked: the ghost is a nicety */ } },
  // optional account save: each player's own private document, when the page is granted a database
  async initCloud(onPull) {
    try {
      if (!window.claude || !window.claude.use) return;
      const [db, user] = await Promise.all([window.claude.use('db'), window.claude.use('user')]);
      if (!db || !user) return;
      const id = await user.id(); if (!id) return;
      const ref = db.doc('data/users/' + id + '/save');
      const c = { on: false, busy: false, dirty: false, timer: 0 };
      c.push = () => { if (!c.on) return; c.dirty = true; clearTimeout(c.timer); c.timer = setTimeout(c.flush, 1500); };
      c.flush = async () => {
        if (c.busy || !c.dirty) return;
        c.busy = true; c.dirty = false;
        try { await ref.set(JSON.parse(JSON.stringify(Save.d))); } catch (e) { if (e && (e.code === 'invalid_argument' || e.code === 'revoked' || e.code === 'not_granted' || e.code === 'quota_exceeded')) c.on = false; }
        c.busy = false; if (c.dirty && c.on) c.push();
      };
      const snap = await ref.get();
      c.on = true; this.cloud = c;
      const o = snap.exists ? snap.data() : null;
      if (o && o.v === 1 && (o.stamp || 0) > (this.d.stamp || 0)) {
        this.merge(JSON.parse(JSON.stringify(o)));
        try { localStorage.setItem(SAVE_KEY, JSON.stringify(this.d)); } catch (e) { /* local copy is optional here */ }
        if (onPull) onPull();
      } else if (this.d.stamp) c.push();
    } catch (e) { /* no account save in this view */ }
  },
  reset() {
    const set = this.d.set;
    try { for (const k of Object.keys(localStorage)) if (k.startsWith(GHOST_KEY) || k.startsWith(FRIEND_KEY)) localStorage.removeItem(k); } catch (e) { /* ignore */ }
    this.d = defaultSave(); Seasons.sync([]); Tracks.tries = []; Tracks.sync(this.d); this.d.set = set; this.store();
  },
};

function parOf(stage) { return stage.par || (typeof PARS !== 'undefined' && PARS[stage.id]) || stage_lenGuess(stage); }
function stage_lenGuess(stage) { return 60; }
function medalTimes(stage) { const p = parOf(stage); return [p * 1.4, p * 1.2, p * 1.07]; } // bronze, silver, gold
function medalFor(stage, t) { const m = medalTimes(stage); return t <= m[2] ? 3 : t <= m[1] ? 2 : t <= m[0] ? 1 : 0; }
// rivalTime and rivalOut are in 63_rivals.js
function stageBoard(stage, myT) {
  const rows = RIVALS.map((r, i) => ({ name: r.name, flag: r.flag, t: rivalTime(stage, i), out: rivalOut(stage, i) ? 'Out' : '' }));
  if (myT != null) rows.push({ name: 'You', you: true, t: myT });
  return rank(rows);
}
// the functions below look at one season: the one on screen unless told otherwise
const stagesOf = (country, sn) => (sn || Seasons.cur).rallies[COUNTRIES.indexOf(country)];
// classification over the stages of a rally the player has finished
function rallyBoard(country, sn) {
  const best = Save.d.best, stages = stagesOf(country, sn), done = stages.filter(s => best[s.id]);
  if (!done.length) return null;
  const outs = rallyOuts(done[0].season, done[0].ci), last = Math.max(...done.map((s) => s.si));
  const rows = RIVALS.map((r, i) => ({ name: r.name, flag: r.flag, t: done.reduce((a, s) => a + rivalTime(s, i), 0), out: outs[i] <= last ? 'SS' + (outs[i] + 1) : '' }));
  rows.push({ name: 'You', you: true, t: done.reduce((a, s) => a + best[s.id].t, 0) });
  rank(rows);
  return { rows, complete: done.length === stages.length, done: done.length, pos: rows.find(r => r.you).pos };
}
function rallyPos(country, sn) { const b = rallyBoard(country, sn); return b && b.complete ? b.pos : 0; }
function unlocked(ci, sn) { sn = sn || Seasons.cur; if (ci === 0 || (sn.n === 1 && ci <= (Save.d.open || 0))) return true; if (sn.rallies[ci] && sn.rallies[ci].some((s) => Save.d.best[s.id])) return true; const p = rallyPos(COUNTRIES[ci - 1], sn); return p > 0 && p <= UNLOCK_POS; } // once driven in, a country stays open, whatever the rivals do
function seasonBoard(sn) {
  const pts = {}; RIVALS.forEach(r => pts[r.name] = 0); pts.You = 0;
  let rallies = 0;
  for (const c of COUNTRIES) { const b = rallyBoard(c, sn); if (!b || !b.complete) continue; rallies++; b.rows.forEach(r => pts[r.name] += r.out ? 0 : POINTS[r.pos - 1] || 0); }
  const rows = Object.keys(pts).map(n => ({ name: n, you: n === 'You', pts: pts[n], flag: (RIVALS.find(r => r.name === n) || {}).flag }));
  rows.sort((a, b) => b.pts - a.pts || (a.you ? -1 : 1));
  rows.forEach((r, i) => r.pos = i + 1);
  return { rows, rallies, pos: rows.find(r => r.you).pos, complete: rallies === COUNTRIES.length };
}
function nextStage() {
  for (let ci = 0; ci < COUNTRIES.length; ci++) { if (!unlocked(ci)) break; for (const s of stagesOf(COUNTRIES[ci])) if (!Save.d.best[s.id]) return s; }
  // everything driven: point at the weakest rally the player can still improve
  let worst = null, wp = 0;
  for (let ci = 0; ci < COUNTRIES.length; ci++) { if (!unlocked(ci)) break; const p = rallyPos(COUNTRIES[ci]); if (p > wp) { wp = p; worst = COUNTRIES[ci]; } }
  return stagesOf(worst || COUNTRIES[0])[0];
}
function medalCount(sn) { let n = 0, g = 0, drove = 0; for (const s of (sn || Seasons.cur).stages) { const b = Save.d.best[s.id]; if (b) drove++; if (b && b.medal) { n++; if (b.medal === 3) g++; } } return { n, g, drove }; }

// where the prize already paid for a rally is noted
const rallyKey = (c, sn) => (sn.n === 1 ? c.id : sn.key + '-' + c.id);
// bank a finished run; returns what changed, for the results screen
function bankRun(run) {
  const stage = run.W.stage, c = stage.country, sn = stage.season, d = Save.d, t = run.finishT;
  const prev = d.best[stage.id] || null;
  const daily = stage.free === 'daily', firstGo = daily && !d.daily[stage.date];
  const out = { t, prev: prev ? prev.t : null, newBest: !prev || t < prev.t, medal: medalFor(stage, t), pay: [], credits: 0, unlockedNext: false };
  const add = (label, n) => { if (n > 0) { out.pay.push([label, n]); out.credits += n; } };
  if (sn || firstGo) add('Stage finished', 150);
  if (sn && run.hits === 0 && run.resets === 0) add('Clean run', 100);
  const paid = d.paidMedal[stage.id] || 0;
  if (out.medal > paid && (sn || daily)) { add(MEDAL_NAMES[out.medal] + ' medal', MEDAL_PAY[out.medal] - MEDAL_PAY[paid]); d.paidMedal[stage.id] = out.medal; }
  const posBefore = sn ? rallyPos(c, sn) : 0, seasonBefore = sn && seasonBoard(sn);
  const nextWasOpen = sn && stage.ci + 1 < COUNTRIES.length && unlocked(stage.ci + 1, sn);
  if (out.newBest) {
    d.best[stage.id] = { t, splits: run.splitT.slice(), medal: Math.max(out.medal, prev ? prev.medal : 0), car: run.car.spec.id };
    Save.setGhost(stage.id, { data: packGhost(run.rec), car: run.car.spec.id, paint: d.paint[run.car.spec.id] || 0, t });
  } else if (out.medal > prev.medal) prev.medal = out.medal;
  if (daily) { const was = d.daily[stage.date]; if (!was || t < was[0]) d.daily[stage.date] = [Math.round(t * 100) / 100, Math.max(out.medal, was ? was[1] : 0)]; }
  if (sn) {
    const payKey = rallyKey(c, sn), posAfter = rallyPos(c, sn);
    out.rallyPos = posAfter; out.rallyDone = posAfter > 0; out.rallyJust = posAfter > 0 && posBefore === 0;
    if (posAfter > 0) {
      const paidR = d.paidRally[payKey] || 9;
      if (posAfter < paidR) { add(c.rally + ' P' + posAfter, RALLY_PAY[posAfter - 1] - (paidR <= 8 ? RALLY_PAY[paidR - 1] : 0)); d.paidRally[payKey] = posAfter; }
    }
    out.unlockedNext = !nextWasOpen && stage.ci + 1 < COUNTRIES.length && unlocked(stage.ci + 1, sn);
    out.grudge = Grudge.check(stage, add);
    const sb = seasonBoard(sn);
    out.champion = sb.complete && sb.pos === 1 && !(seasonBefore.complete && seasonBefore.pos === 1);
    out.seasonDone = sb.complete && !seasonBefore.complete;
  }
  out.friend = Files.friend(stage.id);
  if (run.dmg) { out.event = Rally.finish(run, add) || { more: true }; out.call = Rally.call; }
  d.credits += out.credits;
  d.stats.runs++; d.stats.dist += run.W.track.length / 7.5 / 1000; d.stats.air += run.airT; d.stats.hits += run.hits; d.stats.time += t;
  d.stats.resets += run.resets; d.stats.drift += run.driftT; d.stats.top = Math.max(d.stats.top, run.topSpeed);
  out.board = run.dmg && Rally.stage || stageBoard(stage, t);
  out.stagePos = out.board.find(r => r.you).pos;
  out.goals = Goals.check(run, out);
  Save.store();
  return out;
}
