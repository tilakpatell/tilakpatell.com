import * as THREE from 'three';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { clearGLTFCache } from '../../lib/three/gltfCache';
import { GIVE, TEMPER } from './events/temper';
import { ARRIVE, arrived, createLeviathans, pastShip, purrgilBody } from './leviathans';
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

  it('from mid up, asks for Meshy’s purrgil as it’s made, shows none till it’s in, then it in each one’s place, skinned and swimming; the built one on low', async () => {
    const loader = {
      loadAsync: vi.fn(async () => {
        await new Promise((done) => setTimeout(done, 5));
        const scene = new THREE.Group();
        scene.add(new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.2, 1, 1, 1, 8), new THREE.MeshStandardMaterial()));
        return { scene };
      }),
    };
    const parent = new THREE.Group();
    const l = createLeviathans(parent, { tier: 'mid', loader });
    await Promise.resolve();
    expect(loader.loadAsync).toHaveBeenCalledTimes(1); // (asked for now, not at the first pass)
    l.pass(ship, { leviathan: 'purrgil' }, seeded(3), []);
    // (its model not in yet: however long the pod has been passing, none of it is drawn)
    for (let k = 0; k < 40; k++) l.update(0.25, k * 0.25);
    expect(shown(parent)).toHaveLength(0);
    for (let k = 0; k < 20 && !l.pod().model; k++) await new Promise((done) => setTimeout(done, 5));
    expect(l.pod().model).toBe(true);
    let t = 10;
    while (!shown(parent).length && t < 200) l.update(0.1, (t += 0.1));
    const [one] = shown(parent);
    const drawn = one.children.filter((o) => o.isMesh && o.visible);
    expect(drawn).toHaveLength(1);
    expect(drawn[0].geometry.getAttribute('color')).toBeTruthy();
    expect(drawn[0].geometry.getAttribute('uv')).toBeTruthy(); // (its skin)
    expect(drawn[0].material.vertexColors).toBe(true);
    expect(drawn[0].material.map).toBeTruthy();
    expect(drawn[0].geometry.morphAttributes.position).toHaveLength(2); // (its swim)
    const before = [...drawn[0].morphTargetInfluences];
    l.update(0.5, (t += 0.5));
    expect(drawn[0].morphTargetInfluences).not.toEqual(before);
    l.dispose();
    const low = createLeviathans(new THREE.Group(), { tier: 'low', loader });
    low.pass(ship, { leviathan: 'purrgil' }, seeded(3), []);
    expect(loader.loadAsync).toHaveBeenCalledTimes(1);
    low.dispose();
  });

  it('brings each one in out of hyperspace: long and thin at first, easing to its size', () => {
    expect(arrived(0)).toBe(0);
    expect(arrived(ARRIVE.time / 2)).toBeGreaterThan(0.5);
    expect(arrived(ARRIVE.time)).toBe(1);
    const parent = new THREE.Group();
    const l = createLeviathans(parent, { tier: 'low' });
    l.pass(ship, { leviathan: 'purrgil' }, seeded(3), []);
    let t = 0;
    while (!shown(parent).length && t < 120) l.update(0.05, (t += 0.05));
    const [lead] = shown(parent);
    expect(lead.scale.z / lead.scale.x).toBeGreaterThan(2); // (just out: drawn long)
    for (let k = 0; k < 40; k++) l.update(0.05, (t += 0.05));
    expect(lead.scale.z / lead.scale.x).toBeCloseTo(1, 5); // (arrived: its own shape)
    expect(Math.min(...l.pod().arrived.filter((a) => a > 0))).toBeGreaterThan(0);
    l.dispose();
  });

  it('parts round the camera, and the ship just ahead of it, rather than letting it through', () => {
    const parent = new THREE.Group();
    const l = createLeviathans(parent, { tier: 'low' });
    l.pass(ship, { leviathan: 'purrgil' }, seeded(3), []);
    let t = 0;
    while (!shown(parent).length && t < 120) l.update(0.05, (t += 0.05));
    for (let k = 0; k < 40; k++) l.update(0.05, (t += 0.05));
    const [lead] = shown(parent);
    const was = lead.position.clone();
    // (the camera flown right into the lead: a frame of no time, so only the giving way moves it)
    const camera = new THREE.PerspectiveCamera();
    camera.position.copy(was);
    camera.updateMatrixWorld();
    l.update(0, t, camera);
    expect(lead.position.distanceTo(was)).toBeGreaterThanOrEqual(lead.scale.x * GIVE.reach + GIVE.pad - 1e-6);
    // and with the camera gone again it's back on its own way
    l.update(0, t);
    expect(lead.position.distanceTo(was)).toBeLessThan(1e-6);
    l.dispose();
  });

  it('waits for prepare before revealing Purrgil and jumps them out past the lane end', async () => {
    const loader = {
      loadAsync: vi.fn(async () => {
        const scene = new THREE.Group();
        scene.add(new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.2, 1, 1, 1, 8), new THREE.MeshStandardMaterial()));
        return { scene };
      }),
    };
    let finishPrepare;
    const prepare = vi.fn(() => new Promise((r) => (finishPrepare = r)));
    const parent = new THREE.Group();
    const l = createLeviathans(parent, { tier: 'mid', loader, prepare });
    await new Promise((r) => setTimeout(r, 10));
    expect(prepare).toHaveBeenCalledTimes(1);
    l.pass(ship, { leviathan: 'purrgil' }, seeded(3), []);
    l.update(0.5, 0.5);
    expect(shown(parent)).toHaveLength(0);
    finishPrepare();
    await new Promise((r) => setTimeout(r, 10));
    expect(l.pod().model).toBe(true);
    let t = 1;
    while (!shown(parent).length && t < 120) l.update(0.1, (t += 0.1));
    const [lead] = shown(parent);
    expect(lead).toBeTruthy();
    // Advance until lead passes lane end and triggers hyperOut stretch + flash
    let jumpedOut = false;
    for (let i = 0; i < 4000 && l.busy; i++) {
      l.update(0.2, (t += 0.2));
      if (lead.visible && lead.scale.z > lead.scale.x * 1.5 && parent.children.some((c) => c.name === 'a jump’s flash' && c.visible)) {
        jumpedOut = true;
        break;
      }
    }
    expect(jumpedOut).toBe(true);
    l.dispose();
  });

  it('fades the bear out near the end and ramps the Cromulon velocity smoothly from rest', () => {
    const parent = new THREE.Group();
    const l = createLeviathans(parent, { tier: 'low' });
    const bearGroup = parent.children[2];
    expect(l.pass(ship, { leviathan: 'bear' }, seeded(3), [])).toBe('bear');
    let t = 0;
    let peak = 0;
    let shrunk = false;
    for (let i = 0; i < 4000 && l.busy; i++) {
      l.update(0.25, (t += 0.25));
      if (bearGroup.visible) {
        peak = Math.max(peak, bearGroup.scale.x);
        if (peak > 6 && bearGroup.scale.x < peak * 0.5) shrunk = true;
      }
    }
    expect(shrunk).toBe(true);

    const crom = parent.children[1];
    expect(l.pass(ship, { leviathan: 'cromulon' }, seeded(3), [])).toBe('cromulon');
    expect(crom.visible).toBe(false);
    let ct = 0;
    l.update(0.1, (ct += 0.1));
    expect(crom.visible).toBe(true);
    expect(crom.scale.x).toBeLessThan(9 * 0.1);
    while (ct < 8.9) l.update(0.1, (ct += 0.1));
    const atNine = crom.position.clone();
    l.update(0.05, (ct += 0.05));
    const step = crom.position.distanceTo(atNine) / 0.05;
    expect(step).toBeLessThan(0.5);
    l.dispose();
  });
});

