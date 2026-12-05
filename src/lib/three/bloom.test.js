import { describe, expect, it } from 'vitest';
import { BLOOM, FACTORS, KNEE, PEAK, bloomGroups, falloff, glowShare, kneeOf, mipTints, peakOf, softPeak } from './bloom';

describe('the house bloom', () => {
  it('is his numbers: only what is over white glows, and gently', () => {
    expect(BLOOM).toEqual({ threshold: 1, strength: 0.25, radius: 0.4 });
    expect(Object.isFrozen(BLOOM)).toBe(true);
  });

  it('gives the panel one group of three sliders bound to the pass', () => {
    const pass = { threshold: 1, strength: 0.25, radius: 0.4 };
    const groups = bloomGroups(pass);
    expect(groups).toHaveLength(1);
    const [group] = groups;
    expect(group.name).toBe('bloom');
    expect(group.items.map((it) => [it.key, it.type, it.min, it.max])).toEqual([
      ['threshold', 'range', 0, 2],
      ['strength', 'range', 0, 1.5],
      ['radius', 'range', 0, 1],
    ]);
    expect(group.items.map((it) => it.get())).toEqual([1, 0.25, 0.4]);
    group.items[0].set(1.2);
    group.items[1].set(0.6);
    group.items[2].set(0.1);
    expect(pass).toEqual({ threshold: 1.2, strength: 0.6, radius: 0.1 });
  });

  it('gives a soft-knee pass a knee slider too', () => {
    const pass = { threshold: 1.4, strength: 0.5, radius: 0, knee: 0.5 };
    const [group] = bloomGroups(pass);
    expect(group.items.map((it) => it.key)).toEqual(['threshold', 'knee', 'strength', 'radius']);
    expect(group.items.find((it) => it.key === 'threshold').max).toBe(3);
    group.items[1].set(0.25);
    expect(pass.knee).toBe(0.25);
  });
});

describe('what glows: the light over the line, not the whole pixel', () => {
  it('glows nothing well under the line and a growing share over it', () => {
    expect(glowShare(0.5, 1, 1 / 3)).toBe(0);
    expect(glowShare(0.66, 1, 1 / 3)).toBe(0);
    // (on the line: the knee’s quarter, an eighth of a third)
    expect(glowShare(1, 1, 1 / 3)).toBeCloseTo(1 / 12, 5);
    // (well over it: only the excess)
    expect(glowShare(2, 1, 1 / 3)).toBeCloseTo(0.5, 5);
    expect(glowShare(4, 1, 1 / 3)).toBeCloseTo(0.75, 5);
    const at = [0.7, 0.9, 1, 1.2, 1.5, 2, 3, 6].map((l) => glowShare(l, 1, 1 / 3));
    for (let i = 1; i < at.length; i++) expect(at[i]).toBeGreaterThan(at[i - 1]);
  });

  it('eases in over the knee, with no step where it meets the excess', () => {
    const t = 0.9;
    const k = 0.3;
    expect(glowShare(t + k - 1e-6, t, k)).toBeCloseTo(glowShare(t + k + 1e-6, t, k), 4);
    expect(glowShare(t - k + 1e-6, t, k)).toBeCloseTo(0, 6);
  });

  it('takes a third of the threshold for its knee unless the look names one', () => {
    expect(KNEE).toBeCloseTo(1 / 3, 10);
    expect(kneeOf({ threshold: 1.5 })).toBeCloseTo(0.5, 10);
    expect(kneeOf({ threshold: 1.5, knee: 0.2 })).toBe(0.2);
    expect(kneeOf({})).toBeCloseTo(BLOOM.threshold / 3, 10);
  });

  it('holds a hot light down softly, so it halos rather than flares into a blob', () => {
    expect(PEAK).toBe(4);
    expect(peakOf({})).toBe(4);
    expect(peakOf({ peak: 8 })).toBe(8);
    // (barely touched where a glow is faint, a ceiling it never reaches where it is not)
    expect(softPeak(0.2, 4)).toBeCloseTo(0.2 / 1.05, 6);
    expect(softPeak(4, 4)).toBe(2);
    expect(softPeak(100, 4)).toBeLessThan(4);
    expect(softPeak(3, Infinity)).toBe(3);
    const at = [0.5, 1, 2, 4, 8, 16].map((e) => softPeak(e, 4));
    for (let i = 1; i < at.length; i++) expect(at[i]).toBeGreaterThan(at[i - 1]);
  });
});

describe('how far it reaches: the mips fall away from the sharpest', () => {
  it('starts at the sharpest whole and falls every step, at any radius', () => {
    for (const r of [0, 0.25, 0.4, 0.5, 0.6, 1]) {
      const w = falloff(r);
      expect(w).toHaveLength(5);
      expect(w[0]).toBe(1);
      for (let i = 1; i < 5; i++) expect(w[i]).toBeLessThan(w[i - 1]);
    }
  });

  it('reaches further with the radius, and lands on the curves the galaxy and Albuquerque tuned', () => {
    expect(falloff(0.6)[4]).toBeGreaterThan(falloff(0.4)[4]);
    // (galaxy/look.js’s measured falloff, [1, 0.6, 0.3, 0.12, 0.04], at the house’s usual radius)
    falloff(0.5).forEach((w, i) => expect(w).toBeCloseTo([1, 0.6, 0.3, 0.12, 0.04][i], 1));
    // (and never three’s flat row, where the widest mip weighs as much as the sharpest)
    expect(falloff(0.5)[4]).toBeLessThan(0.1);
  });

  it('tints each of three’s mips so its lerped factor comes out at the falloff', () => {
    for (const r of [0, 0.4, 0.5, 0.55, 1]) {
      const tints = mipTints(r);
      const w = falloff(r);
      tints.forEach((t, i) => expect(t * (FACTORS[i] + (1.2 - 2 * FACTORS[i]) * r)).toBeCloseTo(w[i], 10));
    }
    // (a look’s own falloff, as given)
    mipTints(0, [1, 0.6, 0.3, 0.12, 0.04]).forEach((t, i) => expect(t * FACTORS[i]).toBeCloseTo([1, 0.6, 0.3, 0.12, 0.04][i], 10));
  });
});
