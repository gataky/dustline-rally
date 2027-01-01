'use strict';
// ---------- screens for the daily stage, the workshop and shared codes ----------
(() => {
  const $ = (id) => document.getElementById(id);
  const ask = { country: 'fi', length: 1, twisty: 3, jumps: null, hairpins: null, tod: null, weather: null };
  let asking = '', typed = '', wrong = '', making = false, note = '', manual = '';
  const acts = (...b) => '<div class="acts">' + b.join('') + '</div>';
  const btn = (a, v, label, cls) => '<button class="btn sm' + (cls || '') + '" data-a="' + a + '" data-v="' + v + '">' + label + '</button>';
  const screen = (title, back, body) => '<section class="screen">' + UI.bar(title, back) + '<div class="scroll"><div class="wrap">' + body + '</div></div></section>';
  const SKY_NAME = { clear: { day: 'Day', sunset: 'Sunset', dusk: 'Dusk', night: 'Night' }, rain: 'Rain', fog: 'Fog', snow: 'Snow', sand: 'Sandstorm' };
  const skyName = ([tod, wx]) => (wx === 'clear' ? SKY_NAME.clear[tod] : (tod === 'day' ? '' : SKY_NAME.clear[tod] + ', ') + (tod === 'day' ? SKY_NAME[wx] : SKY_NAME[wx].toLowerCase()));

  UI.skyName = skyName;
  UI.SCREENS.daily = () => {
    const s = Tracks.today(), c = s.country, run = Tracks.streak(), bs = Save.d.best[s.id];
    return screen('Daily stage', 'title', '<div class="plate rhead"><div class="band">' + UI.flagBand(c.id) + '</div><div class="in"><div><b>' + UI.dayName(s.date) + '</b><p>One new stage a day, the same for everyone. Medals pay prize money once.</p></div><span class="tag">' + c.name + '</span></div></div>' +
      UI.stageCard(s, 'Today', acts(UI.driveBtn(s), bs ? btn('share', s.id, 'Share') : '')) + (run ? '<p class="note" style="margin:0">' + (run === 1 ? '1 day' : run + ' days') + ' in a row' + (bs ? '' : '. Drive today to keep it going') + '.</p>' : ''));
  };

  UI.SCREENS.tracks = () => screen('My tracks', 'title', '<button class="btn go stack" data-a="workshop">Make new tracks<small>Choose the country, length and twists</small></button><button class="btn stack" data-a="editor">Build a track<small>Piece by piece, in the track editor</small></button>' +
    '<form class="panel entry" id="entry"><label for="code">Have a code or a ghost file from a friend?</label><input id="code" type="text" maxlength="700" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="T1234-56789-ABCDE"><button class="btn sm" type="submit">Add</button><button class="btn sm" type="button" data-a="openfile">Open a file</button>' + (wrong ? '<div class="err" role="alert">' + wrong + '</div>' : '') + '</form>' +
    (Tracks.mine.length ? '<div class="stages">' + Tracks.mine.map((s) => UI.stageCard(s, s.country.name, acts(UI.driveBtn(s), btn('share', s.id, 'Share'), Editor.draftOf(s.code) ? btn('edtrack', s.id, 'Edit') : '', asking === s.id ? btn('drop', s.id, 'Delete?', ' sure') : btn('askdrop', s.id, 'Delete')))).join('') + '</div>' : '<p class="note" style="margin:0">Tracks you keep, and tracks from friends, show up here.</p>'));
  UI.AFTER.tracks = () => { $('code').value = typed; $('entry').addEventListener('submit', (e) => { e.preventDefault(); useCode($('code').value); }); };

  UI.SCREENS.workshop = () => {
    const seg = (k, list) => '<div class="seg">' + list.map(([v, label]) => '<button data-a="ask" data-k="' + k + '" data-v="' + v + '" aria-pressed="' + (String(k === 'sky' ? (ask.tod ? ask.tod + ' ' + ask.weather : null) : ask[k]) === String(v)) + '" class="' + (String(k === 'sky' ? (ask.tod ? ask.tod + ' ' + ask.weather : null) : ask[k]) === String(v) ? 'on' : '') + '">' + label + '</button>').join('') + '</div>';
    const part = (title, body, wide) => '<div' + (wide ? ' class="wide"' : '') + '><h3>' + title + '</h3>' + body + '</div>';
    return screen('Workshop', 'tracks', '<div class="panel form">' + part('Country', seg('country', COUNTRIES.map((c) => [c.id, c.name])), true) +
      part('Length', seg('length', TRACK_LENGTHS.map((l, i) => [i, l[0]]))) + part('Twists', seg('twisty', [[1, 'Open'], [2, '2'], [3, '3'], [4, '4'], [5, 'Tight']])) +
      part('Jumps', seg('jumps', [[null, 'Typical'], [0, 'None'], [3, 'Some'], [8, 'Many']])) + part('Hairpins', seg('hairpins', [[null, 'Typical'], [0, 'None'], [2, 'Some'], [6, 'Many']])) +
      part('Sky', seg('sky', [[null, 'Surprise me']].concat(SKIES[ask.country].map((k) => [k.join(' '), skyName(k)]))), true) + '</div>' +
      '<button class="btn go" data-a="make" id="mk"' + (making ? ' disabled' : '') + '>' + (making ? 'Making tracks' : Tracks.tries.length ? 'Make six more' : 'Make six tracks') + '</button>' + (note ? '<p class="note" role="status" style="margin:0">' + note + '</p>' : '') +
      (Tracks.tries.length ? '<p class="note" style="margin:0">Keep the ones you like. The rest go when you make more or close the game.</p><div class="stages" id="tries">' + Tracks.tries.map((s) => UI.stageCard(s, s.country.name, acts(UI.driveBtn(s), Tracks.isMine(s.id) ? '<button class="btn sm" disabled>Kept</button>' : btn('keep', s.id, 'Keep')))).join('') + '</div>' : ''));
  };
  // shown when the browser will not let a page copy
  UI.SCREENS.manual = () => '<section class="screen"><div class="panel dlg"><h2>Share</h2><p>Copy this text:</p><input id="manual" type="text" readonly><button class="btn go" data-a="tracks">Done</button></div></section>';
  UI.AFTER.manual = () => { $('manual').value = manual; $('manual').focus(); $('manual').select(); };

  const again = UI.again;
  async function make() {
    if (making) return;
    making = true; note = ''; again();
    let done = false;
    try { done = await Tracks.makeTries(Object.assign({}, ask), (p) => { const b = $('mk'); if (b) b.textContent = 'Making tracks ' + (Math.round(p * 6) + 1) + ' of 6'; }, () => UI.screen() === 'workshop'); } catch (e) { console.error(e); }
    making = false;
    if (UI.screen() !== 'workshop') return;
    const n = Tracks.tries.length;
    note = done && n < 6 ? (n ? 'Only ' + n + ' of 6 worked out.' : 'No drivable track came out of that.') + ' Try a longer stage, or fewer jumps and hairpins.' : '';
    again();
    const list = $('tries'); if (done && n) list.scrollIntoView({ block: 'start' });
  }
  function useCode(text) {
    typed = text; wrong = '';
    const got = Codes.read(text), fail = (m) => { wrong = m; Audio2.deny(); UI.show('tracks'); $('code').focus(); };
    if (!got) return fail(text.trim() ? 'That code does not work. Check it for a typing mistake.' : 'Type or paste a code first.');
    if (got.season) {
      const k = got.season, key = 's' + k.n + '.' + k.seed.toString(36), have = Seasons.list.find((sn) => sn.key === key);
      if (have) return fail('You already have this one. It is your season ' + have.n + '.');
      if (!Seasons.canStart()) return fail('That is a whole season. Finish season ' + Seasons.latest().n + ' first, then enter the code again.');
      typed = ''; UI.newSeason(k); return;
    }
    const row = Tracks.fromCode(got);
    if (!row) return fail('That code is from another version of the game, which makes different roads.');
    typed = ''; const fresh = Tracks.keep(row); UI.show('tracks'); UI.toast(fresh ? row.name + ' added' : 'You have that track');
  }
  function shareText(v) {
    if (v.startsWith('season ')) return 'Dustline Rally: race my season of 21 stages. Code: ' + Codes.season(Seasons.list.find((sn) => sn.n === +v.slice(7)));
    const s = STAGE_BY_ID[v], b = Save.d.best[v], where = s.name + ', ' + s.country.name;
    if (s.free === 'daily') return 'Dustline Rally daily, ' + UI.dayName(s.date) + ': ' + where + (b ? ', ' + fmtTime(b.t) + (b.medal ? ' (' + MEDAL_NAMES[b.medal].toLowerCase() + ')' : '') : '');
    return 'Dustline Rally: ' + where + '. ' + (b ? 'Beat my ' + fmtTime(b.t) + '. ' : '') + 'Code: ' + s.code;
  }
  function copyOld(text) { // for browsers without the clipboard interface, or that refuse it here
    const t = document.createElement('textarea'); t.value = text; t.style.cssText = 'position:fixed;opacity:0;-webkit-user-select:text;user-select:text'; document.body.appendChild(t); t.select();
    let ok = false; try { ok = document.execCommand('copy'); } catch (e) { /* not allowed */ } t.remove(); return ok;
  }
  async function share(v) {
    const text = shareText(v); let ok = false;
    try { await navigator.clipboard.writeText(text); ok = true; } catch (e) { ok = copyOld(text); }
    if (ok) UI.toast('Copied to share'); else { manual = text; UI.show('manual'); }
  }
  Object.assign(UI.ACTIONS, {
    daily() { UI.show('daily'); },
    tracks() { asking = typed = wrong = ''; UI.show('tracks'); },
    workshop() { UI.show('workshop'); },
    ask(v, el) {
      const k = el.dataset.k;
      if (k === 'sky') [ask.tod, ask.weather] = v === 'null' ? [null, null] : v.split(' ');
      else ask[k] = v === 'null' ? null : k === 'country' ? v : +v;
      if (k === 'country' && !SKIES[v].some((q) => q[0] === ask.tod && q[1] === ask.weather)) ask.tod = ask.weather = null;
      again();
      const same = document.querySelector('[data-k="' + k + '"].on'); if (same && !UI.isTouch()) same.focus({ preventScroll: true });
    },
    make,
    keep(v) { Tracks.keep(STAGE_BY_ID[v]); if (UI.screen() === 'workshop') again(); else UI.show('tracks'); UI.toast('Track kept'); Goals.note(); },
    askdrop(v) { asking = v; again(); },
    drop(v) { asking = ''; Tracks.drop(v); again(); UI.toast('Track deleted'); },
    share,
  });
})();
