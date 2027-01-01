'use strict';
// ---------- upgrades and damage ----------
// Both change a copy of the car for one run. The robot driver that sets reference times always has the plain car, so
// nothing here moves medal times, share codes or the daily stage.
const PARTS = [
  { id: 'engine', name: 'Engine', text: 'More push, a little more top speed', hurt: 'Engine', up: { power: 0.035, top: 0.01 }, down: { power: 0.35, top: 0.12 } },
  { id: 'chassis', name: 'Suspension', text: 'Turns in quicker, steadier on loose ground', hurt: 'Steering', up: { steer: 0.02, loose: 0.015 }, down: { steer: 0.25 } },
  { id: 'tyres', name: 'Tyres', text: 'More grip everywhere', hurt: 'Tyres', up: { grip: 0.02 }, down: { grip: 0.22 } },
];
const PART_MAX = 3, PART_COST = [1200, 2400, 4500];
const partLevel = (carId, part) => ((Save.d.tune[carId] || {})[part] || 0);
// dearer cars cost more to improve
const partPrice = (car, level) => Math.round(PART_COST[level] * (0.6 + car.price / 15000) / 50) * 50;

// tune: { engine: level, .. }; dmg: { engine: 0 to 1, .. }
function carSpec(carId, tune, dmg) {
  const base = CAR_BY_ID[carId], sp = Object.assign({}, base);
  for (const p of PARTS) {
    for (const k in p.up) sp[k] *= 1 + p.up[k] * ((tune && tune[p.id]) || 0);
    if (dmg) for (const k in p.down) sp[k] *= 1 - p.down[k] * dmg[p.id];
  }
  return sp;
}
function fitCar(run, tune, dmg) { run.tune = tune || null; run.dmg = dmg || null; run.car.spec = carSpec(run.car.spec.id, run.tune, run.dmg); }
function hurtPart(run, part, amount) {
  const was = run.dmg[part]; run.dmg[part] = Math.min(1, was + amount);
  run.car.spec = carSpec(run.car.spec.id, run.tune, run.dmg);
}
// a wrecked engine loses all drive for a moment, now and then: longer and more often the worse it is
const WRECKED = 0.6;
function engineCuts(run, dt, fx) {
  const bad = clamp((run.dmg.engine - WRECKED) / (1 - WRECKED), 0, 1), car = run.car;
  if (!(bad > 0) || run.state !== 'run') return (car.cut = false);
  const c = run.cuts = run.cuts || { n: 0, left: 0, wait: 1.5 };
  if (c.left > 0) c.left -= dt;
  else if (car.thr > 0 && (c.wait -= dt) <= 0) {
    c.n++; c.left = lerp(0.3, 0.6, bad); c.wait = lerp(6, 2.5, bad) * (0.7 + 0.6 * ((c.n * 0.618) % 1)); // uneven, but the same every time
    if (fx) { fx.cough(car); if (c.n === 1) fx.msg('Engine cutting out'); }
  }
  return (car.cut = c.left > 0);
}
// what the damage to a part does, in words
function hurtText(part, dmg) {
  const v = dmg[part]; if (!(v > 0)) return 'No damage';
  const less = (k) => Math.max(1, Math.round(PARTS.find((p) => p.id === part).down[k] * v * 100)) + '% ';
  if (part === 'engine') return less('power') + 'less power, ' + less('top') + 'lower top speed' + (v > WRECKED ? '. Cuts out' : '');
  if (part === 'tyres') return less('grip') + 'less grip';
  return less('steer') + 'slower to turn' + (Math.abs(dmg.pull) > 0.005 ? '. Pulls to the ' + (dmg.pull > 0 ? 'right' : 'left') : '');
}
const hurtColor = (v) => (v > WRECKED ? 'var(--bad)' : v > 0.25 ? 'var(--sun)' : 'var(--good)');
// a hit of strength imp, pushing the car along (nx, ny): what breaks depends on the side that took it
function hurtCar(run, imp, nx, ny, fx) {
  const car = run.car, n = clamp((imp - 25) / 260, 0.03, 0.45), ahead = nx * Math.cos(car.a) + ny * Math.sin(car.a);
  const part = ahead < -0.6 ? 'engine' : ahead > 0.6 ? 'tyres' : 'chassis';
  hurtPart(run, part, n);
  if (part === 'chassis') run.dmg.pull = clamp(run.dmg.pull + (-nx * Math.sin(car.a) + ny * Math.cos(car.a) > 0 ? 1 : -1) * n * 0.16, -0.1, 0.1); // bent steering
  if (fx && n > 0.08) fx.msg(PARTS.find((p) => p.id === part).hurt + ' damage');
}
