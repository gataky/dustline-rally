'use strict';
// ---------- driving school ----------
// Six short lessons, always in the Pikku without upgrades, so the target is the same for everybody.
// par: the robot's time, as in 23_pars.js. The target is par * LESSON_TIME. tips: [units after the start, text]; a tip can
// be [touch, keys] where the two differ. rule: what has to go right besides the time; it returns what went wrong, or ''.
const LESSON_TIME = 1.4, LESSON_PAY = 250;
const clean = (run) => (run.resets ? 'You needed a reset.' : run.hits ? 'You hit something.' : '');
const LESSONS = [
  { id: 'brakes', name: 'Brakes', country: 'fi', tod: 'day', weather: 'clear', par: 14.86, rule: clean, ruleText: 'hit nothing',
    script: 's120 s300 r85,58 s260 l90,52 s280 r95,48 s240 l80,56 s260',
    text: 'Gravel does not stop a car quickly. Brake on the straight, let go, then turn. Braking while you turn swings the tail out.',
    tips: [[0, 'Gas all the way down the straight'], [240, ['Hold Brake now, in a straight line', 'Hold Down or S now, in a straight line']], [420, 'Let go of the brake, then turn'], [640, 'Brake before the corner, not in it'], [980, 'The next one is tighter: brake longer'], [1330, 'Last corner, then straight to the finish']] },
  { id: 'hairpins', name: 'Hairpins', country: 'it', tod: 'day', weather: 'clear', par: 12.46, ruleText: 'use the handbrake in all three hairpins',
    script: 's120 s190 r160,38 s230 l160,38 s230 r160,38 s230 l60,90 s90',
    text: 'The handbrake locks the back wheels and swings the car round. Slow down first, turn in, pull it for a moment, then get on the gas.',
    tips: [[0, 'Three hairpins ahead'], [190, 'Brake hard'], [300, ['Turn right and tap Handbrake', 'Turn right and tap Space']], [440, 'Gas, and straighten up'], [560, 'Brake, turn left, handbrake'], [900, 'Once more, to the right']],
    watch(run, inp) { const tr = run.W.track, w = run.pulled = run.pulled || {}; if (inp.hb && run.car.speed > 25) tr.notes.forEach((n, i) => { if (n.hp && run.car.fi > n.i - 14 && run.car.fi < n.i1 + 6) w[i] = 1; }); },
    rule: (run) => { const n = Object.keys(run.pulled || {}).length; return n >= 3 ? '' : 'You used the handbrake in ' + (n || 'none') + ' of the three hairpins.'; } },
  { id: 'notes', name: 'Pace notes', country: 'fi', tod: 'day', weather: 'fog', par: 17.12, rule: clean, ruleText: 'hit nothing',
    script: 's120 s140 r30,250 s150 l50,110 s170 r90,48 s190 l25,240 s120 r55,120 l60,84 s170 r150,42 s160 l45,170 s140',
    text: 'In fog the notes see further than you do. The number is how tight the corner is: 6 is nearly straight, 1 is very tight. The small card is the corner after that.',
    tips: [[0, 'Watch the cards at the top'], [140, 'A 6: stay on the gas'], [390, 'A 4: lift for a moment'], [620, 'SQ is a square corner: brake for it'], [1140, 'Two corners in a row: slow enough for the second'], [1490, 'HP is a hairpin: brake hard']] },
  { id: 'crests', name: 'Crests', country: 'fi', tod: 'sunset', weather: 'clear', par: 12.86, rule: clean, ruleText: 'hit nothing',
    script: 's120 s170 j s230 r40,150 s150 j s200 l35,170 s160 j s160 r60,90 s120 j s220',
    text: 'In the air you cannot steer or brake. Be straight before the crest, and slower if there is a corner behind it.',
    tips: [[0, 'The first one is straight: keep the gas on'], [190, 'Wheels straight before you take off'], [420, 'Land, then turn'], [640, 'Point the car where you want to land'], [1080, 'A corner comes right after this one: brake before you jump']] },
  { id: 'ice', name: 'Ice', country: 'se', tod: 'day', weather: 'clear', par: 15.55, rule: clean, ruleText: 'hit nothing',
    script: 's120 s100 tice w64 s200 r45,210 s180 l60,190 s200 r50,200 s150 tsnow w50 s120 l70,90 s120',
    text: 'Ice has less than half the grip of gravel. Everything takes longer: brake early, turn gently, and wait before you press the gas.',
    tips: [[0, 'Snow first, then the lake'], [220, 'Ice: small movements only'], [340, 'Lift early, then turn a little'], [660, 'If it slides, steer where you want to go'], [1500, 'Snow again: the grip comes back']] },
  { id: 'test', name: 'The test', country: 'wa', tod: 'day', weather: 'rain', par: 22.22, rule: (run) => (run.resets ? 'You needed a reset.' : run.hits > 2 ? 'You hit ' + run.hits + ' things.' : ''), ruleText: 'two hits at most, and no reset',
    script: 's120 s180 r85,52 s180 l40,130 r45,120 s120 s60 f s120 r60,100 s150 j s200 l155,38 s170 r50,110 l60,90 s130 s60 b s90 r95,46 s200',
    text: 'Everything in one stage: a square corner, a ford, a crest, a hairpin and a bridge, in Welsh rain. No tips this time.', tips: [] },
];
const School = {
  stages: LESSONS.map((l, i) => { const ci = COUNTRIES.findIndex((c) => c.id === l.country); return STAGE_BY_ID['school-' + l.id] = { id: 'school-' + l.id, country: COUNTRIES[ci], ci, si: i, no: 900 + i, season: null, free: 'school', lesson: l, name: l.name, blurb: l.text, script: l.script, par: l.par, tod: l.tod, weather: l.weather }; }),
  target: (st) => st.par * LESSON_TIME,
  passed: (l) => !!Save.d.school[l.id],
  count() { return LESSONS.filter((l) => this.passed(l)).length; },
  next() { return this.stages.find((s) => !this.passed(s.lesson)) || null; },
  // the tip to show at this point of the road
  tip(run) {
    const d = (run.car.fi - run.W.track.startI) * STEP; let now = '';
    for (const [at, text] of run.W.stage.lesson.tips) if (d >= at - 40 && d < at + 260) now = Array.isArray(text) ? text[UI.isTouch() ? 0 : 1] : text;
    return now;
  },
  // a lesson was driven to the end
  finish(run) {
    const st = run.W.stage, l = st.lesson, t = run.finishT, wrong = l.rule(run), slow = t > this.target(st), out = { screen: 'lessonend', lesson: l, stage: st, t, wrong, slow, passed: !wrong && !slow, pay: 0 };
    const was = Save.d.school[l.id];
    if (out.passed) { if (!was) { out.pay = LESSON_PAY; Save.d.credits += LESSON_PAY; } out.best = !was || t < was.t; if (out.best) Save.d.school[l.id] = { t }; out.goals = Goals.check(); Save.store(); }
    return out;
  },
};

// ----- screens -----
(() => {
  const screen = (title, back, body) => '<section class="screen">' + UI.bar(title, back) + '<div class="scroll"><div class="wrap">' + body + '</div></div></section>';
  const target = (st) => 'Under ' + fmtTime(School.target(st)) + ', and ' + st.lesson.ruleText;
  UI.SCREENS.school = () => {
    const n = School.count(), next = School.next();
    return screen('Driving school', 'title', '<p class="note" style="margin:0">Six short lessons in the Pikku. Each pays ' + LESSON_PAY + ' credits the first time you pass. ' + n + ' of ' + LESSONS.length + ' passed.</p><div class="stages">' + School.stages.map((s, i) => {
      const was = Save.d.school[s.lesson.id];
      return '<div class="panel stg"><canvas width="152" height="152" data-mini="' + s.id + '"></canvas><div class="mid"><span class="pix ss">Lesson ' + (i + 1) + ' · ' + s.country.name + '</span><b>' + s.name + '</b><div class="meta">' + target(s) + '</div><div class="best num">' + (was ? '<span class="chip good">Passed</span>' + fmtTime(was.t) : '<span style="color:var(--mute)">Not passed</span>') + '</div></div><div class="acts"><button class="btn sm' + (s === next ? ' go' : '') + '" data-a="lesson" data-v="' + s.id + '">Start</button></div></div>';
    }).join('') + '</div>');
  };
  UI.SCREENS.lesson = (id) => {
    const s = STAGE_BY_ID[id];
    return '<section class="screen"><div class="panel dlg"><span class="pix" style="color:var(--hot)">Lesson ' + (s.si + 1) + ' of ' + LESSONS.length + '</span><h2>' + s.name + '</h2><p class="say">' + s.lesson.text + '</p><p>To pass: ' + target(s).toLowerCase() + '.</p>' +
      (UI.isTouch() ? '' : '<div class="keys"><kbd>Arrows / WASD</kbd><span>Steer, gas and brake</span><kbd>Space</kbd><span>Handbrake</span></div>') + '<button class="btn go" data-a="startlesson" data-v="' + id + '">Go</button><button class="btn" data-a="school">All lessons</button></div></section>';
  };
  UI.SCREENS.lessonend = (o) => {
    const t = School.target(o.stage), next = School.stages[o.stage.si + 1], chip = (ok, text) => '<span class="chip ' + (ok ? 'good' : 'bad') + '">' + text + '</span>', rule = o.lesson.ruleText;
    return '<section class="screen">' + UI.bar(o.passed ? 'Lesson passed' : 'Not yet', 'school') + '<div class="scroll"><div class="wrap"><div class="plate rtime"><span class="pix">Lesson ' + (o.stage.si + 1) + ' · ' + o.stage.name + '</span><div class="big">' + fmtTime(o.t) + '</div><div class="sub">' + chip(!o.slow, 'Target ' + fmtTime(t)) + chip(!o.wrong, rule) + '</div>' +
      '<p class="gap num">' + (o.passed ? (t - o.t).toFixed(2) + ' s inside the target.' : [o.wrong, o.slow ? (o.t - t).toFixed(2) + ' s too slow.' : ''].filter(Boolean).join(' ')) + '</p></div>' +
      (o.pay ? '<div class="news">+' + o.pay + ' credits</div>' : '') + (o.goals || []).map((g) => '<div class="news goal">Goal: ' + g.name + '. +' + UI.fmtCr(g.pay) + ' credits</div>').join('') + (o.passed ? '' : '<p class="note" style="margin:0;font-size:15px">' + o.lesson.text + '</p>') +
      '<div class="acts">' + (o.passed ? (next ? '<button class="btn go stack" data-a="lesson" data-v="' + next.id + '">Next lesson<small>' + next.name + '</small></button>' : '<button class="btn go" data-a="title">Time for a rally</button>') + '<button class="btn" data-a="startlesson" data-v="' + o.stage.id + '">Again</button>' : '<button class="btn go" data-a="startlesson" data-v="' + o.stage.id + '">Try again</button>') + '<button class="btn" data-a="school">All lessons</button></div></div></div></section>';
  };
  Object.assign(UI.ACTIONS, {
    school() { UI.show('school'); },
    lesson(v) { UI.show('lesson', v); },
    startlesson(v) { Save.d.seen.help = 1; Save.store(); UI.startStage(v); },
  });
})();
