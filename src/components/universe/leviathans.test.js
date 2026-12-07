import * as THREE from 'three';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { clearGLTFCache } from '../../lib/three/gltfCache';
import { TEMPER } from './events/temper';
import { createLeviathans, pastShip, purrgilBody } from './leviathans';
import { clearProps } from './meshyProps';

afterEach(() => {
  clearGLTFCache();
  clearProps();
});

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

describe('a pod of purrgil, shot at', () => {
  const seeded = (seed = 1) => () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  const ship = { x: 2000, y: 100, z: -1500, heading: 2.2, speed: 0 };
  const shown = (parent) => parent.children[0].children.filter((g) => g.visible);

  it('jumps into hyperspace one after another, each lunging ahead and gone: and the pass is over', () => {
    const parent = new THREE.Group();
    const l = createLeviathans(parent, { tier: 'low' });
    expect(l.pass(ship, { leviathan: 'purrgil' }, seeded(3), [])).toBe('purrgil');
    let t = 0;
    while (!shown(parent).length && t < 120) {
      l.update(0.25, (t += 0.25));
    }
    const [lead] = shown(parent);
    const at = lead.position.clone();
    // (a bolt past them all: nothing; one through the lead: a hit, and they jump)
    expect(l.hit(at.clone().addScalar(500), at.clone().addScalar(600))).toBe(false);
    l.update(0.1, (t += 0.1));
    expect(l.pod().mood.jumpAt).toBe(null);
    const now = lead.position;
    expect(l.hit(now.clone().add(new THREE.Vector3(0, 50, 0)), now.clone().add(new THREE.Vector3(0, -50, 0)))).toBe(true);
    l.update(0.1, (t += 0.1));
    const { n, mood } = l.pod();
    expect(mood.jumpAt).not.toBe(null);
    // (half way into its blink, the lead is smaller and further on than its lane has it)
    l.update(TEMPER.jumper.blink / 2, (t += TEMPER.jumper.blink / 2));
    expect(lead.scale.x).toBeLessThan(6);
    for (let k = 0; k < 40 && l.busy; k++) l.update(0.25, (t += 0.25));
    expect(t).toBeLessThan(TEMPER.jumper.gap * n + 20);
    expect(l.busy).toBe(false);
    expect(l.pod()).toBe(null);
    expect(shown(parent)).toHaveLength(0);
    l.dispose();
  });

  it('from mid up, is Meshy’s purrgil in each one’s place, the built parts hidden; the built one on low', async () => {
    const loader = {
      loadAsync: vi.fn(async () => {
        const scene = new THREE.Group();
        scene.add(new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.2, 1), new THREE.MeshStandardMaterial()));
        return { scene };
      }),
    };
    const parent = new THREE.Group();
    const l = createLeviathans(parent, { tier: 'mid', loader });
    expect(loader.loadAsync).not.toHaveBeenCalled(); // (nothing asked for till a pod passes)
    l.pass(ship, { leviathan: 'purrgil' }, seeded(3), []);
    for (let k = 0; k < 10; k++) await new Promise((done) => setTimeout(done, 0));
    expect(l.pod().model).toBe(true);
    const one = parent.children[0].children[0];
    const drawn = one.children.filter((o) => o.isMesh && o.visible);
    expect(drawn).toHaveLength(1);
    expect(drawn[0].geometry.getAttribute('color')).toBeTruthy();
    expect(drawn[0].material.vertexColors).toBe(true);
    l.dispose();
    const low = createLeviathans(new THREE.Group(), { tier: 'low', loader });
    low.pass(ship, { leviathan: 'purrgil' }, seeded(3), []);
    expect(loader.loadAsync).toHaveBeenCalledTimes(1);
    low.dispose();
  });
});
