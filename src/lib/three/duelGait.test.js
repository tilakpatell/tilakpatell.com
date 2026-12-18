import { describe, expect, it } from 'vitest';
import { GAIT_CLIPS, STRIDE, createGait, gaitWeights, rateOf, stepGait } from './duelGait';

const sum = (w) => Object.values(w).reduce((a, b) => a + b, 0);
const durOf = () => 1.7;

describe('a fighter’s feet', () => {
  it('stands still when it does not move, and walks the way it moves', () => {
    expect(gaitWeights(0, 0).idle).toBe(1);
    const fwd = gaitWeights(1.2, 0);
    expect(fwd.fwd).toBeCloseTo(1, 3);
    expect(gaitWeights(-1.2, 0).back).toBeCloseTo(1, 3);
    expect(gaitWeights(0, 1.2).right).toBeCloseTo(1, 3);
    expect(gaitWeights(0, -1.2).left).toBeCloseTo(1, 3);
    expect(gaitWeights(3.3, 0).run).toBeCloseTo(1, 3);
    for (const [a, c] of [[0.3, 0.2], [-0.8, 0.5], [1, -1], [0.05, 0]]) expect(sum(gaitWeights(a, c))).toBeCloseTo(1, 3);
  });

  it('plays each walk at the speed the ground goes by, so a planted foot stays put', () => {
    const g = createGait();
    // (settled into the forward walk at 1.2 m/s)
    for (let i = 0; i < 200; i++) stepGait(g, 1.2, 0, 1 / 60, durOf);
    const before = g.phase;
    stepGait(g, 1.2, 0, 0.1, durOf);
    // one loop of the clip covers STRIDE.fwd × its length at its own rate: at 1.2 m/s it runs 1.2/STRIDE.fwd fast
    expect((g.phase - before + 1) % 1).toBeCloseTo(((1.2 / STRIDE.fwd) * 0.1) / 1.7, 3);
    expect(rateOf(g.w, 1.2)).toBeCloseTo(1.2 / STRIDE.fwd, 2);
  });

  it('eases from one walk to the next rather than snapping, and keeps one phase for all', () => {
    const g = createGait();
    stepGait(g, 1.2, 0, 1 / 60, durOf);
    expect(g.w.fwd).toBeGreaterThan(0);
    expect(g.w.fwd).toBeLessThan(0.2);
    for (let i = 0; i < 120; i++) stepGait(g, 1.2, 0, 1 / 60, durOf);
    expect(g.w.fwd).toBeGreaterThan(0.99);
    expect(sum(g.w)).toBeCloseTo(1, 3);
    expect(g.phase).toBeGreaterThanOrEqual(0);
    expect(g.phase).toBeLessThan(1);
  });

  it('names a clip of the game for every weight', () => {
    for (const k of Object.keys(createGait().w)) expect(GAIT_CLIPS[k]).toMatch(/\w/);
  });
});
