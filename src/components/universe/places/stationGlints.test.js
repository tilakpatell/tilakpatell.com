import { describe, expect, it } from 'vitest';
import { APPARENT, apparentOf } from '../../../lib/space/apparent';
import { GLINT_LAW, glintGeometry, glintMaterial } from './stationGlints';

describe('a station’s lamps drawn as the light they make', () => {
  it('lays four corners a lamp, each carrying its place, light, radius and blink', () => {
    const g = glintGeometry([
      { at: [1, 2, 3], r: 0.2, color: [8, 1, 0.5], blink: true },
      { at: [-4, 0, 0], r: 0.4, color: [1, 1, 1], blink: false },
    ]);
    expect(g.attributes.position.count).toBe(8);
    expect(g.index.count).toBe(12);
    expect(Array.from(g.attributes.position.array.slice(0, 3))).toEqual([1, 2, 3]);
    expect(g.attributes.aBlink.array[0]).toBe(1);
    expect(g.attributes.aBlink.array[4]).toBe(0);
    expect(g.attributes.aR.array[4]).toBeCloseTo(0.4, 6);
  });

  it('reads apparent.js’s own law, and leaves a true lamp far off under its cut', () => {
    expect(GLINT_LAW.cut).toBe(APPARENT.cut);
    expect(GLINT_LAW.spread).toBe(APPARENT.spread);
    const shader = glintMaterial().vertexShader;
    expect(shader).toContain(`${APPARENT.spread}`);
    // (a 0.4 m running light at 8: a faint point at 2 km, nothing at 50 km, through a 1080-high lens of about 50°)
    const perRadian = 1134;
    expect(apparentOf({ r: 0.2, d: 2000, perRadian, brightness: 8, solo: true }).shown).toBe(true);
    expect(apparentOf({ r: 0.2, d: 50000, perRadian, brightness: 8, solo: true }).shown).toBe(false);
  });
});
