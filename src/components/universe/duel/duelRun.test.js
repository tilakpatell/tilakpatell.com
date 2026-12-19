import { describe, expect, it } from 'vitest';
import { BODY, createDuelRun, dodgeShare, keepApart, levelName } from './duelRun';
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
  it('fights you with a mind that reads you, at the level asked, by the duel game’s names or the cast’s', () => {
    expect([levelName(0), levelName(1), levelName(2), levelName(9), levelName('hard'), levelName('nonsense')]).toEqual(['easy', 'normal', 'hard', 'hard', 'hard', 'normal']);
    const run = createDuelRun({ a: { who: 'vader', pos: [0, 1.5] }, b: { who: 'default', pos: [0, -1.5] }, level: 2, rng: seeded(5) });
    expect(run.duel.f[0].mind).toBeNull();
    expect(run.duel.f[1].mind?.n.level).toBe('hard');
    const chose = new Set();
    for (let k = 0; k < 600; k++) {
      run.step(1 / 60);
      if (run.duel.f[1].intent) chose.add(run.duel.f[1].intent);
    }
    // (it chose for itself, and said what: press, bait, wait…)
    expect(chose.size).toBeGreaterThan(0);
    expect(Object.values(run.duel.f[1].mind.counts).reduce((x, y) => x + y, 0)).toBeGreaterThan(0);
  });
  it('lets its opponents stand while it rests (a drill), and fight again after', () => {
    const run = createDuelRun({ a: { who: 'vader', pos: [0, 2] }, b: { who: 'default', pos: [0, -2] }, rng: seeded(9) });
    const at = [...run.duel.f[1].pos];
    for (let k = 0; k < 240; k++) for (const e of run.step(1 / 60, undefined, { rest: true })) expect(e.by).not.toBe(1);
    expect(Math.hypot(run.duel.f[1].pos[0] - at[0], run.duel.f[1].pos[1] - at[1])).toBeLessThan(0.05);
    let moved = 0;
    for (let k = 0; k < 240; k++) {
      run.step(1 / 60);
      moved = Math.max(moved, Math.hypot(run.duel.f[1].pos[0] - at[0], run.duel.f[1].pos[1] - at[1]));
    }
    expect(moved).toBeGreaterThan(0.05);
  });
  it('takes more opponents as a squad, every pair kept apart', () => {
    const run = createDuelRun({ a: { who: 'vader', pos: [0, 0] }, b: { who: 'default', pos: [0, -2.5] }, more: [{ who: 'default', pos: [2, 2] }], rng: seeded(13) });
    expect(run.duel.f).toHaveLength(3);
    expect(run.duel.f[1].mind.squad).toBe(run.duel.f[2].mind.squad);
    for (let k = 0; k < 600 && run.winner() == null; k++) {
      run.step(1 / 60);
      const f = run.duel.f;
      for (let i = 0; i < 3; i++) for (let j = i + 1; j < 3; j++) expect(Math.hypot(f[i].pos[0] - f[j].pos[0], f[i].pos[1] - f[j].pos[1])).toBeGreaterThanOrEqual(BODY - 1e-6);
    }
  });
  it('parts a pair pinned against the wall by moving only the one that can give way', () => {
    const f = [{ pos: [7.2, 0], yaw: 0 }, { pos: [6.6, 0], yaw: 0 }];
    keepApart(f);
    expect(f[0].pos[0]).toBeCloseTo(7.2, 6);
    expect(7.2 - f[1].pos[0]).toBeGreaterThanOrEqual(BODY - 1e-9);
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
