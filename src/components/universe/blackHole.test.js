import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { HOLE, blackHoleParts } from './blackHole';

describe('one black hole, at any size', () => {
  it('is a shadow, a plate of bent light, a disk and two jets, each by the shadow’s size', () => {
    const uTime = { value: 0 };
    for (const [r, disk] of [[75, 500], [450, 5000]]) {
      const hole = blackHoleParts({ r, disk, uTime, segments: 64 });
      expect(hole.parts.map((p) => [p.geometry.type, p.order, p.tilted])).toEqual([
        ['SphereGeometry', 0, false],
        ['PlaneGeometry', 2, false],
        ['RingGeometry', 1, true],
        ['BufferGeometry', 1, true],
      ]);
      const [shadow, plate, swirl, jets] = hole.parts;
      expect(shadow.geometry.parameters.radius).toBe(r);
      expect(shadow.material).toBe(hole.shadow);
      expect(plate.geometry.parameters.width).toBe(r * HOLE.plate * 2);
      expect(plate.material.uniforms.uR.value).toBe(r);
      expect(swirl.geometry.parameters).toMatchObject({ innerRadius: r * HOLE.inner, outerRadius: disk, thetaSegments: 64 });
      expect(swirl.material.uniforms).toMatchObject({ uInner: { value: r * HOLE.inner }, uOuter: { value: disk } });
      jets.geometry.computeBoundingBox();
      expect(jets.geometry.boundingBox.max.y).toBeCloseTo(r * 0.9 + r * HOLE.jet, 3);
      expect(jets.geometry.boundingBox.min.y).toBeCloseTo(-(r * 0.9 + r * HOLE.jet), 3);
      // one clock for all of it
      for (const m of hole.lit) expect(m.uniforms.uTime).toBe(uTime);
      expect(hole.lit).toEqual([plate.material, swirl.material, jets.material]);
    }
  });

  it('tells the plate which way the disk lies once it is tilted', () => {
    const hole = blackHoleParts({ r: 10, disk: 60, uTime: { value: 0 } });
    const n = hole.parts[1].material.uniforms.uDiskN.value;
    expect(n.toArray()).toEqual([0, 1, 0]);
    hole.tilt.rotation.x = Math.PI / 2;
    hole.aim();
    expect(n.x).toBeCloseTo(0, 6);
    expect(n.y).toBeCloseTo(0, 6);
    expect(n.z).toBeCloseTo(1, 6);
  });

  it('is plain additive light, or light a constant blend can fade', () => {
    const plain = blackHoleParts({ r: 10, disk: 60, uTime: { value: 0 } });
    for (const m of plain.lit) expect(m).toMatchObject({ blending: THREE.AdditiveBlending, transparent: true, depthWrite: false });
    const faded = blackHoleParts({ r: 10, disk: 60, uTime: { value: 0 }, fade: true });
    for (const m of faded.lit) expect(m).toMatchObject({ blending: THREE.CustomBlending, blendSrc: THREE.ConstantAlphaFactor, blendDst: THREE.OneFactor, blendAlpha: 0, depthWrite: false });
  });
});
