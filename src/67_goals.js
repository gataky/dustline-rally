'use strict';
// ---------- goals ----------
// Each pays once. test gets { d: the save, run, out: what bankRun worked out } after a stage, and only { d } at other times.
const GOALS = [
  { id: 'first', name: 'Off the line', text: 'Finish a stage', pay: 200, test: ({ d }) => d.stats.runs > 0 },
  { id: 'clean', name: 'Not a scratch', text: 'Finish a stage with no hits and no resets', pay: 300, test: ({ run }) => run && !run.hits && !run.resets },
  { id: 'gold', name: 'Gold', text: 'Win a gold medal', pay: 300, test: ({ out }) => out && out.medal === 3 },
  { id: 'wet', name: 'Rain master', text: 'Win gold in the rain', pay: 500, test: ({ run, out }) => out && out.medal === 3 && run.W.stage.weather === 'rain' },
  { id: 'night', name: 'Night owl', text: 'Win gold at night', pay: 500, test: ({ run, out }) => out && out.medal === 3 && run.W.stage.tod === 'night' },
  { id: 'pikku', name: 'Small car, big heart', text: 'Be fastest on a season 2 stage or later in the Pikku', pay: 1000, test: ({ run, out }) => out && run.W.stage.season && run.W.stage.season.n > 1 && out.stagePos === 1 && run.car.spec.id === 'pikku' },
  { id: 'rallygold', name: 'Clean sweep', text: 'Hold gold on all three stages of a rally', pay: 800, test: ({ d }) => Seasons.list.some((sn) => sn.rallies.some((r) => r.every((s) => d.best[s.id] && d.best[s.id].medal === 3))) },
  { id: 'champ', name: 'Champion', text: 'Win a championship', pay: 2000, test: () => Seasons.list.some((sn) => wonSeason(sn)) },
  { id: 'hard', name: 'The hard way', text: 'Win a championship on Hard', pay: 4000, test: () => Seasons.list.some((sn) => levelOf(sn) === 'hard' && wonSeason(sn)) },
  { id: 'allgold', name: 'Solid gold', text: 'Hold gold on all 21 stages of a season', pay: 4000, test: () => Seasons.list.some((sn) => medalCount(sn).g === 21) },
  { id: 'event', name: 'To the end', text: 'Finish a rally in rally mode', pay: 500, test: ({ d }) => Object.keys(d.events).length > 0 },
  { id: 'eventwin', name: 'Rally winner', text: 'Win in rally mode', pay: 1500, test: ({ d }) => Object.values(d.events).some((e) => e.pos === 1) },
  { id: 'iron', name: 'No spanners', text: 'Win in rally mode with no repairs and no resets', pay: 2500, test: ({ d }) => Object.values(d.events).some((e) => e.iron) },
  { id: 'friend', name: 'Friendly fire', text: 'Beat a friend\u2019s ghost', pay: 500, test: ({ out }) => out && out.friend && out.t < out.friend.t },
  { id: 'streak', name: 'Regular', text: 'Drive the daily stage seven days in a row', pay: 1500, test: () => Tracks.streak() >= 7 },
  { id: 'maker', name: 'Road builder', text: 'Keep a track from the workshop', pay: 200, test: ({ d }) => d.tracks.length > 0 },
  { id: 'school', name: 'Licence', text: 'Pass all six lessons of the driving school', pay: 500, test: () => School.count() === LESSONS.length },
  { id: 'grudge', name: 'Scores settled', text: 'Win five grudge matches', pay: 1500, test: () => Grudge.wins() >= 5 },
  { id: 'call', name: 'Right call', text: 'Win a rally mode stage while the weather changes', pay: 800, test: ({ out }) => out && out.call },
  { id: 'builder', name: 'Own road', text: 'Win gold on a track from the editor', pay: 500, test: ({ run, out }) => out && out.medal === 3 && !!Editor.draftOf(run.W.stage.code) },
  { id: 'cars', name: 'Full garage', text: 'Own every car', pay: 3000, test: ({ d }) => CARS.every((c) => d.owned[c.id]) },
  { id: 'tuned', name: 'Works car', text: 'Fit every upgrade to one car', pay: 1500, test: ({ d }) => Object.values(d.tune).some((t) => PARTS.every((p) => t[p.id] === PART_MAX)) },
  { id: 'km', name: 'Long haul', text: 'Drive 100 km of stages', pay: 1500, test: ({ d }) => d.stats.dist >= 100 },
  { id: 'air', name: 'Frequent flyer', text: 'Spend a minute in the air', pay: 1000, test: ({ d }) => d.stats.air >= 60 },
];
const wonSeason = (sn) => { const b = seasonBoard(sn); return b.complete && b.pos === 1; };
const Goals = {
  // the goals just reached; they are marked and paid here
  check(run, out) {
    const d = Save.d, got = GOALS.filter((g) => !d.goals[g.id] && g.test({ d, run, out }));
    for (const g of got) { d.goals[g.id] = Date.now(); d.credits += g.pay; }
    return got;
  },
  // after something other than a stage
  note() { const got = this.check(); if (got.length) { Save.store(); UI.toast('Goal: ' + got[0].name); } },
};
