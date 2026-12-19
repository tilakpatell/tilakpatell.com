import { describe, expect, it } from 'vitest';
import { RUNTIME_STEPS, RUNTIME_WAIT, STEPS, climbs, createPace, nextHold, sharper, softer } from './pace';

// feed `count` frames `ms` apart from `t`; the scales it moved to, and where it got to
const run = (pace, t, count, ms) => {
  const changes = [];
  for (let i = 0; i < count; i++) {
    t += typeof ms === 'function' ? ms(i) : ms;
    const k = pace.frame(t);
    if (k !== null) changes.push(k);
  }
  return { t, changes };
};

describe('pace', () => {
  it('stays sharp while frames come on the beat', () => {
    const pace = createPace();
    const { changes } = run(pace, 1000, 600, 16.7);
    expect(changes).toEqual([]);
    expect(pace.scale).toBe(1);
  });

  it('steps down within a fraction of a second when frames run long, and again if that is not enough', () => {
    const pace = createPace();
    let { t } = run(pace, 1000, 120, 16.7); // the beat, read
    const slow = run(pace, t, 45, 33.4); // every frame a beat late: a second and a half
    expect(slow.changes).toEqual([STEPS[1], STEPS[2]]);
    t = slow.t;
    expect(pace.level).toBe(2);
  });

  it('ignores a single hiccup and a pause', () => {
    const pace = createPace();
    let { t } = run(pace, 1000, 120, 16.7);
    ({ t } = run(pace, t, 60, (i) => (i === 10 ? 80 : 16.7))); // one long frame
    ({ t } = run(pace, t + 5000, 60, 16.7)); // back from a pause
    expect(pace.level).toBe(0);
  });

  it('comes to take a laptop capped at 30 a second as on time', () => {
    const pace = createPace();
    run(pace, 1000, 1800, 33.4); // a minute
    expect(pace.level).toBe(0);
    // and from then on, 30 a second moves nothing
    const { changes } = run(pace, 70000, 900, 33.4);
    expect(changes).toEqual([]);
  });

  it("doesn't chase a fast screen past what looks smooth", () => {
    const pace = createPace();
    // a 144 Hz screen drawn at about 55 a second
    run(pace, 1000, 600, (i) => (i < 120 ? 6.95 : 18));
    expect(pace.level).toBe(0);
  });

  it('goes back up once frames have been on time a while, and waits longer if that brings misses back at once', () => {
    const pace = createPace();
    let { t } = run(pace, 1000, 120, 16.7);
    ({ t } = run(pace, t, 25, 33.4));
    expect(pace.level).toBe(1);
    // on time again: back up after the wait (4 s)
    let back = run(pace, t, 300, 16.7);
    expect(back.changes).toEqual([STEPS[0]]);
    t = back.t;
    // the misses come straight back: down, and the next wait is twice as long
    ({ t } = run(pace, t, 25, 33.4));
    expect(pace.level).toBe(1);
    back = run(pace, t, 300, 16.7); // 5 s: not yet
    expect(back.changes).toEqual([]);
    back = run(pace, back.t, 300, 16.7);
    expect(back.changes).toEqual([STEPS[0]]);
  });

  it('says once, when frames stay late with nothing left to soften', () => {
    let told = 0;
    const pace = createPace({ onFloor: () => (told += 1) });
    let { t } = run(pace, 1000, 120, 16.7);
    ({ t } = run(pace, t, 160, 50)); // down every step
    expect(told).toBe(0);
    run(pace, t, 600, 50); // and half a minute more at the softest
    expect(told).toBe(1);
  });

  it('says nothing for a short while at its softest', () => {
    let told = 0;
    const pace = createPace({ onFloor: () => (told += 1) });
    let { t } = run(pace, 1000, 120, 16.7);
    while (pace.level < STEPS.length - 1) ({ t } = run(pace, t, 1, 50)); // down to the softest
    ({ t } = run(pace, t, 60, 50)); // three seconds more
    ({ t } = run(pace, t, 600, 16.7)); // then on time
    run(pace, t, 60, 50); // and a later stretch starts the count again
    expect(told).toBe(0);
  });

  it('says how many runs in a row it has been at its softest with frames still late', () => {
    const pace = createPace({ onFloor: () => {} });
    let { t } = run(pace, 1000, 120, 16.7);
    expect(pace.stuck).toBe(0);
    while (pace.level < STEPS.length - 1) ({ t } = run(pace, t, 1, 50)); // down to the softest
    expect(pace.stuck).toBe(0); // (there, but not yet late there)
    ({ t } = run(pace, t, 60, 50)); // three runs late at the softest
    expect(pace.stuck).toBe(3);
    ({ t } = run(pace, t, 20, 16.7)); // a run on time
    expect(pace.stuck).toBe(0);
  });

  it('a reset starts it again from its sharpest, its waits as they were at first', () => {
    const pace = createPace({ onFloor: () => {} });
    let { t } = run(pace, 1000, 120, 16.7);
    ({ t } = run(pace, t, 25, 33.4));
    ({ t } = run(pace, t, 300, 16.7)); // back up after the wait
    ({ t } = run(pace, t, 25, 33.4)); // and straight down again: the next wait twice as long
    ({ t } = run(pace, t, 60, 50)); // and on down
    expect(pace.level).toBeGreaterThan(1);
    pace.reset();
    expect(pace.level).toBe(0);
    expect(pace.scale).toBe(1);
    expect(pace.stuck).toBe(0);
    // the next late run steps to the first step, not one past where it was
    ({ t } = run(pace, t + 5000, 40, 16.7));
    const down = run(pace, t, 25, 33.4);
    expect(down.changes).toEqual([STEPS[1]]);
    // and comes back up after the first wait (4 s), not the doubled one
    const back = run(pace, down.t, 300, 16.7);
    expect(back.changes).toEqual([STEPS[0]]);
  });

  it('never goes past its last step', () => {
    const pace = createPace();
    const { t } = run(pace, 1000, 120, 16.7);
    const { changes } = run(pace, t, 160, 50); // 8 s at 20 a second
    expect(changes).toEqual(STEPS.slice(1));
    expect(pace.scale).toBe(STEPS[STEPS.length - 1]);
  });

  it("never climbs back with climb: false (each step's a canvas resize)", () => {
    const pace = createPace({ climb: false, settle: 0, wait: 100 });
    let t = 0;
    const run = (dt, n) => {
      let changed = null;
      for (let i = 0; i < n; i++) {
        t += dt;
        const c = pace.frame(t);
        if (c !== null) changed = c;
      }
      return changed;
    };
    run(16, 2);
    run(60, 40);
    const down = pace.level;
    expect(down).toBeGreaterThan(0);
    run(16, 2000);
    expect(pace.level).toBe(down);
  });

  it('set() puts it at a step and never climbs past it', () => {
    const pace = createPace({ wait: 100 });
    pace.set(2);
    expect(pace.level).toBe(2);
    run(pace, 1000, 3000, 16.7);
    expect(pace.level).toBe(2);
  });
});

describe('the pace’s rule (proofs/Proofs/Pace.lean)', () => {
  it('doubles the wait after a climb that failed, never past the longest', () => {
    expect(nextHold(4000, 60000)).toBe(8000);
    expect(nextHold(40000, 60000)).toBe(60000);
    expect(nextHold(60000, 60000)).toBe(60000);
  });

  it('climbs only where it may, past its wait, and never past its ceiling', () => {
    const at = { climb: true, level: 2, ceiling: 0, clean: 8000, hold: 8000 };
    expect(climbs(at)).toBe(true);
    expect(climbs({ ...at, clean: 7999 })).toBe(false);
    expect(climbs({ ...at, level: 0 })).toBe(false);
    expect(climbs({ ...at, ceiling: 2 })).toBe(false);
    expect(climbs({ ...at, climb: false })).toBe(false);
  });

  it('steps one at a time, between its ceiling and its last step', () => {
    expect(softer(1, 4)).toBe(2);
    expect(softer(4, 4)).toBe(4);
    expect(sharper(2, 0)).toBe(1);
    expect(sharper(1, 1)).toBe(1);
  });
});

describe('the runtime’s pace (each step a canvas resize)', () => {
  it('steps from the sharpest to a floor of 0.67, never to half', () => {
    expect(RUNTIME_STEPS[0]).toBe(1);
    expect(RUNTIME_STEPS.at(-1)).toBe(0.67);
    expect(RUNTIME_STEPS.length).toBe(STEPS.length); // (the levels a calibration and a module’s onSlow count)
    for (let i = 1; i < RUNTIME_STEPS.length; i++) expect(RUNTIME_STEPS[i]).toBeLessThan(RUNTIME_STEPS[i - 1]);
    const pace = createPace({ steps: RUNTIME_STEPS, wait: RUNTIME_WAIT });
    expect(pace.steps).toBe(RUNTIME_STEPS);
    const { t } = run(pace, 1000, 120, 16.7);
    run(pace, t, 300, 50); // (15 s at 20 a second)
    expect(pace.scale).toBe(0.67);
  });

  it('climbs back after clean windows, so one hitch while a world streams in does not soften it for the visit', () => {
    const pace = createPace({ steps: RUNTIME_STEPS, wait: RUNTIME_WAIT });
    let { t } = run(pace, 1000, 121, 16.7);
    ({ t } = run(pace, t, 40, 50)); // (a stall: two runs late)
    const down = pace.level;
    expect(down).toBeGreaterThan(0);
    // (not before its wait: a resize isn't risked on a few clean seconds)
    ({ t } = run(pace, t, Math.floor((RUNTIME_WAIT - 1000) / 16.7), 16.7));
    expect(pace.level).toBe(down);
    ({ t } = run(pace, t, 60 * 30, 16.7));
    expect(pace.level).toBe(0);
  });

  it('waits twice as long after a climb that brought the late frames straight back', () => {
    const pace = createPace({ steps: RUNTIME_STEPS, wait: RUNTIME_WAIT, settle: 0 });
    let { t } = run(pace, 1000, 121, 16.7);
    ({ t } = run(pace, t, 20, 50));
    expect(pace.level).toBe(1);
    // (whole runs of 20 frames, so a late stretch fills runs of its own)
    const runs = (ms) => Math.ceil(ms / 16.7 / 20) * 20;
    const climbed = run(pace, t, runs(RUNTIME_WAIT + 1000), 16.7);
    expect(climbed.changes).toEqual([1]);
    ({ t } = run(pace, climbed.t, 20, 50)); // (late again at once)
    expect(pace.level).toBe(1);
    // (the first wait again is not enough now)
    const early = run(pace, t, runs(RUNTIME_WAIT + 1000), 16.7);
    expect(early.changes).toEqual([]);
    const later = run(pace, early.t, runs(RUNTIME_WAIT), 16.7);
    expect(later.changes).toEqual([1]);
  });
});

describe('pace with a target (a world that softens through its own passes)', () => {
  const SIXTY = { target: 1000 / 60, strikes: 2 };
  // (each warm-up below is 121 frames: its first starts the clock, so the runs that follow begin with what's fed)

  it('steps down on a 120 Hz screen drawn at 50 a second, which the late frames alone let go', () => {
    const plain = createPace();
    run(plain, 1000, 600, (i) => (i < 120 ? 8.33 : 20));
    expect(plain.level).toBe(0);
    const pace = createPace(SIXTY);
    const { changes } = run(pace, 1000, 200, (i) => (i < 120 ? 8.33 : 20));
    expect(changes[0]).toBe(STEPS[1]);
  });

  it('takes two slow runs in a row to step down', () => {
    const pace = createPace(SIXTY);
    let { t } = run(pace, 1000, 121, 16.7);
    ({ t } = run(pace, t, 20, 20)); // one slow run
    expect(pace.level).toBe(0);
    ({ t } = run(pace, t, 20, 16.7)); // an even one between
    ({ t } = run(pace, t, 20, 20)); // and one more slow: not two in a row
    expect(pace.level).toBe(0);
    run(pace, t, 20, 20); // the second in a row
    expect(pace.level).toBe(1);
  });

  it('leaves out a run’s slowest frames, so a hitch now and then never moves it', () => {
    const pace = createPace(SIXTY);
    run(pace, 1000, 1200, (i) => (i % 20 === 7 ? 90 : i % 20 === 13 ? 40 : 16.7));
    expect(pace.level).toBe(0);
  });

  it('steps down on a 60 Hz screen dropping a frame in five', () => {
    const pace = createPace(SIXTY);
    let { t } = run(pace, 1000, 121, 16.7);
    ({ t } = run(pace, t, 40, (i) => (i % 5 === 0 ? 33.4 : 16.7)));
    expect(pace.level).toBe(1);
  });

  it('climbs back on a 60 Hz screen after the wait, and on a faster one only with room in the frame', () => {
    const sixty = createPace(SIXTY);
    let { t } = run(sixty, 1000, 121, 16.7);
    ({ t } = run(sixty, t, 40, 33.4));
    expect(sixty.level).toBe(1);
    expect(run(sixty, t, 300, 16.7).changes).toEqual([STEPS[0]]);

    const fast = createPace(SIXTY);
    ({ t } = run(fast, 1000, 121, 8.33));
    ({ t } = run(fast, t, 40, 20));
    expect(fast.level).toBe(1);
    // 66 a second: on target, but no room to go back up into
    ({ t } = run(fast, t, 600, 15));
    expect(fast.level).toBe(1);
    // 100 a second: room, and back up after the wait
    expect(run(fast, t, 600, 10).changes).toEqual([STEPS[0]]);
  });

  it('counts only late frames, never a mean a little over the target, towards the floor', () => {
    let told = 0;
    const pace = createPace({ ...SIXTY, onFloor: () => (told += 1) });
    let { t } = run(pace, 1000, 121, 8.33);
    ({ t } = run(pace, t, 600, 19)); // down to the softest at 52 a second
    expect(pace.level).toBe(STEPS.length - 1);
    run(pace, t, 1200, 19);
    expect(pace.stuck).toBe(0);
    expect(told).toBe(0);
  });

  it('is tuned for the scene that follows, and tune(null) puts back what it was made with', () => {
    const pace = createPace();
    pace.tune(SIXTY);
    let { t } = run(pace, 1000, 200, (i) => (i < 120 ? 8.33 : 20));
    expect(pace.level).toBe(1);
    pace.reset();
    pace.tune(null);
    ({ t } = run(pace, t + 5000, 600, (i) => (i < 120 ? 8.33 : 20)));
    expect(pace.level).toBe(0);
  });

  it('takes a calibrated step as where it starts, not a ceiling, and climbs past it with room', () => {
    // (the owner: “a lot of planets are like blurry”: one slow measure behind the loading screen held the map soft all visit)
    const pace = createPace({ ...SIXTY, climb: true, wait: 100 });
    pace.set(2);
    expect(pace.level).toBe(2);
    run(pace, 1000, 600, 16.7);
    expect(pace.level).toBe(0);
  });

  it('climbs on runs with a hitch or two in them, as many as its mean leaves out, but not more', () => {
    const pace = createPace({ ...SIXTY, climb: true });
    let { t } = run(pace, 1000, 121, 16.7);
    ({ t } = run(pace, t, 40, 33.4));
    expect(pace.level).toBe(1);
    // (a picture going up now and then: two long frames a run)
    ({ t } = run(pace, t, 600, (i) => (i % 20 === 3 || i % 20 === 11 ? 40 : 16.7)));
    expect(pace.level).toBe(0);
    const busy = createPace({ ...SIXTY, climb: true });
    ({ t } = run(busy, 1000, 121, 16.7));
    ({ t } = run(busy, t, 40, 33.4));
    // (three late frames a run, each only just late: never slow on the mean, but no clean run to climb on)
    run(busy, t, 600, (i) => (i % 20 === 3 || i % 20 === 7 || i % 20 === 11 ? 22 : 16.7));
    expect(busy.level).toBe(1);
  });

  it('lets go of a ceiling at a reset, for the scene that follows', () => {
    const pace = createPace({ wait: 100 });
    pace.set(2);
    pace.reset();
    let { t } = run(pace, 1000, 121, 16.7);
    ({ t } = run(pace, t, 40, 33.4));
    expect(pace.level).toBeGreaterThan(0);
    run(pace, t, 3000, 16.7);
    expect(pace.level).toBe(0);
  });

  it('takes a 30 Hz screen’s beat as the frame time to hold in time, as without one', () => {
    const pace = createPace(SIXTY);
    run(pace, 1000, 1800, 33.4); // a minute
    const { changes } = run(pace, 70000, 900, 33.4);
    expect(changes).toEqual([]);
  });
});

describe('a device that keeps its sharpness', () => {
  it('never softens, however late the frames: its level walks the steps at a scale of 1', () => {
    let floored = 0;
    const pace = createPace({ steady: true, onFloor: () => (floored += 1) });
    const { t } = run(pace, 1000, 120, 16.7);
    const slow = run(pace, t, 200, 50);
    // (a change is told at each level, for the scene to shed by; the scale is the same)
    expect(slow.changes).toEqual([1, 1, 1, 1]);
    expect(pace.level).toBe(STEPS.length - 1);
    expect(pace.scale).toBe(1);
    // (still late with everything shed: the machine is told, as any other)
    run(pace, slow.t, 200, 50);
    expect(floored).toBe(1);
  });

  it('climbs back a level once frames come on time, still at 1', () => {
    const pace = createPace({ steady: true, onFloor: () => {} });
    let { t } = run(pace, 1000, 120, 16.7);
    ({ t } = run(pace, t, 45, 33.4));
    const at = pace.level;
    expect(at).toBeGreaterThan(0);
    run(pace, t, 2000, 16.7);
    expect(pace.level).toBeLessThan(at);
    expect(pace.scale).toBe(1);
  });

  it('asks each time, so a device held weak later softens as any other', () => {
    let steady = true;
    const pace = createPace({ steady: () => steady, onFloor: () => {} });
    const { t } = run(pace, 1000, 120, 16.7);
    run(pace, t, 45, 33.4);
    expect(pace.level).toBeGreaterThan(0);
    expect(pace.scale).toBe(1);
    steady = false;
    expect(pace.scale).toBe(STEPS[pace.level]);
    expect(pace.scale).toBeLessThan(1);
  });

  it('takes a calibrated step as a level to shed by, at a scale of 1', () => {
    const pace = createPace({ steady: true });
    pace.set(3);
    expect(pace.level).toBe(3);
    expect(pace.scale).toBe(1);
  });
});

// The universe map's (components/universe/module.js's pace): every step it takes costs it something (its passes
// and shadows follow the level), so a second's hitch, a planet's textures going up or a crowd of ships coming
// into view never steps it, a step is let settle before another, and a climb back waits a long while. Before
// 2026-12-19 it stepped on two slow runs, 0.6 s apart, and climbed back after 4 s: see-sawing through a flight.
describe('a pace that settles (a world whose every step costs it)', () => {
  const SETTLED = { target: 1000 / 60, strikes: 4, climb: true, settle: 2500, wait: 12000 };

  it('rides out three slow runs in a row, a second and more of it, and steps down on the fourth', () => {
    const pace = createPace(SETTLED);
    let { t } = run(pace, 1000, 121, 16.7);
    ({ t } = run(pace, t, 60, 20));
    expect(pace.level).toBe(0);
    run(pace, t, 20, 20);
    expect(pace.level).toBe(1);
  });

  it('lets a step settle two and a half seconds before another, where the default takes the next at once', () => {
    const quick = createPace({ ...SETTLED, settle: 600 });
    let { t } = run(quick, 1000, 121, 16.7);
    ({ t } = run(quick, t, 80, 20));
    expect(run(quick, t, 80, 20).changes).toEqual([STEPS[2]]);

    const pace = createPace();
    pace.tune(SETTLED);
    ({ t } = run(pace, 1000, 121, 16.7));
    ({ t } = run(pace, t, 80, 20));
    expect(pace.level).toBe(1);
    ({ t } = run(pace, t, 120, 20)); // 2.4 s on: held
    expect(pace.level).toBe(1);
    expect(run(pace, t, 20, 20).changes).toEqual([STEPS[2]]);
  });

  it('climbs back only after twelve seconds of clean frames', () => {
    const pace = createPace();
    pace.tune(SETTLED);
    let { t } = run(pace, 1000, 121, 16.7);
    ({ t } = run(pace, t, 80, 20));
    expect(pace.level).toBe(1);
    ({ t } = run(pace, t, 600, 16.7)); // ten seconds on time
    expect(pace.level).toBe(1);
    expect(run(pace, t, 240, 16.7).changes).toEqual([STEPS[0]]);
  });

  it('tune(null) puts back the settle and wait it was made with', () => {
    const pace = createPace({ target: 1000 / 60, strikes: 4 });
    pace.tune(SETTLED);
    pace.reset();
    pace.tune(null);
    let { t } = run(pace, 1000, 121, 16.7);
    ({ t } = run(pace, t, 80, 20));
    expect(pace.level).toBe(1);
    // (the made settle, 0.6 s: the next step four slow runs on)
    expect(run(pace, t, 80, 20).changes).toEqual([STEPS[2]]);
  });
});
