'use strict';
// ---------- game loop ----------
const G = { state: 'boot', W: null, run: null, ghost: null, rival: null, replay: null, time: 0, attract: false, acc: 0, last: 0, chunkBudget: 2, loadToken: 0, input: { steer: 0, thr: 0, brk: 0, hb: false }, fps: 60 };
const hasUI = typeof UI !== 'undefined';

const FX = {
  land(car, v) { cam.shake = Math.min(1, cam.shake + v / 260); const col = dustCol(G.W, car.surf); for (let k = 0; k < 10; k++) { const a = Math.random() * TAU; spawnP(0, car.x + Math.cos(a) * 8, car.y + Math.sin(a) * 8, 1, Math.cos(a) * 50 + car.vx * 0.2, Math.sin(a) * 50 + car.vy * 0.2, 6, 0.6, 3, 8, col); } Audio2.thud(Math.min(1, v / 160)); if (G.run.car === car && hasUI) UI.haptic(20); },
  jump(car) { Audio2.whoosh(); },
  splash(car, big) { for (let k = 0; k < 26; k++) { const a = Math.random() * TAU, s = 30 + Math.random() * 90; spawnP(1, car.x, car.y, 2, Math.cos(a) * s, Math.sin(a) * s, 80 + Math.random() * 120, 0.7, Math.random() < 0.4 ? 2 : 1, 0, Math.random() < 0.5 ? '#eaf4fa' : cssCol(G.W.theme.water[2])); } Audio2.splash(); },
  knock(run, o, car) {
    const W = run.W, m = W.models[W.om[o]];
    bakeModel(m, m.Nang);
    const a = Math.random() * TAU;
    debris.push({ m, x: W.ox[o], y: W.oy[o], z: 1, vx: car.vx * 0.9 + Math.cos(a) * 40, vy: car.vy * 0.9 + Math.sin(a) * 40, vz: 90 + Math.random() * 80, rot: W.orot[o], w: (Math.random() - 0.5) * 14, life: 2.2 });
    if (debris.length > 24) debris.shift();
    Audio2.knock(); cam.shake = Math.min(1, cam.shake + 0.15);
  },
  crash(car, imp, x, y, mi) {
    cam.shake = Math.min(1, cam.shake + imp / 200);
    const m = mi >= 0 ? G.W.models[mi] : null, leafy = m && /pine|spruce|birch|oak|sitka|cedar|sakura|maple|olive|cypress|acacia|palm|bush|hedge|poplar|bamboo/.test(m.name);
    for (let k = 0; k < 8; k++) { const a = Math.random() * TAU, s = 30 + Math.random() * 70; spawnP(1, x, y, 4 + Math.random() * 8, Math.cos(a) * s, Math.sin(a) * s, 60 + Math.random() * 60, 0.7, 1, 0, leafy ? (m.name.startsWith('sakura') ? '#f5b5cc' : m.name.startsWith('snow') ? '#ffffff' : '#4f8a45') : (k % 2 ? '#f6c62c' : '#d8d8d8')); }
    Audio2.crash(Math.min(1, imp / 180)); if (hasUI) UI.haptic(40);
  },
  cough(car) { for (let k = 0; k < 7; k++) spawnP(0, car.x + Math.cos(car.a) * 10, car.y + Math.sin(car.a) * 10, 5, car.vx * 0.5 + (Math.random() - 0.5) * 30, car.vy * 0.5 + (Math.random() - 0.5) * 30, 22, 0.7 + Math.random() * 0.4, 2, 7, '#3a3a40'); if (hasUI) UI.haptic(30); },
  beep(n) { if (G.attract) return; Audio2.beep(n); if (hasUI) UI.count(n); },
  split(run, i) { if (G.attract) return; Audio2.chime(); if (hasUI) UI.split(run, i); },
  finish(run) { if (G.attract) return; Audio2.finish(); if (hasUI) UI.finish(run); },
  msg(t) { if (hasUI && !G.attract) UI.toast(t); },
};

// a recorded run to draw beside the player's: g is what Save.ghost or Files.friend gives
function ghostCar(g, name) {
  const rec = g && g.data ? unpackGhost(g.data) : null;
  return rec ? { rec, name, x: rec[0] / 2, y: rec[1] / 2, a: rec[2] / 100, model: carModel(g.car || 'pikku', g.paint || 0) } : null;
}
function moveGhost(g, time) {
  const f = time * 10, i = Math.floor(f) * 3, r = g.rec;
  if (i + 5 < r.length) { const t = f - Math.floor(f); g.x = lerp(r[i], r[i + 3], t) / 2; g.y = lerp(r[i + 1], r[i + 4], t) / 2; g.a = r[i + 2] / 100 + angDiff(r[i + 5] / 100, r[i + 2] / 100) * t; }
}
// watch a recorded run. Only place and heading are recorded, ten times a second; speed, slides and jumps follow from those
function stepReplay(dt) {
  const R = G.replay, run = G.run, car = run.car, r = R.rec, n = r.length / 3, W = G.W;
  const d = R.paused ? 0 : dt * R.speed;
  R.t += d; G.time += d;
  const end = (n - 1) / 10, t = Math.min(R.t, end - 0.001), f = t * 10, i = Math.floor(f), u = f - i;
  const at = (k, o) => r[clamp(k, 0, n - 1) * 3 + o] / 2, leap = Math.hypot(at(i + 1, 0) - at(i, 0), at(i + 1, 1) - at(i, 1)) > 50; // put back on the road
  const curve = (o) => { const a = at(i - 1, o), b = at(i, o), c = at(i + 1, o), e = at(i + 2, o); return [b + 0.5 * u * (c - a + u * (2 * a - 5 * b + 4 * c - e + u * (3 * (b - c) + e - a))), 5 * (c - a + u * (2 * (2 * a - 5 * b + 4 * c - e) + 3 * u * (3 * (b - c) + e - a)))]; };
  const [x, vx] = leap ? [at(i, 0), 0] : curve(0), [y, vy] = leap ? [at(i, 1), 0] : curve(1), a0 = r[i * 3 + 2] / 100, a1 = r[Math.min(i + 1, n - 1) * 3 + 2] / 100;
  const was = car.vf, pfi = car.fi;
  car.x = x; car.y = y; car.a = a0 + angDiff(a1, a0) * u; car.vx = vx; car.vy = vy; car.speed = Math.hypot(vx, vy);
  const ca = Math.cos(car.a), sa = Math.sin(car.a); car.vf = vx * ca + vy * sa; car.vl = -vx * sa + vy * ca; car.slip = Math.abs(car.vl);
  const S = surfaceAt(W, x, y, car.fi, {}); car.fi = S.fi; car.on = S.on; car.edge = S.edge; car.d = S.d; car.surf = S.surf; car.water = S.water;
  if (d > 0) { const acc = (car.vf - was) / d; car.thr = acc > -10 && car.speed > 5 ? 1 : 0; car.brk = acc < -60 ? 1 : 0; car.pitch += (clamp(-acc / 3200, -0.18, 0.18) - car.pitch) * Math.min(1, 8 * d); car.roll += (clamp(car.vl / 500, -0.22, 0.22) - car.roll) * Math.min(1, 10 * d); }
  if (!car.air && car.speed > 115) for (const m of W.track.marks) if (m.t === 'jump' && pfi < m.i && car.fi >= m.i) { car.air = true; car.vz = Math.min(165, car.speed * 0.44 * (car.spec.buggy ? 1.12 : 1)); car.z = 0.1; }
  if (car.air) { car.vz -= GRAV * d; car.z += car.vz * d; if (car.z <= 0) { car.z = 0; car.vz = 0; car.air = false; car.squash = 0.5; } }
  car.squash *= Math.max(0, 1 - 6 * d);
  const gr = clamp(Math.abs(car.vf) / (269 * car.spec.top), 0, 1.05), g = Math.min(4, Math.floor(gr * 4.995)); car.gear = g + 1; car.rpm += (0.28 + (gr * 5 - g) * 0.72 - car.rpm) * Math.min(1, 9 * d);
  run.t = t; run.state = 'run';
  if (!R.paused) { carEffects(G, d); stepParticles(d); stepDebris(d); }
  updateCam(run, Math.max(d, 1e-4), R.t === d);
  if (R.paused) Audio2.silence(); else Audio2.update(run, dt, G);
  if (R.t > end + 1.2 && !R.paused) { R.paused = true; UI.replayEnded(); }
}

function loadStage(stageId, carId, paint, opts) {
  opts = opts || {};
  const token = ++G.loadToken;
  G.state = 'loading';
  const stage = STAGE_BY_ID[stageId];
  return new Promise((resolve) => {
    const prog = (p, t) => { if (hasUI && !opts.quiet) UI.loading(p, t); };
    prog(0.02, 'Laying out the stage');
    setTimeout(() => {
      if (token !== G.loadToken) return;
      const W = buildWorld(stage);
      let mi = 0;
      const bakeSome = () => {
        if (token !== G.loadToken) return;
        const t0 = performance.now();
        while (mi < W.models.length && performance.now() - t0 < 14) { const m = W.models[mi++]; bakeModel(m, m.Nang); }
        prog(0.15 + 0.6 * mi / W.models.length, 'Stacking the scenery');
        if (mi < W.models.length) return setTimeout(bakeSome, 0);
        // free the previous world
        if (G.W && G.W !== W) for (const ch of G.W.chunks.values()) ch.cv.width = 0;
        G.W = W; G.run = makeRun(W, carId, paint, opts.mode);
        if (opts.tune || opts.dmg) fitCar(G.run, opts.tune, opts.dmg);
        if (opts.prepare) opts.prepare(G.run);
        G.attract = !!opts.attract;
        P.n = 0; debris.length = 0; G.acc = 0;
        initWeather(stage.weather); if (G.run.cond) showConditions(G);
        updateCam(G.run, 0.016, true);
        // ground around the start
        const car = G.run.car; let k = 0; const list = [];
        for (let cy = -4; cy <= 4; cy++) for (let cx = -4; cx <= 4; cx++) list.push([Math.floor(car.x / CS) + cx, Math.floor(car.y / CS) + cy]);
        list.sort((a, b) => Math.hypot(a[0] * CS - car.x, a[1] * CS - car.y) - Math.hypot(b[0] * CS - car.x, b[1] * CS - car.y));
        const gen = () => {
          if (token !== G.loadToken) return;
          const t1 = performance.now();
          while (k < list.length && performance.now() - t1 < 14) { getChunk(W, list[k][0], list[k][1], true); k++; }
          prog(0.75 + 0.25 * k / list.length, 'Painting the ground');
          if (k < list.length) return setTimeout(gen, 0);
          G.ghost = ghostCar(opts.ghost); G.rival = opts.friend ? ghostCar(opts.friend, opts.friend.name) : null;
          G.replay = opts.replay ? { rec: unpackGhost(opts.replay.data), t: 0, speed: 1, paused: false } : null;
          G.state = opts.attract ? 'attract' : G.replay ? 'replay' : 'race';
          resolve(W);
        };
        gen();
      };
      bakeSome();
    }, 30);
  });
}

function stepGame(dt) {
  const run = G.run;
  G.time += dt;
  G.acc += Math.min(dt, 0.1);
  const inp = G.input, car0 = run.car;
  // the physics runs in fixed steps; the picture shows a blend of the last two steps so it never stutters against the screen's own rhythm
  if (car0._lerp) { if (car0.x === car0._lx && car0.y === car0._ly) { car0.x = car0._rx; car0.y = car0._ry; car0.a = car0._ra; } car0._lerp = false; } // untouched since the last picture: put the true position back (a reset in between keeps its own)
  while (G.acc >= DT) {
    G.acc -= DT;
    car0._px = car0.x; car0._py = car0.y; car0._pa = car0.a;
    if (G.attract || G.auto) botDrive(run, G.auto || 0.8, inp); else if (hasUI) { UI.readInput(inp); softenSteer(run, inp); }
    if (G.attract && run.state === 'count') run.count = Math.min(run.count, 0.5);
    stepRun(run, inp, FX);
    if (G.attract && run.state === 'done' && run.doneT > 2.5) { G.run = makeRun(G.W, run.car.spec.id, 0); debris.length = 0; return; }
  }
  if (run.state !== 'count') { if (G.ghost) moveGhost(G.ghost, run.t); if (G.rival) moveGhost(G.rival, run.t); }
  if (G.run === run && car0._px != null) {
    const al = G.acc / DT, jump = Math.hypot(car0.x - car0._px, car0.y - car0._py) > 20;
    if (!jump) { car0._rx = car0.x; car0._ry = car0.y; car0._ra = car0.a; car0._lerp = true; car0.x = lerp(car0._px, car0.x, al); car0.y = lerp(car0._py, car0.y, al); car0.a = car0._pa + angDiff(car0.a, car0._pa) * al; car0._lx = car0.x; car0._ly = car0.y; }
  }
  if (run.cond) showConditions(G);
  carEffects(G, dt);
  stepParticles(dt); stepDebris(dt);
  updateCam(run, dt, false);
  Audio2.update(run, dt, G);
}

function frame(now) {
  requestAnimationFrame(frame);
  if (G.film) return; // the trailer tool draws each picture itself (test/film.js)
  const dt = Math.min(0.1, (now - G.last) / 1000 || 0.016); G.last = now;
  G.fps += (1 / Math.max(dt, 0.001) - G.fps) * 0.05;
  if (!G.W || !G.run) { if (hasUI) UI.hud(G, dt); return; }
  if (G.state === 'race' || G.state === 'attract') stepGame(dt);
  else if (G.state === 'replay') stepReplay(dt);
  else if (G.state === 'paused') { /* frozen frame */ }
  // a slow phone drops the shadow pass by itself
  if (G.state === 'race' && V.quality > 0) { G.slowT = G.fps < 38 ? (G.slowT || 0) + dt : 0; if (G.slowT > 4) { V.quality = 0; G.slowT = 0; } }
  renderFrame(G, dt);
  if (hasUI) UI.hud(G, dt);
}

function boot() {
  V.cv = document.getElementById('game');
  const rs = () => { const r = V.cv.parentElement.getBoundingClientRect(); resizeView(Math.max(200, r.width), Math.max(200, r.height), Math.min(3, window.devicePixelRatio || 1)); if (hasUI) UI.resize(); };
  window.addEventListener('resize', rs); rs();
  if (window.ResizeObserver) new ResizeObserver(rs).observe(V.cv.parentElement);
  if (hasUI) UI.boot();
  requestAnimationFrame(frame);
}
if (!location.hash.startsWith('#gallery')) boot();

// hooks for the test scripts
window.__dbg = {
  G,
  tick(dt) { if (G.W && G.run) { if (G.state === 'race' || G.state === 'attract') stepGame(dt); renderFrame(G, dt); } if (hasUI) UI.hud(G, dt); }, load: (s, c, p, o) => loadStage(s, c || 'pikku', p || 0, o),
  sim(sec, bot) { const run = G.run, inp = G.input; const n = Math.round(sec * 120); for (let i = 0; i < n; i++) { if (bot !== false) botDrive(run, bot || 0.9, inp); if (run.state === 'count') run.count = 0; stepRun(run, inp, FX); if (i % 2 === 0) { carEffects(G, 1 / 60); stepParticles(1 / 60); stepDebris(1 / 60); updateCam(run, 1 / 60, false); } } },
  // a clumsy player: on/off steering and pedals, late reactions, for difficulty checks
  digital(stageId, carId, skill, lag) {
    const run = makeRun(buildWorld(STAGE_BY_ID[stageId]), carId || 'pikku', 0), b = { steer: 0, thr: 0, brk: 0, hb: false }, inp = { steer: 0, thr: 0, brk: 0, hb: false }, q = [];
    let n = 0, stuck = 0; run.botLag = lag / 120;
    while (run.state !== 'done' && n < 120 * 300) {
      botDrive(run, skill, b); const dith = 0.12 + 0.88 * Math.abs(((n / 18) % 1) * 2 - 1); q.push([Math.abs(b.steer) > dith ? sign(b.steer) : 0, b.brk > 0.3 ? 1 : 0]); // taps at about 7 a second
      const o = q.length > lag ? q.shift() : [0, 0];
      inp.steer = o[0]; inp.brk = o[1]; inp.thr = o[1] ? 0 : 1; inp.hb = false; softenSteer(run, inp);
      stepRun(run, inp, null); n++;
      if (run.state === 'run' && run.car.speed < 4) { if (++stuck > 360) { resetCar(run, 0); stuck = 0; } } else stuck = 0;
    }
    const par = parOf(STAGE_BY_ID[stageId]); return { t: run.finishT, par, ratio: +(run.finishT / par).toFixed(2), hits: run.hits, resets: run.resets, done: run.state === 'done' };
  },
  botTime, botDrive, stepRun, STAGES, CARS, cam, V,
  prof: { render: () => renderFrame(G, 0.016), step: () => { for (let i = 0; i < 2; i++) stepRun(G.run, G.input, FX); }, hud: () => UI.hud(G, 0.016) },
};

