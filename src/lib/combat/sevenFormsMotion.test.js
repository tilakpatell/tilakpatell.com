import { describe, expect, it } from 'vitest';
import { MOVES } from './sevenForms.js';
import { MOTION, ease, glide, glideStep, turnToward, turnRate, arcOf, inArc, stepFor, inBounds, aheadOf, rightOf } from './sevenFormsMotion.js';

const peakSpeed = (g, dt = 1 / 120) => {
  let top = 0;
  while (g.t < g.dur) {
    const [x, z] = glideStep(g, dt);
    top = Math.max(top, Math.hypot(x, z) / dt);
  }
  return top;
};

describe('bodies move over time (review point 1)', () => {
  it('eases from rest to rest', () => {
    expect(ease(0)).toBe(0);
    expect(ease(1)).toBe(1);
    expect(ease(0.5)).toBeCloseTo(0.5);
    expect(ease(2)).toBe(1);
  });

  it('spreads a move over its time and lands it exactly', () => {
    const g = glide(2, 0, MOTION.dodge, 'dodge');
    let x = 0;
    let n = 0;
    while (g.t < g.dur) {
      x += glideStep(g, 1 / 60)[0];
      n++;
    }
    expect(x).toBeCloseTo(2, 9);
    expect(n).toBe(27);
    expect(glideStep(g, 1 / 60)).toEqual([0, 0]);
  });

  it('keeps a dodge, a push and a strike’s step under the top speed, and a pull under the Force’s', () => {
    expect(peakSpeed(glide(3.3 * 1.6 * 0.45, 0, MOTION.dodge, 'dodge'))).toBeLessThanOrEqual(MOTION.top.step);
    expect(peakSpeed(glide(2, 0, MOTION.push, 'push'))).toBeLessThanOrEqual(MOTION.top.step);
    expect(peakSpeed(glide(6.4, 0, MOTION.pull, 'pull'))).toBeLessThanOrEqual(MOTION.top.force + 1e-9);
    expect(MOTION.top.step).toBeLessThan(MOTION.top.force);
  });
});

describe('turning takes time (review point 2)', () => {
  it('turns by its rate, the short way round, and stops on its aim', () => {
    expect(turnToward(0, 1, 2, 0.1)).toBeCloseTo(0.2);
    expect(turnToward(0, 1, 20, 0.1)).toBe(1);
    expect(turnToward(3, -3, 1, 0.1)).toBeCloseTo(3.1); // across ±π, not back through 0
  });

  it('turns fast when free, slower in the wind-up, not at all from the commit to the recovery’s end', () => {
    expect(turnRate({ state: 'idle' })).toBe(MOTION.turn.free);
    expect(turnRate({ state: 'block' })).toBe(MOTION.turn.free);
    expect(turnRate({ state: 'attack', untilEdge: 0.4 })).toBe(MOTION.turn.windup);
    expect(turnRate({ state: 'attack', untilEdge: MOTION.turn.commit - 0.01 })).toBe(0);
    expect(turnRate({ state: 'attack', untilEdge: 0 })).toBe(0);
    for (const s of ['held', 'taken', 'finisher']) expect(turnRate({ state: s })).toBe(0);
    expect(MOTION.turn.windup).toBeLessThan(MOTION.turn.free);
  });
});

describe('a strike has an arc and steps in (review point 3)', () => {
  it('gives a thrust a narrow arc, a spin all round, a slash between', () => {
    expect(arcOf('TH')).toBeLessThan(arcOf('RS'));
    expect(arcOf('AX')).toBe(Math.PI);
    expect(arcOf('RS')).toBe(MOTION.arc.slash);
    for (const id of Object.keys(MOVES)) expect(arcOf(id), id).toBeGreaterThan(0);
  });

  it('reads whether a body is inside the arc, by the striker’s facing', () => {
    const att = { pos: [0, 0], yaw: 0 };
    expect(inArc(att, { pos: [0, 1.5] }, MOTION.arc.slash)).toBe(true);
    expect(inArc(att, { pos: [1.5, 1.4] }, MOTION.arc.slash)).toBe(true); // 47° off: inside ±50°
    expect(inArc(att, { pos: [1.5, 0.5] }, MOTION.arc.slash)).toBe(false);
    expect(inArc(att, { pos: [0, -1.5] }, Math.PI)).toBe(true);
  });

  it('steps a strike begun inside its reach in to where the blade touches, no faster than the top speed', () => {
    const touch = MOTION.touch;
    expect(stepFor(2.4, touch, 0.5)).toBeCloseTo(2.4 - touch * MOTION.touchIn);
    expect(stepFor(1, touch, 0.5)).toBe(0);
    // a short wind-up cannot carry a long step
    const s = stepFor(2.4, touch, 0.15);
    expect((s * 1.5) / 0.15).toBeLessThanOrEqual(MOTION.top.step + 1e-9);
    expect(stepFor(9, touch, 2)).toBe(MOTION.stepMax);
  });
});

describe('a room’s walls (review point 9)', () => {
  it('holds a body inside a circle or a box', () => {
    const [x, z] = inBounds([9, 0], { circle: [0, 0, 7.2] });
    expect(x).toBeCloseTo(7.2, 9);
    expect(z).toBeCloseTo(0, 9);
    expect(inBounds([1, 1], { circle: [0, 0, 7.2] })).toEqual([1, 1]);
    expect(inBounds([12, -3], { box: [-5, -2, 5, 2] })).toEqual([5, -2]);
    expect(inBounds([0, 0], { box: [-5, -2, 5, 2] })).toEqual([0, 0]);
  });
});

describe('the one sense of a side', () => {
  it('puts a fighter’s right where three.js draws it: facing +z, its right is −x', () => {
    const near = (a, b) => a.forEach((v, k) => expect(v).toBeCloseTo(b[k]));
    near(aheadOf(0), [0, 1]);
    near(rightOf(0), [-1, 0]);
    // facing +x, its right is +z; facing −z, its right is +x; facing −x, its right is −z
    near(rightOf(Math.PI / 2), [0, 1]);
    near(rightOf(Math.PI), [1, 0]);
    near(rightOf(-Math.PI / 2), [0, -1]);
    // the right is ahead × up (three's y): a right-handed frame, the same as the camera's and the duel's controls
    for (const yaw of [0, 0.7, 2, -2.5]) {
      const [ax, az] = aheadOf(yaw);
      // (ax, 0, az) × (0, 1, 0) = (−az, 0, ax)
      near(rightOf(yaw), [-az, ax]);
    }
  });
});
