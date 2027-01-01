'use strict';
// ---------- developer panel ----------
// Skips ahead for testing: finish stages, make seasons, add credits, let the robot drive. Open it with the Dev button
// on the title and pause screens, or the ` key. It is on when the game runs from src/. The built page has it only with
// #dev at the end of the address, so players do not run into it.
// The first change puts the real progress (save and ghosts) aside; Restore brings it back.
const Dev = (() => {
  const BACKUP = 'dustline.dev.backup', FINISH = { win: 1, mid: 1.22 }; // times as a share of the reference time
  const D = { on: false, change: 0 }; // change: in rally mode the weather always changes
  let level = 'win';
  const isOn = () => /^#dev\b/.test(location.hash) || !!document.querySelector('script[src^="src/"]');
  const ghostKeys = () => Object.keys(localStorage).filter((k) => k.startsWith(GHOST_KEY) || k.startsWith(FRIEND_KEY));
  const backup = () => { try { return JSON.parse(localStorage.getItem(BACKUP)); } catch (e) { return null; } };

  // true when it is safe to change things. Not Save.put: that would drop real ghosts to make room.
  function keepReal() {
    try {
      if (!localStorage.getItem(BACKUP)) localStorage.setItem(BACKUP, JSON.stringify({ at: Date.now(), save: Save.d, ghosts: ghostKeys().map((k) => [k, localStorage.getItem(k)]) }));
      return true;
    } catch (e) { UI.toast('No room for a backup'); return false; }
  }
  function restore() {
    const b = backup(); if (!b) return;
    for (const k of ghostKeys()) localStorage.removeItem(k);
    for (const [k, v] of b.ghosts) localStorage.setItem(k, v);
    Save.merge(b.save); Save.store(); localStorage.removeItem(BACKUP); G.auto = 0;
  }
  // give stages a time, except those already driven
  function finish(stages) {
    for (const s of stages) if (!Save.d.best[s.id]) { const t = parOf(s) * paceOf(s.season) * FINISH[level]; Save.d.best[s.id] = { t, splits: [t * 0.34, t * 0.68], medal: medalFor(s, t), car: Save.d.car }; }
    Save.store();
  }
  // the robot drives the rest of the stage at once
  function finishStage() {
    UI.act('resume');
    for (let i = 0, was = -1; i < 80 && G.run.state !== 'done'; i++) { if (Math.abs(G.run.car.fi - was) < 5) resetCar(G.run, 0); was = G.run.car.fi; __dbg.sim(5); }
    if (G.run.state !== 'done') UI.toast('The robot got stuck');
  }

  D.screen = () => {
    const sn = Seasons.cur, mc = medalCount(sn), sb = seasonBoard(sn), b = backup(), full = mc.drove === 21, paused = G.state === 'paused';
    const btn = (a, label, off) => '<button class="btn sm" data-a="dev" data-v="' + a + '"' + (off ? ' disabled' : '') + '>' + label + '</button>';
    const opt = (title, text, right) => '<div class="panel opt"><div><b>' + title + '</b><span>' + text + '</span></div>' + right + '</div>';
    const seg = (list, cur) => '<div class="seg">' + list.map((o) => '<button data-a="dev" data-v="' + o[0] + '" class="' + (o[0] === cur ? 'on' : '') + '">' + o[1] + '</button>').join('') + '</div>';
    return '<section class="screen">' + UI.bar('Developer', paused ? 'pause' : 'title') + '<div class="scroll"><div class="set">' +
      (paused ? opt('Finish this stage', 'The robot drives the rest at once, then you see the real results', btn('stage', 'Finish')) : '') +
      opt('Robot driver', 'Drives every stage you start, at normal speed', seg([['auto1', 'On'], ['auto0', 'Off']], G.auto ? 'auto1' : 'auto0')) +
      opt('Rally mode weather', 'Changes on every stage, whatever the forecast says', seg([['wx1', 'Always'], ['wx0', 'As it comes']], D.change ? 'wx1' : 'wx0')) +
      '<div class="panel opt devs"><div><b>Season ' + sn.n + '</b><span>' + mc.drove + '/21 stages' + (sb.rallies ? ', P' + sb.pos + ' after ' + sb.rallies + ' of 7 rallies' : '') + '. Stages you have driven keep their times</span></div><div class="acts">' +
        btn('rally', 'Finish next rally', full) + btn('almost', 'Finish all but one stage', mc.drove >= 20) + btn('season', 'Finish season', full) + btn('clear', 'Clear results', !mc.drove) + '</div></div>' +
      opt('Times to give', 'Win is first place. Mid-table is about fourth', seg([['win', 'Win'], ['mid', 'Mid-table']], level)) +
      opt('Season ' + (Seasons.latest().n + 1), 'Finishes season ' + Seasons.latest().n + ' if needed, then makes the next one', btn('next', 'Make it')) +
      opt('Garage', fmtNum(Save.d.credits) + ' credits, ' + CARS.filter((c) => Save.d.owned[c.id]).length + ' of ' + CARS.length + ' cars', btn('credits', '+10,000') + btn('cars', 'All cars')) +
      (b ? opt('Your real progress', 'Put aside on ' + new Date(b.at).toLocaleString() + '. Restore drops everything since then. Keep makes the current progress the real one', btn('keep', 'Keep') + btn('restore', 'Restore')) : '<p class="note" style="padding:6px 14px">Your progress is put aside before the first change here, so you can restore it afterwards.</p>') +
      '</div></div></section>';
  };
  const fmtNum = (n) => Math.round(n).toLocaleString('en-GB');
  D.act = (v) => {
    if (v === 'win' || v === 'mid') { level = v; return UI.show('dev'); }
    if (v === 'wx0' || v === 'wx1') { D.change = +v[2]; return UI.show('dev'); }
    if (v === 'auto0') { G.auto = 0; return UI.show('dev'); }
    if (v === 'keep') { localStorage.removeItem(BACKUP); UI.show('dev'); return UI.toast('Progress kept'); }
    if (v === 'restore') { restore(); UI.refresh(); UI.show('title'); return UI.toast('Progress restored'); }
    if (!keepReal()) return;
    const sn = Seasons.cur;
    switch (v) {
      case 'stage': return finishStage();
      case 'auto1': G.auto = 0.9; break;
      case 'rally': finish((sn.rallies.find((r) => r.some((s) => !Save.d.best[s.id])) || [])); break;
      case 'almost': finish(sn.stages.slice(0, 20)); break;
      case 'season': finish(sn.stages); break;
      case 'clear': Seasons.clear(sn); break;
      case 'next': finish(Seasons.latest().stages); return UI.act('newseason');
      case 'credits': Save.d.credits += 10000; Save.store(); break;
      case 'cars': for (const c of CARS) Save.d.owned[c.id] = 1; Save.store(); break;
    }
    UI.show('dev');
  };
  D.open = () => {
    if (!D.on || G.state === 'loading' || Seasons.busy) return;
    if (G.state === 'race') UI.pause();
    UI.show('dev');
  };
  D.on = isOn();
  window.addEventListener('hashchange', () => { D.on = isOn(); if (UI.screen() === 'title') UI.show('title'); });
  window.addEventListener('keydown', (e) => { if (e.code === 'Backquote' && !e.repeat && D.on && !UI.typingIn(e)) { if (UI.screen() === 'dev') UI.act(G.state === 'paused' ? 'pause' : 'title'); else D.open(); } });
  return D;
})();
