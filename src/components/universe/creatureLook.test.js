import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { SWIM, TONE, WRAP, creatureMaterial, paint, skin, skinPixels, swim, swimAt } from './creatureLook';

// a body 1 long along z, its nose at −z, as meshyProps.js fits a creature
const body = () => new THREE.CapsuleGeometry(0.12, 0.76, 6, 16).rotateX(Math.PI / 2);
// a ray: wide along x, flat
const wings = () => new THREE.BoxGeometry(1, 0.04, 0.6, 16, 1, 8);

describe('a creature’s skin', () => {
  it('wraps a body nose to tail and back to belly, the same on both sides', () => {
    const g = skin(paint(body(), 'purrgil'), 'purrgil');
    const uv = g.getAttribute('uv');
    const pos = g.getAttribute('position');
    let nose = null;
    let tail = null;
    for (let i = 0; i < uv.count; i++) {
      const [u, v] = [uv.getX(i), uv.getY(i)];
      expect(u).toBeGreaterThanOrEqual(0);
      expect(u).toBeLessThanOrEqual(1);
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThanOrEqual(1);
      if (!nose || pos.getZ(i) < nose.z) nose = { z: pos.getZ(i), u };
      if (!tail || pos.getZ(i) > tail.z) tail = { z: pos.getZ(i), u };
      // (the back is near 0, the belly near 1)
      if (pos.getY(i) > 0.11) expect(v).toBeLessThan(0.25);
      if (pos.getY(i) < -0.11) expect(v).toBeGreaterThan(0.75);
    }
    expect(nose.u).toBeCloseTo(0, 5);
    expect(tail.u).toBeCloseTo(1, 5);
  });

  it('marks the purrgil with glowing spots along its flanks, not its back or its belly', () => {
    const { glow } = skinPixels('purrgil');
    const H = 128;
    const W = 256;
    // (the share of each band lit past half: the spots)
    const lit = (v0, v1) => {
      let on = 0;
      let n = 0;
      for (let y = Math.floor(v0 * H); y < v1 * H; y++)
        for (let x = 0; x < W; x++) {
          if (glow[(y * W + x) * 4] > 128) on++;
          n++;
        }
      return on / n;
    };
    expect(lit(0.3, 0.55)).toBeGreaterThan(0.03);
    expect(lit(0, 0.15)).toBeLessThan(lit(0.3, 0.55) / 4);
    expect(lit(0.8, 1)).toBeLessThan(lit(0.3, 0.55) / 4);
  });

  it('lays its maps on a painted creature’s material, lifted so a mean tone is as painted', () => {
    const m = creatureMaterial('purrgil');
    expect(m.vertexColors).toBe(true);
    expect(m.map && m.normalMap && m.roughnessMap && m.emissiveMap).toBeTruthy();
    expect(m.color.r).toBeCloseTo(TONE, 6);
    expect(creatureMaterial('purrgil', { skin: false }).map).toBe(null);
    // (a kind with no skin of its own keeps the paint alone)
    expect(creatureMaterial('whale').map).toBe(null);
    for (const kind of Object.keys(WRAP)) expect(skinPixels(kind), kind).toBeTruthy();
  });
});

describe('a creature’s swim', () => {
  it('is a wave travelling down the body: the tail swings most, the nose least', () => {
    const g = swim(body(), 'purrgil');
    const [a, b] = g.morphAttributes.position;
    expect(g.morphTargetsRelative).toBe(true);
    const pos = g.getAttribute('position');
    let nose = 0;
    let tail = 0;
    for (let i = 0; i < pos.count; i++) {
      const lift = Math.hypot(a.getY(i), b.getY(i)); // (how far it swings, whatever the phase)
      if (pos.getZ(i) < -0.45) nose = Math.max(nose, lift);
      if (pos.getZ(i) > 0.45) tail = Math.max(tail, lift);
    }
    expect(tail).toBeGreaterThan(nose * 4);
    expect(tail).toBeCloseTo(SWIM.purrgil.amount, 2);
  });

  it('weights its two targets by the cosine and the sine of its beat, so a point moves as sin(ks − ωt)', () => {
    const g = swim(body(), 'purrgil');
    const [a, b] = g.morphAttributes.position;
    const w = swimAt('purrgil', 0.7, 0.3);
    const i = 5;
    const moved = a.getY(i) * w[0] + b.getY(i) * w[1];
    const z = g.getAttribute('position').getZ(i);
    const at = body(); // (its length at rest: the bounds swim() kept take in the stroke)
    at.computeBoundingBox();
    const s = (z - at.boundingBox.min.z) / (at.boundingBox.max.z - at.boundingBox.min.z);
    const f = Math.hypot(a.getY(i), b.getY(i));
    const omega = (2 * Math.PI) / SWIM.purrgil.beat;
    expect(moved).toBeCloseTo(f * Math.sin(2 * Math.PI * s - (omega * 0.7 + 0.3)), 6);
    expect(w[0] ** 2 + w[1] ** 2).toBeCloseTo(1, 9);
    expect(swimAt('nobody', 3)).toEqual([0, 0]);
  });

  it('ripples a ray’s wings out to their tips, its spine still', () => {
    const g = swim(wings(), 'ray');
    const [a, b] = g.morphAttributes.position;
    const pos = g.getAttribute('position');
    for (let i = 0; i < pos.count; i++) {
      const lift = Math.hypot(a.getY(i), b.getY(i));
      if (Math.abs(pos.getX(i)) < 0.01) expect(lift).toBeLessThan(1e-6);
      if (Math.abs(pos.getX(i)) > 0.49) expect(lift).toBeGreaterThan(0.05);
    }
  });

  it('keeps its bounds round the whole stroke, and leaves a kind that doesn’t swim as it was', () => {
    const g = swim(body(), 'purrgil');
    expect(g.boundingSphere.radius).toBeGreaterThan(0.5);
    const still = body();
    expect(swim(still, 'nobody').morphAttributes.position).toBeUndefined();
  });
});
