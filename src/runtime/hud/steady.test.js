import { describe, expect, it } from 'vitest';
import { DWELL, GRACE, createSteady } from './steady';

// a run of [seconds, what's under the nose] through one steady, what it shows after each
const run = (steps, o) => {
  const s = createSteady(o);
  return steps.map(([t, id]) => s.step(t, id));
};

describe('a steady aim', () => {
  it('shows a star once the nose has rested on it a moment, not as it passes', () => {
    expect(run([[0, 'a'], [0.1, 'a'], [DWELL + 0.01, 'a']])).toEqual([null, null, 'a']);
  });

  it('shows nothing new while the nose sweeps past stars, and lets the last go a moment after it leaves', () => {
    const out = run([[0, 'a'], [DWELL, 'a'], [DWELL + 0.1, 'b'], [DWELL + 0.2, 'c'], [DWELL + 0.3, 'd'], [DWELL + 0.1 + GRACE + 0.01, 'e']]);
    expect(out.slice(0, 5)).toEqual([null, 'a', 'a', 'a', 'a']);
    expect(out[5]).toBe(null); // (swept away from it, none rested on: the mark goes quiet rather than reading each name)
  });

  it('keeps the star through a flicker off it and back', () => {
    expect(run([[0, 'a'], [DWELL, 'a'], [DWELL + 0.1, null], [DWELL + 0.2, 'a'], [DWELL + 0.3, 'a']])).toEqual([null, 'a', 'a', 'a', 'a']);
  });

  it('moves to another once the nose rests there', () => {
    const out = run([[0, 'a'], [DWELL, 'a'], [1, 'b'], [1 + DWELL / 2, 'b'], [1 + DWELL + 0.01, 'b']]);
    expect(out).toEqual([null, 'a', 'a', 'a', 'b']);
  });

  it('clears a moment after nothing is on the nose, and at once when reset', () => {
    expect(run([[0, 'a'], [DWELL, 'a'], [DWELL + 0.1, null], [DWELL + GRACE + 0.2, null]])).toEqual([null, 'a', 'a', null]);
    const s = createSteady();
    s.step(0, 'a');
    s.step(DWELL, 'a');
    s.reset();
    expect(s.shown).toBe(null);
    expect(s.step(DWELL + 0.01, 'a')).toBe(null); // (and starts its wait again)
  });

  it('takes its own dwell and grace', () => {
    expect(run([[0, 'a'], [0.05, 'a']], { dwell: 0.05 })).toEqual([null, 'a']);
  });
});
