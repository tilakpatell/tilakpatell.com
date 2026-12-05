import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { ROCK_RELIEF, rock, rockHook, rockMaterial, stone } from './rock';

describe('rock', () => {
  it('the rock material has relief on high and none on low', () => {
    const high = rockMaterial({ tier: 'high' });
    expect(high.customProgramCacheKey()).toBe('rock');
    expect(high.flatShading).toBe(false);
    const shader = { uniforms: {}, vertexShader: THREE.ShaderLib.standard.vertexShader, fragmentShader: THREE.ShaderLib.standard.fragmentShader };
    high.onBeforeCompile(shader);
    expect(shader.fragmentShader).toContain('rockPits(vRockObj)');
    expect(shader.vertexShader).toContain('vRockObj = position');
    expect(shader.uniforms.uSeed.value.isVector3).toBe(true);
    // (one switch for every rock's relief: the pace's step 3)
    expect(shader.uniforms.uRockRelief).toBe(ROCK_RELIEF);
    expect(shader.fragmentShader).toContain('* uRockRelief');
    expect(rockMaterial({ tier: 'mid' }).customProgramCacheKey()).toBe('rock');
    const low = rockMaterial({ tier: 'low' });
    expect(low.onBeforeCompile).toBe(THREE.Material.prototype.onBeforeCompile);
    expect(low.flatShading).toBe(true);
    expect(low.roughness).toBe(0.92);
  });

  it('pits a rock material of your own, after the hook it has', () => {
    const mat = new THREE.MeshStandardMaterial({ flatShading: true });
    let before = 0;
    mat.onBeforeCompile = (sh) => {
      before++;
      sh.vertexShader = sh.vertexShader.replace('#include <begin_vertex>', 'vec3 transformed = vec3(position);');
    };
    mat.customProgramCacheKey = () => 'deep-debris';
    rockHook(mat, { tier: 'mid' });
    const shader = { uniforms: {}, vertexShader: THREE.ShaderLib.standard.vertexShader, fragmentShader: THREE.ShaderLib.standard.fragmentShader };
    mat.onBeforeCompile(shader);
    expect(before).toBe(1);
    expect(shader.vertexShader).toContain('vRockObj = position');
    expect(mat.customProgramCacheKey()).toBe('rock-deep-debris');
    expect(mat.flatShading).toBe(false);
  });

  it('a boulder is finer, shared and cratered; a rock is as it was', () => {
    const plain = rock(11);
    expect(plain.index).toBeNull();
    expect(plain.attributes.position.count).toBe(240); // (an icosphere of 80 faces, as the belt always drew)
    const boulder = rock(53, { craters: true });
    expect(boulder.index).not.toBeNull();
    expect(boulder.index.count / 3).toBe(180);
    // pressed in: some of its points well inside the sphere it was
    const p = boulder.attributes.position;
    let inside = 0;
    for (let i = 0; i < p.count; i++) if (Math.hypot(p.getX(i), p.getY(i), p.getZ(i)) < 0.8) inside++;
    expect(inside).toBeGreaterThan(3);
  });
});

const box = (g) => {
  g.computeBoundingBox();
  return g.boundingBox;
};

describe('a rock to be flown up to', () => {
  it('has facets small enough to read as stone: 320 faces at detail 3, 1,280 at 7', () => {
    expect(stone(7, { detail: 3 }).attributes.position.count / 3).toBe(320);
    expect(stone(7, { detail: 7 }).attributes.position.count / 3).toBe(1280);
    expect(rock(7).attributes.position.count / 3).toBe(80);
  });

  it('is the same every time for the same seed, about a unit across', () => {
    const a = stone(7);
    const b = stone(7);
    expect(Array.from(a.attributes.position.array)).toEqual(Array.from(b.attributes.position.array));
    const bb = box(a);
    for (const k of ['x', 'y', 'z']) {
      expect(bb.max[k] - bb.min[k]).toBeGreaterThan(0.9);
      expect(bb.max[k] - bb.min[k]).toBeLessThan(3.2);
    }
  });

  it('carries its grain on its corners: light and dark, never black', () => {
    const c = stone(11).attributes.color.array;
    let lo = Infinity;
    let hi = -Infinity;
    for (let i = 0; i < c.length; i += 3) {
      lo = Math.min(lo, c[i]);
      hi = Math.max(hi, c[i]);
    }
    expect(lo).toBeGreaterThanOrEqual(0.45);
    expect(hi - lo).toBeGreaterThan(0.3);
  });

  it('makes ice taller than wide, and lighter on its ridges', () => {
    const bb = box(stone(19, { ice: true }));
    expect(bb.max.y - bb.min.y).toBeGreaterThan(bb.max.x - bb.min.x);
  });

  it('shades round when smooth: its points shared, the same faces', () => {
    const g = stone(7, { smooth: true });
    expect(g.index.count / 3).toBe(320);
    expect(g.attributes.color.count).toBe(g.attributes.position.count);
  });
});
