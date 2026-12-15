import { describe, expect, it } from 'vitest';
import { APPARENT, APPARENT_GLSL, apparentOf, apparentPx, discWeight, fluxOf, peakOf, phaseOf, skyRadius, pointAcross, pointWeight, pxPerRadian } from './apparent';

// the map's lens at 1080p: 34° tall
const P11 = 1 / Math.tan((17 * Math.PI) / 180);
const K = pxPerRadian(P11, 1080);

describe('how a far body shows', () => {
  it('keeps a sun whole near its system and lets it subside continuously to a point', () => {
    const near = 5000;
    expect(skyRadius(220, near, near)).toBe(220);
    expect(skyRadius(220, 2 * near, near, 0.5)).toBe(110);
    let last = 220;
    for (let d = 0; d <= 40000; d += 50) {
      const r = skyRadius(220, d, near);
      expect(r).toBeLessThanOrEqual(last);
      expect(last - r).toBeLessThan(4);
      last = r;
    }
    expect(last).toBeGreaterThan(0);
    expect(apparentPx(last, 16380, K)).toBeLessThan(APPARENT.hand[0]);
  });

  it('is drawn at the angle it truly covers, at any lens, with no least size', () => {
    expect(K).toBeCloseTo(540 / Math.tan((17 * Math.PI) / 180), 9);
    // (a pixel at the middle of the frame is 0.0324° here)
    expect((180 / Math.PI / K)).toBeCloseTo(0.0324, 3);
    expect(apparentPx(80, 250000, K)).toBeCloseTo(1.13, 2);
    expect(apparentPx(80, 43000, K)).toBeCloseTo(6.57, 2);
    expect(apparentPx(80, 15000, K)).toBeCloseTo(18.84, 2);
    // (never over its true angle, and as small as it is however far)
    for (const d of [10, 1e3, 1e5, 1e7, 1e9]) expect(apparentPx(80, d, K)).toBe(2 * Math.atan(80 / d) * K);
    expect(apparentPx(80, 1e9, K)).toBeLessThan(1e-3);
    // (twice as far is half as big, to the small angle; a wider lens makes it smaller)
    expect(apparentPx(80, 2e5, K) / apparentPx(80, 4e5, K)).toBeCloseTo(2, 5);
    expect(apparentPx(80, 2e5, pxPerRadian(P11 / 2, 1080))).toBeCloseTo(apparentPx(80, 2e5, K) / 2, 9);
    // (right up against it: half the sky, never more)
    expect(apparentPx(80, 0, K)).toBeCloseTo(Math.PI * K, 6);
  });

  it('has light that falls with the square of how far it is, by no rule of its own', () => {
    const at = (d) => fluxOf(APPARENT.sun, apparentPx(150, d, K));
    expect(at(3e5) / at(6e5)).toBeCloseTo(4, 4);
    expect(at(1e6) / at(3e6)).toBeCloseTo(9, 4);
    let was = Infinity;
    for (let d = 1e3; d < 1e8; d *= 1.7) {
      expect(at(d)).toBeLessThan(was);
      was = at(d);
    }
    expect(fluxOf(2, 3)).toBeCloseTo(2 * (Math.PI / 4) * 9, 12);
    expect(fluxOf(1, 0)).toBe(0);
  });

  it('hands a disc over to a point as Astra does, the two always making one whole', () => {
    expect(APPARENT.hand).toEqual([0.68, 5.2]);
    expect([discWeight(0.68), discWeight(0.3), discWeight(5.2), discWeight(40)]).toEqual([0, 0, 1, 1]);
    let was = 0;
    for (let px = 0; px < 8; px += 0.05) {
      expect(discWeight(px) + pointWeight(px)).toBeCloseTo(1, 12);
      expect(discWeight(px)).toBeGreaterThanOrEqual(was);
      was = discWeight(px);
    }
    expect(APPARENT_GLSL).toContain('smoothstep(0.68, 5.2, px)');
  });

  it('makes a point of that light: a capped middle, Astra’s sprite, nothing under the one cut', () => {
    // (the least sprite’s two Gaussians: lib/three/starLook.js’s profile summed over the plane)
    expect(APPARENT.spread).toBeCloseTo(Math.PI * 9.4 ** 2 * (1 / 100 + 0.13 / 22), 12);
    expect(peakOf(APPARENT.spread)).toBeCloseTo(1, 12);
    expect(peakOf(1e9)).toBe(APPARENT.peak.body);
    expect(peakOf(1e9, APPARENT.peak.sun)).toBe(12);
    expect(peakOf(-1)).toBe(0);
    // (4.7 + 3.1 √peak pixels of radius, to its cap: 9.4 to 20.4 across)
    expect(pointAcross(0)).toBeCloseTo(9.4, 12);
    expect(pointAcross(1)).toBeCloseTo(15.6, 12);
    expect(pointAcross(99)).toBeCloseTo(2 * (4.7 + 3.1 * Math.sqrt(3.15)), 12);
    // (Astra’s 0.007, one number on every level: which points exist is not a level’s to change)
    expect(APPARENT.cut).toBe(0.007);
  });

  it('says a sphere’s lit share by its phase', () => {
    expect(phaseOf(1)).toBeCloseTo(1, 12);
    expect(phaseOf(-1)).toBeCloseTo(0, 12);
    expect(phaseOf(0)).toBeCloseTo(1 / Math.PI, 12);
    for (let c = -1; c < 1; c += 0.1) expect(phaseOf(c + 0.1)).toBeGreaterThan(phaseOf(c) - 1e-12);
  });

  it('draws a fandom world from home as a faint point or nothing, never a ball of ten pixels', () => {
    // (a world of radius 126 at a neighbourhood’s distance from home, lit full on, a mid tone)
    const brightness = APPARENT.body * 0.45;
    for (const d of [190000, 260000, 360000]) {
      const a = apparentOf({ r: 126, d, perRadian: K, brightness });
      expect(a.px).toBeLessThan(2.5);
      expect(a.px).toBeGreaterThan(0.6);
      expect(a.peak).toBeLessThan(0.4);
      expect(a.point).toBeLessThanOrEqual(a.peak);
    }
    // (so small and so faint by three million units that nothing of it is drawn)
    expect(apparentOf({ r: 126, d: 3e6, perRadian: K, brightness }).shown).toBe(false);
    // (resolved, it is its disc and no point: nothing is added to it)
    const near = apparentOf({ r: 126, d: 20000, perRadian: K, brightness });
    expect([near.disc, near.point, near.shown]).toEqual([1, 0, true]);
    // (under 0.46 of a pixel it is its point alone, while that is over the cut; a thing with no disc of its own keeps
    // its whole point)
    const faint = { r: 126, d: 1.2e6, perRadian: K, brightness };
    expect(apparentOf(faint).px).toBeLessThan(APPARENT.least);
    expect(apparentOf(faint).shown).toBe(apparentOf(faint).peak >= APPARENT.cut);
    expect(apparentOf(faint).shown).toBe(true);
    const solo = apparentOf({ r: 126, d: 60000, perRadian: K, brightness, solo: true });
    expect([solo.disc, solo.point]).toEqual([0, solo.peak]);
  });

  it('draws a far sun as a point by its light, bright into the bloom and then fading', () => {
    const sun = (d) => apparentOf({ r: 150, d, perRadian: K, brightness: APPARENT.sun, most: APPARENT.peak.sun, solo: true });
    expect(sun(3e5).px).toBeCloseTo(1.77, 2);
    expect(sun(3e5).peak).toBeGreaterThan(sun(1e6).peak);
    expect(sun(1e6).peak / sun(3e6).peak).toBeCloseTo(9, 3);
    expect(sun(1e4).peak).toBe(12);
    expect(sun(5e7).shown).toBe(false);
  });
});
