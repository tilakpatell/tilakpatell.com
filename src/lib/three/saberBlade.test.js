import { describe, expect, it } from 'vitest';
import * as T from 'three';
import { BLADE, COLORS, createSaberBlade, flickerAt, igniteShare, trailRows } from './saberBlade';

describe('the saber blade', () => {
  it('comes out fast and goes back slow, from nothing to all of it', () => {
    expect(igniteShare(0, true)).toBe(0);
    expect(igniteShare(1, true)).toBe(1);
    expect(igniteShare(0.5, true)).toBeGreaterThan(0.5);
    expect(igniteShare(0.5, false)).toBeLessThan(0.5);
  });

  it('flickers a little, the same every run', () => {
    let lo = 9;
    let hi = 0;
    for (let t = 0; t < 3; t += 1 / 240) {
      const f = flickerAt(t, 3);
      lo = Math.min(lo, f);
      hi = Math.max(hi, f);
      expect(flickerAt(t, 3)).toBe(f);
    }
    expect(lo).toBeGreaterThan(1 - 1.16 * BLADE.flicker);
    expect(hi).toBeLessThan(1 + 1.16 * BLADE.flicker);
    expect(hi - lo).toBeGreaterThan(BLADE.flicker);
  });

  it('lays its trail on the arc the blade swept, not across the chord', () => {
    // a blade turned a quarter turn about its base between two frames
    const history = [
      { a: [0, 0, 0], b: [1, 0, 0], t: 0.02, on: true },
      { a: [0, 0, 0], b: [0, 1, 0], t: 0, on: true },
    ];
    const out = new Float32Array(20 * 6);
    out.ages = new Float32Array(20);
    const n = trailRows(history, 0.02, 20, out);
    expect(n).toBe(20);
    for (let i = 0; i < n; i++) {
      const tip = [out[i * 6 + 3], out[i * 6 + 4], out[i * 6 + 5]];
      expect(Math.hypot(...tip)).toBeCloseTo(1, 5); // every row the blade's full length
    }
    expect(out.ages[0]).toBeCloseTo(0, 5);
    expect(out.ages[n - 1]).toBeCloseTo(0.02 / BLADE.trailSeconds, 5);
    for (let i = 1; i < n; i++) expect(out.ages[i]).toBeGreaterThanOrEqual(out.ages[i - 1]);
  });

  it('leaves no trail across a blade that was off', () => {
    const out = new Float32Array(10 * 6);
    out.ages = new Float32Array(10);
    const n = trailRows([{ a: [0, 0, 0], b: [1, 0, 0], t: 1, on: true }, { a: [0, 0, 0], b: [0, 1, 0], t: 0.99, on: false }], 1, 10, out);
    expect(n).toBe(0);
  });

  it('stands its blade out of the grip the way it is pointed, its lights along it', () => {
    const scene = new T.Scene();
    const blade = createSaberBlade(scene, { color: 'crimson' });
    blade.pose(new T.Vector3(1, 1, 0), new T.Vector3(0, 0, 1));
    blade.update(1 / 60, 0);
    expect(blade.seg.a.z).toBeCloseTo(BLADE.gripOffset + 0.002, 4);
    expect(blade.seg.b.distanceTo(blade.seg.a)).toBeCloseTo(BLADE.length, 4);
    expect(blade.lights).toHaveLength(2);
    expect(blade.lights[0].position.z).toBeCloseTo(blade.seg.a.z + BLADE.length * BLADE.lightAt[0], 4);
    expect(blade.lights[0].color.r).toBeGreaterThan(blade.lights[0].color.g * 5);
    expect(COLORS.crimson[0]).toBe(1);
    // swung: the tip's speed is how far it went over the frame
    blade.pose(new T.Vector3(1, 1, 0), new T.Vector3(1, 0, 0));
    blade.update(1 / 60, 1 / 60);
    expect(blade.tipSpeed).toBeGreaterThan(60);
    blade.dispose();
    expect(scene.children).toHaveLength(0);
  });
});
