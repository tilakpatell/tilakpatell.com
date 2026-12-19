import { describe, expect, it } from 'vitest';
import { FOCUS, focusAt } from './focus.js';

describe('focus is one mark (§3.7, A10)', () => {
  it('is the bar of 3 u, full ink and a wash at 0.05', () => {
    expect(FOCUS).toEqual({ bar: 3, ink: 1, wash: 0.05 });
  });

  it('keeps exactly one thing in focus by keys or a controller, and none forced by touch', () => {
    expect(focusAt({ count: 5, at: null, hand: 'keys' })).toBe(0);
    expect(focusAt({ count: 5, at: 9, hand: 'letters' })).toBe(4);
    expect(focusAt({ count: 5, at: 2, hand: 'keys' })).toBe(2);
    expect(focusAt({ count: 5, at: null, hand: 'touch' })).toBe(null);
    expect(focusAt({ count: 5, at: 3, hand: 'touch' })).toBe(3);
    expect(focusAt({ count: 0, at: 1, hand: 'keys' })).toBe(null);
  });
});
