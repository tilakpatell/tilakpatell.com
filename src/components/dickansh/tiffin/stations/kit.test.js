import { describe, expect, it } from 'vitest';
import { GOLDEN, bandNote, bandScore, rng, shuffle, tone } from './kit';

describe('the kit', () => {
  it('gives full marks in the band and falls off harder past it than short of it', () => {
    expect(bandScore(0.7, [0.6, 0.8])).toBe(1);
    expect(bandScore(0.6, [0.6, 0.8])).toBe(1);
    expect(bandScore(0.5, [0.6, 0.8])).toBeCloseTo(0.75);
    expect(bandScore(0.9, [0.6, 0.8])).toBeCloseTo(0.6);
    expect(bandScore(0, [0.6, 0.8])).toBe(0);
    expect(bandScore(5, [0.6, 0.8])).toBe(0);
    expect(bandNote(0.5, [0.6, 0.8], 'short', 'long')).toBe('short');
    expect(bandNote(0.95, [0.6, 0.8], 'short', 'long')).toBe('long');
    expect(bandNote(0.7, [0.6, 0.8], 'short', 'long')).toBeNull();
  });

  it('names the browning from raw to burnt, golden in [0.5, 0.7]', () => {
    expect([0, 0.3, 0.5, 0.6, 0.7, 0.8, 0.9].map(tone)).toEqual(['raw', 'pale', 'golden', 'golden', 'golden', 'crisp', 'burnt']);
    expect(GOLDEN).toEqual([0.5, 0.7]);
  });

  it('draws the same numbers for a seed, and shuffles without losing any', () => {
    const a = rng(9);
    const b = rng(9);
    const xs = Array.from({ length: 50 }, () => a());
    expect(Array.from({ length: 50 }, () => b())).toEqual(xs);
    for (const x of xs) {
      expect(x).toBeGreaterThanOrEqual(0);
      expect(x).toBeLessThan(1);
    }
    expect(rng(0)()).toBe(rng(0)());
    const list = [1, 2, 3, 4, 5, 6, 7, 8];
    const mixed = shuffle(rng(3), list);
    expect([...mixed].sort()).toEqual(list);
    expect(mixed).not.toEqual(list);
    expect(list).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
  });
});
