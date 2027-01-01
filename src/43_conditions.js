'use strict';
// ---------- tyres, changing weather and light, road order ----------
// Only rally mode uses these: run.cond is set for its stages and nothing else. Every other run, and the robot driver that
// sets the reference times, drives in the stage's own fixed weather.
// Everything here follows from how far along the stage the car is, so the same plan always gives the same stage.

// grip on each kind of ground, [dry, wet]. For snow and ice the second number is for fresh snow.
// wear: how much of the set a medium stage uses up
const TYRES = [
  { id: 'hard', name: 'Hard', text: 'Dry tarmac, lasts longest', grip: [[1.03, 0.74], [0.92, 0.74], [0.76, 0.72], [0.66, 0.62]], wear: 0.18 },
  { id: 'gravel', name: 'Gravel', text: 'Dry gravel, dirt and sand', grip: [[0.86, 0.84], [1.03, 0.86], [0.9, 0.86], [0.8, 0.76]], wear: 0.36 },
  { id: 'wet', name: 'Wet', text: 'Rain and mud, on any road', grip: [[0.84, 1.1], [0.88, 1.01], [1.02, 1.02], [0.82, 0.8]], wear: 0.4 },
  { id: 'snow', name: 'Snow', text: 'Studs for snow and ice', grip: [[0.72, 0.72], [0.84, 0.82], [0.88, 0.88], [1.03, 1]], wear: 0.34 },
];
const TYRE = {}; TYRES.forEach((t) => TYRE[t.id] = t);
const WORN = 0.12;       // grip a worn-out set has lost
const ROAD_COST = 0.06;  // grip the first car loses on loose stones or powder, and the last car in ruts
const GROUND = SURFS.map((s) => (['tarmac', 'cobble', 'wood'].includes(s.key) ? 0 : s.key === 'mud' ? 2 : s.key === 'snow' || s.key === 'ice' ? 3 : 1));
// what can blow in over a stage that starts dry
const BLOWS_IN = { fi: ['rain', 'rain', 'fog'], it: ['rain'], ke: ['rain'], se: ['snow'], wa: ['rain', 'rain', 'fog'], ma: ['sand', 'rain'], jp: ['rain', 'rain', 'fog'] };
const SUN_ORDER = ['day', 'sunset', 'dusk', 'night'];
const SETTLES = 0.1; // share of the stage it takes for the road to get wet
const DRIES = 0.35;  // and to dry

const Cond = {
  // what the weather and the light do over a stage. chance is the forecast, and really is the chance
  plan(stage, seed) {
    const rnd = mulberry32(hash2(stage.si + 3, stage.ci * 17 + 5, seed)), base = stage.weather, c = stage.country.id;
    const list = BLOWS_IN[c].filter((w) => w !== base), to = ['rain', 'snow', 'sand'].includes(base) ? 'clear' : list[Math.floor(rnd() * list.length)];
    const chance = [0.2, 0.5, 0.8][Math.floor(rnd() * 3)], comes = rnd() < chance, at = 0.12 + rnd() * 0.45;
    const sun = SUN_ORDER.indexOf(stage.tod), fades = sun < 3 && rnd() < [0.3, 0.6, 0.6][sun];
    return { base, to, chance, comes, at, tod: stage.tod, late: fades ? SUN_ORDER[sun === 0 && rnd() < 0.5 ? 2 : sun + 1] : stage.tod };
  },
  // how wet the road is, 0 to 1, at a share p of the stage. In Sweden: how much fresh snow lies on it
  wetAt(q, p) {
    const was = q.base === 'rain' || q.base === 'snow' ? 1 : 0, will = q.to === 'rain' || q.to === 'snow' ? 1 : 0;
    if (!q.comes || was === will) return was;
    const u = clamp((p - q.at) / (will ? SETTLES : DRIES), 0, 1);
    return will ? u : 1 - u;
  },
  // what is in the air, and how thick
  skyAt(q, p) {
    if (!q.comes || p < q.at) return [q.base, 1];
    const u = (p - q.at) / 0.05;
    return u < 1 ? [q.base, 1 - u] : [q.to, clamp((u - 1) / 2, 0, 1)];
  },
  // the light between two times of day, as in TOD
  lightAt(q, p, out) {
    const a = TOD[q.tod], b = TOD[q.late], white = [255, 255, 255];
    if (a === b) return a;
    const way = SUN_ORDER.indexOf(q.late) - SUN_ORDER.indexOf(q.tod), u = smooth(clamp((p - 0.1) / 0.8, 0, 1)) * way, k = Math.min(way - 1, Math.floor(u)), f = u - k;
    const from = TOD[SUN_ORDER[SUN_ORDER.indexOf(q.tod) + k]], to = TOD[SUN_ORDER[SUN_ORDER.indexOf(q.tod) + k + 1]];
    const A = from.amb || white, B = to.amb || white, ga = from.glow, gb = to.glow, g = ga || gb;
    out.amb = [0, 1, 2].map((i) => Math.round(lerp(A[i], B[i], f)));
    out.glow = g && [g[0], g[1], g[2], lerp(ga ? ga[3] : 0, gb ? gb[3] : 0, f)];
    out.dark = lerp(from.dark || 0, to.dark || 0, f); out.lights = out.dark > 0.15;
    return out;
  },
  // put a run into these conditions. place: 0 for the first car on the road, 1 for the last
  fit(run, plan, type, wear, place) {
    run.cond = { plan, tyre: TYRE[type], wear, place, use: this.use(type, run.W.track.length), p: 0, wet: 0, rain: false, said: plan.comes ? 0 : 1, light: {} };
    this.step(run, null);
  },
  use: (type, length) => TYRE[type].wear * length / Gen.LENGTHS.medium,
  step(run, fx) {
    const q = run.cond, tr = run.W.track;
    q.p = clamp((run.car.fi - tr.startI) / (tr.finishI - tr.startI), 0, 1);
    q.wet = this.wetAt(q.plan, q.p); q.rain = run.W.country.id !== 'se'; run.wet = q.rain && q.wet > 0.4;
    if (!q.said && q.p >= q.plan.at) { q.said = 1; if (fx) fx.msg(CHANGE_LINE[q.plan.to] || 'It is clearing up'); }
  },
  // the grip the tyres, the wear and the road leave, as a share of the normal grip
  grip(q, surf) {
    const g = GROUND[surf], t = q.tyre.grip[g], ruts = g === 2 ? 1 : g === 0 ? 0 : g === 1 ? q.wet : 0, loose = g === 1 || g === 3 ? 1 - q.wet : 0;
    return lerp(t[0], t[1], q.wet) * (1 - WORN * Math.min(1, q.wear + q.use * q.p)) * (1 - ROAD_COST * (loose * (1 - q.place) + ruts * q.place));
  },
  // the robot's time over a stage in these conditions
  time(stage, carId, plan, type) { return botTime(stage, carId, 0.9, (run) => this.fit(run, plan, type, 0, 0.5)); },
  // the tyre that suits a stage if its weather does, or does not, change
  suits(stage, plan, change) {
    const g = GROUND[SURF[stage.country.surf]], wet = this.wetAt(Object.assign({}, plan, { comes: change, at: 0 }), 1);
    return TYRES.reduce((a, t) => (lerp(t.grip[g][0], t.grip[g][1], wet) > lerp(a.grip[g][0], a.grip[g][1], wet) ? t : a)).id;
  },
  // ----- in words -----
  forecast(q) {
    const name = { rain: 'Rain', snow: 'Snowfall', fog: 'Fog', sand: 'Sandstorm' }, pc = Math.round(q.chance * 100) + '%';
    return q.to === 'clear' ? name[q.base] + ' now. Chance that it stops: ' + pc : (q.base === 'fog' ? 'Fog' : q.to === 'snow' ? 'Clear' : 'Dry') + ' now. Chance of ' + name[q.to].toLowerCase() + ': ' + pc;
  },
  light(q) { const n = { day: 'daylight', sunset: 'the evening sun', dusk: 'dusk', night: 'the dark' }; return q.tod === q.late ? 'In ' + n[q.tod] + ' all the way' : 'Starts in ' + n[q.tod] + ', ends in ' + n[q.late]; },
  road(stage, plan, place, pos) {
    const g = GROUND[SURF[stage.country.surf]], nth = ['first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'last'][pos - 1], you = 'You start ' + nth + '. ';
    if (g === 0) return you + 'On tarmac that makes no difference';
    if (g === 2 || this.wetAt(plan, 0)) return you + (g === 3 ? 'In fresh snow that makes no difference' : place < 0.3 ? 'The road is not cut up yet' : place > 0.7 ? 'The cars ahead leave deep ruts' : 'There will be some ruts');
    return you + (place < 0.3 ? 'You sweep the ' + (g === 3 ? 'powder' : 'loose stones') + ' for the others' : place > 0.7 ? 'The road is swept clean for you' : 'Part of the road is swept clean');
  },
};
const CHANGE_LINE = { rain: 'Rain', snow: 'Snow', fog: 'Fog', sand: 'Sandstorm' };
