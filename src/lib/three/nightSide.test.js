import { describe, expect, it } from 'vitest';
import { NIGHT, NIGHT_GLSL, backlitOf, nightLight, nightOf, nightTint } from './nightSide';

const luma = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
const sweep = (a, b, n = 200) => Array.from({ length: n + 1 }, (_, i) => a + ((b - a) * i) / n);

describe('a world’s night side', () => {
  it('has the numbers proofs/Proofs/Night.lean’s theorems ask of it', () => {
    // (night_day, night_deep and night_anti want the edges the right way round; backlit_ahead a whole power above nought)
    expect(NIGHT.deep).toBeLessThan(NIGHT.day);
    expect(Number.isInteger(NIGHT.forward)).toBe(true);
    expect(NIGHT.forward).toBeGreaterThan(0);
  });

  it('takes no night light by day, all of it deep in the night, eased between and never back', () => {
    for (const ndl of [NIGHT.day, 0.3, 0.7, 1]) expect(nightOf(ndl)).toBe(0);
    for (const ndl of [NIGHT.deep, -0.6, -1]) expect(nightOf(ndl)).toBe(1);
    expect(nightOf((NIGHT.day + NIGHT.deep) / 2)).toBeCloseTo(0.5, 6);
    let last = 1;
    for (const ndl of sweep(-1, 1)) {
      const k = nightOf(ndl);
      expect(k).toBeGreaterThanOrEqual(0);
      expect(k).toBeLessThanOrEqual(1);
      expect(k).toBeLessThanOrEqual(last + 1e-12);
      last = k;
    }
  });

  it('glows round its limb only when its star is behind it, most with the star right behind', () => {
    for (const c of [-1, -0.4, 0]) expect(backlitOf(c)).toBe(0);
    expect(backlitOf(1)).toBe(1);
    let last = 0;
    for (const c of sweep(0, 1)) {
      const k = backlitOf(c);
      expect(k).toBeGreaterThanOrEqual(last);
      expect(k).toBeLessThanOrEqual(1);
      last = k;
    }
    // (tight: a star a little off the line still lights the ring, one well aside barely)
    expect(backlitOf(Math.cos(0.3))).toBeGreaterThan(0.6);
    expect(backlitOf(Math.cos(1.2))).toBeLessThan(0.01);
  });

  it('is starlight: a cool tint of no brightness of its own, so the share alone says how bright', () => {
    const t = nightTint();
    expect(luma(t)).toBeCloseTo(1, 6);
    expect(t[2]).toBeGreaterThan(t[1]);
    expect(t[1]).toBeGreaterThan(t[0]);
    for (const full of [0.75, 1.2]) expect(luma(nightLight(full))).toBeCloseTo(NIGHT.share * full, 6);
    // (dark: a fiftieth or so of the sun, as a camera exposed for the day side sees it, never a second day)
    expect(NIGHT.share).toBeGreaterThan(0.005);
    expect(NIGHT.share).toBeLessThanOrEqual(0.03);
  });

  it('says the same in GLSL: the same edges, the same tightness, the edges in GLSL’s order', () => {
    expect(NIGHT_GLSL).toContain(`smoothstep(${NIGHT.deep.toFixed(3)}, ${NIGHT.day.toFixed(3)}, ndl)`);
    expect(NIGHT_GLSL).toContain(`pow(max(c, 0.0), ${NIGHT.forward.toFixed(1)})`);
    expect(NIGHT_GLSL).toMatch(/float nightOf\(float ndl\)/);
    expect(NIGHT_GLSL).toMatch(/float backlitOf\(float c\)/);
  });
});
