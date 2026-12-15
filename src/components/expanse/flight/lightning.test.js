import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { channelOf, strokesOf, createLightning } from './lightning';

describe('lightning round the ship', () => {
  it('strikes 2–5 return strokes tens of ms apart, the first the brightest', () => {
    for (let seed = 1; seed < 60; seed++) {
      const s = strokesOf(seed);
      expect(s.length).toBeGreaterThanOrEqual(2);
      expect(s.length).toBeLessThanOrEqual(5);
      expect(s[0]).toEqual({ at: 0, power: 1 });
      for (let i = 1; i < s.length; i++) {
        expect(s[i].at - s[i - 1].at).toBeGreaterThanOrEqual(0.03);
        expect(s[i].at - s[i - 1].at).toBeLessThanOrEqual(0.09);
        expect(s[i].power).toBeLessThan(1);
      }
    }
  });

  it('runs a jagged channel from the cloud base to the ground, the same for every pilot', () => {
    const a = channelOf(42, [0, 1500, 0], [0, 0, 0]);
    expect(channelOf(42, [0, 1500, 0], [0, 0, 0])).toEqual(a);
    const main = a[a.length - 1];
    expect(main[0]).toEqual([0, 1500, 0]);
    expect(main[main.length - 1]).toEqual([0, 0, 0]);
    expect(main.length).toBeGreaterThan(20);
    // it wanders, but stays near its way down
    for (const p of main) expect(Math.hypot(p[0], p[2])).toBeLessThan(400);
  });

  it('draws a ground flash and lights the land, then lets it go', () => {
    const root = new THREE.Group();
    const l = createLightning(root);
    const f = { t: 100, east: 800, north: -300, distance: 854, kind: 'cloud to ground', current: 3e4 };
    const place = (e, n) => [e, 0, -n];
    expect(l.update(100.01, [f], { place, cloudBase: 1200 })).toBeGreaterThan(0.5);
    expect(l.bolts).toBe(1);
    expect(l.group.children.find((c) => c.isPointLight).visible).toBe(true);
    expect(l.update(101, [f], { place })).toBe(0);
    expect(l.update(101.2, [], { place })).toBe(0);
    expect(l.bolts).toBe(0);
    l.dispose();
    expect(root.children).toHaveLength(0);
  });
});
