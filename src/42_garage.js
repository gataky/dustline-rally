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
// a hit of strength imp, pushing the car along (nx, ny): what breaks depends on the side that took it
function hurtCar(run, imp, nx, ny, fx) {
  const car = run.car, n = clamp((imp - 25) / 260, 0.03, 0.45), ahead = nx * Math.cos(car.a) + ny * Math.sin(car.a);
  const part = ahead < -0.6 ? 'engine' : ahead > 0.6 ? 'tyres' : 'chassis';
  hurtPart(run, part, n);
  if (part === 'chassis') run.dmg.pull = clamp(run.dmg.pull + (-nx * Math.sin(car.a) + ny * Math.cos(car.a) > 0 ? 1 : -1) * n * 0.16, -0.1, 0.1); // bent steering
  if (fx && n > 0.08) fx.msg(PARTS.find((p) => p.id === part).hurt + ' damage');
}
