import { describe, expect, it } from 'vitest';
import { BEAM_NEAR, HAZE, KEEP_FROM, NEAR_MAX, SIZE_MOST, THIN, beamFall, beamLamp, beamNear, haze, keepShare, nearFade, pointCap, pointSize, smoothstep } from './partylight';

const depths = Array.from({ length: 401 }, (_, i) => i * 0.25); // 0 to 100 m

describe('the party’s light in the air', () => {
  it('leaves a beam a share of its light through the air, less the further', () => {
    let last = Infinity;
    for (const d of depths) {
      const h = haze(d);
      expect(h).toBeGreaterThan(0);
      expect(h).toBeLessThanOrEqual(1);
      expect(h).toBeLessThanOrEqual(last);
      last = h;
    }
    expect(haze(0)).toBe(1);
  });

  it('leaves a beam seen from the overview, 60 m off, between a half and three fifths of its light', () => {
    expect(HAZE * 60).toBeLessThan(Math.log(2));
    expect(haze(60)).toBeGreaterThan(0.5);
    expect(haze(60)).toBeLessThan(0.6);
  });

  it('runs a beam down from all of its light at the lamp to none at its end, never back up', () => {
    const len = 40;
    expect(beamFall(0, len)).toBe(1);
    expect(beamFall(len, len)).toBe(0);
    let last = Infinity;
    for (let u = 0; u <= len; u += 0.5) {
      const f = beamFall(u, len);
      expect(f).toBeGreaterThanOrEqual(0);
      expect(f).toBeLessThanOrEqual(1);
      expect(f).toBeLessThanOrEqual(last);
      last = f;
    }
  });

  it('keeps the lamp’s hot spot under twice the beam', () => {
    for (let u = 0; u <= 60; u += 0.5) {
      expect(beamLamp(u)).toBeGreaterThanOrEqual(1);
      expect(beamLamp(u)).toBeLessThanOrEqual(1.8);
    }
  });

  it('fades a beam out as the eye comes into it', () => {
    expect(beamNear(BEAM_NEAR[0])).toBe(0);
    expect(beamNear(BEAM_NEAR[1])).toBe(1);
    let last = -1;
    for (const d of depths) {
      expect(beamNear(d)).toBeGreaterThanOrEqual(last);
      last = beamNear(d);
    }
  });
});

describe('the near field', () => {
  it('draws none nearer than KEEP_FROM, every one past THIN, and more the further', () => {
    expect(keepShare(KEEP_FROM)).toBe(0);
    expect(keepShare(0)).toBe(0);
    expect(keepShare(THIN)).toBe(1);
    expect(keepShare(50)).toBe(1);
    let last = -1;
    for (const d of depths) {
      const k = keepShare(d);
      expect(k).toBeGreaterThanOrEqual(0);
      expect(k).toBeLessThanOrEqual(1);
      expect(k).toBeGreaterThanOrEqual(last);
      last = k;
    }
  });

  it('draws those it keeps fainter the nearer, and whole past THIN', () => {
    expect(nearFade(0.4)).toBe(0);
    expect(nearFade(THIN)).toBe(1);
    let last = -1;
    for (const d of depths) {
      expect(nearFade(d)).toBeGreaterThanOrEqual(last);
      expect(nearFade(d)).toBeLessThanOrEqual(1);
      last = nearFade(d);
    }
  });

  it('never draws a point over its cap, however near or big', () => {
    for (const px of [300, 600, 900, 2400])
      for (const s of [0.05, 0.5, 1.1, 5])
        for (const d of [0, 0.05, 0.5, 2, 20]) {
          const size = pointSize(s, px, d);
          expect(size).toBeGreaterThanOrEqual(0);
          expect(size).toBeLessThanOrEqual(pointCap(px));
          expect(size).toBeLessThanOrEqual(SIZE_MOST);
          expect(size).toBeLessThanOrEqual(px * NEAR_MAX);
        }
  });

  it('is GLSL’s smoothstep: nothing below, all above, half way at the middle', () => {
    expect(smoothstep(2, 4, 1)).toBe(0);
    expect(smoothstep(2, 4, 5)).toBe(1);
    expect(smoothstep(2, 4, 3)).toBeCloseTo(0.5, 12);
  });
});
