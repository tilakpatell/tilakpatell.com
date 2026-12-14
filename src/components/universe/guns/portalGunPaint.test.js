import { describe, expect, it } from 'vitest';
import { SEGMENTS, barsOf, paintDisplay, paintFluid, paintLabel, paintWear } from './portalGunPaint';

describe('the portal gun’s painted maps', () => {
  it('lights a digit’s bars as a seven-bar display does', () => {
    expect(barsOf('8')).toEqual([true, true, true, true, true, true, true]);
    expect(barsOf('1')).toEqual([false, true, true, false, false, false, false]);
    expect(barsOf('7')).toEqual([true, true, true, false, false, false, false]);
    expect(barsOf('c')).toEqual(barsOf('C'));
    expect(barsOf('C')).toEqual([true, false, false, true, true, true, false]);
    expect(barsOf('?')).toEqual(Array(7).fill(false));
    // (every digit has its bars, and no two read the same)
    const digits = [...'0123456789'].map((d) => barsOf(d).join());
    expect(new Set(digits).size).toBe(10);
    for (const lit of Object.values(SEGMENTS)) expect(lit).toMatch(/^[a-g]*$/);
  });

  it('paints nothing where there is no canvas', () => {
    if (typeof document !== 'undefined' || typeof OffscreenCanvas !== 'undefined') return;
    for (const paint of [paintWear, paintFluid, paintLabel]) expect(paint('low')).toBeNull();
    expect(paintDisplay('C137', 'low')).toBeNull();
  });
});
