import { describe, expect, it } from 'vitest';
import { PULLS, REACH, gapAt, limits, metre, pull, rankOf, start, trembleAt } from './coffee';

describe('metre coffee', () => {
  it('draws the pour out faster the longer it’s held', () => {
    expect(gapAt(0)).toBe(0);
    expect(gapAt(1) - gapAt(0.5)).toBeGreaterThan(gapAt(0.5) - gapAt(0));
    expect(gapAt(10)).toBeLessThanOrEqual(REACH + 0.2);
  });

  it('breaks each pour somewhere new, the same for the same seed', () => {
    const a = limits(7);
    expect(a).toEqual(limits(7));
    expect(a).not.toEqual(limits(8));
    expect(a).toHaveLength(PULLS);
    for (const l of a) {
      expect(l).toBeGreaterThanOrEqual(0.7);
      expect(l).toBeLessThanOrEqual(REACH);
    }
  });

  it('trembles more as the pour nears where it breaks', () => {
    expect(trembleAt(0.2, 1)).toBeLessThan(trembleAt(0.6, 1));
    expect(trembleAt(0.99, 1)).toBeGreaterThan(0.9);
    expect(trembleAt(2, 1)).toBe(1);
  });

  it('banks a pour let go in time and spills one held too long', () => {
    let s = start(3);
    s = pull(s, 0.5);
    expect(s.pulls[0].spilt).toBe(false);
    expect(s.total).toBeCloseTo(gapAt(0.5), 6);
    s = pull(s, 5);
    expect(s.pulls[1]).toEqual({ gap: 0, spilt: true });
    expect(s.total).toBeCloseTo(gapAt(0.5), 6);
  });

  it('is over after its pours, and counts no more', () => {
    let s = start(1);
    for (let i = 0; i < PULLS; i++) s = pull(s, 0.4);
    expect(s.over).toBe(true);
    expect(pull(s, 0.4)).toBe(s);
  });

  it('names you by the metres you kept, and knows a metre when it sees one', () => {
    expect(rankOf(0).id).toBe('tea');
    expect(rankOf(2).id).toBe('mess');
    expect(rankOf(9).id).toBe('master');
    const s = { ...start(1), limits: [1.4, 1.4, 1.4, 1.4, 1.4] };
    expect(metre(pull(s, 0.6))).toBe(false);
    expect(metre(pull(s, 1.35))).toBe(true);
  });
});
