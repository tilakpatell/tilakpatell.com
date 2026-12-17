import { describe, expect, it } from 'vitest';
import { createHoldToggle } from './toggle';

describe('a hold that may be a toggle', () => {
  it('is the hand held, as a hold', () => {
    const h = createHoldToggle();
    expect([true, true, false, true].map((d) => h.step(d, false))).toEqual([true, true, false, true]);
  });

  it('flips on each press, as a toggle, and a held press is one', () => {
    const h = createHoldToggle();
    expect([true, true, false, false, true, false].map((d) => h.step(d, true))).toEqual([true, true, true, true, false, false]);
  });

  it('starts off when the setting changes, and can be let go of', () => {
    const h = createHoldToggle();
    h.step(true, true);
    h.step(false, true);
    expect(h.step(false, false)).toBe(false);
    expect(h.step(false, true)).toBe(false);
    h.step(true, true);
    h.off();
    expect(h.step(false, true)).toBe(false);
  });
});
