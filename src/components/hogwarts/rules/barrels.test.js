import { describe, expect, it } from 'vitest';
import { BARRELS, judge, newTaps, tap } from './barrels';

// taps at these gaps (seconds), from a start
const at = (gaps, t0 = 10) => gaps.reduce((out, g) => [...out, out[out.length - 1] + g], [t0]);
const play = (times, state = newTaps()) => {
  let r = { state };
  for (const t of times) r = tap(r.state, t);
  return r;
};

describe('the barrels by the kitchens', () => {
  it('know the house’s name as five taps, a long gap after the second', () => {
    expect(BARRELS.gaps).toHaveLength(4);
    expect(BARRELS.taps).toBe(5);
    expect(BARRELS.said).toMatch(/Hel-ga Huf-fle-puff/);
  });

  it('take the rhythm at any tempo', () => {
    expect(judge(at([0.25, 0.5, 0.25, 0.25]))).toBe(true);
    expect(judge(at([0.4, 0.8, 0.4, 0.4]))).toBe(true);
    // (a little loose, as a hand is)
    expect(judge(at([0.27, 0.46, 0.24, 0.28]))).toBe(true);
  });

  it('refuse an even tapping, the long gap in the wrong place, or too few taps', () => {
    expect(judge(at([0.3, 0.3, 0.3, 0.3]))).toBe(false);
    expect(judge(at([0.5, 0.25, 0.25, 0.25]))).toBe(false);
    expect(judge(at([0.25, 0.5, 0.25]))).toBe(false);
  });

  it('open on the fifth tap of a right rhythm', () => {
    const r = play(at([0.3, 0.6, 0.3, 0.3]));
    expect(r.open).toBe(true);
    expect(r.state.taps).toHaveLength(0);
  });

  it('count a wrong rhythm, and soak you on the third', () => {
    let r = play(at([0.3, 0.3, 0.3, 0.3]));
    expect(r.open).toBe(false);
    expect(r.wrong).toBe(true);
    expect(r.state.wrong).toBe(1);
    r = play(at([0.3, 0.3, 0.3, 0.3], 20), r.state);
    expect(r.state.wrong).toBe(2);
    r = play(at([0.3, 0.3, 0.3, 0.3], 30), r.state);
    expect(r.vinegar).toBe(true);
    expect(r.state.wrong).toBe(0);
    expect(r.line).toMatch(/vinegar/);
  });

  it('start again when the taps trail off', () => {
    let r = play(at([0.3, 0.6]));
    expect(r.state.taps).toHaveLength(3);
    r = tap(r.state, 20);
    expect(r.state.taps).toEqual([20]);
  });

  it('say how far along the taps are, and nothing of the answer', () => {
    const r = tap(newTaps(), 1);
    expect(r.line).toMatch(/tap/i);
    expect(r.open).toBe(false);
  });
});
