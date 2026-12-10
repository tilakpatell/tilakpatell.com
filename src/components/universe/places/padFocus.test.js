import { describe, expect, it } from 'vitest';
import { edges } from '../../games/pad';
import { HELD, padStep, stepIn } from './padFocus';

describe('a controller in a dialog', () => {
  it('moves on with down or right, back with up or left, a press at a time', () => {
    expect(padStep({ down: true })).toBe(1);
    expect(padStep({ right: true })).toBe(1);
    expect(padStep({ up: true })).toBe(-1);
    expect(padStep({ left: true })).toBe(-1);
    expect(padStep({})).toBe(0);
    expect(padStep(null)).toBe(0);
    // (a held button is no press; let go and pressed again, it is)
    const down = { a: false, b: false, up: false, down: true, left: false, right: false };
    expect(padStep(edges(down, down))).toBe(0);
    expect(padStep(edges(down, { ...down, down: false }))).toBe(1);
  });

  it('hears nothing held as it opens: X opened it, and B, A or the D-pad must be let go first', () => {
    const now = { a: true, b: true, up: false, down: true, left: false, right: false };
    expect(edges(now, HELD)).toEqual({});
  });

  it('goes round the ends, and starts from the first going on or the last going back', () => {
    expect(stepIn(4, 0, 1)).toBe(1);
    expect(stepIn(4, 3, 1)).toBe(0);
    expect(stepIn(4, 0, -1)).toBe(3);
    expect(stepIn(4, -1, 1)).toBe(0);
    expect(stepIn(4, -1, -1)).toBe(3);
    expect(stepIn(0, -1, 1)).toBe(-1);
  });
});
