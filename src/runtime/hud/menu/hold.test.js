import { describe, expect, it } from 'vitest';
import { HOLD_MS, hold, press, release, step } from './hold.js';

describe('the hold (§4.7)', () => {
  it('is 0.6 s', () => expect(HOLD_MS).toBe(600));

  it('closes the cap’s outline as it is held and fires once at the end', () => {
    let h = press(hold(), 1000);
    h = step(h, 1300);
    expect(h.share).toBeCloseTo(0.5);
    expect(h.fired).toBe(false);
    h = step(h, 1600);
    expect(h.share).toBe(1);
    expect(h.fired).toBe(true);
    expect(h.now).toBe(true); // (this step is the one that fired)
    h = step(h, 1700);
    expect(h.fired).toBe(true);
    expect(h.now).toBe(false); // (it fires once)
  });

  it('does nothing if let go early, and the outline opens again', () => {
    let h = step(press(hold(), 0), 599);
    h = release(h);
    expect(h).toEqual(hold());
    expect(step(h, 2000)).toEqual(hold());
  });

  it('starts again on a second press after it fired', () => {
    const h = press(release(step(press(hold(), 0), 600)), 5000);
    expect(step(h, 5300).share).toBeCloseTo(0.5);
  });
});
