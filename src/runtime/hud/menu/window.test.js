import { describe, expect, it } from 'vitest';
import { WINDOW_MAX, follow, windowOf } from './window.js';

describe('a list longer than its window (§5)', () => {
  it('draws only the rows in view, never more than 30', () => {
    expect(WINDOW_MAX).toBe(30);
    expect(windowOf({ count: 200, first: 0, size: 50 })).toEqual({ first: 0, last: 30, more: { before: false, after: true } });
    expect(windowOf({ count: 5, first: 0, size: 12 })).toEqual({ first: 0, last: 5, more: { before: false, after: false } });
  });

  it('fades the rule at the edge that has more', () => {
    expect(windowOf({ count: 40, first: 10, size: 12 }).more).toEqual({ before: true, after: true });
    expect(windowOf({ count: 40, first: 28, size: 12 })).toEqual({ first: 28, last: 40, more: { before: true, after: false } });
  });

  it('keeps first inside the list', () => {
    expect(windowOf({ count: 40, first: 39, size: 12 }).first).toBe(28);
    expect(windowOf({ count: 40, first: -3, size: 12 }).first).toBe(0);
    expect(windowOf({ count: 0, first: 4, size: 12 })).toEqual({ first: 0, last: 0, more: { before: false, after: false } });
  });

  it('moves the window as little as it can to keep the row in focus in view', () => {
    expect(follow({ count: 40, first: 0, size: 12, focus: 5 })).toBe(0);
    expect(follow({ count: 40, first: 0, size: 12, focus: 12 })).toBe(1);
    expect(follow({ count: 40, first: 20, size: 12, focus: 18 })).toBe(18);
    expect(follow({ count: 40, first: 0, size: 12, focus: 39 })).toBe(28);
  });
});
