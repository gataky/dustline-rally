'use strict';
// ---------- files: friends' ghosts, and progress to take to another device ----------
// Everything read here comes from outside. Nothing from a file is used before it has passed the checks, and any text
// that could be read as HTML makes the whole file invalid.
const FRIEND_KEY = 'dustline.friend.';
const cleanName = (s) => String(s || '').replace(/[^\p{L}\p{N} .\-]/gu, '').trim().slice(0, 14);
const Files = {
  // every text and name in there is harmless, and there is not too much of it
  harmless(v, depth) {
    depth = depth || 0;
    if (typeof v === 'string') return !/[<>"'&`\\]/.test(v);
    if (v === null || typeof v === 'boolean') return true;
    if (typeof v === 'number') return isFinite(v);
    if (typeof v !== 'object' || depth > 8) return false;
    return Object.keys(v).every((k) => k !== '__proto__' && k !== 'constructor' && k !== 'prototype' && this.harmless(k) && this.harmless(v[k], depth + 1));
  },
  write(kind, about, body) { return about + '\n\n' + JSON.stringify(Object.assign({ dustline: kind, v: 1 }, body)); },
  read(text) {
    try { const o = JSON.parse(text.slice(text.indexOf('{'))); return o && o.v === 1 && (o.dustline === 'ghost' || o.dustline === 'progress') && this.harmless(o) ? o : null; } catch (e) { return null; }
  },

  // ----- a friend's ghost: one for each stage -----
  hasGhost(id) { try { return localStorage.getItem(GHOST_KEY + id) !== null; } catch (e) { return false; } },
  friend(id) { try { const s = localStorage.getItem(FRIEND_KEY + id); return s ? JSON.parse(s) : null; } catch (e) { return null; } },
  ghostFile(st) {
    const g = Save.ghost(st.id), b = Save.d.best[st.id]; if (!g || !g.data || !b) return null;
    const who = Save.d.name || 'A friend', body = { name: who, stage: st.id, t: g.t || b.t, splits: b.splits || [], car: g.car, paint: g.paint || 0, data: g.data };
    if (st.code) body.code = st.code; // a track outside the championship can be rebuilt from this
    if (st.date) body.date = st.date;
    if (st.season && st.season.n > 1) { body.season = Codes.season(st.season); body.stageName = st.name; }
    return { name: 'dustline ghost ' + st.name + '.txt', text: this.write('ghost', 'Dustline Rally: race ' + who + ' on ' + st.name + ', ' + st.country.name + ' (' + fmtTime(body.t) + ').\nIn the game, open My tracks > Open a file, and pick this file.', body) };
  },
  // store a ghost that was read. Returns { stage } or { error }
  takeGhost(o) {
    const bad = { error: 'That file is damaged.' }, rec = typeof o.data === 'string' && o.data.length < 400000 && /^-?\d+,-?\d+,-?\d+\|[A-Za-z0-9+/=]+$/.test(o.data) ? unpackGhost(o.data) : null;
    if (!rec || rec.length < 30 || !CAR_BY_ID[o.car] || !(o.t > 5 && o.t < 3600)) return bad;
    if (!Array.isArray(o.splits) || o.splits.length > 9 || !o.splits.every((t) => typeof t === 'number')) return bad;
    let st = STAGE_BY_ID[o.stage];
    if (st && st.season && !Seasons.list.includes(st.season)) st = null; // from a deleted season
    if (st && st.lesson) return bad;
    if (!o.season && typeof o.code === 'string') {
      const got = Codes.read(o.code); if (!got || got.season || Tracks.idIn(got) !== o.stage) return bad;
      const today = Tracks.today();
      if (today.id === o.stage) st = today;
      else if (!Tracks.isMine(o.stage)) {
        if (o.date) return { error: 'That ghost is from the daily stage of another day.' };
        const row = Tracks.fromCode(got); if (!row) return { error: 'That ghost is from another version of the game, which makes different roads.' };
        Tracks.keep(row); st = STAGE_BY_ID[row.id];
      }
    }
    if (!st) return typeof o.season === 'string' ? { error: 'That ghost is for ' + (o.stageName || 'a stage') + ' in a season you do not have. Its code is ' + o.season + '.' } : bad;
    const paint = CAR_BY_ID[o.car].paints[o.paint] ? o.paint : 0;
    try { Save.put(FRIEND_KEY + st.id, JSON.stringify({ name: cleanName(o.name) || 'A friend', t: o.t, splits: o.splits, car: o.car, paint, data: o.data })); } catch (e) { return { error: 'There is no room left to store it.' }; }
    return { stage: st };
  },

  // ----- progress -----
  progressFile() {
    const keep = {};
    try { for (const k of Object.keys(localStorage)) if (k.startsWith(GHOST_KEY) || k.startsWith(FRIEND_KEY)) keep[k] = btoa(unescape(encodeURIComponent(localStorage.getItem(k)))); } catch (e) { /* without ghosts, then */ }
    return { name: 'dustline progress ' + Tracks.date() + '.txt', text: this.write('progress', 'Dustline Rally progress, ' + Tracks.date() + '.\nIn the game, open Settings > Open progress file, and pick this file.', { at: Date.now(), save: Save.d, ghosts: keep }) };
  },
  // what a progress file holds, for the question before it replaces anything. null when it is not usable
  look(o) {
    const s = o.save, isMap = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
    if (!isMap(s) || s.v !== 1 || !(typeof s.credits === 'number' && s.credits >= 0) || !isMap(s.best) || !isMap(s.owned) || !isMap(s.set) || !CAR_BY_ID[s.car] || !s.owned[s.car]) return null;
    for (const k of ['paint', 'paidMedal', 'paidRally', 'seen', 'stats', 'daily', 'tune', 'levels', 'goals', 'events', 'paidEvent', 'plain', 'grudge', 'school']) if (s[k] !== undefined && !isMap(s[k])) return null;
    for (const k of ['seasons', 'tracks']) if (s[k] !== undefined && !Array.isArray(s[k])) return null;
    if (s.stats && !Object.values(s.stats).every((n) => typeof n === 'number')) return null;
    const row = (q) => isMap(q) && typeof q.script === 'string' && q.script.length < 6000 && /^([slrwvx]\d+(,\d+)?|t[a-z]+|[jcbfg])( ([slrwvx]\d+(,\d+)?|t[a-z]+|[jcbfg]))*$/.test(q.script) && q.par > 0 && typeof q.name === 'string' && typeof q.blurb === 'string' && TODS.includes(q.tod) && WEATHERS.includes(q.weather);
    const free = (q) => row(q) && /^t\.[0-9a-z]+$/.test(q.id) && COUNTRIES.some((c) => c.id === q.country);
    if (!(s.seasons || []).every((q) => isMap(q) && /^s\d+\.[0-9a-z]+$/.test(q.key) && Array.isArray(q.stages) && q.stages.length === 21 && q.stages.every(row))) return null;
    if (!(s.tracks || []).every(free) || (s.day && !free(s.day)) || !Object.values(s.best).every((b) => isMap(b) && typeof b.t === 'number' && b.t > 0)) return null;
    if (s.draft && !Editor.good(s.draft)) return null;
    if (s.grudge && !Object.values(s.grudge).every((g) => isMap(g) && RIVALS[g.r])) return null;
    if (s.school && !Object.values(s.school).every((q) => isMap(q) && q.t > 0)) return null;
    if (s.event && !(isMap(s.event) && CAR_BY_ID[s.event.car] && Array.isArray(s.event.times) && s.event.times.length < 3 && s.event.times.every((t) => t > 0) && isMap(s.event.dmg) && COUNTRIES[s.event.ci])) return null;
    return { at: +o.at || 0, stages: Object.keys(s.best).length, credits: s.credits, seasons: 1 + (s.seasons || []).length };
  },
  takeProgress(o) {
    const old = JSON.stringify(Save.d);
    try { Tracks.tries = []; Save.merge(JSON.parse(JSON.stringify(o.save))); } catch (e) { Save.merge(JSON.parse(old)); return false; }
    for (const k of Object.keys(localStorage)) if (k.startsWith(GHOST_KEY) || k.startsWith(FRIEND_KEY)) localStorage.removeItem(k);
    Save.store();
    for (const k of Object.keys(o.ghosts || {})) if (/^dustline\.(ghost|friend)\.[0-9a-z.\-]+$/.test(k)) {
      try { const g = JSON.parse(decodeURIComponent(escape(atob(o.ghosts[k])))); if (this.harmless(g) && CAR_BY_ID[g.car] && typeof g.data === 'string') Save.put(k, JSON.stringify(g)); } catch (e) { /* that one is damaged or there is no room: times matter more */ }
    }
    Tracks.prune(); return true;
  },

  // hand a file to the phone's share menu, or save it. Call it straight from a tap
  async send(f) {
    const file = new File([f.text], f.name, { type: 'text/plain' });
    if (UI.isTouch() && navigator.canShare && navigator.canShare({ files: [file] })) {
      try { await navigator.share({ files: [file], title: 'Dustline Rally' }); return 'shared'; } catch (e) { if (e && e.name === 'AbortError') return ''; }
    }
    const a = document.createElement('a'), url = URL.createObjectURL(file); a.href = url; a.download = f.name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 60000);
    return 'saved';
  },
  // ask for a file and read it; null when it is none of ours
  pick(then) {
    const i = document.createElement('input'); i.type = 'file'; i.accept = '.txt,text/plain'; i.id = 'filepick'; i.style.display = 'none';
    i.addEventListener('change', async () => { const f = i.files[0]; i.remove(); if (f) then(f.size < 2e7 ? this.read(await f.text()) : null); });
    const old = document.getElementById('filepick'); if (old) old.remove(); document.body.appendChild(i); i.click();
  },
};
