import { describe, expect, it } from 'vitest';
import { createDuel, fightStep, view, winner, PACE, STEP, HITSTOP, PERFECT_PARRY, createClock, frames } from './sevenFormsFight.js';
import { MOTION } from './sevenFormsMotion.js';
import { FINISH } from './sevenFormsFinish.js';
import { createBrain, think, idleControls } from './sevenFormsAi.js';

const seeded = (s) => () => ((s = (s * 16807) % 2147483647) / 2147483647);

// A scripted fight: two brains, each seeded, stepped at 60 Hz until one falls or time runs out.
function bout({ seed, a = { who: 'vader' }, b = { who: 'default' }, la = 1, lb = 1, secs = 240 }) {
  const duel = createDuel({ a: { ...a, pos: [0, -2.1] }, b: { ...b, pos: [0, 2.1] } });
  const brains = [createBrain({ level: la, forms: [duel.f[0].formIndex], rng: seeded(seed) }), createBrain({ level: lb, rng: seeded(seed * 31 + 7) })];
  const log = [];
  const dt = 1 / 60;
  for (let n = 0; n < secs * 60 && !duel.over; n++) {
    const ctl = [0, 1].map((i) => think(brains[i], view(duel.f[i]), view(duel.f[1 - i]), dt));
    for (const e of fightStep(duel, ctl, dt)) log.push({ ...e, t: Math.round(duel.time * 1000) });
  }
  return { duel, log, won: winner(duel) };
}

describe('a scripted Seven Forms fight', () => {
  it('Vader, in his heavy form, fights a duelist to a finish', () => {
    const { duel, log, won } = bout({ seed: 42 });
    expect(duel.f[0].form.name).toBe('Djem So');
    expect(duel.over).toBe(true);
    expect(won === 0 || won === 1).toBe(true);
    const kinds = new Set(log.map((e) => e.type));
    for (const k of ['strike', 'hit', 'dead']) expect(kinds, k).toContain(k);
    expect(['block', 'parry', 'guardBroken', 'crushed'].some((k) => kinds.has(k))).toBe(true);
  });

  it('plays the same way from the same seed', () => {
    const a = bout({ seed: 7 });
    const b = bout({ seed: 7 });
    expect(b.log).toEqual(a.log);
    expect(b.duel.f.map((f) => f.hp)).toEqual(a.duel.f.map((f) => f.hp));
  });

  it('a Master beats an Initiate more often than not', () => {
    let wins = 0;
    for (let s = 1; s <= 12; s++) if (bout({ seed: s, a: { who: 'default' }, la: 2, lb: 0 }).won === 0) wins++;
    expect(wins).toBeGreaterThan(6);
  });

  it('holds both fighters inside the arena and apart', () => {
    const { duel } = bout({ seed: 3, secs: 20 });
    for (const f of duel.f) expect(Math.hypot(...f.pos)).toBeLessThanOrEqual(7.2 + 1e-9);
  });
});

describe('a player’s controls', () => {
  it('a raised guard parries a strike met inside its window, and the striker reels', () => {
    const duel = createDuel({ a: { who: 'vader', pos: [0, 0] }, b: { pos: [0, 1.5] } });
    const idle = idleControls();
    fightStep(duel, [{ ...idle, heavy: true }, idle], 1 / 60);
    expect(duel.f[0].state).toBe('attack');
    let ev = [];
    for (let n = 0; n < 200 && !ev.some((e) => e.type === 'parry'); n++) {
      const v = view(duel.f[0]);
      ev = fightStep(duel, [idle, { ...idle, block: v.timeToHit < 0.12 }], 1 / 60);
    }
    expect(ev.some((e) => e.type === 'parry')).toBe(true);
    expect(duel.f[0].state).toBe('stagger');
  });

  it('locks blades into a Saber Bind when two heavy strikes clash live, then resolves by tap pressure', () => {
    const duel = createDuel({ a: { who: 'vader', pos: [0, 0] }, b: { who: 'default', form: 4, pos: [0, 1.35] } });
    const ev = [];
    for (let n = 0; n < 240; n++) {
      ev.push(...fightStep(duel, [{ ...idle, heavy: n === 0 }, { ...idle, heavy: n === 0 }], 1 / 120));
      if (duel.bind?.active) break;
    }
    expect(ev.some((e) => e.type === 'bindStart')).toBe(true);
    expect(duel.bind?.active).toBe(true);
    // Tap strike repeatedly to overpower the lock
    let brk = null;
    for (let n = 0; n < 120 && !brk; n++) {
      const pulse = n % 4 === 0;
      const stepEv = fightStep(duel, [{ ...idle, light: pulse }, idle], 1 / 120);
      brk = stepEv.find((e) => e.type === 'bindBreak') ?? null;
    }
    expect(brk).toMatchObject({ type: 'bindBreak', winner: 0, loser: 1, draw: false });
    expect(duel.bind).toBe(null);
  });

  it('a strike left unguarded lands, and the form’s chain carries on when pressed again', () => {
    const duel = createDuel({ a: { pos: [0, 0] }, b: { pos: [0, 1.5] } });
    const idle = idleControls();
    const all = [];
    for (let n = 0; n < 240; n++) all.push(...fightStep(duel, [{ ...idle, light: true }, idle], 1 / 60));
    expect(all.filter((e) => e.type === 'strike').length).toBeGreaterThan(1);
    expect(all.some((e) => e.type === 'hit')).toBe(true);
    expect(duel.f[1].hp).toBeLessThan(100);
  });
});

// --- the combat system: the review's points 1 to 5, and a party (docs/superpowers/specs/2026-12-16-saber-combat-system-design.md, section 8)

const DT = 1 / 120;
const run = (duel, ctlAt, secs, onStep) => {
  const all = [];
  for (let n = 0; n < secs / DT && !duel.over; n++) {
    const before = duel.f.map((f) => [...f.pos]);
    const ev = fightStep(duel, ctlAt(n * DT, duel), DT);
    all.push(...ev.map((e) => ({ ...e, t: n * DT })));
    onStep?.(before, ev);
  }
  return all;
};
const idle = idleControls();
const both = (a = idle, b = idle) => [a, b];

describe('bodies move over time (review point 1)', () => {
  it('never moves a body faster than its top speed, under its legs or the Force', () => {
    let top = 0;
    for (let s = 1; s <= 4; s++) {
      const duel = createDuel({ a: { pos: [0, -2.1] }, b: { pos: [0, 2.1] } });
      const brains = [createBrain({ level: 2, rng: seeded(s) }), createBrain({ level: 2, rng: seeded(s * 7 + 1) })];
      run(duel, () => [0, 1].map((i) => think(brains[i], view(duel.f[i]), view(duel.f[1 - i]), DT)), 40, (before) => {
        duel.f.forEach((f, i) => {
          top = Math.max(top, Math.hypot(f.pos[0] - before[i][0], f.pos[1] - before[i][1]) / DT);
        });
      });
    }
    expect(top).toBeLessThanOrEqual(MOTION.top.step + 1e-6);
  });

  it('spreads a dodge over its 0.45 s, to the side it was asked: facing +z, its right is −x', () => {
    const duel = createDuel({ a: { pos: [0, 0] }, b: { pos: [0, 4] } });
    fightStep(duel, both({ ...idle, dodge: true, dx: 1, dz: 0 }), DT);
    const x1 = duel.f[0].pos[0];
    run(duel, () => both(), 0.2);
    const x2 = duel.f[0].pos[0];
    run(duel, () => both(), 0.3);
    expect(x1).toBeGreaterThan(-0.05);
    expect(x2).toBeLessThan(x1);
    expect(duel.f[0].pos[0]).toBeCloseTo(-3.3 * 1.6 * 0.45, 1);
  });

  it('draws a pulled foe in over 0.4 s, no faster than the Force’s top speed', () => {
    const duel = createDuel({ a: { pos: [0, 0] }, b: { pos: [0, 7] } });
    let top = 0;
    const ev = run(duel, (t) => both(t < DT ? { ...idle, pull: true } : idle), 0.6, (before) => {
      top = Math.max(top, Math.hypot(duel.f[1].pos[0] - before[1][0], duel.f[1].pos[1] - before[1][1]) / DT);
    });
    expect(ev.some((e) => e.type === 'force' && e.move === 'pull' && e.result === 'drawn')).toBe(true);
    expect(duel.f[1].pos[1]).toBeCloseTo(1.6, 1);
    expect(top).toBeLessThanOrEqual(MOTION.top.force + 1e-6);
    expect(duel.f[0].force).toBeLessThan(50);
  });
});

describe('turning takes time (review point 2), and a strike steps in (point 3)', () => {
  // an opponent's thrust (Makashi's, ±15°: the strike a sidestep beats) at a player 1.8 m off;
  // the player runs sideways from `from` s before the live edge until `to`
  function sidestep(from, to = -1) {
    const duel = createDuel({ a: { pos: [0, 0] }, b: { form: 1, pos: [0, 1.8] } });
    fightStep(duel, both(idle, { ...idle, light: true }), DT);
    expect(duel.f[1].act.id).toBe('TH');
    const edge = duel.f[1].tell.dur;
    return run(duel, (t) => both(t >= edge - from && t < edge - to ? { ...idle, wx: 1, run: true } : idle), edge + 0.8);
  }

  it('lets a sidestep late in the wind-up make an untracked strike miss', () => {
    const late = sidestep(MOTION.turn.commit);
    expect(late.some((e) => e.type === 'whiff' && e.by === 1)).toBe(true);
    expect(late.some((e) => e.type === 'hit' && e.by === 1)).toBe(false);
  });

  it('but tracks one made early, while it can still turn', () => {
    const early = sidestep(0.6, 0.35);
    expect(early.some((e) => e.type === 'hit' && e.by === 1)).toBe(true);
  });

  it('steps a strike begun inside its reach in to the touch, and lets one begun beyond it fall short', () => {
    const near = createDuel({ a: { pos: [0, 0] }, b: { pos: [0, 2.3] } });
    const ev = run(near, (t) => both(t < DT ? { ...idle, heavy: true } : idle), 1.6);
    expect(ev.some((e) => e.type === 'hit' && e.by === 0)).toBe(true);
    const far = createDuel({ a: { pos: [0, 0] }, b: { pos: [0, 4] } });
    const ev2 = run(far, (t) => both(t < DT ? { ...idle, heavy: true } : idle), 1.6);
    expect(ev2.some((e) => e.type === 'whiff' && e.by === 0)).toBe(true);
  });
});

describe('a tell is motion, never a held frame (review point 4)', () => {
  it('moves the clip on every step of an opponent’s wind-up, and gives the tell’s whole length', () => {
    const duel = createDuel({ a: { pos: [0, 0] }, b: { form: 1, pos: [0, 1.8] } });
    const ev = fightStep(duel, both(idle, { ...idle, light: true }), DT);
    const tell = ev.find((e) => e.type === 'tell');
    expect(tell.dur).toBeGreaterThanOrEqual(0.45 - 1e-9);
    expect(tell.in).toBe(tell.dur);
    let last = duel.f[1].act.t;
    while (duel.f[1].tell) {
      fightStep(duel, both(), DT);
      if (!duel.f[1].act) break;
      expect(duel.f[1].act.t).toBeGreaterThan(last);
      last = duel.f[1].act.t;
    }
  });

  it('counts each later link’s floor from the end of the last live edge', () => {
    const duel = createDuel({ a: { pos: [0, 0], hp: 1e6 }, b: { form: 1, pos: [0, 1.8] } });
    let edgeEnd = null;
    const gaps = [];
    run(duel, () => both(idle, { ...idle, special: true }), 6, (before, ev) => {
      for (const e of ev) {
        if (e.type === 'tell' && e.by === 1 && edgeEnd !== null) gaps.push(duel.f[1].time - edgeEnd + e.dur);
      }
      if (duel.f[1].edgeDone) edgeEnd = duel.f[1].edgeEndT;
      if (duel.f[1].state !== 'attack') edgeEnd = null;
    });
    expect(gaps.length).toBeGreaterThan(0);
    for (const g of gaps) expect(g).toBeGreaterThanOrEqual(0.45 - DT - 1e-9);
  });
});

describe('the controls answer the hand (review point 5)', () => {
  it('lets a guard cut a strike’s recovery once its edge has passed', () => {
    const duel = createDuel({ a: { pos: [0, 0] }, b: { pos: [0, 5] } });
    fightStep(duel, both({ ...idle, heavy: true }), DT);
    run(duel, () => both(), 2, () => {
      if (duel.f[0].edgeDone && duel.f[0].state === 'attack') fightStep(duel, both({ ...idle, block: true }), DT);
    });
    expect(['block', 'idle']).toContain(duel.f[0].state);
    const d2 = createDuel({ a: { pos: [0, 0] }, b: { pos: [0, 5] } });
    fightStep(d2, both({ ...idle, heavy: true }), DT);
    while (!d2.f[0].edgeDone) fightStep(d2, both(), DT);
    fightStep(d2, both({ ...idle, block: true }), DT);
    expect(d2.f[0].state).toBe('block');
  });

  it('lets a dodge leave the first part of a wind-up, and not the rest', () => {
    const d = createDuel({ a: { pos: [0, 0] }, b: { pos: [0, 5] } });
    fightStep(d, both({ ...idle, heavy: true }), DT);
    fightStep(d, both({ ...idle, dodge: true }), DT);
    expect(d.f[0].state).not.toBe('attack');
    expect(d.f[0].dodgeT).toBeGreaterThan(0);
    const late = createDuel({ a: { pos: [0, 0] }, b: { pos: [0, 5] } });
    fightStep(late, both({ ...idle, heavy: true }), DT);
    run(late, () => both(), PACE.leave + 0.05);
    fightStep(late, both({ ...idle, dodge: true }), DT);
    expect(late.f[0].state).toBe('attack');
  });

  it('keeps a press made up to 0.2 s too early, and uses it the moment it counts', () => {
    const at = (early) => {
      const d = createDuel({ a: { pos: [0, 0] }, b: { pos: [0, 5] } });
      d.f[0].state = 'hit';
      d.f[0].reactT = early + 0.05;
      fightStep(d, both({ ...idle, light: true }), DT);
      run(d, () => both(), early + 0.1);
      return d.f[0].lastAttackT > 0;
    };
    expect(at(0.1)).toBe(true);
    expect(at(0.35)).toBe(false);
  });
});

describe('a party', () => {
  it('fights one player against three, each facing its target, and ends when a side is down', () => {
    const duel = createDuel({ a: { pos: [0, 0], hp: 20 }, b: { pos: [0, 2] }, more: [{ pos: [2, 0] }, { pos: [-2, 0] }] });
    expect(duel.f.map((f) => f.team)).toEqual([0, 1, 1, 1]);
    expect(duel.f.slice(1).map((f) => f.target)).toEqual([0, 0, 0]);
    const ev = run(duel, (t) => [idle, ...[1, 2, 3].map(() => ({ ...idle, light: t % 1 < DT * 2 }))], 30);
    expect(duel.over).toBe(true);
    expect(winner(duel)).toBe(1);
    expect(ev.filter((e) => e.type === 'tell').length).toBeGreaterThan(0);
  });

  it('lets the player finish an opponent whose guard is broken, the pair brought together, then a second of recovery', () => {
    const duel = createDuel({ a: { pos: [0, 0] }, b: { pos: [0, 1.8] } });
    const foe = duel.f[1];
    foe.state = 'stagger';
    foe.reactT = 1.2;
    foe.broken = true;
    const ev = run(duel, (t) => both(t < DT ? { ...idle, finish: true } : idle), 0.7);
    expect(ev.some((e) => e.type === 'finisher' && e.by === 0 && e.to === 1)).toBe(true);
    expect(ev.some((e) => e.type === 'finished' && e.to === 1)).toBe(true);
    expect(Math.hypot(foe.pos[0] - duel.f[0].pos[0], foe.pos[1] - duel.f[0].pos[1])).toBeCloseTo(FINISH.pair, 1);
    expect(winner(duel)).toBe(0);
  });
});

describe('nobody is held helpless (review point 6)', () => {
  it('never keeps a fighter out of control longer than the cap, however many strike it in turn', () => {
    const duel = createDuel({
      level: 'outlaw',
      a: { pos: [0, 0], hp: 1e6 },
      b: { form: 4, pos: [0, 1.6] },
      more: [{ form: 4, pos: [1.4, -0.8] }, { form: 6, pos: [-1.4, -0.8] }],
    });
    let streak = 0;
    let longest = 0;
    let blows = 0;
    run(duel, (t) => [idle, ...[1, 2, 3].map((k) => ({ ...idle, heavy: true, light: (t * 7 + k) % 1 < 0.5 }))], 20, (before, ev) => {
      blows += ev.filter((e) => e.type === 'hit' && e.to === 0).length;
      const out = ['stagger', 'hit'].includes(duel.f[0].state);
      streak = out ? streak + DT : 0;
      longest = Math.max(longest, streak);
    });
    expect(blows).toBeGreaterThan(10);
    expect(longest).toBeLessThanOrEqual(PACE.helpless + DT + 1e-9);
  });

  it('lets a fighter act for a moment after a long stagger, before the next blow can take it again', () => {
    const duel = createDuel({ a: { pos: [0, 0], hp: 1e6 }, b: { pos: [0, 1.6] } });
    const me = duel.f[0];
    me.state = 'stagger';
    me.reactT = PACE.helpless;
    run(duel, () => both(), PACE.helpless + DT * 2);
    expect(me.state).toBe('idle');
    expect(me.graceT).toBeGreaterThan(0);
  });

  it('earns the grace after a reaction of exactly the threshold, summed step by step', () => {
    const duel = createDuel({ a: { pos: [0, 0], hp: 1e6 }, b: { pos: [0, 2.4] } });
    const me = duel.f[0];
    me.state = 'stagger';
    me.reactT = PACE.graceAfter;
    run(duel, () => both(), PACE.graceAfter + DT * 2);
    expect(me.state).toBe('idle');
    expect(me.graceT).toBeGreaterThan(0);
  });

  it('frees a striker parried in its grace: the parry cannot take control, and nothing leaves it reeling for ever', () => {
    const duel = createDuel({ a: { pos: [0, 0] }, b: { who: 'vader', pos: [0, 1.5] } });
    const [me, foe] = duel.f;
    let parried = false;
    run(
      duel,
      (t) => {
        if (foe.state === 'attack') foe.graceT = 0.4;
        const edge = foe.state === 'attack' && foe.act.wt >= foe.act.windup - 0.1;
        return both({ ...idle, block: edge || me.state === 'block' }, { ...idle, heavy: t < 0.05 });
      },
      2,
      (_, ev) => {
        if (ev.some((e) => e.type === 'parry')) parried = true;
      },
    );
    expect(parried).toBe(true);
    expect(foe.state).not.toBe('stagger');
  });
});

describe('one clock (review point 9)', () => {
  const script = (duel) => {
    const t = duel.time;
    return [{ ...idle, light: t % 0.9 < 0.05, block: t % 2 > 1.4 }, { ...idle, heavy: t % 1.3 < 0.05, block: t % 1.7 > 1.2 }];
  };
  const fight = (frame) => {
    const duel = createDuel({ a: { pos: [0, 0] }, b: { pos: [0, 1.7] } });
    const clock = createClock();
    const log = [];
    for (let n = 0; n * frame < 6; n++) for (const e of frames(duel, clock, frame, script)) log.push(`${e.type} ${e.by} ${e.t.toFixed(4)}`);
    return { log, hp: duel.f.map((f) => f.hp) };
  };

  it('steps the rules at a fixed 1/120 s, so 30, 60 and 144 frames a second fight the same fight', () => {
    const a = fight(1 / 30);
    const b = fight(1 / 60);
    const c = fight(1 / 144);
    const n = Math.min(a.log.length, b.log.length, c.log.length) - 2;
    expect(n).toBeGreaterThan(5);
    expect(b.log.slice(0, n)).toEqual(a.log.slice(0, n));
    expect(c.log.slice(0, n)).toEqual(a.log.slice(0, n));
    expect(STEP).toBe(1 / 120);
  });

  it('gives the drawing how far it is between two steps', () => {
    const duel = createDuel({ a: { pos: [0, 0] }, b: { pos: [0, 3] } });
    const clock = createClock();
    frames(duel, clock, STEP * 2.5, () => [idle, idle]);
    expect(clock.alpha).toBeCloseTo(0.5);
    expect(duel.time).toBeCloseTo(STEP * 2);
  });

  it('takes no steps during a hit-stop, and the fight’s clock waits with it', () => {
    const duel = createDuel({ a: { pos: [0, 0] }, b: { pos: [0, 3] } });
    const clock = createClock();
    duel.stopT = 0.05;
    frames(duel, clock, 0.05, () => [idle, idle]);
    expect(duel.time).toBe(0);
    frames(duel, clock, 0.05, () => [idle, idle]);
    expect(duel.time).toBeGreaterThan(0.04);
    expect(HITSTOP.parry).toBeGreaterThan(0);
  });
});

describe('Jedi: Survivor combo chains, ~180 ms perfect parry and posture-break stagger finishers', () => {
  it('chains a grounded 3-strike light combo into a buffered heavy stance-breaker cleave (4-strike sequence)', () => {
    const duel = createDuel({ a: { who: 'vader', pos: [0, 0] }, b: { pos: [0, 1.5], hp: 400 } });
    const moves = [];
    run(
      duel,
      () => {
        const me = duel.f[0];
        me.stamina = 100;
        if (moves.length < 3) return both({ ...idle, light: me.state === 'idle' || (me.state === 'attack' && !me.queued && me.edgeDone) });
        if (moves.length === 3 && me.state === 'attack' && me.edgeDone) return both({ ...idle, heavy: true });
        return both();
      },
      4.5,
      (_, ev) => {
        for (const e of ev) if (e.type === 'strike' && e.by === 0) moves.push(e.move);
      },
    );
    expect(moves.slice(0, 4)).toEqual(['W2A', 'CS', 'OH', 'HH']);
  });

  it('rewards a <=180 ms timed player perfect parry and shatters low enemy posture into a stagger finisher window', () => {
    const duel = createDuel({ a: { pos: [0, 0], hp: 200 }, b: { who: 'vader', pos: [0, 1.4], hp: 200 } });
    // Bring opponent's posture to 28 (with posture delay active) so a <=180 ms timed parry shatters posture to 0 and opens a stagger finisher
    duel.f[1].posture = 28;
    duel.f[1].postureT = 2;
    fightStep(duel, both(idle, { ...idle, heavy: true }), DT);
    let parryEvent = null;
    let postureAtParry = null;
    let brokenAtParry = false;
    let stateAtParry = null;
    run(
      duel,
      () => {
        const v = view(duel.f[1]);
        return both({ ...idle, block: v.attacking && v.timeToHit < PERFECT_PARRY * 0.5 }, idle);
      },
      1.8,
      (_, ev) => {
        const p = ev.find((e) => e.type === 'parry');
        if (p && !parryEvent) {
          parryEvent = p;
          postureAtParry = duel.f[1].posture;
          brokenAtParry = duel.f[1].broken;
          stateAtParry = duel.f[1].state;
        }
      },
    );
    expect(parryEvent).toBeTruthy();
    expect(parryEvent.perfect).toBe(true);
    expect(parryEvent.broken).toBe(true);
    expect(postureAtParry).toBe(0);
    expect(brokenAtParry).toBe(true);
    expect(stateAtParry).toBe('stagger');
    expect(HITSTOP.parry).toBeGreaterThanOrEqual(0.05);
  });
});
