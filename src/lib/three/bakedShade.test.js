import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { SUNLIT, liftShade, shadeGamma, shadeMean } from './bakedShade';

const geo = (values) => {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(values.length * 3), 3));
  const c = new Uint8Array(values.length * 3);
  values.forEach((v, i) => c.fill(Math.round(v * 255), i * 3, i * 3 + 3));
  g.setAttribute('color', new THREE.BufferAttribute(c, 3, true));
  g.userData.aoMean = 0.6;
  return g;
};
const ramp = Array.from({ length: 101 }, (_, i) => i / 100);

describe('a shade baked into a hull’s vertex colours, lifted for the light of a star', () => {
  it('finds the power that brings the mean to the target, and none for a hull already there', () => {
    const g = shadeGamma(ramp, 0.8);
    expect(g).toBeGreaterThan(0.2);
    expect(g).toBeLessThan(0.3); // (a flat spread 0 … 1 has a mean of 1 / (1 + γ))
    expect(ramp.reduce((s, v) => s + v ** g, 0) / ramp.length).toBeCloseTo(0.8, 3);
    expect(shadeGamma([0.9, 0.95, 1], 0.8)).toBe(1);
    expect(shadeGamma([], 0.8)).toBe(1);
  });

  it('keeps black black and white white, never darkens a vertex, and keeps their order', () => {
    const lifted = liftShade(geo(ramp));
    const c = lifted.getAttribute('color');
    expect(c.getX(0)).toBe(0);
    expect(c.getX(100)).toBeCloseTo(1, 6);
    for (let i = 1; i <= 100; i++) {
      expect(c.getX(i)).toBeGreaterThanOrEqual(ramp[i] - 1 / 255);
      expect(c.getX(i)).toBeGreaterThanOrEqual(c.getX(i - 1));
    }
    expect(shadeMean(lifted)).toBeCloseTo(SUNLIT, 1);
  });

  it('shares every other attribute with the file’s geometry and leaves the file’s colours as they were', () => {
    const from = geo(ramp);
    const lifted = liftShade(from);
    expect(lifted).not.toBe(from);
    expect(lifted.getAttribute('position')).toBe(from.getAttribute('position'));
    expect(lifted.userData.aoMean).toBe(0.6);
    expect(shadeMean(from)).toBeCloseTo(0.5, 2);
    expect(liftShade(lifted)).toBe(lifted); // (once)
  });

  it('hands back a geometry with no colours, or one bright enough, as it is', () => {
    const plain = new THREE.BufferGeometry();
    expect(liftShade(plain)).toBe(plain);
    const bright = geo([0.9, 1, 1]);
    expect(liftShade(bright)).toBe(bright);
  });

  it('lifts by another hull’s power when handed one (a rim whose paint is in its colours)', () => {
    const lifted = liftShade(geo([0.25]), { gamma: 0.5 });
    expect(lifted.getAttribute('color').getX(0)).toBeCloseTo(0.5, 2);
  });

  it('lifts a part whose paint is in its colours by a plain gain, held at white', () => {
    const lifted = liftShade(geo([0.2, 0.5, 0.9]), { scale: 1.5 });
    const c = lifted.getAttribute('color');
    expect(c.getX(0)).toBeCloseTo(0.3, 2);
    expect(c.getX(1)).toBeCloseTo(0.75, 2);
    expect(c.getX(2)).toBeCloseTo(1, 6);
    expect(liftShade(geo([0.2]), { scale: 1 }).getAttribute('color').getX(0)).toBeCloseTo(0.2, 2);
  });
});
