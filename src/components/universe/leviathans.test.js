import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { createLeviathans, pastShip, purrgilBody } from './leviathans';

describe('pastShip', () => {
  // a pod going along +x, the ship at the middle
  const ship = { x: 0, y: 0, z: 0 };
  const dir = [1, 0, 0];

  it('is not past while the lead is still coming, and past once it has gone by', () => {
    expect(pastShip([-30, 0, 20], dir, ship)).toBe(false);
    expect(pastShip([-1, 0, 20], dir, ship)).toBe(false);
    expect(pastShip([12, 0, 20], dir, ship)).toBe(true);
  });

  it('gives it a margin past you before it counts', () => {
    expect(pastShip([4, 0, 0], dir, ship, 6)).toBe(false);
    expect(pastShip([7, 0, 0], dir, ship, 6)).toBe(true);
  });
});

describe('a pass out there', () => {
  it('flies its lane clear of the solids it is given (a generated planet’s, the frame’s)', () => {
    const seeded = (seed = 1) => () => {
      seed = (seed * 16807) % 2147483647;
      return seed / 2147483647;
    };
    const ship = { x: 2000, y: 100, z: -1500, heading: 2.2, speed: 0 };
    const planet = { id: 'planet', at: [ship.x, ship.y - 4000, ship.z], r: 4100 };
    for (const leviathan of ['purrgil', 'bear']) {
      const l = createLeviathans(new THREE.Group(), { small: true });
      expect(l.pass(ship, { leviathan }, seeded(3), [planet]), leviathan).toBe(null);
      expect(l.pass(ship, { leviathan }, seeded(3), []), leviathan).toBe(leviathan);
      l.dispose?.();
    }
  });
});

describe('a purrgil’s body, merged', () => {
  it('is the pod purrgil’s parts less its eyes, in two geometries, and the pod still has eleven meshes in three materials', () => {
    const parent = new THREE.Group();
    const l = createLeviathans(parent);
    const one = parent.children[0].children[0];
    const meshes = one.children.filter((o) => o.isMesh);
    expect(meshes).toHaveLength(11);
    expect(new Set(meshes.map((m) => m.material)).size).toBe(3);
    one.updateMatrixWorld(true);
    const box = new THREE.Box3();
    const counted = { back: 0, belly: 0 };
    const colours = {};
    for (const m of meshes) {
      if (m.material.isMeshBasicMaterial) continue; // (the eyes)
      box.expandByObject(m, true);
      const which = m.material.color.getHexString() === '4a3f8a' ? 'back' : 'belly';
      counted[which] += m.geometry.index ? m.geometry.index.count : m.geometry.attributes.position.count;
      colours[which] = `#${m.material.color.getHexString()}`;
    }
    const body = purrgilBody();
    expect(body.colours).toEqual(colours);
    expect(body.back.attributes.position.count).toBe(counted.back);
    expect(body.belly.attributes.position.count).toBe(counted.belly);
    body.back.computeBoundingBox();
    body.belly.computeBoundingBox();
    const merged = body.back.boundingBox.clone().union(body.belly.boundingBox);
    for (const k of ['x', 'y', 'z']) {
      expect(merged.min[k]).toBeCloseTo(box.min[k], 6);
      expect(merged.max[k]).toBeCloseTo(box.max[k], 6);
    }
    // (a phone's, coarser)
    const small = purrgilBody({ small: true });
    expect(small.back.attributes.position.count).toBeLessThan(body.back.attributes.position.count);
    expect(small.belly.attributes.position.count).toBeLessThan(body.belly.attributes.position.count);
    l.dispose();
  });
});
