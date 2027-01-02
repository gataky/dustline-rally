'use strict';
// ---------- menus, HUD, input ----------
const UI = (() => {
  const $ = (id) => document.getElementById(id);
  const U = {};
  let screen = '', touchMode = false, results = null, curCountry = 0, garageIdx = 0, garageFrom = 'title', settingsFrom = 'title', ang = 0;
  let homeCard = '', friend = null, noteIdx = 0, saidTo = -1, voiced = -1, noteKey = '', countT = 0, toastT = 0, deltaT = 0, surfT = 0, lastSurf = -1, mapBase = null, mapT = 0, lastStage = null, confirmReset = false, coach = '';
  const keys = {}, tb = { left: 0, right: 0, brake: 0, gas: 0, hb: 0, slide: 0 };
  const set = () => Save.d.set;
  const fmtCr = (n) => Math.round(n).toLocaleString('en-GB');
  const ICON_BACK = '<svg viewBox="0 0 24 24"><path d="M15 4 6 12l9 8" fill="none" stroke="currentColor" stroke-width="3"/></svg>';
  const ICON_BIN = '<svg viewBox="0 0 24 24"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5" fill="none" stroke="currentColor" stroke-width="2.4"/></svg>';
  const ICON_PLAY = '<svg viewBox="0 0 24 24"><path d="M7 4l13 8-13 8z" fill="currentColor"/></svg>';
  const ICON_SEND = '<svg viewBox="0 0 24 24"><path d="M12 15V3M7 8l5-5 5 5M5 13v7h14v-7" fill="none" stroke="currentColor" stroke-width="2.6"/></svg>';
  const ICON_FWD = '<svg viewBox="0 0 24 24"><path d="M9 4l9 8-9 8" fill="none" stroke="currentColor" stroke-width="3"/></svg>';
  const flagBand = (id) => { const f = FLAGS[id]; let cols = f[0].slice(); if (f[2] != null && cols.length < 3) cols = cols.length === 1 ? [cols[0], f[2], cols[0]] : [cols[0], f[2], cols[1]]; return cols.map(c => '<i style="background:' + cssCol(c) + '"></i>').join(''); };
  const medalDot = (m) => '<span class="medal m' + (m || 0) + '"></span>';
  const SEV_COL = ['', '#ff5a5a', '#ff8a3c', '#ffd23f', '#b7e04a', '#5fd98a', '#8fe0e0'];
  const TOD_NAME = { day: 'Day', sunset: 'Sunset', dusk: 'Dusk', night: 'Night' }, WX_NAME = { clear: 'Clear', rain: 'Rain', snow: 'Snowfall', fog: 'Fog', sand: 'Sandstorm' };
  const kmOf = (len) => (len / 7.5 / 1000);

  // ----- stage mini maps -----
  const _mini = {};
  function miniOf(stage) {
    if (_mini[stage.id]) return _mini[stage.id];
    const tr = buildTrack(stage.script, stage.country.surf, stage.country.width), pts = [];
    for (let i = tr.startI; i <= tr.finishI; i += 4) pts.push(tr.x[i], tr.y[i]);
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    for (let i = 0; i < pts.length; i += 2) { x0 = Math.min(x0, pts[i]); x1 = Math.max(x1, pts[i]); y0 = Math.min(y0, pts[i + 1]); y1 = Math.max(y1, pts[i + 1]); }
    return _mini[stage.id] = { pts, x0, y0, x1, y1, len: tr.length, notes: tr.notes.length };
  }
  function drawMini(cv, stage, pad, lw) {
    const m = miniOf(stage), c = cv.getContext('2d'), W = cv.width, H = cv.height;
    c.clearRect(0, 0, W, H);
    const sc = Math.min((W - pad * 2) / (m.x1 - m.x0 || 1), (H - pad * 2) / (m.y1 - m.y0 || 1));
    const ox = (W - (m.x1 - m.x0) * sc) / 2, oy = (H - (m.y1 - m.y0) * sc) / 2;
    c.lineJoin = c.lineCap = 'round';
    for (const [col, w] of [['rgba(0,0,0,.6)', lw + 3], ['#f3f0e6', lw]]) {
      c.strokeStyle = col; c.lineWidth = w; c.beginPath();
      for (let i = 0; i < m.pts.length; i += 2) { const x = ox + (m.pts[i] - m.x0) * sc, y = oy + (m.pts[i + 1] - m.y0) * sc; if (i) c.lineTo(x, y); else c.moveTo(x, y); }
      c.stroke();
    }
    const dot = (i, col) => { c.fillStyle = col; c.beginPath(); c.arc(ox + (m.pts[i] - m.x0) * sc, oy + (m.pts[i + 1] - m.y0) * sc, lw * 1.5, 0, TAU); c.fill(); };
    dot(0, '#46d98a'); dot(m.pts.length - 2, '#ff5a5a');
    return { sc, ox, oy, m };
  }
  function drawCar(cv, id, paint, a) {
    const c = cv.getContext('2d'); c.imageSmoothingEnabled = false; c.clearRect(0, 0, cv.width, cv.height);
    const m = carModel(id, paint), x = cv.width / 2, y = cv.height * 0.66;
    c.globalAlpha = 0.3; drawStackShadowLive(c, m, x, y, a, 0); c.globalAlpha = 1;
    drawStackLive(c, m, x, y, a);
  }

  // ----- screens -----
  function show(name, arg) {
    screen = name;
    const ui = $('ui');
    $('hud').hidden = !(name === '' || name === 'pause' || name === 'replay');
    $('stage').classList.toggle('replaying', name === 'replay');
    if (name === '') { ui.innerHTML = ''; return; }
    if (G.W && !G.attract && G.state !== 'loading' && name !== 'pause' && name !== 'results' && name !== 'lessonend' && name !== 'replay' && !(name === 'settings' && (arg === 'pause' || (!arg && settingsFrom === 'pause'))) && !(name === 'dev' && G.state === 'paused')) toAttract();
    if (toastT > 0.05 && name !== 'pause') toastT = 0.05;
    ui.innerHTML = SCREENS[name](arg);
    ui.querySelectorAll('[data-mini]').forEach(cv => drawMini(cv, STAGE_BY_ID[cv.dataset.mini], 14, 4));
    if (AFTER[name]) AFTER[name](arg);
    const first = ui.querySelector('.btn.go') || ui.querySelector('button');
    if (first && !touchMode) first.focus({ preventScroll: true });
    Audio2.music(name !== 'pause' && name !== 'replay');
  }
  const bar = (title, back, extra) => '<div class="bar"><button class="back" data-a="' + back + '" aria-label="Back">' + ICON_BACK + '</button><h2>' + title + '</h2>' + (extra || '<div class="credits num">' + fmtCr(Save.d.credits) + '<small>CR</small></div>') + '</div>';
  const boardRows = (rows, timeFmt) => '<table class="board"><tbody>' + rows.map(r => '<tr class="' + (r.you ? 'you' : '') + '"><td>' + r.pos + '</td><td>' + (r.flag ? '<span class="fl">' + flagBand(r.flag) + '</span>' : '<span class="fl"><i style="background:#15171c"></i></span>') + r.name + '</td>' + timeFmt(r) + '</tr>').join('') + '</tbody></table>';
  const timeCells = (r) => r.out ? '<td class="t">Out</td><td class="g">' + (r.out === 'Out' ? '' : r.out) + '</td>' : '<td class="t">' + fmtTime(r.t) + '</td><td class="g">' + (r.gap > 0 ? '+' + r.gap.toFixed(2) : '') + '</td>';

  const seasonTag = (sn) => (sn && sn.n > 1 ? 'Season ' + sn.n + ' · ' : '');
  const startSeason = (cls) => '<button class="btn ' + cls + '" data-a="newseason">Start season ' + (Seasons.latest().n + 1) + '<small>21 new stages' + (Seasons.latest().pace > SEASON_KEENEST ? ', faster rivals' : '') + '. You keep your cars and credits</small></button>';

  const dayName = (date) => { const [y, m, d] = date.split('-').map(Number); return new Date(y, m - 1, d).toLocaleDateString('en-GB', { day: 'numeric', month: 'long' }); };
  const stageTag = (st) => (st.free === 'daily' ? 'Daily · ' + dayName(st.date) : st.free === 'school' ? 'Driving school' : st.free ? (Editor.draftOf(st.code) ? 'Editor' : 'Workshop') : 'SS' + (st.si + 1));
  const homeOf = (st) => (st.free === 'daily' ? 'daily' : st.free === 'school' ? 'school' : !st.free ? 'rally' : Tracks.isMine(st.id) ? 'tracks' : Tracks.trial && Tracks.trial.id === st.id ? 'editor' : 'workshop');
  // a stage with its map, times and whatever buttons the screen wants
  const friendLine = (s) => { const f = Files.friend(s.id), b = Save.d.best[s.id]; return f ? '<div class="fr num">' + cleanName(f.name) + ' ' + fmtTime(f.t) + (b ? (b.t < f.t ? ' · beaten' : ' · ' + fmtDelta(b.t - f.t)) : '') + '<button class="ic" data-a="watchfriend" data-v="' + s.id + '" aria-label="Watch this run">' + ICON_PLAY + '</button></div>' : ''; };
  const stageCard = (s, tag, acts) => {
    const m = miniOf(s), mt = medalTimes(s), bs = Save.d.best[s.id];
    return '<div class="panel stg"><canvas width="152" height="152" data-mini="' + s.id + '"></canvas><div class="mid"><span class="pix ss">' + tag + ' · ' + kmOf(m.len).toFixed(1) + ' km</span><b>' + s.name + '</b><div class="meta">' + TOD_NAME[s.tod] + ' · ' + WX_NAME[s.weather] + ' · ' + s.blurb + '</div>' +
      '<div class="best num">' + (bs ? medalDot(bs.medal) + fmtTime(bs.t) + (Files.hasGhost(s.id) ? '<span class="ics"><button class="ic" data-a="watch" data-v="' + s.id + '" aria-label="Watch your run on ' + s.name + '">' + ICON_PLAY + '</button><button class="ic" data-a="sendghost" data-v="' + s.id + '" aria-label="Send your ghost on ' + s.name + '">' + ICON_SEND + '</button></span>' : '') : '<span style="color:var(--mute)">Not driven</span>') + '</div>' +
      '<div class="tg num"><span>' + medalDot(3) + ' ' + fmtTime(mt[2]) + '</span><span>' + medalDot(2) + ' ' + fmtTime(mt[1]) + '</span><span>' + medalDot(1) + ' ' + fmtTime(mt[0]) + '</span></div>' + friendLine(s) + '</div>' + acts + '</div>';
  };
  // a stage in another country goes by way of that country's screen: its stages, the board, the car and rally mode
  const onward = (s, other) => other ? ' data-a="rally" data-v="' + s.ci + '"' : ' data-a="drive" data-v="' + s.id + '"';
  const driveBtn = (s) => '<button class="btn go sm" data-a="drive" data-v="' + s.id + '">Drive</button>';

  const rallyPanel = (c, ci) => {
    const e = Rally.ev, here = e && e.ci === ci && e.key === Seasons.cur.key, was = Save.d.events[rallyKey(c, Seasons.cur)];
    return '<button class="panel carpick rmode" data-a="event" data-v="' + ci + '"><div style="text-align:left;flex:1"><b>Rally mode</b><span>' + (here ? 'Under way: SS' + (e.times.length + 1) + ' is next' : was ? 'Best: P' + was.pos + ', ' + fmtTime(was.t) : 'Three stages in a row, with damage, tyres and changing weather') + '</span></div>' + ICON_FWD.replace('<svg', '<svg width="18" height="18"') + '</button>';
  };

  // the rival to beat in this rally
  const grudgePanel = (ci) => {
    const g = Grudge.state(Seasons.cur, ci); if (!g) return '';
    const how = g.won ? 'You beat ' + g.rival.name + ' here.' : !g.done ? '' : g.out ? g.rival.name + ' is out of the rally.' : Math.abs(g.gap).toFixed(2) + ' s ' + (g.ahead ? 'behind you' : 'ahead of you') + ' after ' + g.done + (g.done === 1 ? ' stage.' : ' stages.');
    return '<div class="panel side grudge"><h3>Grudge match</h3><b><span class="fl">' + flagBand(g.rival.flag) + '</span>' + g.rival.name + '</b><p>“' + (g.won ? g.nature.lost : g.complete ? g.nature.won : g.nature.before) + '”</p><p class="note">' + aboutRival(g.r) + '</p>' + (how ? '<p class="num how">' + how + '</p>' : '') + (g.won ? '' : '<p class="note">' + fmtCr(GRUDGE_PAY) + ' credits for beating this driver over the three stages.</p>') + '</div>';
  };

  const SCREENS = {
    title() {
      const ns = nextStage(), mc = medalCount(), drove = mc.drove, fresh = Seasons.canStart(), won = fresh && seasonBoard(Seasons.latest()).pos === 1;
      return '<section class="screen clear" id="s-title"><div class="logo"><h1>Dustline</h1><div class="dust"><i></i><i></i><i></i><i></i><span class="plate">RALLY</span></div>' +
        '<p>Seven countries, twenty-one stages, six cars. Every tree, house and car is a stack of flat pixel slices.</p></div>' +
        '<div class="tmenu">' + (App.update ? '<button class="btn sm upd" data-a="update">Update ready<small>Tap to switch to the new version</small></button>' : '') + (won ? startSeason('go') : '') + '<button class="btn' + (won ? '' : ' go') + '"' + onward(ns, ns.si === 0 && (drove || Object.keys(Save.d.owned).length > 1)) + '>' + (drove ? 'Continue' : 'Start rally') + '<small>' + seasonTag(ns.season) + 'SS' + (ns.si + 1) + ' ' + ns.name + ' · ' + ns.country.name + '</small></button>' + (fresh && !won ? startSeason('sm stack') : '') +
        '<div class="row"><button class="btn sm" data-a="rallies">Rallies</button><button class="btn sm" data-a="garage">Garage</button><button class="btn sm" data-a="settings">Settings</button>' + (Dev.on ? '<button class="btn sm" data-a="devopen">Dev</button>' : '') + '</div>' +
        '<div class="row"><button class="btn sm" data-a="daily">Daily</button><button class="btn sm" data-a="tracks">My tracks</button><button class="btn sm" data-a="records">Goals</button><button class="btn sm" data-a="school">School</button></div>' +
        '<div class="tstat"><span><b>' + drove + '</b>/21 stages</span><span><b>' + mc.n + '</b> medals</span><span><b>' + fmtCr(Save.d.credits) + '</b> credits</span>' + (App.install ? '<button class="tlink" data-a="install">Install the game</button>' : '') + (Save.ok ? '' : '<span style="color:var(--bad)">This browser is blocking saves</span>') + '</div></div></section>';
    },
    rallies() {
      const sb = seasonBoard(), sn = Seasons.cur, n = Seasons.list.length, mc = medalCount(), last = sn === Seasons.latest();
      const arrow = (a, label, icon, on) => n > 1 ? '<button class="back" data-a="' + a + '" aria-label="' + label + '"' + (on ? '' : ' disabled') + '>' + icon + '</button>' : '';
      let h = '<section class="screen">' + bar('Championship', 'title') + '<div class="scroll"><div class="wrap"><div class="seas">' + arrow('sprev', 'Previous season', ICON_BACK, !!Seasons.at(-1)) +
        '<button class="panel" data-a="seasons"><b>Season ' + sn.n + '</b><span>' + mc.drove + '/21 stages · ' + mc.n + (mc.n === 1 ? ' medal' : ' medals') + '</span><span class="all">All seasons</span></button>' + arrow('snext', 'Next season', ICON_FWD, !last) + '</div>' +
        (Seasons.canStart() ? startSeason('go stack') : last ? '<p class="note" style="margin:0">Finish all seven rallies to open season ' + (sn.n + 1) + ', with 21 new stages.</p>' : '') +
        '<div class="lvl"><b>Rivals</b><div class="seg">' + Object.keys(LEVELS).map((k) => '<button data-a="level" data-v="' + k + '" aria-pressed="' + (levelOf(sn) === k) + '" class="' + (levelOf(sn) === k ? 'on' : '') + '">' + LEVELS[k][0] + '</button>').join('') + '</div></div>' +
        (sn.n > 1 ? '<div class="acts"><button class="btn sm" data-a="share" data-v="season ' + sn.n + '">Share this season</button></div>' : '') + '<div class="rgrid">';
      COUNTRIES.forEach((c, ci) => {
        const open = unlocked(ci), pos = rallyPos(c), b = Save.d.best;
        h += '<button class="plate rally' + (open ? '' : ' locked') + '" data-a="' + (open ? 'rally' : 'locked') + '" data-v="' + ci + '"><div class="band">' + flagBand(c.id) + '</div><div class="in"><div class="no">' + (ci + 1) + '</div><div class="nm"><b>' + c.name + '</b><span>' + c.rally + ' · ' + SURFS[SURF[c.surf]].name + '</span></div>' +
          '<div class="rt">' + (open ? '<div class="dots">' + stagesOf(c).map(s => '<i class="m' + (b[s.id] ? (b[s.id].medal || 0) : '') + '"></i>').join('') + '</div><div class="pos">' + (pos ? 'P' + pos : stagesOf(c).filter(s => b[s.id]).length + '/3') + '</div>' : '<div class="pos">Top ' + UNLOCK_POS + ' in ' + COUNTRIES[ci - 1].name + '</div>') + '</div></div></button>';
      });
      h += '</div><button class="panel carpick rmode" data-a="rivals"><div style="text-align:left;flex:1"><b>The rivals</b><span>' + (lively(sn) ? 'Who is quick where, and who ends up in a ditch' : 'This season keeps the rivals it was driven against') + '</span></div>' + ICON_FWD.replace('<svg', '<svg width="18" height="18"') + '</button><div class="panel side"><h3>Season standings' + (sb.rallies ? ' after ' + sb.rallies + ' of 7 rallies' : '') + '</h3>' +
        (sb.rallies ? boardRows(sb.rows, r => '<td class="t">' + r.pts + ' pts</td>') : '<p class="note">Finish all three stages of a rally to score points. A top-' + UNLOCK_POS + ' result opens the next country.</p>') + '</div></div></div></section>';
      return h;
    },
    seasons() {
      let h = '<section class="screen">' + bar('All seasons', 'rallies') + '<div class="scroll"><div class="wrap">' +
        (Seasons.canStart() ? startSeason('go stack') : '<p class="note" style="margin:0">Pick a season to drive its stages again. Your best times and ghosts are kept for every one. Finish all seven rallies of season ' + Seasons.latest().n + ' to open the next.</p>') + '<div class="rgrid">';
      for (const sn of Seasons.list.slice().reverse()) {
        const sb = seasonBoard(sn), mc = medalCount(sn);
        h += '<div class="scard"><button class="plate rally" data-a="season" data-v="' + sn.n + '"><div class="in"><div class="no">' + sn.n + '</div><div class="nm"><b>Season ' + sn.n + '</b><span>' + (mc.drove ? mc.drove + '/21 stages · ' + mc.n + (mc.n === 1 ? ' medal' : ' medals') : 'Not started') + '</span></div>' +
          '<div class="rt"><div class="pos">' + (sb.complete ? (sb.pos === 1 ? 'Champion' : 'P' + sb.pos) : sb.rallies + '/7') + '</div></div></div></button>' + (sn.n > 1 ? '<button class="btn sm" data-a="askseason" data-v="' + sn.n + '" aria-label="Delete season ' + sn.n + '">' + ICON_BIN + '</button>' : '') + '</div>';
      }
      return h + '</div></div></div></section>';
    },
    dropseason(n) {
      const mc = medalCount(Seasons.list.find((q) => q.n === n));
      return '<section class="screen"><div class="panel dlg"><h2>Delete season ' + n + '?</h2><p>' + (mc.drove ? 'Its 21 stages go for good, with your ' + (mc.drove === 1 ? 'time' : mc.drove + ' times') + ', medals and ghosts.' : 'Its 21 stages go for good. You have not driven any of them.') + ' You keep your cars and credits.</p>' +
        '<p>To be able to get the same stages back, share the season first and save the code.</p><button class="btn go" data-a="seasons">Keep it</button><button class="btn" data-a="share" data-v="season ' + n + '">Share this season</button><button class="btn sure" data-a="dropseason" data-v="' + n + '">Delete season ' + n + '</button></div></section>';
    },
    making() {
      return '<section class="screen"><div class="panel dlg" role="status"><span class="pix" style="color:var(--hot)">21 new stages</span><h2>Season ' + (Seasons.latest().n + 1) + '</h2><p>The robot driver is trying out every road.</p><div class="lbar"><i id="mk-bar"></i></div><span class="pix" id="mk-text" style="color:var(--mute)">' + COUNTRIES[0].name + '</span></div></section>';
    },
    rally(ci) {
      curCountry = ci;
      const c = COUNTRIES[ci], rb = rallyBoard(c), car = CAR_BY_ID[Save.d.car];
      let h = '<section class="screen">' + bar(c.rally, 'rallies') + '<div class="scroll"><div class="wrap"><div class="plate rhead"><div class="band">' + flagBand(c.id) + '</div><div class="in"><div><b>' + c.name + '</b><p>' + c.blurb + '</p></div><span class="tag">' + seasonTag(Seasons.cur) + SURFS[SURF[c.surf]].name + '</span></div></div><div class="cols"><div class="stages">';
      stagesOf(c).forEach((s, si) => { h += stageCard(s, 'SS' + (si + 1), driveBtn(s)); });
      h += '</div><div class="about"><button class="panel carpick" data-a="garage" data-v="rally"><canvas width="64" height="48" id="pickcar"></canvas><div style="text-align:left;flex:1"><b>' + car.name + '</b><span>Change car or paint</span></div>' + ICON_FWD.replace('<svg', '<svg width="18" height="18"') + '</button>' + rallyPanel(c, ci) + grudgePanel(ci) +
        '<div class="panel side"><h3>Classification' + (rb ? (rb.complete ? '' : ' after ' + rb.done + ' of 3 stages') : '') + '</h3>' + (rb ? boardRows(rb.rows, timeCells) : '<p class="note">Seven rivals are waiting. Drive a stage to get on the board.</p>') +
        (rb && rb.complete ? '<p class="note">' + (rb.pos <= UNLOCK_POS ? (ci + 1 < COUNTRIES.length ? COUNTRIES[ci + 1].name + ' is open. ' : '') + 'Drive any stage again to improve your total.' : 'You need a top-' + UNLOCK_POS + ' finish to open ' + (COUNTRIES[ci + 1] ? COUNTRIES[ci + 1].name : 'the finale') + '. Improve any stage time.') + '</p>' : '') + '</div></div></div></div></div></section>';
      return h;
    },
    garage(from) {
      if (from) { garageFrom = from; garageIdx = Math.max(0, CARS.findIndex(c => c.id === Save.d.car)); }
      const c = CARS[garageIdx], owned = !!Save.d.owned[c.id], cur = Save.d.car === c.id, p = Save.d.paint[c.id] || 0, sp = carSpec(c.id, Save.d.tune[c.id]);
      const st = (label, v) => '<div class="stat"><span>' + label + '</span><div class="tr"><i style="width:' + Math.round(clamp(v, 0.05, 1) * 100) + '%"></i></div></div>';
      return '<section class="screen">' + bar('Garage', garageFrom === 'rally' ? 'rally' : 'title') + '<div class="scroll"><div class="wrap"><div class="gar"><div class="turn"><button class="arr" data-a="gprev" aria-label="Previous car">' + ICON_BACK + '</button><canvas id="turn" width="96" height="72"></canvas><button class="arr" data-a="gnext" aria-label="Next car">' + ICON_FWD + '</button></div>' +
        '<div class="ginfo"><span class="pix" style="color:var(--hot)">' + (garageIdx + 1) + ' / ' + CARS.length + ' · ' + ({ fwd: 'Front-wheel drive', rwd: 'Rear-wheel drive', awd: 'All-wheel drive' })[c.drive] + '</span><h3>' + c.name + '</h3><p>' + c.tag + '</p>' +
        st('Power', (sp.power - 0.7) / 0.66) + st('Top speed', (sp.top - 0.75) / 0.41) + st('Grip', (sp.grip - 0.85) / 0.31) + st('Steering', (sp.steer - 0.85) / 0.37) + st('Loose ground', (sp.loose - 0.85) / 0.53) +
        '<div class="sw">' + c.paints.map((pt, i) => '<button class="swatch' + (i === p ? ' on' : '') + '" data-a="paint" data-v="' + i + '" aria-label="Paint ' + (i + 1) + '" style="background:' + cssCol(pt.body) + '"><i style="background:' + cssCol(pt.acc) + '"></i></button>').join('') + '</div>' +
        '<div class="acts">' + (owned ? '<button class="btn go" data-a="gselect"' + (cur ? ' disabled' : '') + '>' + (cur ? 'Your car' : 'Drive this car') + '</button>' : '<button class="btn go" data-a="gbuy"' + (Save.d.credits >= c.price ? '' : ' disabled') + '>Buy<small>' + fmtCr(c.price) + ' credits' + (Save.d.credits >= c.price ? '' : ' · ' + fmtCr(c.price - Save.d.credits) + ' short') + '</small></button>') + '</div></div></div>' +
        (owned ? '<div class="set wide"><p class="note" style="margin:0 0 4px">Upgrades stay with this car. Medal times and rivals do not change.</p>' + PARTS.map((q) => { const l = partLevel(c.id, q.id), cost = l < PART_MAX ? partPrice(c, l) : 0; return '<div class="panel opt"><div><b>' + q.name + ' <span class="pips" aria-label="Level ' + l + ' of ' + PART_MAX + '">' + [0, 1, 2].map((i) => '<i class="' + (i < l ? 'on' : '') + '"></i>').join('') + '</span></b><span>' + q.text + '</span></div>' + (l < PART_MAX ? '<button class="btn sm" data-a="tune" data-v="' + q.id + '"' + (Save.d.credits >= cost ? '' : ' disabled') + '>' + fmtCr(cost) + ' CR</button>' : '<button class="btn sm" disabled>Full</button>') + '</div>'; }).join('') + '</div>' : '') + '</div></div></section>';
    },
    settings(from) {
      if (from) settingsFrom = from;
      const s = set(), seg = (key, opts) => '<div class="seg">' + opts.map(o => '<button data-a="set" data-k="' + key + '" data-v="' + o[0] + '" class="' + (String(s[key]) === String(o[0]) ? 'on' : '') + '">' + o[1] + '</button>').join('') + '</div>';
      const auto = s.auto == null ? (touchMode ? 1 : 0) : s.auto;
      return '<section class="screen">' + bar('Settings', settingsFrom === 'pause' ? 'pause' : 'title', '<span></span>') + '<div class="scroll"><div class="set">' +
        '<div class="panel opt"><div><b>Volume</b></div><input id="vol" type="range" min="0" max="1" step="0.05" value="' + s.vol + '" aria-label="Volume"></div>' +
        '<div class="panel opt"><div><b>Menu music</b></div>' + seg('music', [[1, 'On'], [0, 'Off']]) + '</div>' +
        '<div class="panel opt"><div><b>Co-driver voice</b><span>' + 'Calls hairpins, square corners, crests, water and bridges' + '</span></div>' + seg('voice', [[1, 'On'], [0, 'Off']]) + '</div>' +
        '<div class="panel opt"><div><b>Pace notes</b><span>Arrows for the corners ahead: 1 is tightest, 6 is flat</span></div>' + seg('notes', [[1, 'On'], [0, 'Off']]) + '</div>' +
        '<div class="panel opt"><div><b>Camera</b><span>Fixed keeps north up and leans a little with the car. Steady follows the road. Tight stays locked behind the car</span></div>' + seg('cam', [['fixed', 'Fixed'], ['chase', 'Steady'], ['tight', 'Tight']]) + '</div>' +
        '<div class="panel opt"><div><b>Auto accelerate</b><span>The car drives itself forward. You steer and brake</span></div><div class="seg">' + [[1, 'On'], [0, 'Off']].map(o => '<button data-a="set" data-k="auto" data-v="' + o[0] + '" class="' + (auto === o[0] ? 'on' : '') + '">' + o[1] + '</button>').join('') + '</div></div>' +
        (touchMode ? '<div class="panel opt wrapopt"><div><b>Steering</b><span>' + (sliding() ? 'Put a thumb down anywhere on the steering side and slide. A little turns a little' : 'Two arrows. Touch anywhere near one') + '</span></div>' + seg('steer', [['buttons', 'Arrows'], ['slide', 'Thumb slider']]) + '</div>' +
        '<div class="panel opt wrapopt"><div><b>Button size</b><span>For the driving buttons</span></div>' + seg('pads', [[1, 'Normal'], [1.2, 'Large'], [1.4, 'Extra large']]) + '</div>' +
        '<div class="panel opt wrapopt"><div><b>Steer with</b><span>The brakes go on the other side</span></div>' + seg('swap', [[0, 'Left thumb'], [1, 'Right thumb']]) + '</div>' : '') +
        '<div class="panel opt"><div><b>Ghost car</b><span>Race your own best run, and ghosts from friends</span></div>' + seg('ghost', [[1, 'On'], [0, 'Off']]) + '</div>' +
        '<div class="panel opt"><div><b>Speed in</b></div>' + seg('mph', [[0, 'km/h'], [1, 'mph']]) + '</div>' +
        '<div class="panel opt"><div><b>Vibration</b><span>On phones that support it</span></div>' + seg('vib', [[1, 'On'], [0, 'Off']]) + '</div>' +
        '<div class="panel opt"><div><b>Shadows</b><span>Turn off if the game runs slowly</span></div>' + seg('gfx', [[1, 'On'], [0, 'Off']]) + '</div>' +
        '<div class="panel opt"><div><b>Full screen</b></div><button class="btn sm" data-a="full">Toggle</button></div>' +
        (settingsFrom === 'pause' ? '' : '<div class="panel opt"><div><b>Your name</b><span>Friends see it on ghosts you send</span></div><input id="myname" type="text" maxlength="14" autocomplete="off" spellcheck="false" aria-label="Your name" value="' + cleanName(Save.d.name) + '"></div>' +
        '<div class="panel opt wrapopt"><div><b>Progress file</b><span>Everything you have, to keep safe or move to another device</span></div><button class="btn sm" data-a="saveprogress">Save</button><button class="btn sm" data-a="openfile">Open</button></div>' +
        (App.install ? '<div class="panel opt"><div><b>Install the game</b><span>Full screen, from your home screen</span></div><button class="btn sm" data-a="install">Install</button></div>' : '')) +
        (settingsFrom === 'pause' ? '' : '<div class="panel opt"><div><b>Erase progress</b><span>' + (confirmReset ? 'This deletes every season, track, time, medal, car and credit.' : 'Start the championship again from nothing') + '</span></div>' + (confirmReset ? '<button class="btn sm" data-a="noerase">Keep</button><button class="btn sm" style="background:var(--bad);border-color:var(--bad);color:#2a0606" data-a="erase">Erase</button>' : '<button class="btn sm" data-a="askerase">Erase</button>') + '</div>') +
        '<p class="note" style="padding:6px 14px">Progress saves in this browser after every stage' + (Save.cloud && Save.cloud.on ? ', and to your Claude account so other devices can pick it up.' : '.') + (App.version ? '<br>Version ' + App.version + (App.offline ? ', ready to play offline.' : '.') : '') + '</p></div></div></section>';
    },
    help(stageId) {
      const auto = set().auto == null ? touchMode : !!set().auto;
      return '<section class="screen"><div class="panel dlg"><h2>How to drive</h2>' +
        (touchMode ? '<div class="keys"><kbd>' + (set().swap ? 'Right' : 'Left') + ' thumb</kbd><span>' + (sliding() ? 'Steer. Put it down anywhere on that side and slide' : 'Steer. Touch anywhere near an arrow, and slide to the other') + '</span><kbd>Brake</kbd><span>Slow down. Hold when stopped to reverse</span><kbd>Handbrake</kbd><span>Kick the tail out for hairpins. Slide there from the brake</span>' + (auto ? '<kbd>Gas</kbd><span>The car accelerates by itself. Settings has this, bigger buttons and a thumb slider</span>' : '<kbd>Gas</kbd><span>Accelerate</span>') + '</div>'
          : '<div class="keys"><kbd>Arrows / WASD</kbd><span>Steer, accelerate, brake and reverse</span><kbd>Space</kbd><span>Handbrake, for hairpins</span><kbd>R</kbd><span>Put the car back on the road</span><kbd>C</kbd><span>Switch camera</span><kbd>Esc</kbd><span>Pause</span></div><p>A gamepad works too.</p>') +
        '<p>The cards at the top are pace notes. The number is how tight the corner is: 1 is a hairpin, 6 is nearly straight.</p><button class="btn go" data-a="go" data-v="' + stageId + '">Go</button><button class="btn" data-a="school">Driving school<small>Six short lessons</small></button></div></section>';
    },
    pause() {
      const st = G.W.stage;
      return '<section class="screen"><div class="panel dlg"><span class="pix" style="color:var(--hot)">' + stageTag(st) + ' ' + st.name + '</span><h2>Paused</h2><button class="btn go" data-a="resume">Resume</button>' + (G.run.dmg ? '' : '<button class="btn" data-a="restart">Restart stage</button>') + '<button class="btn" data-a="settings" data-v="pause">Settings</button><button class="btn" data-a="quit">Leave stage' + (G.run.dmg ? '<small>Costs ' + LATE_LEAVE + ' seconds</small>' : '') + '</button>' + (Dev.on ? '<button class="btn" data-a="devopen">Dev</button>' : '') + '</div></section>';
    },
    results(o) {
      const st = G.W.stage, c = st.country, mt = medalTimes(st);
      const medalChip = o.medal ? '<span class="chip ' + ['', 'bronze', 'silver', 'gold'][o.medal] + '">' + MEDAL_NAMES[o.medal] + ' medal</span>' : '<span class="chip">No medal · bronze is ' + fmtTime(mt[0]) + '</span>';
      const delta = o.prev == null ? '<span class="chip good">First time set</span>' : o.newBest ? '<span class="chip good">New best ' + fmtDelta(o.t - o.prev) + '</span>' : '<span class="chip bad">' + fmtDelta(o.t - o.prev) + ' off your best</span>';
      let news = '';
      if (o.rallyJust) news += '<div class="news">' + c.rally + ' classified: P' + o.rallyPos + ' of 8.' + (o.unlockedNext ? ' ' + COUNTRIES[st.ci + 1].name + ' is now open.' : (o.rallyPos > UNLOCK_POS && st.ci + 1 < COUNTRIES.length ? ' You need top ' + UNLOCK_POS + ' to open ' + COUNTRIES[st.ci + 1].name + '.' : '')) + '</div>';
      else if (o.unlockedNext) news += '<div class="news">You are up to P' + o.rallyPos + '. ' + COUNTRIES[st.ci + 1].name + ' is now open.</div>';
      if (o.champion) news += '<div class="news">You are the Dustline champion.</div>';
      if (o.grudge && (o.grudge.just || (o.rallyJust && !o.grudge.won))) news += '<div class="news">' + (o.grudge.just ? 'You beat ' : 'You did not beat ') + o.grudge.rival.name + ' over the rally: “' + (o.grudge.just ? o.grudge.nature.lost : o.grudge.nature.won) + '”</div>';
      if (o.friend) news += '<div class="news">' + (o.t < o.friend.t ? 'You beat ' + cleanName(o.friend.name) + ' by ' + (o.friend.t - o.t).toFixed(2) + ' s.' : cleanName(o.friend.name) + ' is still ' + (o.t - o.friend.t).toFixed(2) + ' s quicker.') + '</div>';
      if (o.goals && o.goals.length) news += '<div class="news goal">' + (o.goals.length > 1 ? 'Goals: ' : 'Goal: ') + o.goals.map((g) => g.name).join(', ') + '. +' + fmtCr(o.goals.reduce((n, g) => n + g.pay, 0)) + ' credits</div>';
      // medals go by a fixed time and positions by the rivals, so gold in second place is possible: show both
      const cs = (t) => Math.round(t * 100), toGold = (Math.abs(cs(o.t) - cs(mt[2])) / 100).toFixed(2) + ' s', won = o.stagePos === 1;
      const line = (o.t <= mt[2] ? 'Gold time beaten by ' + toGold : toGold + ' off the gold time') + ', ' + (won ? o.board[1].gap : o.board[o.stagePos - 1].gap).toFixed(2) + ' s ' + (won ? 'ahead of ' + o.board[1].name : 'behind ' + o.board[0].name);
      const g = o.grudge, duel = g && !g.won && !o.event ? '<p class="gap num">Grudge match: ' + g.rival.name + (g.out ? ' is out' : ' is ' + Math.abs(g.gap).toFixed(2) + ' s ' + (g.ahead ? 'behind' : 'ahead') + ' after ' + g.done + (g.done === 1 ? ' stage' : ' stages')) + '</p>' : '';
      const nextM = o.medal < 3 ? 'Next: ' + MEDAL_NAMES[o.medal + 1].toLowerCase() + ' at ' + fmtTime(mt[o.medal]) : 'Every medal on this stage is yours';
      const nxt = nextAfter(st), home = homeOf(st);
      return '<section class="screen">' + bar('Stage complete', o.event ? (o.event.more ? 'event' : 'eventend') : homeOf(st)) + '<div class="scroll"><div class="wrap"><div class="plate rtime"><span class="pix">' + stageTag(st) + ' · ' + st.name + ' · ' + c.name + '</span><div class="big">' + fmtTime(o.t) + '</div><div class="sub">' + medalChip + delta + '<span class="chip">P' + o.stagePos + ' of 8</span></div><p class="gap num">' + line + '</p>' + duel + '</div>' + news +
        '<div class="res"><div class="panel side"><h3>Stage times</h3>' + boardRows(o.board, timeCells) + '</div><div style="display:flex;flex-direction:column;gap:10px"><div class="panel pay"><h3 class="pix" style="color:var(--mute);margin:0 0 4px;font-weight:400">Prize money</h3>' + (st.free && !o.pay.length ? '<div><span>' + (st.free === 'daily' ? 'Already paid today' : 'Workshop tracks pay nothing') + '</span></div>' : '') + o.pay.map(p => '<div><span>' + p[0] + '</span><span class="num">+' + fmtCr(p[1]) + '</span></div>').join('') + '<div><span>Total</span><span class="num">+' + fmtCr(o.credits) + ' CR</span></div></div><p class="note" style="margin:0">' + nextM + (G.run.penalty ? ' · includes ' + G.run.penalty + 's of penalties' : '') + '</p>' +
        '<div class="acts">' + (o.event ? '<button class="btn go" data-a="' + (o.event.more ? 'event">Service' : 'eventend">Rally result') + '</button></div></div></div></div></div></section>' : (Files.hasGhost(st.id) ? '<button class="btn sm" data-a="watch" data-v="' + st.id + '">Watch best run</button><button class="btn sm" data-a="sendghost" data-v="' + st.id + '">Send ghost</button></div><div class="acts">' : '') + (st.free ? '<button class="btn go" data-a="drive" data-v="' + st.id + '">Retry</button>' + (home === 'workshop' || home === 'editor' ? '<button class="btn" data-a="keep" data-v="' + st.id + '">Keep track</button>' : '') + '<button class="btn" data-a="share" data-v="' + st.id + '">Share</button><button class="btn" data-a="' + home + '">' + ({ daily: 'Daily stage', tracks: 'My tracks', workshop: 'Workshop', editor: 'Track editor' })[home] + '</button></div></div></div></div></div></section>' : (o.champion || o.seasonDone ? '<button class="btn go" data-a="champ">Season finale</button>' : nxt ? '<button class="btn go"' + onward(nxt, nxt.ci !== st.ci) + '>' + (nxt.ci !== st.ci ? 'Next rally<small>' + nxt.country.name : 'Next stage<small>' + nxt.name) + '</small></button>' : '<button class="btn go" data-a="rally" data-v="' + st.ci + '">Rally board</button>') + '<button class="btn" data-a="drive" data-v="' + st.id + '">Retry</button></div></div></div></div></div></section>'));
    },
    champ() {
      const sb = seasonBoard(), win = sb.pos === 1;
      return '<section class="screen">' + bar(win ? 'Champion' : 'Season complete', 'rallies', '<span></span>') + '<div class="scroll"><div class="wrap"><div class="gar"><div class="turn"><canvas id="turn" width="96" height="72"></canvas></div><div class="ginfo"><span class="pix" style="color:var(--hot)">Seven rallies · twenty-one stages</span><h3>' + (win ? 'You won ' + (Seasons.cur.n > 1 ? 'season ' + Seasons.cur.n : 'the title') : 'P' + sb.pos + ' in the championship') + '</h3><p>' + (win ? 'Every country, every surface, quicker than all seven rivals. The gold medals are still out there if you want them.' : 'The season is run. Improve any rally result to climb the table and take the title.') + '</p><div class="acts">' + (Seasons.canStart() ? startSeason('go stack') : '') + '<button class="btn' + (Seasons.canStart() ? '' : ' go') + '" data-a="rallies">Championship</button></div></div></div><div class="panel side"><h3>Final standings</h3>' + boardRows(sb.rows, r => '<td class="t">' + r.pts + ' pts</td>') + '</div></div></div></section>';
    },
  };
  SCREENS.dev = () => Dev.screen();
  const AFTER = {
    rally(ci) { drawCar($('pickcar'), Save.d.car, Save.d.paint[Save.d.car] || 0, 0.5); },
    settings() { const v = $('vol'); const nm = $('myname'); if (nm) nm.addEventListener('change', () => { Save.d.name = nm.value = cleanName(nm.value); Save.store(); }); v.addEventListener('input', () => { set().vol = +v.value; Audio2.setVol(+v.value); Save.store(); }); },
  };
  function nextAfter(st) {
    if (st.free) return null;
    const stages = stagesOf(st.country, st.season);
    if (st.si + 1 < stages.length) return stages[st.si + 1];
    if (st.ci + 1 < COUNTRIES.length && unlocked(st.ci + 1, st.season)) return stagesOf(COUNTRIES[st.ci + 1], st.season)[0];
    return null;
  }

  // ----- actions -----
  const ACTIONS = {}; // added by other files
  function act(a, v, el) {
    Audio2.init();
    switch (a) {
      case 'title': Audio2.back(); show('title'); break;
      case 'rallies': Audio2.click(); show('rallies'); break;
      case 'devopen': Audio2.click(); Dev.open(); break;
      case 'dev': Audio2.click(); Dev.act(v); break;
      case 'seasons': Audio2.click(); show('seasons'); break;
      case 'season': Audio2.click(); pickSeason(+v); break;
      case 'sprev': Audio2.click(); pickSeason(Seasons.at(-1).n); break;
      case 'snext': Audio2.click(); pickSeason(Seasons.at(1).n); break;
      case 'askseason': Audio2.click(); show('dropseason', +v); break;
      case 'dropseason': Audio2.click(); Seasons.drop(Seasons.list.find((sn) => sn.n === +v)); curCountry = 0; show('seasons'); toast('Season ' + v + ' deleted'); break;
      case 'newseason': Audio2.click(); newSeason(); break;
      case 'rally': Audio2.click(); show('rally', v != null && v !== '' && !isNaN(+v) ? +v : curCountry); break;
      case 'locked': Audio2.deny(); toast('Finish top ' + UNLOCK_POS + ' in ' + COUNTRIES[+v - 1].name); break;
      case 'garage': Audio2.click(); show('garage', v || 'title'); break;
      case 'gprev': Audio2.click(); garageIdx = (garageIdx + CARS.length - 1) % CARS.length; show('garage'); break;
      case 'gnext': Audio2.click(); garageIdx = (garageIdx + 1) % CARS.length; show('garage'); break;
      case 'paint': Audio2.click(); Save.d.paint[CARS[garageIdx].id] = +v; Save.store(); show('garage'); break;
      case 'gselect': Audio2.click(); Save.d.car = CARS[garageIdx].id; Save.store(); show('garage'); break;
      case 'gbuy': { const c = CARS[garageIdx]; if (Save.d.credits >= c.price) { Save.d.credits -= c.price; Save.d.owned[c.id] = 1; Save.d.car = c.id; Save.store(); Audio2.buy(); show('garage'); Goals.note(); } else Audio2.deny(); } break;
      case 'tune': { const c = CARS[garageIdx], l = partLevel(c.id, v), cost = partPrice(c, l); if (l < PART_MAX && Save.d.owned[c.id] && Save.d.credits >= cost) { Save.d.credits -= cost; (Save.d.tune[c.id] = Save.d.tune[c.id] || {})[v] = l + 1; Save.store(); Audio2.buy(); again(); Goals.note(); } else Audio2.deny(); } break;
      case 'level': Audio2.click(); Save.d.levels[Seasons.cur.key] = v; Save.store(); again(); break;
      case 'settings': Audio2.click(); confirmReset = false; show('settings', v || 'title'); break;
      case 'set': {
        const k = el.dataset.k; set()[k] = isNaN(+v) ? v : +v; Save.store(); applySettings(); Audio2.click(); show('settings'); if (k === 'voice' && +v === 1) Audio2.call(['ready', 'crest', 'lhp']);
      } break;
      case 'askerase': confirmReset = true; show('settings'); break;
      case 'noerase': confirmReset = false; show('settings'); break;
      case 'erase': Save.reset(); confirmReset = false; applySettings(); show('title'); toast('Progress erased'); break;
      case 'full': try { if (document.fullscreenElement) document.exitFullscreen(); else $('stage').requestFullscreen().catch(() => toast('Full screen is not available here')); } catch (e) { toast('Full screen is not available here'); } break;
      case 'drive': Audio2.click(); if (!Save.d.seen.help) show('help', v); else startStage(v); break;
      case 'go': Save.d.seen.help = 1; Save.store(); startStage(v); break;
      case 'resume': resume(); break;
      case 'pause': if (G.state === 'paused') show('pause'); break;
      case 'restart': if (!G.run.dmg) startStage(G.W.stage.id); break;
      case 'quit': { const st = G.W.stage; if (G.run.dmg) show('event'); else if (ACTIONS[homeOf(st)] && homeOf(st) !== 'daily') ACTIONS[homeOf(st)](); else if (st.free) show(homeOf(st)); else show('rally', st.ci); } break;
      case 'champ': Audio2.medal(3); show('champ'); break;
      default: if (ACTIONS[a]) { Audio2.click(); ACTIONS[a](v, el); }
    }
  }
  function pickSeason(n) { Seasons.cur = Seasons.list.find((sn) => sn.n === n); curCountry = 0; show('rallies'); }
  async function newSeason(code) {
    if (!Seasons.canStart()) return;
    show('making');
    let made = null;
    try { made = await Seasons.start((p, where) => { const b = $('mk-bar'); if (b) { b.style.width = Math.round(p * 100) + '%'; $('mk-text').textContent = where; } }, code); } catch (e) { console.error(e); }
    curCountry = 0; show('rallies');
    toast(made ? 'Season ' + made.n + ' is open' : code ? 'Code is from another version' : 'No new season made. Try again');
  }
  function applySettings() {
    const s = set();
    Audio2.setVol(s.vol); Audio2.setMusic(s.music); Audio2.setVoice(s.voice);
    cam.fixed = s.cam === 'fixed'; cam.tight = s.cam === 'tight'; V.quality = s.gfx ? 1 : 0;
    $('h-unit').textContent = s.mph ? 'mph' : 'km/h';
    const auto = s.auto == null ? touchMode : !!s.auto;
    $('touch').classList.toggle('auto', auto);
    $('touch').classList.toggle('swap', !!s.swap); $('hud').classList.toggle('swapped', !!s.swap); $('touch').classList.toggle('slide', sliding()); $('touch').style.setProperty('--k', padSize());
    $('touch').hidden = !touchMode;
    $('h-reset').hidden = !touchMode;
  }
  // draw the same screen again without losing the place
  function again() { const el = document.querySelector('.scroll'), y = el ? el.scrollTop : 0; show(screen); const now = document.querySelector('.scroll'); if (now) now.scrollTop = y; }
  const putBack = () => { resetCar(G.run, G.run.dmg ? LATE_RESET : 0); toast(G.run.dmg ? 'Car reset +' + LATE_RESET + 's' : 'Car reset'); };
  function toAttract() {
    G.attract = true; G.run = makeRun(G.W, 'kestrel', 0); G.ghost = G.rival = G.replay = null; G.state = 'attract'; debris.length = 0; results = null;
    $('hud').hidden = true;
  }
  // how: { event: true } for a stage of the rally under way, { replay: ghost, home: action and value to go back to }
  function startStage(id, how) {
    how = how || {}; homeCard = how.home || null;
    const st = STAGE_BY_ID[id];
    lastStage = st; results = null; coach = ''; letGo();
    show(''); $('hud').hidden = true;
    $('l-ss').textContent = (st.free ? stageTag(st) + ' · ' + st.country.name : seasonTag(st.season) + st.country.rally + ' · SS' + (st.si + 1)) + ' · ' + kmOf(miniOf(st).len).toFixed(1) + ' km · ' + TOD_NAME[st.tod] + ' · ' + WX_NAME[st.weather];
    $('l-name').textContent = st.name; $('l-blurb').textContent = st.blurb; $('l-bar').style.width = '0'; $('loading').hidden = false;
    Audio2.music(false); Audio2.silence();
    const ev = how.event ? Rally.ev : null, show2 = set().ghost && !how.replay, g = show2 ? Save.ghost(id) : null, car = how.replay ? how.replay.car : ev ? ev.car : st.lesson ? 'pikku' : Save.d.car;
    friend = how.replay ? null : Files.friend(id);
    const same = G.W && G.W.stage.id === id && G.W.bakedAll;
    const done = () => {
      $('loading').hidden = true; $('hud').hidden = false;
      noteIdx = 0; saidTo = -1; voiced = -1; noteKey = ''; lastSurf = -1; surfT = 0; deltaT = 0;
      $('h-notes').innerHTML = ''; $('h-delta').hidden = true; $('h-count').hidden = true; $('h-wrong').hidden = true;
      $('h-ss').textContent = (st.free ? '' : 'SS' + (st.si + 1) + ' ') + st.name;
      // split ticks on the progress bar
      const tr = G.W.track, pr = $('h-prog'); pr.querySelectorAll('b').forEach(b => b.remove());
      for (const s of tr.splits) { const b = document.createElement('b'); b.style.left = ((s - tr.startI) / (tr.finishI - tr.startI) * 100) + '%'; pr.appendChild(b); }
      mapBase = makeCanvas(84, 84); mapBase.info = drawMini(mapBase, st, 8, 2);
      applySettings();
      G.W.bakedAll = true;
      $('h-dmg').hidden = !ev; $('h-coach').hidden = true;
      if (how.replay) show('replay');
    };
    loadStage(id, car, how.replay ? how.replay.paint || 0 : Save.d.paint[car] || 0, { ghost: g, friend: show2 ? friend : null, replay: how.replay, tune: how.replay || st.lesson ? null : ev ? ev.tune : Save.d.tune[car], dmg: ev ? Object.assign({}, ev.dmg) : null,
      prepare: ev ? (run) => { Rally.measure(ev); Rally.fitRun(run); } : st.lesson ? (run) => { run.watch = st.lesson.watch; } : null }).then(done);
  }
  function pause() { if (G.state !== 'race' || G.run.state === 'done') return; G.state = 'paused'; letGo(); Audio2.silence(); show('pause'); }
  function resume() { if (G.state !== 'paused') return; show(''); G.state = 'race'; G.last = performance.now(); }

  // ----- HUD -----
  function arrowSVG(n) {
    if (n.kind !== 'turn') {
      const p = n.kind === 'jump' ? 'M6 30 Q22 2 38 30' : n.kind === 'water' ? 'M4 20q5-7 9 0t9 0 9 0 9 0M4 30q5-7 9 0t9 0 9 0 9 0' : n.kind === 'bridge' ? 'M4 16h36M4 30h36M12 16v14M22 16v14M32 16v14' : 'M8 8h28v28H8z';
      return '<svg viewBox="0 0 44 44"><path d="' + p + '" fill="none" stroke="currentColor" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/></svg>';
    }
    const deg = n.hp ? 172 : n.sq ? 90 : [150, 115, 85, 60, 38, 20][n.sev - 1], a = deg * Math.PI / 180, d = n.dir;
    // stem up, then an arc toward the turn
    const r = n.hp ? 8 : 12, cx = 22 + d * r - d * (n.hp ? 4 : 0), y0 = 24;
    const ex = cx - d * r * Math.cos(a), ey = y0 - r * Math.sin(a);
    const tx = d * Math.sin(a), ty = -Math.cos(a); // direction at the end
    const hx = ex + tx * 9, hy = ey + ty * 9;
    const sx = cx - d * r;
    return '<svg viewBox="0 0 44 44"><path d="M' + sx + ' 40V' + y0 + 'A' + r + ' ' + r + ' 0 0 ' + (d > 0 ? 1 : 0) + ' ' + ex.toFixed(1) + ' ' + ey.toFixed(1) + 'L' + hx.toFixed(1) + ' ' + hy.toFixed(1) + '" fill="none" stroke="currentColor" stroke-width="5" stroke-linejoin="round"/>' +
      '<path d="M' + (hx + tx * 7).toFixed(1) + ' ' + (hy + ty * 7).toFixed(1) + 'L' + (hx - ty * 7).toFixed(1) + ' ' + (hy + tx * 7).toFixed(1) + 'L' + (hx + ty * 7).toFixed(1) + ' ' + (hy - tx * 7).toFixed(1) + 'z" fill="currentColor"/></svg>';
  }
  function noteCard(n, cls) {
    const col = n.kind === 'turn' ? SEV_COL[n.hp ? 1 : n.sev] : n.kind === 'finish' ? '#ffffff' : '#ffd23f';
    let big, small = '';
    if (n.kind === 'turn') { big = n.hp ? 'HP' : n.sq ? 'SQ' : String(n.sev); small = (n.dir < 0 ? 'left' : 'right') + (n.long ? ' long' : '') + (n.hp ? ' hairpin' : n.sq ? ' square' : ''); }
    else { big = ({ jump: 'Crest', water: 'Water', bridge: 'Bridge', finish: 'Finish' })[n.kind]; }
    return '<div class="pn ' + (cls || '') + '" style="--c:' + col + '">' + (n.kind === 'finish' ? '' : arrowSVG(n)) + '<div>' + big + (small ? '<small>' + small + '</small>' : '') + '</div></div>';
  }
  U.hud = (G, dt) => {
    ang += dt * 0.9;
    const tc = $('turn');
    if (tc) { if (screen === 'champ') { const m = getModel('trophy'); bakeModel(m, 96); const c = tc.getContext('2d'); c.clearRect(0, 0, 96, 72); drawBaked(c, m, 48, 52, ang); } else drawCar(tc, CARS[garageIdx].id, Save.d.paint[CARS[garageIdx].id] || 0, ang); }
    if (toastT > 0) { toastT -= dt; if (toastT <= 0) $('toast').classList.remove('on'); }
    pollPad(); App.awake((G.state === 'race' && screen === '') || (G.state === 'replay' && !G.replay.paused));
    if (!G.run || $('hud').hidden) return;
    const run = G.run, car = run.car, tr = G.W.track;
    $('h-time').textContent = fmtTime(run.state === 'done' ? run.finishT : run.t + run.penalty);
    const kmh = car.speed / 7.5 * 3.6;
    $('h-speed').textContent = Math.round(set().mph ? kmh * 0.621 : kmh);
    $('h-gear').textContent = car.vf < -2 ? 'R' : car.gear;
    $('h-prog').firstElementChild.style.width = clamp((car.fi - tr.startI) / (tr.finishI - tr.startI) * 100, 0, 100) + '%';
    if (countT > 0) { countT -= dt; if (countT <= 0) $('h-count').hidden = true; }
    if (deltaT > 0) { deltaT -= dt; if (deltaT <= 0) $('h-delta').hidden = true; }
    const wrong = run.wrongT > 1.2; if (wrong && $('h-wrong').hidden) Audio2.call(['wrong']);
    $('h-wrong').hidden = !wrong;
    if (run.dmg) { const b = $('h-dmg').querySelectorAll('b'); PARTS.forEach((p, i) => { const v = run.dmg[p.id]; if (b[i]._v !== v) { b[i]._v = v; b[i].style.width = Math.round(v * 100) + '%'; b[i].style.background = hurtColor(v); } }); }
    // surface call-outs
    if (car.on && car.surf !== lastSurf && run.state === 'run') { if (lastSurf >= 0 && car.surf < 9) { $('h-surf').textContent = SURFS[car.surf].name; $('h-surf').hidden = false; surfT = 2.2; } lastSurf = car.surf; }
    if (surfT > 0) { surfT -= dt; if (surfT <= 0) $('h-surf').hidden = true; }
    if (G.W.stage.lesson) { const tip = run.state === 'done' ? '' : School.tip(run); if (tip !== coach) { coach = tip; $('h-coach').textContent = tip; $('h-coach').hidden = !tip; } }
    // pace notes
    if (set().notes && run.state !== 'done') {
      const notes = tr.notes;
      while (noteIdx < notes.length && (notes[noteIdx].i1 != null ? Math.min(notes[noteIdx].i + 6, notes[noteIdx].i1) : notes[noteIdx].i) < car.fi) noteIdx++;
      const look = (car.speed * 2.3 + 90) / STEP;
      const a = notes[noteIdx], b = notes[noteIdx + 1];
      const showA = a && a.i - car.fi < look, showB = showA && b && b.i - car.fi < look * 1.6;
      const key = (showA ? noteIdx : -1) + ':' + (showB ? 1 : 0);
      if (key !== noteKey) {
        noteKey = key;
        $('h-notes').innerHTML = (showA ? noteCard(a) : '') + (showB ? noteCard(b, 'nx') : '');
        // each corner is called once: on its own, or as the "into" on the end of the call before it. Ordinary corners stay on the cards only
        if (showA) {
          const quiet = (n) => n.kind === 'turn' && !n.hp && !n.sq && n.sev > 2; // the voice keeps to what can catch you out: ones, twos, hairpins, square corners, crests, water, bridges, the finish
          const keyOf = (n) => n.kind === 'jump' ? 'crest' : n.kind === 'bridge' ? 'bridge' : n.kind === 'water' ? 'water' : n.kind === 'finish' ? 'finish' : (n.dir < 0 ? 'l' : 'r') + (n.hp ? 'hp' : n.sq ? 'sq' : n.sev + (n.long ? 'l' : ''));
          const t = [];
          if (noteIdx > saidTo) { saidTo = noteIdx; if (!quiet(a)) { t.push(keyOf(a)); voiced = noteIdx; } }
          if (showB && b.into && b.kind === 'turn' && noteIdx + 1 > saidTo && !quiet(b)) { if (voiced === noteIdx) t.push('into'); t.push(keyOf(b)); saidTo = voiced = noteIdx + 1; }
          if (t.length) Audio2.call(t);
        }
      }
    } else if (noteKey !== '') { noteKey = ''; $('h-notes').innerHTML = ''; }
    // map
    mapT -= dt;
    if (mapT <= 0 && mapBase) {
      mapT = 0.1; const c = $('h-map').getContext('2d'), inf = mapBase.info;
      c.clearRect(0, 0, 84, 84); c.drawImage(mapBase, 0, 0);
      c.fillStyle = '#ff5a1f'; c.strokeStyle = '#fff'; c.lineWidth = 1.5; c.beginPath(); c.arc(inf.ox + (car.x - inf.m.x0) * inf.sc, inf.oy + (car.y - inf.m.y0) * inf.sc, 3.5, 0, TAU); c.fill(); c.stroke();
    }
    // results after a breath
    if (run.state === 'done' && results && run.doneT > 1.7 && screen === '') { show(results.screen || 'results', results); if (results.medal) Audio2.medal(results.medal); }
  };
  U.count = (n) => { const e = $('h-count'); e.hidden = false; e.textContent = n === 0 ? 'GO' : n; e.className = n === 0 ? 'go pop' : 'pop'; void e.offsetWidth; countT = n === 0 ? 0.9 : 1.2; };
  U.split = (run, i) => {
    const best = Save.d.best[run.W.stage.id], e = $('h-delta'), t = run.splitT[i];
    if (best && best.splits && best.splits[i] != null) { const d = t - best.splits[i]; e.textContent = fmtDelta(d); e.className = d <= 0 ? 'good' : 'bad'; }
    else { e.textContent = 'Split ' + (i + 1); e.className = 'neu'; }
    if (friend && friend.splits && friend.splits[i] != null) e.textContent += ' · ' + cleanName(friend.name) + ' ' + fmtDelta(t - friend.splits[i]);
    e.hidden = false; deltaT = 3.2;
  };
  U.finish = (run) => { if (G.attract) return; if (run.W.stage.lesson) { results = School.finish(run); $('h-notes').innerHTML = ''; noteKey = ''; toast('Finish'); return; } results = bankRun(run); if (results.event && !results.event.more) UI.rallyEnd(results.event); $('h-notes').innerHTML = ''; noteKey = ''; toast('Finish'); Audio2.call([results.medal === 3 ? 'done_gold' : results.newBest && results.prev != null ? 'done_best' : results.medal === 2 ? 'done_silver' : results.medal === 1 ? 'done_bronze' : 'done_ok']); };
  function toast(t) { const e = $('toast'); e.textContent = t; e.classList.add('on'); toastT = 1.8; }
  U.toast = toast;
  U.haptic = (ms) => { if (set().vib && touchMode && navigator.vibrate) { try { navigator.vibrate(ms); } catch (e) { /* no haptics */ } } };
  U.loading = (p, t) => { $('l-bar').style.width = Math.round(p * 100) + '%'; $('l-text').textContent = t; };
  U.resize = () => { };

  // ----- input -----
  let pad = { steer: 0, thr: 0, brk: 0, hb: false, on: false }, padPrev = {};
  function pollPad() {
    pad.on = false;
    if (!navigator.getGamepads) return;
    let gp = null; try { for (const g of navigator.getGamepads()) if (g && g.connected) { gp = g; break; } } catch (e) { return; }
    if (!gp) return;
    const dz = (v) => Math.abs(v) < 0.14 ? 0 : (v - sign(v) * 0.14) / 0.86, b = (i) => gp.buttons[i] ? gp.buttons[i].value : 0, pr = (i) => gp.buttons[i] && gp.buttons[i].pressed;
    pad.on = true;
    pad.steer = dz(gp.axes[0] || 0) + (pr(15) ? 1 : 0) - (pr(14) ? 1 : 0);
    pad.thr = Math.max(b(7), pr(0) ? 1 : 0); pad.brk = Math.max(b(6), pr(2) ? 1 : 0); pad.hb = pr(1) || pr(5);
    const edge = (i) => { const now = pr(i), was = padPrev[i]; padPrev[i] = now; return now && !was; };
    if (edge(9)) { if (G.state === 'race') pause(); else if (G.state === 'paused') resume(); }
    if (edge(3) && G.state === 'race') resetCar(G.run, 0);
    if (edge(0) && screen && screen !== 'pause') { const f = document.activeElement && document.activeElement.dataset && document.activeElement.dataset.a ? document.activeElement : $('ui').querySelector('.btn.go'); if (f) f.click(); }
  }
  U.readInput = (inp) => {
    const s = set(), auto = s.auto == null ? touchMode : !!s.auto;
    let steer = (keys.right || tb.right ? 1 : 0) - (keys.left || tb.left ? 1 : 0);
    if (tb.slide && !steer) steer = Math.abs(tb.slide) < 1 && G.run ? tb.slide * (1 - 0.3 * clamp(G.run.car.speed / 260, 0, 1)) : tb.slide; // as softenSteer() does for full lock
    let brk = keys.down || tb.brake ? 1 : 0, thr = keys.up || tb.gas ? 1 : 0, hb = !!(keys.hb || tb.hb);
    if (pad.on) { if (Math.abs(pad.steer) > Math.abs(steer)) steer = clamp(pad.steer, -1, 1); thr = Math.max(thr, pad.thr); brk = Math.max(brk, pad.brk); hb = hb || pad.hb; }
    if (auto && !brk && !hb) thr = 1;
    if (auto && hb) thr = Math.max(thr, 0.6);
    inp.steer = steer; inp.thr = thr; inp.brk = brk; inp.hb = hb;
  };
  const KEYMAP = { ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right', ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down', Space: 'hb', ShiftLeft: 'hb', ShiftRight: 'hb' };
  const typingIn = (e) => !!e.target && e.target.tagName === 'INPUT' && e.target.type === 'text';
  // ----- touch controls: a thumb anywhere in a zone works the nearest button there, and can slide to the next one -----
  const PADS = { 't-left': 'left', 't-right': 'right', 't-brake': 'brake', 't-gas': 'gas', 't-hb': 'hb' }, fingers = new Map();
  const padSize = () => clamp(+set().pads || 1, 1, 1.4), sliding = () => set().steer === 'slide';
  const SLIDE = 54, STICKY = 8; // how far a thumb slides for full lock; how much nearer another button has to be to take over
  const gap = (q, x, y) => Math.hypot(Math.max(q.left - x, 0, x - q.right), Math.max(q.top - y, 0, y - q.bottom));
  function nearest(f, x, y) {
    let best = null, d = Infinity;
    for (const b of f.boxes) { const g = gap(b.box, x, y) - (b.id === f.on ? STICKY : 0); if (g < d) { d = g; best = b.id; } }
    return best;
  }
  function slideTo(f, x) {
    const far = SLIDE * padSize();
    f.from = clamp(f.from, x - far, x + far); // past full lock the middle comes along, so turning back works at once
    const v = (x - f.from) / far, a = clamp((Math.abs(v) - 0.08) / 0.92, 0, 1);
    f.steer = sign(v) * Math.pow(a, 1.3); // gentle around the middle
  }
  function showPads() {
    for (const k in tb) tb[k] = 0;
    let slide = null;
    for (const f of fingers.values()) if (f.boxes) tb[PADS[f.on]] = 1; else { slide = f; tb.slide = f.steer; }
    for (const id in PADS) $(id).classList.toggle('on', !!tb[PADS[id]]);
    const el = $('t-slide'); el.classList.toggle('on', !!slide);
    el.style.transform = slide ? 'translate(' + (slide.from - slide.rest.x) + 'px,' + (slide.y - slide.rest.y) + 'px)' : '';
    el.querySelector('i').style.transform = slide ? 'translateX(' + (slide.x - slide.from) + 'px)' : '';
  }
  function letGo() { fingers.clear(); showPads(); }
  function bindPads() {
    for (const zone of document.querySelectorAll('.zone')) {
      zone.addEventListener('pointerdown', (e) => {
        e.preventDefault(); Audio2.init(); try { zone.setPointerCapture(e.pointerId); } catch (x) { /* fine */ }
        const f = { x: e.clientX, y: e.clientY };
        if (zone.id === 't-steer' && sliding()) {
          for (const [id, o] of fingers) if (!o.boxes) fingers.delete(id); // the newest thumb steers
          const el = $('t-slide'); el.style.transform = ''; const q = el.getBoundingClientRect(); f.rest = { x: q.left + q.width / 2, y: q.top + q.height / 2 }; f.from = f.x; f.steer = 0;
        } else {
          f.boxes = [...zone.querySelectorAll('.tb')].map((el) => ({ id: el.id, box: el.getBoundingClientRect() })).filter((b) => b.box.width); f.on = nearest(f, f.x, f.y);
        }
        fingers.set(e.pointerId, f); U.haptic(10); showPads();
      });
      zone.addEventListener('pointermove', (e) => {
        const f = fingers.get(e.pointerId); if (!f) return;
        f.x = e.clientX;
        if (f.boxes) { const to = nearest(f, f.x, e.clientY); if (to === f.on) return; f.on = to; U.haptic(10); } else slideTo(f, f.x);
        showPads();
      });
      for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) zone.addEventListener(ev, (e) => { if (fingers.delete(e.pointerId)) showPads(); });
    }
  }
  function bindInput() {
    window.addEventListener('keydown', (e) => {
      if (typingIn(e) && e.code !== 'Escape') return;
      const k = KEYMAP[e.code];
      const racing = G.state === 'race';
      if (k && (racing || G.state === 'paused')) { keys[k] = true; e.preventDefault(); if (touchMode && racing) { /* keyboard on a touch laptop: keep pads */ } }
      if (e.repeat) return;
      if (e.code === 'Escape' || e.code === 'KeyP') { if (racing) pause(); else if (G.state === 'paused' && screen === 'pause') resume(); else if (screen && screen !== 'title') { const b = $('ui').querySelector('.back'); if (b) b.click(); } }
      else if (e.code === 'KeyR' && racing) putBack();
      else if (e.code === 'KeyC' && (racing || G.state === 'replay')) { set().cam = ({ fixed: 'chase', chase: 'tight', tight: 'fixed' })[set().cam] || 'chase'; Save.store(); applySettings(); toast(({ chase: 'Steady camera', tight: 'Tight camera', fixed: 'Fixed camera' })[set().cam]); }
      Audio2.init();
    });
    window.addEventListener('keyup', (e) => { const k = KEYMAP[e.code]; if (k) keys[k] = false; });
    window.addEventListener('blur', () => { for (const k in keys) keys[k] = false; letGo(); });
    document.addEventListener('visibilitychange', () => { if (document.hidden) { if (G.state === 'race') pause(); Audio2.suspend(true); } else Audio2.suspend(false); });
    $('ui').addEventListener('click', (e) => { const el = e.target.closest('[data-a]'); if (el && !el.disabled) act(el.dataset.a, el.dataset.v, el); });
    $('h-pause').addEventListener('click', () => { Audio2.init(); pause(); });
    $('h-reset').addEventListener('click', () => { if (G.state === 'race') putBack(); });
    const setTouch = () => { if (!touchMode) { touchMode = true; applySettings(); } };
    window.addEventListener('touchstart', setTouch, { passive: true });
    if (window.matchMedia && matchMedia('(pointer:coarse)').matches) touchMode = true;
    bindPads();
    $('stage').addEventListener('contextmenu', (e) => e.preventDefault());
  }
  U.boot = () => {
    Save.load();
    bindInput();
    applySettings();
    show('title');
    Save.initCloud(() => { applySettings(); if (screen === 'title') show('title'); else toast('Progress loaded from your account'); });
    const ns = nextStage();
    loadStage(ns.id, 'kestrel', 0, { attract: true, quiet: true }).then(() => { G.W.bakedAll = true; });
  };
  U.act = act; U.bar = bar; U.pause = pause; U.refresh = applySettings; U.screen = () => screen; U.typingIn = typingIn;
  Object.assign(U, { again, boardRows, timeCells, medalDot, stageTag, ICON_PLAY, fmtCr, home: () => homeCard, SCREENS, ACTIONS, AFTER, stageCard, driveBtn, seasonBtn: startSeason, newSeason, flagBand, dayName });
  U.show = show; U.startStage = startStage; U.isTouch = () => touchMode; U.setTouch = (v) => { touchMode = v; applySettings(); };
  return U;
})();

