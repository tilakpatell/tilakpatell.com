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

  it('is one draw of lights with three’s own points material, more of them on a stronger level, and frees what it made', () => {
    const root = new THREE.Group();
    const low = createCityTraffic(root, { grid: 150, heights: [400, 500], tier: 'low' });
    const ultra = createCityTraffic(root, { grid: 150, heights: [400, 500], tier: 'ultra' });
    expect(root.children).toEqual([low.mesh, ultra.mesh]);
    expect(low.mesh.isPoints).toBe(true);
    expect(low.mesh.material.isPointsMaterial).toBe(true);
    expect(ultra.mesh.geometry.attributes.position.count).toBeGreaterThan(low.mesh.geometry.attributes.position.count);
    // (true light, added to the frame: the film chain's bloom takes it)
    expect(low.mesh.material.blending).toBe(THREE.AdditiveBlending);
    expect(low.mesh.material.depthWrite).toBe(false);
    low.dispose();
    ultra.dispose();
    expect(root.children).toEqual([]);
  });

  it('keeps every vehicle on a street of the grid, at its lane’s height, within reach of the ship, and moves it with the clock', () => {
    const root = new THREE.Group();
    const traffic = createCityTraffic(root, { grid: 150, heights: [400, 500], tier: 'mid', gain: 2.6 });
    const ship = { x: 1234, y: 450, z: -987 };
    const pos = traffic.mesh.geometry.attributes.position;
    const col = traffic.mesh.geometry.attributes.color;
    traffic.update(ship, 10);
    const first = Array.from(pos.array.slice(0, 3));
    let lit = 0, coming = 0, going = 0;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
      // (on a street: one of its two ground coordinates is a whole number of lots)
      const on = (v) => Math.abs(v / 150 - Math.round(v / 150)) < 1e-6;
      expect(on(x) || on(z)).toBe(true);
      expect(Math.min(Math.abs(y - 400), Math.abs(y - 500))).toBeLessThanOrEqual(15.1);
      expect(Math.max(Math.abs(x - ship.x), Math.abs(z - ship.z))).toBeLessThanOrEqual(LANE.reach + 150 * 8);
      const r = col.getX(i), g = col.getY(i);
      if (r > 0.05) lit++;
      // (a lamp is near white, a tail red)
      if (r > 0.05 && g / r > 0.5) coming++;
      if (r > 0.05 && g / r < 0.3) going++;
    }
    expect(lit).toBeGreaterThan(pos.count * 0.2);
    expect(coming).toBeGreaterThan(0);
    expect(going).toBeGreaterThan(0);
    // (nearer is brighter: the nearest vehicle's light is true HDR, the far ones are in the haze)
    expect(Math.max(...col.array)).toBeGreaterThan(1);
    traffic.update(ship, 11);
    expect(Array.from(pos.array.slice(0, 3))).not.toEqual(first);
    traffic.dispose();
  });
});
