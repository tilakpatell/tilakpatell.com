// The one line of words (the design, §4.7, §6.2, §7.2): one at a time, by weight; a heavier ask replaces a lighter at
// once; an equal one waits its turn; a warning holds while its cause holds. No browser.
import { describe, expect, it } from 'vitest';
import { CAUTION, cautionOf } from './caution.js';

const ask = (kind, at, more = {}) => ({ kind, at, words: kind, ...more });

describe('the caution line', () => {
  it('weighs its asks: a missile, shields down, a system, a refusal, a station’s lesson, a name', () => {
    const order = Object.entries(CAUTION)
      .sort((a, b) => b[1].weight - a[1].weight)
      .map(([k]) => k);
    expect(order).toEqual(['missile', 'shields', 'system', 'refused', 'teach', 'name']);
    expect(CAUTION.refused.life).toBe(1.5);
    expect(CAUTION.name.life).toBe(1.2);
  });

  it('shows nothing when nothing asks', () => {
    expect(cautionOf([], 10)).toBe(null);
  });

  it('gives one line: its shape, its words and its role', () => {
    expect(cautionOf([ask('missile', 0, { holds: true, words: 'Missile · boost away' })], 1)).toEqual({
      kind: 'missile',
      shape: 'c-missile',
      role: 'warn',
      words: 'Missile · boost away',
    });
    expect(cautionOf([ask('refused', 0, { words: 'Not charged' })], 1)).toEqual({
      kind: 'refused',
      shape: 'c-system',
      role: 'amber',
      words: 'Not charged',
    });
    expect(cautionOf([ask('name', 0, { words: 'Ion cannon' })], 0.5)).toEqual({
      kind: 'name',
      shape: null,
      role: 'ink',
      words: 'Ion cannon',
    });
  });

  it('lets a short ask go when its life is spent', () => {
    expect(cautionOf([ask('refused', 0)], 1.49)?.kind).toBe('refused');
    expect(cautionOf([ask('refused', 0)], 1.5)).toBe(null);
    expect(cautionOf([ask('name', 2)], 3.3)).toBe(null);
  });

  it('holds a warning while its cause holds, and lets it go when it ends', () => {
    expect(cautionOf([ask('missile', 0, { holds: true })], 60)?.kind).toBe('missile');
    expect(cautionOf([ask('missile', 0, { holds: false })], 60)).toBe(null);
  });

  it('puts a heavier ask in place of a lighter at once', () => {
    const asks = [ask('name', 0), ask('missile', 0.4, { holds: true })];
    expect(cautionOf(asks, 0.3)?.kind).toBe('name');
    expect(cautionOf(asks, 0.4)?.kind).toBe('missile');
  });

  it('never lets a lighter ask past a heavier one', () => {
    const asks = [ask('shields', 0, { holds: true }), ask('refused', 1), ask('teach', 0, { holds: true })];
    for (const t of [0, 1, 1.2, 5]) expect(cautionOf(asks, t)?.kind).toBe('shields');
  });

  it('gives a lighter ask back once the heavier ends, while it still holds', () => {
    const asks = [ask('teach', 0, { holds: true }), ask('refused', 1)];
    expect(cautionOf(asks, 1.2)?.kind).toBe('refused');
    expect(cautionOf(asks, 2.6)?.kind).toBe('teach');
  });

  it('makes an equal ask wait its turn, its life counted from when it shows', () => {
    const asks = [ask('refused', 0, { words: 'first' }), ask('refused', 0.5, { words: 'second' })];
    expect(cautionOf(asks, 1.0)?.words).toBe('first');
    expect(cautionOf(asks, 1.6)?.words).toBe('second');
    expect(cautionOf(asks, 2.9)?.words).toBe('second');
    expect(cautionOf(asks, 3.0)).toBe(null);
  });

  it('keeps the first of two equal warnings while both hold', () => {
    const asks = [
      ask('system', 0, { holds: true, words: 'Engines hit' }),
      ask('system', 1, { holds: true, words: 'Guns hit' }),
    ];
    expect(cautionOf(asks, 2)?.words).toBe('Engines hit');
    expect(
      cautionOf(
        [asks[0], { ...asks[1] }].map((a, i) => (i === 0 ? { ...a, holds: false } : a)),
        2,
      )?.words,
    ).toBe('Guns hit');
  });

  it('shows nothing not yet asked', () => {
    expect(cautionOf([ask('missile', 5, { holds: true })], 4)).toBe(null);
  });

  it('refuses an ask of a kind it does not know', () => {
    expect(() => cautionOf([ask('banner', 0)], 0)).toThrow();
  });

  it('is always one line, whatever is asked at once', () => {
    const kinds = Object.keys(CAUTION);
    for (let n = 0; n < 200; n++) {
      const asks = Array.from({ length: 1 + (n % 7) }, (_, i) =>
        ask(kinds[(n * 7 + i * 3) % kinds.length], (i * 0.37 + n * 0.11) % 3, { holds: (n + i) % 3 === 0 }),
      );
      const got = cautionOf(asks, (n * 0.13) % 4);
      if (got) {
        const live = asks.filter((a) => a.at <= (n * 0.13) % 4);
        const top = Math.max(
          ...live
            .filter((a) => a.holds || a.at + (CAUTION[a.kind].life ?? 0) > ((n * 0.13) % 4) - 10)
            .map((a) => CAUTION[a.kind].weight),
        );
        expect(CAUTION[got.kind].weight).toBeLessThanOrEqual(top);
      }
    }
  });
});
