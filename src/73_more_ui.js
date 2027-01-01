'use strict';
// ---------- screens for rally mode, goals, replays, files and installing ----------
(() => {
  const $ = (id) => document.getElementById(id);
  const screen = (title, back, body) => '<section class="screen">' + UI.bar(title, back) + '<div class="scroll"><div class="wrap">' + body + '</div></div></section>';
  const opt = (title, text, right) => '<div class="panel opt"><div><b>' + title + '</b><span>' + text + '</span></div>' + (right || '') + '</div>';
  let sure = false, last = null, waiting = null, page = 0;
  const worn = (q) => (q.wear ? Math.round(q.wear * 100) + '% worn' : 'New') + (q.dmg > 0 ? ', ' + Math.max(1, Math.round(q.dmg * 100)) + '% damaged' : '');
  // the forecast for the next stage, and the tyres to choose from
  function tyres(e, n) {
    const s = Rally.stages(e)[n], q = Rally.plan(e, n), road = Rally.place(e, n), can = Rally.canFit(e), on = e.sets[e.fit];
    e.sets[e.fit].dmg = e.dmg.tyres;
    return '<div class="panel side fore"><h3>SS' + (n + 1) + ' forecast</h3><p><b>' + Cond.forecast(q) + '.</b></p><p>' + Cond.light(q) + '.</p><p>' + Cond.road(s, q, road.place, road.pos) + '.</p></div>' +
      '<div class="set wide" id="tyres"><p class="note" style="margin:0 0 4px">Two sets of tyres for the whole rally. ' + (e.sets.length < TYRE_SETS ? 'One is still on the truck.' : can ? 'A new set can still be swapped for another kind.' : 'Both are in use.') + '</p>' +
      e.sets.map((t, i) => opt(TYRE[t.type].name + ' tyres' + (i === e.fit ? ', on the car' : ''), TYRE[t.type].text + '. ' + worn(t), i === e.fit ? '' : '<button class="btn sm" data-a="oldtyres" data-v="' + i + '"' + (e.started ? ' disabled' : '') + '>Fit</button>')).join('') +
      (can ? '<div class="panel opt tyrepick"><b>' + (on.wear ? 'Fit a new set' : 'Choose the kind') + '</b><div>' + TYRES.map((t) => '<button class="btn sm stack' + (!on.wear && on.type === t.id ? ' on' : '') + '" data-a="newtyres" data-v="' + t.id + '" aria-pressed="' + (!on.wear && on.type === t.id) + '">' + t.name + '<small>' + t.text + '</small></button>').join('') + '</div></div>' : '') + '</div>';
  }

  // ----- rally mode -----
  UI.SCREENS.event = (ci) => {
    if (ci != null && !isNaN(ci)) page = +ci;
    const e = Rally.ev;
    if (!e) {
      const c = COUNTRIES[page];
      return screen('Rally mode', 'rally', '<div class="plate rhead"><div class="band">' + UI.flagBand(c.id) + '</div><div class="in"><div><b>' + c.name + '</b><p>Three stages in a row, one try at each. Read the forecast, choose your tyres, and look after the car.</p></div></div></div>' +
        '<div class="set wide">' + opt('Tyres', 'Two sets for three stages. They wear, and the wrong kind costs seconds') + opt('Weather', 'Rain, fog or darkness can arrive in the middle of a stage') + opt('Damage', 'It stays until you repair it. Nose: less power, and a wrecked engine cuts out. Sides: slower steering. Tail: less grip') + opt('Service', REPAIRS + ' free repairs after each stage. More cost ' + LATE_REPAIR + ' seconds each') +
        opt('No second try', 'Leaving a stage costs ' + LATE_LEAVE + ' seconds, and a reset ' + LATE_RESET) + opt('Prize money', 'Up to ' + UI.fmtCr(EVENT_PAY[0]) + ' credits for the win. Stage medals count too') + '</div>' +
        '<button class="btn go stack" data-a="beginevent" data-v="' + page + '">Start the rally<small>in your ' + CAR_BY_ID[Save.d.car].name + '</small></button>');
    }
    const c = COUNTRIES[e.ci], n = e.times.length, next = Rally.next(e), b = n ? Rally.board(e) : null;
    const parts = PARTS.map((p) => { const v = e.dmg[p.id], pc = v > 0 ? Math.max(1, Math.round(v * 100)) : 0; return opt(p.hurt + (pc ? ': ' + pc + '% damaged' : ''), hurtText(p.id, e.dmg) + '<i class="life"><i style="width:' + pc + '%;background:' + hurtColor(v) + '"></i></i>', n && !e.started ? '<button class="btn sm" data-a="repair" data-v="' + p.id + '"' + (v > 0 ? '' : ' disabled') + '>Repair' + (e.free > 0 ? '' : ' +' + LATE_REPAIR + 's') + '</button>' : ''); }).join('');
    return screen(c.rally, 'title', '<div class="stages">' + Rally.stages(e).map((s, i) => '<div class="panel opt"><div><b>SS' + (i + 1) + ' ' + s.name + '</b><span>' + s.blurb + '</span></div><span class="etime num">' + (i < n ? fmtTime(e.times[i]) : i === n ? 'Next' : '') + '</span></div>').join('') + '</div>' +
      (e.started ? '<div class="news">You left SS' + (n + 1) + '. Starting it again costs ' + LATE_LEAVE + ' seconds.</div>' : '') +
      tyres(e, n) +
      '<div class="set wide"><p class="note" style="margin:0 0 4px">' + CAR_BY_ID[e.car].name + (n && !e.started ? ' in service. ' + (e.free ? e.free + (e.free === 1 ? ' free repair' : ' free repairs') + ' left.' : 'More repairs cost ' + LATE_REPAIR + ' seconds each.') : '.') + (e.late ? ' ' + e.late + ' seconds added so far.' : '') + '</p>' + parts + '</div>' +
      '<div class="acts"><button class="btn go stack" data-a="runevent">Start SS' + (n + 1) + '<small>' + next.name + '</small></button><button class="btn' + (sure ? ' sure' : '') + '" data-a="retire">' + (sure ? 'Retire for good?' : 'Retire') + '</button></div>' +
      (b ? '<div class="panel side"><h3>After ' + n + ' of 3 stages</h3>' + UI.boardRows(b.rows, UI.timeCells) + '</div>' : ''));
  };
  UI.SCREENS.eventend = () => {
    const c = COUNTRIES[last.ci];
    return screen(c.rally, 'rally', '<div class="plate rtime"><span class="pix">Rally mode · ' + c.name + '</span><div class="big">' + fmtTime(last.t) + '</div><div class="sub"><span class="chip' + (last.pos === 1 ? ' gold' : '') + '">P' + last.pos + ' of 8</span>' + (last.best ? '<span class="chip good">Your best</span>' : '') + (last.late ? '<span class="chip bad">+' + last.late + ' s added</span>' : '') + (last.iron ? '<span class="chip">No repairs, no resets</span>' : '') + '</div></div>' +
      '<div class="panel side"><h3>Final classification</h3>' + UI.boardRows(last.rows, UI.timeCells) + '</div><div class="acts"><button class="btn go" data-a="rally" data-v="' + last.ci + '">Back to ' + c.name + '</button></div>');
  };

  // ----- the rivals -----
  UI.SCREENS.rivals = () => {
    const on = lively(Seasons.cur);
    return screen('The rivals', 'rallies', '<p class="note" style="margin:0">' + (on ? 'In each rally, one of them has a score to settle with you.' : 'You drove in season ' + Seasons.cur.n + ' before these drivers learned their tricks. It keeps its old rival times, so your results there stand. Newer seasons and rally mode have them as described here.') + '</p><div class="set wide">' +
      RIVALS.map((r, i) => { return '<div class="panel opt"><div><b><span class="fl">' + UI.flagBand(r.flag) + '</span> ' + r.name + '</b><span>' + aboutRival(i) + '</span></div></div>'; }).join('') + '</div>');
  };

  // ----- goals and records -----
  UI.SCREENS.records = () => {
    const s = Save.d.stats, n = GOALS.filter((g) => Save.d.goals[g.id]).length, kmh = s.top / 7.5 * 3.6, mph = Save.d.set.mph;
    const cell = (v, label) => '<div class="panel"><b class="num">' + v + '</b><span>' + label + '</span></div>';
    const long = (t) => (t >= 3600 ? Math.floor(t / 3600) + ' h ' + Math.floor(t % 3600 / 60) + ' min' : Math.floor(t / 60) + ' min ' + Math.floor(t % 60) + ' s');
    return screen('Goals', 'title', '<div class="tally">' + cell(s.runs, 'stages finished') + cell(s.dist.toFixed(1) + ' km', 'driven') + cell(long(s.time), 'at the wheel') + cell(s.top ? Math.round(mph ? kmh * 0.621 : kmh) + (mph ? ' mph' : ' km/h') : '-', 'top speed') + cell(long(s.air), 'in the air') + cell(long(s.drift), 'sideways') + cell(s.hits, 'hits') + cell(s.resets, 'resets') + '</div>' +
      '<p class="note" style="margin:0">' + n + ' of ' + GOALS.length + ' goals reached. Each pays once.</p><div class="set wide goals">' + GOALS.map((g) => '<div class="panel opt' + (Save.d.goals[g.id] ? ' got' : '') + '"><div><b>' + g.name + '</b><span>' + g.text + '</span></div><span class="gpay num">' + (Save.d.goals[g.id] ? 'Done' : UI.fmtCr(g.pay) + ' CR') + '</span></div>').join('') + '</div>');
  };

  // ----- replays -----
  const SPEEDS = [0.5, 1, 2, 4];
  UI.SCREENS.replay = () => { const R = G.replay; return '<div class="rbar"><button class="btn sm back2 back" data-a="endreplay">Close</button><button class="btn sm" data-a="rpause">' + (R.paused ? (R.over ? 'Again' : 'Play') : 'Pause') + '</button><button class="btn sm" data-a="rspeed">' + ({ 0.5: 'Half speed', 1: 'Normal speed', 2: 'Speed x2', 4: 'Speed x4' })[R.speed] + '</button></div>'; };
  UI.replayEnded = () => { if (G.replay) { G.replay.over = true; UI.show('replay'); } };
  function watch(id, g) { const st = STAGE_BY_ID[id]; if (!g || !g.data || !unpackGhost(g.data)) { UI.toast('No recording'); return; } UI.startStage(id, { replay: g, home: st.free ? [st.free === 'daily' ? 'daily' : 'tracks'] : ['rally', st.ci] }); }

  // ----- files -----
  const said = (r) => { if (r === 'saved') UI.toast('File saved'); };
  function opened(o) {
    if (!o) { UI.SCREENS.nofile = () => box('That did not work', 'The file is damaged, or it is not from Dustline Rally.'); UI.show('nofile'); return; }
    if (o.dustline === 'ghost') {
      const r = Files.takeGhost(o);
      UI.SCREENS.nofile = () => box(r.error ? 'Ghost not added' : 'Ghost ready', r.error || cleanName(o.name) + ' did ' + r.stage.name + ', ' + r.stage.country.name + ', in ' + fmtTime(o.t) + '.' + (Save.d.set.ghost ? '' : ' Turn on Ghost car in Settings to see it.'), r.error ? '' : '<button class="btn go" data-a="drive" data-v="' + r.stage.id + '">Race it</button>');
      UI.show('nofile'); return;
    }
    waiting = Files.look(o) ? o : null;
    if (!waiting) { opened(null); return; }
    UI.show('progress');
  }
  const box = (title, text, more) => '<section class="screen"><div class="panel dlg"><h2>' + title + '</h2><p>' + text + '</p>' + (more || '') + '<button class="btn" data-a="title">Close</button></div></section>';
  UI.SCREENS.progress = () => {
    const f = Files.look(waiting), line = (n, cr, sn) => n + (n === 1 ? ' stage' : ' stages') + ' driven, ' + UI.fmtCr(cr) + ' credits, ' + sn + (sn === 1 ? ' season' : ' seasons');
    return '<section class="screen"><div class="panel dlg"><h2>Replace progress?</h2><p>File' + (f.at ? ' from ' + new Date(f.at).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }) : '') + ': ' + line(f.stages, f.credits, f.seasons) + '.</p><p>This device: ' + line(Object.keys(Save.d.best).length, Save.d.credits, Seasons.list.length) + '. It will be gone.</p><button class="btn go" data-a="settings">Keep this device\u2019s</button><button class="btn" data-a="saveprogress">Save this device\u2019s first</button><button class="btn sure" data-a="takeprogress">Replace with the file</button></div></section>';
  };

  UI.SCREENS.install = () => '<section class="screen"><div class="panel dlg"><h2>Install</h2>' + (App.install === 'ios' ? '<div class="keys"><kbd>1</kbd><span>Tap the Share button in Safari</span><kbd>2</kbd><span>Choose Add to Home Screen</span><kbd>3</kbd><span>Open Dustline from your home screen</span></div><p>The installed game may start with its own progress. If you have some here, save it to a file first, in Settings.</p>' : '<p>Use your browser\u2019s menu: Install app, or Add to Home screen.</p>') + '<button class="btn go" data-a="title">Done</button></div></section>';

  Object.assign(UI.ACTIONS, {
    event(v) { sure = false; const e = Rally.ev; UI.show('event', e ? e.ci : v != null && v !== '' ? +v : undefined); },
    eventend() { UI.show('eventend'); },
    beginevent(v) { Rally.begin(Seasons.cur, +v); sure = false; UI.show('event', +v); },
    newtyres(v) { sure = false; if (Rally.fitNew(v)) Audio2.buy(); UI.again(); },
    oldtyres(v) { sure = false; Rally.fitOld(+v); UI.again(); },
    rivals() { UI.show('rivals'); },
    runevent() { const e = Rally.ev; if (!e) return; Save.d.seen.help = 1; Rally.enter(); UI.startStage(Rally.next(e).id, { event: true }); },
    repair(v) { sure = false; if (Rally.repair(v)) Audio2.buy(); UI.again(); },
    retire() { if (!sure) { sure = true; UI.again(); return; } const ci = Rally.ev ? Rally.ev.ci : 0; sure = false; Rally.retire(); UI.show('rally', ci); UI.toast('Retired'); },
    records() { UI.show('records'); },
    watch(v) { watch(v, Save.ghost(v)); },
    watchfriend(v) { watch(v, Files.friend(v)); },
    endreplay() { const h = UI.home() || ['title']; UI.act(h[0], h[1]); },
    rpause() { const R = G.replay; if (R.over) { R.over = false; R.t = 0; G.run.car.fi = G.W.track.startI; R.paused = false; } else R.paused = !R.paused; UI.show('replay'); },
    rspeed() { const R = G.replay; R.speed = SPEEDS[(SPEEDS.indexOf(R.speed) + 1) % SPEEDS.length]; UI.show('replay'); },
    sendghost(v) { const f = Files.ghostFile(STAGE_BY_ID[v]); if (f) Files.send(f).then(said); else UI.toast('No ghost to send'); },
    saveprogress() { Files.send(Files.progressFile()).then(said); },
    openfile() { Files.pick(opened); },
    takeprogress() { if (!waiting) return; const went = Files.takeProgress(waiting); waiting = null; if (!went) { opened(null); return; } UI.refresh(); UI.show('title'); UI.toast('Progress replaced'); },
  });
  UI.opened = opened;
  UI.rallyEnd = (end) => { last = end; };
})();
