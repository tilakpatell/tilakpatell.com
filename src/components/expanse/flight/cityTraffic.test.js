import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { LANE, createCityTraffic, lanesOf } from './cityTraffic';

describe('a city’s air traffic', () => {
  it('lays its lanes at the heights given, both ways along both of the grid’s streets, the same every time', () => {
    const lanes = lanesOf({ heights: [400, 600], seed: 7, each: 8 });
    expect(lanes).toHaveLength(16);
    expect(lanesOf({ heights: [400, 600], seed: 7, each: 8 })).toEqual(lanes);
    expect(new Set(lanes.map((l) => l.axis))).toEqual(new Set([0, 1]));
    expect(new Set(lanes.map((l) => l.sign))).toEqual(new Set([1, -1]));
    for (const l of lanes) {
      expect(Math.min(Math.abs(l.y - 400), Math.abs(l.y - 600))).toBeLessThanOrEqual(12);
      expect(l.speed).toBeGreaterThanOrEqual(LANE.speed[0]);
      expect(l.speed).toBeLessThanOrEqual(LANE.speed[1]);
    }
    // (no two lanes share a street, a height and an axis)
    expect(new Set(lanes.map((l) => `${l.axis}|${l.k}|${Math.round(l.y / 50)}`)).size).toBe(lanes.length);
  });

  it('is one draw of lights that follows the ship and the clock, more of them on a stronger level, and frees what it made', () => {
    const root = new THREE.Group();
    const low = createCityTraffic(root, { grid: 150, heights: [400, 500], tier: 'low' });
    const ultra = createCityTraffic(root, { grid: 150, heights: [400, 500], tier: 'ultra' });
    expect(root.children).toEqual([low.mesh, ultra.mesh]);
    expect(low.mesh.isPoints).toBe(true);
    expect(ultra.mesh.geometry.attributes.aLane.count).toBeGreaterThan(low.mesh.geometry.attributes.aLane.count);
    // (true light, added to the frame: the film chain's bloom takes it)
    expect(low.mesh.material.blending).toBe(THREE.AdditiveBlending);
    expect(low.mesh.material.depthWrite).toBe(false);
    low.update({ x: 1200, y: 500, z: -300 }, 12.5);
    expect(low.mesh.material.uniforms.uShip.value.toArray()).toEqual([1200, 500, -300]);
    expect(low.mesh.material.uniforms.uTime.value).toBe(12.5);
    expect(low.mesh.material.uniforms.uGrid.value).toBe(150);
    low.dispose();
    ultra.dispose();
    expect(root.children).toEqual([]);
  });
});
