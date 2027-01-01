'use strict';
// ---------- screen of the track editor ----------
// The cursor sits after a piece (0: at the start). New pieces go in there, and Delete takes away the piece before it.
(() => {
  const $ = (id) => document.getElementById(id);
  let d = null, at = 0, tab = 'bend', dir = -1, sev = 3, undo = [], note = '', bad = -1, busy = false, seen = null, sure = false;
  const btn = (a, v, label, off, cls) => '<button class="btn sm' + (cls || '') + '" data-a="' + a + '" data-v="' + v + '"' + (off ? ' disabled' : '') + '>' + label + '</button>';
  const seg = (a, list, now) => '<div class="seg">' + list.map(([v, label]) => '<button data-a="' + a + '" data-v="' + v + '" aria-pressed="' + (String(v) === String(now)) + '" class="' + (String(v) === String(now) ? 'on' : '') + '">' + label + '</button>').join('') + '</div>';
  const sky = () => d.tod + ' ' + d.weather;
  function begin() {
    if (!d) { d = Editor.good(Save.d.draft) ? JSON.parse(JSON.stringify(Save.d.draft)) : Editor.fresh('fi'); at = d.pieces.length; }
  }
  const keep = () => { Save.d.draft = JSON.parse(JSON.stringify(d)); Save.store(); };
  const copy = () => JSON.stringify({ d, at });
  // change the draft; fn returns false to give up
  function change(fn) { if (busy) return; const was = copy(); note = ''; sure = false; if (fn() === false) { ({ d, at } = JSON.parse(was)); } else { undo.push(was); if (undo.length > 60) undo.shift(); bad = -1; keep(); } UI.again(); }
  const add = (n) => change(() => {
    if (d.pieces.length >= ED_MOST) { note = 'That is the most pieces a track can have.'; return false; }
    const end = at === d.pieces.length; d.pieces.splice(at, 0, n); at++;
    if (end) { const c = Editor.check(d); if (c.bad === d.pieces.length - 1) { note = 'No room for that: it comes too close to an earlier part of the road.'; Audio2.deny(); return false; } }
  });

  UI.SCREENS.editor = () => {
    begin(); const c = seen = Editor.check(d), n = d.pieces.length, where = at ? at + ' of ' + n + ': ' + Editor.label(d.pieces[at - 1], d.country) : n ? 'Start of the road' : 'Nothing yet';
    const wrong = bad >= 0 ? bad : c.bad, km = (c.length / 7.5 / 1000).toFixed(1);
    const pieces = { bend: () => '<div class="edrow">' + seg('eddir', [[-1, 'Left'], [1, 'Right']], dir) + seg('edsev', [1, 2, 3, 4, 5, 6].map((s) => [s, s]), sev) + '</div><p class="note">1 is the tightest, 6 nearly straight, as in the pace notes. Tap how far it turns:</p><div class="edadd">' + ED_ANGLES.map((a, i) => btn('edadd', Editor.bend(dir, i, sev), a + '°')).join('') + '</div>',
      straight: () => '<div class="edadd">' + ED_STRAIGHTS.map((s, i) => btn('edadd', ED_STRAIGHT + i, Math.round(s / 7.5) + ' m')).join('') + '</div>',
      feature: () => '<div class="edadd">' + Editor.features(d.country).map((f) => { const k = ED_FEATURE + ED_FEATURES.indexOf(f); return btn('edadd', k, Editor.label(k, d.country)); }).join('') + '</div>' };
    return '<section class="screen">' + UI.bar('Track editor', 'tracks') + '<div class="scroll"><div class="wrap edit"><div class="edmap panel"><canvas id="edmap" aria-label="Map of your track"></canvas><span class="num">' + km + ' km · ' + n + (n === 1 ? ' piece' : ' pieces') + '</span></div>' +
      '<div class="edside"><div class="edbar"><button class="btn sm" data-a="edmove" data-v="-1" aria-label="Back one piece"' + (at ? '' : ' disabled') + '>‹</button><span>' + where + '</span><button class="btn sm" data-a="edmove" data-v="1" aria-label="On one piece"' + (at < n ? '' : ' disabled') + '>›</button></div><div class="edbar">' + btn('eddrop', '', 'Delete', !at) + btn('edundo', '', 'Undo', !undo.length) + btn('edclear', '', sure ? 'Sure?' : 'Clear', !n, sure ? ' sure' : '') + '</div>' +
      '<div class="panel edpick">' + seg('edtab', [['bend', 'Bend'], ['straight', 'Straight'], ['feature', 'Feature']], tab) + pieces[tab]() + '</div></div>' +
      '<p class="note edsay" role="status"' + (wrong >= 0 ? ' style="color:var(--bad)"' : '') + '>' + (note || c.why || (n ? 'New pieces go in after the orange one. Tap the map to pick another.' : '')) + '</p>' +
      '<div class="acts edgo"><button class="btn go stack" data-a="edtry" id="edtry"' + (c.ok && !busy ? '' : ' disabled') + '>' + (busy ? 'The robot is driving it' : 'Drive it') + '<small>The robot tries it first, and sets the medal times</small></button></div>' +
      '<div class="panel form"><div class="wide"><h3>' + Editor.nameOf(d) + '</h3>' + btn('edname', '', 'Another name') + '</div><div class="wide"><h3>Country</h3>' + seg('edcountry', COUNTRIES.map((q) => [q.id, q.name]), d.country) + '</div><div class="wide"><h3>Sky</h3>' + seg('edsky', SKIES[d.country].map((k) => [k.join(' '), UI.skyName(k)]), sky()) + '</div></div></div></div></section>';
  };
  UI.AFTER.editor = () => {
    const cv = $('edmap'); draw(cv, seen);
    cv.addEventListener('click', (e) => {
      const r = cv.getBoundingClientRect(), v = cv.view, x = (e.clientX - r.left) * cv.width / r.width, y = (e.clientY - r.top) * cv.height / r.height, tr = seen.tr; let best = 1e9, bi = 0;
      for (let i = tr.startI; i <= tr.finishI; i++) { const q = Math.hypot(v.x(tr.x[i]) - x, v.y(tr.y[i]) - y); if (q < best) { best = q; bi = i - tr.startI; } }
      if (best > 60 || busy) return;
      at = 0; while (at < d.pieces.length && bi >= seen.at[at]) at++;
      note = ''; Audio2.click(); UI.again();
    });
  };
  function draw(cv, c) {
    const box = cv.getBoundingClientRect(), dpr = Math.min(2, window.devicePixelRatio || 1); cv.width = Math.max(200, box.width * dpr); cv.height = Math.max(150, box.height * dpr);
    const g = cv.getContext('2d'), tr = c.tr, pad = 26 * dpr; let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    for (let i = tr.startI; i <= tr.finishI; i++) { x0 = Math.min(x0, tr.x[i]); x1 = Math.max(x1, tr.x[i]); y0 = Math.min(y0, tr.y[i]); y1 = Math.max(y1, tr.y[i]); }
    // leave the road some space while it is short
    const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, sc = Math.min((cv.width - pad * 2) / Math.max(700, x1 - x0), (cv.height - pad * 2) / Math.max(500, y1 - y0)), v = cv.view = { x: (x) => cv.width / 2 + (x - cx) * sc, y: (y) => cv.height / 2 + (y - cy) * sc };
    g.lineJoin = g.lineCap = 'round'; const wide = clamp(44 * sc, 4 * dpr, 12 * dpr);
    const line = (a, b, col, w) => { g.strokeStyle = col; g.lineWidth = w; g.beginPath(); for (let i = a; i <= b; i++) { const X = v.x(tr.x[i]), Y = v.y(tr.y[i]); if (i === a) g.moveTo(X, Y); else g.lineTo(X, Y); } g.stroke(); };
    line(tr.startI, tr.finishI, 'rgba(0,0,0,.6)', wide + 5 * dpr); line(tr.startI, tr.finishI, '#f3f0e6', wide);
    const piece = (k, col) => line(tr.startI + c.at[k], tr.startI + c.at[k + 1], col, wide);
    if (at) piece(at - 1, '#ff5a1f');
    const wrong = bad >= 0 ? bad : c.bad; if (wrong >= 0) piece(wrong, '#ff5a5a');
    const dot = (i, col, r) => { g.fillStyle = '#11131a'; g.beginPath(); g.arc(v.x(tr.x[i]), v.y(tr.y[i]), (r + 1.5) * dpr, 0, TAU); g.fill(); g.fillStyle = col; g.beginPath(); g.arc(v.x(tr.x[i]), v.y(tr.y[i]), r * dpr, 0, TAU); g.fill(); };
    g.font = '700 ' + 11 * dpr + 'px "Barlow Semi Condensed", sans-serif'; g.textAlign = 'center';
    d.pieces.forEach((n, k) => { if (n < ED_FEATURE) return; const i = tr.startI + Math.round((c.at[k] + c.at[k + 1]) / 2), t = Editor.label(n, d.country), X = v.x(tr.x[i]), Y = v.y(tr.y[i]) - 11 * dpr; dot(i, '#ffd23f', 3.5); g.lineWidth = 3 * dpr; g.strokeStyle = '#11131a'; g.strokeText(t, X, Y); g.fillStyle = '#ffd23f'; g.fillText(t, X, Y); });
    dot(tr.startI, '#46d98a', 6); dot(tr.finishI, '#ff5a5a', 6);
  }

  Object.assign(UI.ACTIONS, {
    editor() { begin(); note = ''; sure = false; UI.show('editor'); },
    edtrack(v) { const was = Editor.draftOf(STAGE_BY_ID[v].code); if (!was) return; if (d || Save.d.draft) { begin(); undo.push(copy()); } d = was; at = d.pieces.length; bad = -1; note = 'This is a copy of ' + Editor.nameOf(d) + '. Undo brings back what you were working on.'; keep(); UI.show('editor'); },
    edtab(v) { tab = v; UI.again(); }, eddir(v) { dir = +v; UI.again(); }, edsev(v) { sev = +v; UI.again(); },
    edadd(v) { add(+v); },
    edmove(v) { at = clamp(at + +v, 0, d.pieces.length); note = ''; UI.again(); },
    eddrop() { change(() => { if (!at) return false; d.pieces.splice(--at, 1); }); },
    edundo() { if (busy || !undo.length) return; ({ d, at } = JSON.parse(undo.pop())); note = ''; bad = -1; sure = false; keep(); UI.again(); },
    edclear() { if (!sure) { sure = true; UI.again(); return; } change(() => { d.pieces = []; at = 0; }); },
    edname() { change(() => { d.name = Editor.newName(d.country); }); },
    edsky(v) { change(() => { [d.tod, d.weather] = v.split(' '); }); },
    edcountry(v) { change(() => { const was = d.pieces, f = Editor.fresh(v); f.pieces = was.filter((n) => Editor.known(n, v)); if (SKIES[v].some((k) => k.join(' ') === sky())) { f.tod = d.tod; f.weather = d.weather; } const lost = was.length - f.pieces.length; d = f; at = f.pieces.length; if (lost) note = lost + (lost === 1 ? ' piece does' : ' pieces do') + ' not exist in ' + COUNTRIES.find((q) => q.id === v).name + ' and went. Undo brings everything back.'; }); },
    async edtry() {
      if (busy) return; busy = true; note = ''; UI.again();
      await new Promise((ok) => setTimeout(ok, 30));
      let r = null; try { r = Editor.tryOut(d); } catch (e) { console.error(e); r = { bad: -1, why: 'The robot could not drive this one.' }; }
      busy = false; if (UI.screen() !== 'editor') return;
      if (!r.row) { bad = r.bad; if (bad >= 0) at = bad + 1; note = r.why; Audio2.deny(); UI.again(); return; }
      if (!Tracks.isMine(r.row.id)) { Tracks.trial = Tracks.stage(r.row, 'mine'); Tracks.prune(); }
      UI.act('drive', r.row.id);
    },
  });
})();
