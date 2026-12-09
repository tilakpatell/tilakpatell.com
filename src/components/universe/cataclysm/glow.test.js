import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { createRibbon, createRocks, rockGeometry } from './glow';

describe('the rock a broken world throws', () => {
  it('is the house stone, round: its corners shared, 1,280 faces from mid up, 500 on the low tier', () => {
    const mid = rockGeometry('mid');
    expect(mid.index).not.toBeNull();
    expect(mid.index.count / 3).toBe(1280);
    expect(rockGeometry('low').index.count / 3).toBe(500);
    expect(rockGeometry('high')).toBe(mid);
    // (a unit across, near enough: the callers size it by its radius times two)
    mid.computeBoundingSphere();
    expect(mid.boundingSphere.radius).toBeGreaterThan(0.4);
    expect(mid.boundingSphere.radius).toBeLessThan(0.75);
    expect(mid.getAttribute('aGrain')).toBeTruthy();
  });

  it('gives each rock its own heat and seed, all hidden till placed, the low tier without the finer relief', () => {
    const rocks = createRocks(12, { tier: 'mid' });
    expect(rocks.mesh.count).toBe(12);
    expect(rocks.heat.array.length).toBe(12);
    const seeds = rocks.mesh.geometry.getAttribute('aSeed').array;
    expect(new Set(seeds).size).toBe(12);
    const m = new THREE.Matrix4();
    const s = new THREE.Vector3();
    for (let i = 0; i < 12; i++) {
      rocks.mesh.getMatrixAt(i, m);
      s.setFromMatrixScale(m);
      expect(s.length()).toBe(0);
    }
    expect(rocks.material.uniforms.uBump.value).toBeGreaterThan(0);
    expect(createRocks(2, { tier: 'low' }).material.uniforms.uBump.value).toBe(0);
    // (its own copy of the stone: the shared one keeps no heat)
    expect(rockGeometry('mid').getAttribute('aHeat')).toBeUndefined();
    rocks.dispose();
  });
});

describe('a ribbon', () => {
  it('lays a strip along its points, turned square to the eye, as wide as asked', () => {
    const ribbon = createRibbon(3, new THREE.MeshBasicMaterial());
    ribbon.set(
      [
        [0, 0, 0],
        [1, 0, 0],
        [2, 0, 0],
      ],
      () => 0.5,
      new THREE.Vector3(1, 0, 10),
    );
    const p = ribbon.mesh.geometry.getAttribute('position').array;
    // (the line runs along x and the eye is up z, so the strip opens along y)
    expect(Math.abs(p[1])).toBeCloseTo(0.5);
    expect(p[4]).toBeCloseTo(-p[1]);
    expect(p[0]).toBeCloseTo(0);
    expect(p[2]).toBeCloseTo(0);
    ribbon.dispose();
  });
});
