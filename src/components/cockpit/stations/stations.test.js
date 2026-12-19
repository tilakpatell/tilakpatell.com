import * as THREE from 'three';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { MOUNTS } from '../../../lib/flight/turret';
import { HULL, TURRET, WELL, wellPlates } from './falcon';
import { STATIONS, buildStation } from './index';
import { PANE } from './parts';

// (no DOM here: a canvas whose 2D context takes every call and gives back
// something that takes more, enough for the kit's painted textures)
const fakeCanvas = () => {
  const ctx = new Proxy(() => ctx, {
    get: (_, key) => (key === 'getImageData' || key === 'createImageData' ? () => ({ data: new Uint8ClampedArray(4 * 512 * 512), width: 512, height: 512 }) : key === 'measureText' ? () => ({ width: 10 }) : ctx),
    set: () => true,
    apply: () => ctx,
  });
  return { width: 0, height: 0, style: {}, getContext: () => ctx, addEventListener() {} };
};
let had;
beforeAll(() => {
  had = globalThis.document;
  globalThis.document = { createElement: () => fakeCanvas(), createElementNS: () => fakeCanvas() };
});
afterAll(() => {
  globalThis.document = had;
});

const count = (root) => {
  let draws = 0;
  let tris = 0;
  root.traverse((o) => {
    if (!o.isMesh && !o.isSprite) return;
    draws += 1;
    const g = o.geometry;
    if (!g) return;
    const n = g.index ? g.index.count / 3 : g.attributes.position.count / 3;
    tris += n * (o.isInstancedMesh ? o.count : 1);
  });
  return { draws, tris };
};

describe('the gun stations', () => {
  it('has one for each ship with a turret', () => {
    expect(Object.keys(STATIONS).sort()).toEqual(Object.keys(MOUNTS).sort());
  });
  it('has none for a ship without one', async () => {
    expect(await buildStation('nothing')).toBeNull();
  });
  for (const kind of Object.keys(STATIONS)) {
    describe(kind, () => {
      it('builds within a cockpit’s budget (the design’s A4: under 150 draws and 150,000 triangles on high)', async () => {
        const s = await buildStation(kind, { tier: 'high' });
        const { draws, tris } = count(s.inside);
        expect(draws).toBeGreaterThan(10);
        expect(draws).toBeLessThan(150);
        expect(tris).toBeLessThan(150000);
        s.dispose();
      });
      it('turns with the aim and keeps the eye in the turning part', async () => {
        const s = await buildStation(kind, { tier: 'mid' });
        expect(s.kind).toBe(kind);
        expect(s.eye).toHaveLength(3);
        expect(s.turn.parent).toBe(s.inside);
        const m = MOUNTS[kind];
        for (const p of m.arc.pitch) {
          s.update(1 / 60, 1, { aim: { y: 1.2, p }, heat: 0.5, firing: 1, read: { heat: 0.5, yaw: 1.2, pitch: p, target: { name: 'Hunter', range: 120 } } });
          expect(s.turn.rotation.y).toBeCloseTo(1.2, 9);
        }
        s.dispose();
      });
      it('is lit by the cabin rig, the lamps capped by the tier', async () => {
        const low = await buildStation(kind, { tier: 'low' });
        const ultra = await buildStation(kind, { tier: 'ultra' });
        expect(low.rig.lamps.length).toBeLessThanOrEqual(1);
        expect(ultra.rig.lamps.length).toBeGreaterThanOrEqual(low.rig.lamps.length);
        const state = ultra.rig.apply({ key: { dir: [0, 1, -0.5], colour: [1, 0.95, 0.9], intensity: 2 }, fill: { dir: [0, -1, 0], colour: [0.3, 0.4, 0.6], intensity: 0.4 }, shield: 20, t: 0.4, dt: 1 / 60 });
        expect(state.alarm).toBeGreaterThan(0);
        expect(ultra.rig.group.children.some((c) => c instanceof THREE.DirectionalLight)).toBe(true);
        low.dispose();
        ultra.dispose();
      });
    });
  }
});

// (a glTF with the turret file's nodes, each a box where the file has a mesh)
const box = (name, material = new THREE.MeshStandardMaterial({ name })) => Object.assign(new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 0.1), material), { name });
function fakeTurret() {
  const scene = new THREE.Group();
  for (const n of ['canopy_frame', 'console_left', 'console_left_conduits', 'console_right', 'console_right_conduits', 'turret_drum', 'sight_arm']) scene.add(box(n));
  const grips = Object.assign(new THREE.Group(), { name: 'grips' });
  grips.position.set(0, -0.32, -0.5);
  grips.add(box('grips_body'));
  const mount = Object.assign(new THREE.Group(), { name: 'sight_mount' });
  mount.position.set(0.3, -0.33, -0.58);
  mount.add(box('sight_housing'));
  const yoke = Object.assign(new THREE.Group(), { name: 'yoke' });
  yoke.position.set(0, 0.62, 0.1);
  const muzzle = new THREE.MeshStandardMaterial({ name: 'HeatBluedMuzzle' });
  for (const [n, x] of [['barrel_left', -0.62], ['barrel_right', 0.62]]) {
    const b = box(n, muzzle);
    b.position.x = x;
    yoke.add(b);
  }
  yoke.add(box('yoke_housing'));
  scene.add(grips, mount, yoke);
  return { scene };
}
// (a hull of three plates in the file's frame: one on the deck ahead, one the
// file's own gun over the turret's middle, one under the rim)
function fakeHull() {
  const scene = new THREE.Group();
  const plate = (pts) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pts.flat(), 3));
    g.setIndex([0, 1, 2]);
    return new THREE.Mesh(g, new THREE.MeshStandardMaterial({ name: 'Main_Shader1', map: new THREE.Texture() }));
  };
  scene.add(plate([[0, 2, 6], [1, 2, 6], [0, 2, 7]]), plate([[0, 2.5, -3.4], [0.2, 2.5, -3.4], [0, 2.5, -3]]), plate([[0, -1, 0], [1, -1, 0], [0, -1, 1]]));
  return { scene };
}

describe('the Falcon’s well, modelled in Blender', () => {
  const load = async (url) => (url === TURRET ? fakeTurret() : url === HULL ? fakeHull() : null);

  it('mounts the turret’s file in the turning part and wires its moving parts', async () => {
    const s = await buildStation('falcon', { tier: 'high', load });
    expect(s.modelled).toBe(true);
    for (const n of ['canopy_frame', 'turret_drum', 'console_left', 'grips', 'sight_mount', 'yoke']) expect(s.turn.getObjectByName(n), n).toBeTruthy();
    const yoke = s.turn.getObjectByName('yoke');
    const left = s.turn.getObjectByName('barrel_left');
    const grips = s.turn.getObjectByName('grips');
    // (the live sight lies on the mount's bezel, facing its +y: the eye)
    const screen = s.turn.getObjectByName('sight_mount').children.find((c) => c.material?.isMeshBasicMaterial);
    expect(screen).toBeTruthy();
    s.update(1 / 60, 0.04, { aim: { y: 0.7, p: 0.3 }, heat: 0.5, firing: 1, read: null });
    expect(s.turn.rotation.y).toBeCloseTo(0.7, 9);
    expect(yoke.rotation.x).toBeCloseTo(0.3, 9);
    expect(left.position.z).toBeGreaterThan(0);
    expect(grips.rotation.x).toBeLessThan(0);
    // (the muzzles glow with the heat, on a copy of their own: the cached file’s is untouched)
    expect(left.material.emissiveIntensity).toBeCloseTo(0.8, 6);
    s.update(1 / 60, 1, { aim: { y: 0, p: 0 }, heat: 0, firing: 0, read: null });
    expect(left.position.z).toBeCloseTo(0, 9);
    s.dispose();
  });

  it('stands the hull the map flies under the well, its own guns and its underside cut away', async () => {
    const s = await buildStation('falcon', { tier: 'high', load });
    expect(s.hull).toBeTruthy();
    expect(s.hull.parent).toBe(s.inside);
    expect(s.turn.getObjectByName('hull')).toBeUndefined();
    expect(s.hull.children).toHaveLength(1);
    // (the deck plate 9.4 m ahead of the pivot, in the file's nose +z: ahead is −z here, under the eye)
    const p = new THREE.Box3().setFromObject(s.hull).getCenter(new THREE.Vector3());
    expect(p.z).toBeLessThan(-9);
    expect(p.y).toBeCloseTo(2 - WELL.y, 1);
    expect(s.hull.children[0].material.map).toBeTruthy();
    s.dispose();
  });

  it('cuts the file’s turret and what is under the rim, and keeps the deck round it', () => {
    expect(wellPlates(0, 2.5 - WELL.y, 0) & 1).toBe(1);
    expect(wellPlates(3, 2.05 - WELL.y, 0)).toBe(0);
    expect(wellPlates(0.5, 2.05 - WELL.y, 0)).toBe(0);
    expect(wellPlates(8, -1 - WELL.y, 0) & 2).toBe(2);
  });

  it('is built in code still when the turret’s file never comes, and stands nothing in for the hull', async () => {
    const s = await buildStation('falcon', { tier: 'mid', load: async () => null });
    expect(s.modelled).toBe(false);
    expect(s.hull).toBeNull();
    expect(count(s.inside).draws).toBeGreaterThan(10);
    s.dispose();
  });

  it('looks through clear glass: a faint rim, no milky wash', () => {
    expect(PANE.opacity).toBeLessThanOrEqual(0.02);
    expect(PANE.rim).toBeLessThanOrEqual(0.1);
    expect(PANE.smudge).toBe(0);
  });
});
