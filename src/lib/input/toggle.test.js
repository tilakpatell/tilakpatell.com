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
  it('keeps a press made between two frames, so a quick tap on a slow page still flips it', () => {
    const h = createHoldToggle();
    h.press(); // (a key down and up again before the frame looked)
    expect(h.step(false, true)).toBe(true);
    expect(h.step(false, true)).toBe(true);
    h.press();
    expect(h.step(false, true)).toBe(false);
    // (as a hold, a press between frames is nothing: the hold is what is down)
    h.press();
    expect(h.step(false, false)).toBe(false);
  });

  it('does not count a press twice when the frame sees it down too', () => {
    const h = createHoldToggle();
    h.press();
    expect(h.step(true, true)).toBe(true);
    expect(h.step(false, true)).toBe(true);
  });
});
