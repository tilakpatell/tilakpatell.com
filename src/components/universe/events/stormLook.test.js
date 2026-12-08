import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { FRONT, createStormLook, flickerAt, strikeOf } from './stormLook';

// The ion storm front's look: sheets of gas in one draw, torn at the edge,
// and a strike now and then that lights the gas round its bolt and goes.

const seq = (...xs) => {
  let i = 0;
  return () => (i < xs.length ? xs[i++] : 0.99);
};
const FRONT_ROW = { at: [100, 20, -300], n: [1, 0, 0], along: [0, 0, -1], width: 3000, depth: 240 };

describe('a strike’s flicker', () => {
  it('is dark before and after it, its brightest at its first flicker, and comes back twice', () => {
    expect(flickerAt(-0.01)).toBe(0);
    expect(flickerAt(FRONT.strike + 0.01)).toBe(0);
    expect(flickerAt(Number.NaN)).toBe(0);
    expect(flickerAt(0)).toBe(1);
    let peak = 0;
    for (let s = 0; s <= FRONT.strike; s += 0.005) peak = Math.max(peak, flickerAt(s));
    expect(peak).toBe(1);
    // (it dies away, then flares again)
    expect(flickerAt(0.1)).toBeLessThan(0.3);
    expect(flickerAt(0.22)).toBeGreaterThan(flickerAt(0.2));
  });
});

describe('where a strike lands', () => {
  it('is well inside the square the storm acts in, on one of the sheets, its bolt a share of the sheet', () => {
    const r = seq();
    for (const rand of [() => 0, () => 0.999, r, Math.random]) {
      const s = strikeOf(rand);
      const inside = (0.5 / FRONT.spread) * 0.7;
      expect(Math.abs(s.x)).toBeLessThanOrEqual(inside);
      expect(Math.abs(s.y)).toBeLessThanOrEqual(inside);
      expect(Number.isInteger(Math.round(s.sheet * (FRONT.layers - 1) * 1e6) / 1e6)).toBe(true);
      expect(s.sheet).toBeGreaterThanOrEqual(0);
      expect(s.sheet).toBeLessThanOrEqual(1);
      expect(s.reach).toBeGreaterThanOrEqual(FRONT.reach * 0.7);
      expect(s.reach).toBeLessThanOrEqual(FRONT.reach * 1.3);
    }
  });
});

describe('the front’s look', () => {
  it('is nothing till it’s shown, then one mesh and one draw: its sheets across the slab’s depth, wider than its square', () => {
    const look = createStormLook();
    expect(look.mesh).toBeNull();
    look.show(FRONT_ROW);
    const m = look.mesh;
    expect(m).toBeInstanceOf(THREE.Mesh);
    expect(Array.isArray(m.material)).toBe(false);
    expect(m.material.blending).toBe(THREE.AdditiveBlending);
    expect(m.material.depthWrite).toBe(false);
    expect(m.geometry.groups).toHaveLength(0);
    expect(m.geometry.index.count).toBe(FRONT.layers * 6);
    m.geometry.computeBoundingBox();
    const size = m.geometry.boundingBox.getSize(new THREE.Vector3());
    expect(size.x).toBeCloseTo(3000 * FRONT.spread, 6);
    expect(size.y).toBeCloseTo(3000 * FRONT.spread, 6);
    expect(size.z).toBeCloseTo(240, 6);
    expect(m.visible).toBe(true);
    expect(m.name).toBe('ion storm front');
  });

  it('turns its sheets to the front: across the ship’s way, moving along its normal, at its middle', () => {
    const look = createStormLook();
    look.show(FRONT_ROW);
    const m = look.mesh;
    m.updateMatrixWorld(true);
    const x = new THREE.Vector3(1, 0, 0).applyQuaternion(m.quaternion);
    const z = new THREE.Vector3(0, 0, 1).applyQuaternion(m.quaternion);
    expect(x.toArray().map((v) => Math.round(v * 1e6) / 1e6)).toEqual([0, 0, -1]);
    expect(z.toArray().map((v) => Math.round(v * 1e6) / 1e6)).toEqual([1, 0, 0]);
    expect(m.position.toArray()).toEqual(FRONT_ROW.at);
    look.place([1, 2, 3]);
    expect(m.position.toArray()).toEqual([1, 2, 3]);
  });

  it('strikes now and then: the strike lit, then dark again once it’s done', () => {
    const look = createStormLook();
    look.show(FRONT_ROW);
    const u = look.mesh.material.uniforms;
    look.step(0.016, 2, () => 0.99); // (no strike this frame)
    expect(look.strike).toBeNull();
    expect(u.uTime.value).toBe(2);
    look.step(0.016, 2.016, seq(0, 0.5, 0.5, 0.4, 0.3, 0.5, 0.2));
    expect(look.strike).not.toBeNull();
    expect(u.uStrike.value.w).toBe(1);
    let t = 2.016;
    for (let i = 0; i < 40; i++) look.step(0.016, (t += 0.016), () => 0.99);
    expect(look.strike).toBeNull();
    expect(u.uStrike.value.w).toBe(0);
  });

  it('holds still and never strikes for a visitor who asks for less motion', () => {
    const look = createStormLook({ reduced: true });
    look.show(FRONT_ROW);
    const u = look.mesh.material.uniforms;
    look.step(0.016, 5, () => 0);
    expect(look.strike).toBeNull();
    expect(u.uTime.value).toBe(0);
    expect(u.uStrike.value.w).toBe(0);
  });

  it('is hidden, its strike put out, and let go', () => {
    const look = createStormLook();
    look.show(FRONT_ROW);
    look.step(0.016, 1, seq(0, 0.5, 0.5, 0.4, 0.3, 0.5, 0.2));
    look.hide();
    expect(look.mesh.visible).toBe(false);
    expect(look.strike).toBeNull();
    expect(look.mesh.material.uniforms.uStrike.value.w).toBe(0);
    const group = new THREE.Group();
    group.add(look.mesh);
    look.dispose();
    expect(group.children).toHaveLength(0);
    expect(look.mesh).toBeNull();
  });
});
