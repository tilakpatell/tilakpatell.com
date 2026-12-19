import { describe, expect, it } from 'vitest';
import { BODY, createDuelRun, dodgeShare, keepApart } from './duelRun';
import { poseOf } from './duelPose';

// (a seeded chance, so the same fight fences the same way)
const seeded = (s = 7) => () => ((s = (s * 16807) % 2147483647) / 2147483647);

describe('a duel run', () => {
  it('fences to a finish when watched, every contact at a place, and draws a pose for each fighter at every step', () => {
    const run = createDuelRun({ a: { who: 'luke', pos: [-1.5, 0] }, b: { who: 'vader', pos: [1.5, 0] }, level: 2, rng: seeded(), watch: true });
    const seen = new Set();
    let t = 0;
    for (; t < 240 && run.winner() == null; t += 1 / 30) {
      for (const e of run.step(1 / 30)) {
        seen.add(e.type);
        // (a contact is somewhere: a hit, a parry, a block, a guard broken)
        if (['hit', 'parry', 'block', 'guardBroken'].includes(e.type)) expect(Array.isArray(e.at), e.type).toBe(true);
      }
      for (const i of [0, 1]) expect(poseOf(...run.poseArgs(i)).clip).toBeTruthy();
    }
    expect(run.winner()).not.toBeNull();
    expect(seen.has('strike') || seen.has('hit')).toBe(true);
  });
  it('lets you stand still: with no controls you neither move nor swing', () => {
    const run = createDuelRun({ a: { who: 'luke', pos: [-6, 0] }, b: { who: 'vader', pos: [6, 0] }, rng: seeded(3) });
    for (let i = 0; i < 10; i++) run.step(1 / 30);
    expect(run.duel.f[0].pos[0]).toBeCloseTo(-6, 1);
    expect(run.duel.f[0].state).not.toBe('attack');
  });
  it('never lets a lunge carry one body into the other, nor out of the room', () => {
    // (every strike's clip travels 3 m forward over its second: far more than any of the game's)
    const rootOf = (i, clip, t) => [0, 3 * t];
    const run = createDuelRun({ a: { who: 'vader', pos: [0, 1.5] }, b: { who: 'default', pos: [0, -1.5] }, level: 2, rng: seeded(11), watch: true, rootOf });
    let nearest = Infinity;
    for (let k = 0; k < 900 && run.winner() == null; k++) {
      run.step(1 / 60);
      const [a, b] = run.duel.f;
      nearest = Math.min(nearest, Math.hypot(a.pos[0] - b.pos[0], a.pos[1] - b.pos[1]));
      for (const f of run.duel.f) expect(Math.hypot(...f.pos)).toBeLessThanOrEqual(7.2 + 1e-9);
    }
    expect(nearest).toBeGreaterThanOrEqual(BODY - 1e-9);
  });
  it('parts two atop each other along the way the first faces', () => {
    const f = [{ pos: [0, 0], yaw: 0 }, { pos: [0, 0], yaw: Math.PI }];
    keepApart(f);
    expect(f[0].pos[1]).toBeCloseTo(-BODY / 2);
    expect(f[1].pos[1]).toBeCloseTo(BODY / 2);
  });
  it('travels a dodge over its time: a side hop eased, a back hop by its clip, all of it by the end', () => {
    expect(dodgeShare(0, 'side', 0, null)).toBe(0);
    expect(dodgeShare(0, 'side', 0.45, null)).toBe(1);
    const hop = (i, clip, t) => [0, -2.58 * Math.sqrt(t / 0.93)];
    const half = dodgeShare(0, 'back', 0.225, hop);
    expect(half).toBeCloseTo(Math.SQRT1_2, 3);
    expect(dodgeShare(0, 'back', 0.45, hop)).toBeCloseTo(1);
  });
});
