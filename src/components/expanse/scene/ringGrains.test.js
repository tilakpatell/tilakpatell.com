import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { ringProfile } from '../../../lib/space/ringProfile';
import { GRAINS, createRingGrains, grainClump, grainCount, grainSizes } from './ringGrains';

const stream = (seed) => () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;

describe('a ring’s grains near the eye', () => {
  it('cover what their share of τ says, sizes drawn from a⁻³', () => {
    const rnd = stream(7);
    const s = 0.05;
    let area = 0;
    const n = 20000;
    for (let i = 0; i < n; i++) {
      const a = grainSizes(rnd, s);
      expect(a).toBeGreaterThanOrEqual(s / 3 - 1e-12);
      expect(a).toBeLessThanOrEqual(s + 1e-12);
      area += Math.PI * a * a;
    }
    // (count × mean cross-section over the area is the share of τ)
    const count = grainCount(1.2, 0.18, s, 10);
    expect((count * (area / n)) / 10).toBeCloseTo(0.18 * 1.2, 2);
  });
  it('gather into wakes whose mean is one', () => {
    let m = 0;
    const n = 40000;
    const rnd = stream(11);
    // (over a patch some 33 wakes across, whatever their wavelength)
    const L = GRAINS.wake * 33;
    for (let i = 0; i < n; i++) m += grainClump(40 + rnd() * L, rnd() * L, 5);
    expect(m / n).toBeGreaterThan(0.85);
    expect(m / n).toBeLessThan(1.15);
  });
  it('fill the eye’s cells as τ gives, the same on return, nothing far off the plane', () => {
    const p = ringProfile(1234, { width: 4096 });
    const g = createRingGrains({ profile: p, inner: 30, outer: 52, radius: 22 });
    // (in the ring's middle, just over its plane)
    const at = new THREE.Vector3(41, 0, 0.05);
    g.follow(at);
    const first = g.sets.map((s) => s.mesh.count);
    expect(first[0]).toBeGreaterThan(0);
    expect(Math.max(...first)).toBeLessThanOrEqual(GRAINS.most);
    const m = new THREE.Matrix4();
    g.sets[0].mesh.getMatrixAt(0, m);
    const before = m.elements.slice();
    g.follow(new THREE.Vector3(48, 3, 0.05));
    g.follow(at);
    g.sets[0].mesh.getMatrixAt(0, m);
    expect(m.elements).toEqual(before);
    g.follow(new THREE.Vector3(41, 0, 50));
    expect(g.sets.map((s) => s.mesh.count)).toEqual([0, 0, 0]);
    g.dispose();
  });
});
