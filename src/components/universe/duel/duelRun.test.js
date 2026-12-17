import { describe, expect, it } from 'vitest';
import { createDuelRun } from './duelRun';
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
});
