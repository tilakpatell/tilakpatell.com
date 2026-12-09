import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { STAR_SHIFT, STAR_SHIFT_GLSL, bendLight, createStarShift, shiftTint } from './starShift';

const FWD = [0, 0, -1];
const unit = (v) => {
  const l = Math.hypot(...v);
  return v.map((x) => x / l);
};
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

describe('the Starlight shift: the sky’s light bent ahead', () => {
  it('leaves the sky as it is at rest, and dead ahead and dead astern where they are', () => {
    const d = unit([0.3, -0.2, -1]);
    expect(bendLight(d, FWD, 0)).toEqual(d);
    expect(bendLight(FWD, FWD, 0.5)).toEqual(FWD);
    expect(bendLight([0, 0, 1], FWD, 0.5)).toEqual([0, 0, 1]);
  });
  it('bunches everything else toward the heading, as light is at that share of its speed', () => {
    // (a light square to the heading is seen ahead of it, at acos(β))
    const side = bendLight([1, 0, 0], FWD, 0.5);
    expect(dot(side, FWD)).toBeCloseTo(0.5, 9);
    expect(Math.hypot(...side)).toBeCloseTo(1, 9);
    for (const d of [unit([0.2, 0.1, -1]), unit([1, 1, 0.4]), unit([-0.3, 0.9, 0.5])]) {
      const seen = bendLight(d, FWD, 0.5);
      expect(dot(seen, FWD)).toBeGreaterThan(dot(d, FWD));
      // (still on the same side of the heading: bent toward it, never past it)
      expect(Math.sign(seen[0])).toBe(Math.sign(d[0]));
      // and bent back again, it is where it was
      bendLight(seen, FWD, -0.5).forEach((x, i) => expect(x).toBeCloseTo(d[i], 9));
    }
  });
  it('colours it bluer and brighter ahead and redder and dimmer round the rim, and not at rest', () => {
    expect(shiftTint(FWD, FWD, 0)).toEqual([1, 1, 1]);
    const ahead = shiftTint(FWD, FWD, 0.5);
    expect(ahead[2]).toBeGreaterThan(ahead[0]);
    expect(ahead[2]).toBeGreaterThan(1);
    const rim = shiftTint([1, 0, 0], FWD, 0.5);
    expect(rim[0]).toBeGreaterThan(rim[2]);
    expect(Math.max(...rim)).toBeLessThan(1);
    // (a little off the heading, untouched: the shift is ahead and at the rim)
    const between = shiftTint(unit([0, Math.sqrt(1 - STAR_SHIFT.ahead ** 2), -STAR_SHIFT.ahead]), FWD, 0.5);
    between.forEach((x) => expect(x).toBeCloseTo(1, 9));
    // (at the top of super speed, and past it, the rim is dim but never below nothing,
    // the heading bright but held: proofs/Proofs/Boost.lean's tint_glow_bounds)
    for (const beta of [0.75, 0.95]) {
      for (const x of shiftTint([0, 0, 1], FWD, beta)) expect(x).toBeGreaterThan(0);
      for (const x of shiftTint(FWD, FWD, beta)) expect(x).toBeLessThanOrEqual(1.9 * 1.6 + 1e-9);
    }
  });
  it('is one pair of uniforms every far material shares, set in the camera’s space', () => {
    const shift = createStarShift();
    const a = { uniforms: { ...shift.uniforms } };
    shift.set(0.4, new THREE.Vector3(0, 0.6, -0.8));
    expect(a.uniforms.uStarBeta.value).toBe(0.4);
    expect(a.uniforms.uStarFwd.value.toArray()).toEqual([0, 0.6, -0.8]);
    // (a heading not ahead of the camera, or none, bends nothing: the camera looks where it goes)
    shift.set(0.4, new THREE.Vector3(0, 0, 1));
    expect(a.uniforms.uStarBeta.value).toBe(0);
    shift.set(0.4, null);
    expect(a.uniforms.uStarBeta.value).toBe(0);
    expect(STAR_SHIFT_GLSL).toContain('vec3 starlit(vec3 v)');
    expect(STAR_SHIFT_GLSL).toContain('vec3 starTint(vec3 v)');
  });
});

describe('the Starlight shift, shared', () => {
  it('points every far material under a group that takes it at the one pair, and leaves the rest', () => {
    const shift = createStarShift();
    const root = new THREE.Group();
    const taker = new THREE.Points(new THREE.BufferGeometry(), new THREE.ShaderMaterial({ uniforms: { uStarBeta: { value: 0 }, uStarFwd: { value: new THREE.Vector3() }, uOther: { value: 1 } } }));
    const other = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.ShaderMaterial({ uniforms: { uOther: { value: 2 } } }));
    const plain = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial());
    root.add(taker, other, plain);
    shift.share(root);
    shift.set(0.3, new THREE.Vector3(0, 0, -1));
    expect(taker.material.uniforms.uStarBeta.value).toBe(0.3);
    expect(taker.material.uniforms.uStarFwd).toBe(shift.uniforms.uStarFwd);
    expect(taker.material.uniforms.uOther.value).toBe(1);
    expect(other.material.uniforms).toEqual({ uOther: { value: 2 } });
    shift.share(null);
  });
  it('says where a far point is seen, as the shaders draw it, for what’s put over it on the page', () => {
    const shift = createStarShift();
    const v = new THREE.Vector3(10, 0, 0);
    expect(shift.seen(v)).toBe(v);
    expect(v.toArray()).toEqual([10, 0, 0]);
    shift.set(0.5, new THREE.Vector3(0, 0, -1));
    shift.seen(v);
    expect(v.length()).toBeCloseTo(10, 9);
    expect(v.z).toBeCloseTo(-5, 9);
    expect(shift.seen(new THREE.Vector3()).length()).toBe(0);
  });
});
