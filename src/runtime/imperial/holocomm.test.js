import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import * as T from 'three';
import { ALCOVE, ANCHORS, BOUNDS, DAIS, DOOR, HOLOCOMM_FIXTURES, HOLO_SPOT, LANDING, MODELS, PIT, STAIR, aimOf, floorY, inPit, walkable } from './holocommPlan';
import { EMITTER, findAnchors, holocomm } from './holocomm';
import { EMPEROR_CLIPS, HOLO, HOLO_FOOT, KNEEL, PALPATINE_PAD } from './palpatineRules';
import { unlit } from './deckLamps';

// a GLB's JSON chunk: its node names, transforms, materials and animations, read without decoding a mesh
const glb = (path) => {
  const b = readFileSync(new URL(`../../../public/${path}`, import.meta.url));
  return JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)).toString('utf8'));
};
// a node's name as three's GLTFLoader gives it (./holocomm.js and the kneel's tracks see these)
const loaded = (name) => T.PropertyBinding.sanitizeNodeName(name);
const node = (json, name) => json.nodes.find((n) => n.name === name);
const close = (a, b, d = 1e-3) => a.every((v, i) => Math.abs(v - b[i]) < d);

describe('the holocomm chamber’s floor', () => {
  it('is the landing at 0, a ramp down the five 0.18 m risers, and the pit at −0.9', () => {
    expect(floorY(-5, 0)).toBe(LANDING.y);
    expect(floorY(STAIR.top, 0)).toBe(0);
    expect(floorY(STAIR.foot, 0)).toBe(PIT.y);
    expect(STAIR.risers * STAIR.rise).toBeCloseTo(-PIT.y, 9);
    // (smooth: never a step a walker's eye jolts on, and always down toward the pit)
    let last = 0;
    for (let x = -5; x <= 3; x += 0.02) {
      const y = floorY(x, 0.5);
      expect(y).toBeLessThanOrEqual(last + 1e-12);
      expect(last - y).toBeLessThan(0.02);
      last = y;
    }
    // (its slope the treads' own pitch, near enough)
    expect(-PIT.y / (STAIR.foot - STAIR.top)).toBeCloseTo(STAIR.rise / STAIR.tread, 0);
    expect(floorY(NaN, 0)).toBe(0);
  });
  it('is walked on the landing, down the stair and round the pit, never over the ledge, into the dais, the alcove, the corners or the walls', () => {
    expect(walkable(...ANCHORS.door_in.filter((_, i) => i !== 1))).toBe(true);
    expect(walkable(-2.6, 0)).toBe(true);
    expect(walkable(-2.6, STAIR.width + 0.2)).toBe(false);
    expect(walkable(-3.2, 3)).toBe(false);
    expect(walkable(-2.5, 3)).toBe(true);
    expect(walkable(...[PALPATINE_PAD.stand.x, PALPATINE_PAD.stand.z])).toBe(true);
    expect(walkable(DAIS.at[0], DAIS.at[1])).toBe(false);
    expect(walkable(DAIS.at[0] + DAIS.radius, 0)).toBe(false);
    expect(walkable(ALCOVE.x - 0.5, ALCOVE.z - 0.5)).toBe(false);
    expect(walkable(-4.5, 2)).toBe(true);
    expect(walkable(5.2, 5.2)).toBe(false);
    expect(walkable(BOUNDS[1] + 0.1, 0)).toBe(false);
    expect(walkable(NaN, 0)).toBe(false);
    expect(inPit(PALPATINE_PAD.stand.x, PALPATINE_PAD.stand.z)).toBe(true);
    expect(inPit(-4, 0)).toBe(false);
  });
});

describe('the holocomm chamber’s file', () => {
  const room = glb(MODELS.room);
  it('has the five anchors where the plan has them, the mark facing the dais', () => {
    expect(close(node(room, 'door_in').translation, ANCHORS.door_in)).toBe(true);
    expect(close(node(room, 'emitter_mount').translation, ANCHORS.emitter_mount)).toBe(true);
    expect(close(node(room, 'kneel_mark').translation, ANCHORS.kneel_mark.at)).toBe(true);
    for (const cam of ['cam_wide', 'cam_kneel']) {
      const n = node(room, cam);
      expect(close(n.translation, ANCHORS[cam].at), cam).toBe(true);
      // (an exported camera's way is its local −y)
      const look = new T.Vector3(0, -1, 0).applyQuaternion(new T.Quaternion(...n.rotation)).toArray();
      expect(close(look, ANCHORS[cam].look, 2e-3), `${cam} ${look}`).toBe(true);
    }
    const scene = new T.Group();
    for (const name of ['door_in', 'emitter_mount', 'kneel_mark', 'cam_wide', 'cam_kneel']) {
      const n = node(room, name);
      const o = new T.Object3D();
      o.name = loaded(name);
      o.position.fromArray(n.translation);
      if (n.rotation) o.quaternion.fromArray(n.rotation);
      scene.add(o);
    }
    const read = findAnchors(scene);
    expect(read.found).toHaveLength(5);
    expect(read.kneel_mark.yaw).toBeCloseTo(ANCHORS.kneel_mark.yaw, 5);
    expect(close(read.cam_kneel.look, ANCHORS.cam_kneel.look, 2e-3)).toBe(true);
    // (the close camera looks across the dais at the figure's middle, the wide one at his feet)
    const [, y] = aimOf(ANCHORS.cam_kneel);
    expect(y).toBeGreaterThan(HOLO_FOOT + HOLO.height * 0.4);
    expect(y).toBeLessThan(HOLO_FOOT + HOLO.height * 0.8);
  });
  it('has the vestibule’s two leaves on the door’s plane, and the dais’s lit emitter', () => {
    const leaves = room.nodes.filter((n) => loaded(n.name ?? '').startsWith(DOOR.leaves));
    expect(leaves).toHaveLength(2);
    for (const l of leaves) expect(l.translation[0]).toBeCloseTo(DOOR.plane, 3);
    expect(leaves.map((l) => Math.sign(l.translation[2])).sort()).toEqual([-1, 1]);
    const materials = room.materials.map((m) => m.name);
    expect(materials).toEqual(expect.arrayContaining([EMITTER.ring, EMITTER.core]));
  });
  it('is the Emperor’s file with his three clips on one skin', () => {
    const emperor = glb(MODELS.emperor);
    expect(emperor.animations.map((a) => a.name)).toEqual(Object.values(EMPEROR_CLIPS));
    expect(emperor.skins).toHaveLength(1);
  });
  it('binds Vader’s kneel natively onto the tour’s own Vader: every track on one of his bones, as three names them', () => {
    const kneel = glb(MODELS.kneel);
    const vader = glb('models/seven-forms/vader.glb');
    const bones = new Set(vader.nodes.map((n) => loaded(n.name ?? '')));
    expect(kneel.animations.map((a) => a.name)).toEqual([KNEEL.stand, KNEEL.enter, KNEEL.hold, KNEEL.rise]);
    for (const a of kneel.animations) {
      const targets = a.channels.map((c) => loaded(kneel.nodes[c.target.node].name));
      expect(targets.length, a.name).toBeGreaterThan(0);
      expect(targets.filter((n) => !bones.has(n)), a.name).toEqual([]);
      expect(targets).toContain('mixamorigHips');
    }
    // (the enter and the rise as long as the call's connect and close)
    const length = (name) => {
      const a = kneel.animations.find((x) => x.name === name);
      return Math.max(...a.samplers.map((s) => kneel.accessors[s.input].max[0]));
    };
    expect(length(KNEEL.enter)).toBeCloseTo(KNEEL.enterSeconds, 1);
    expect(length(KNEEL.rise)).toBeCloseTo(KNEEL.riseSeconds, 1);
  });
});

// a stand-in for the chamber's file: its anchors, its two leaves and its emitter's lit material
function chamberFile() {
  const scene = new T.Group();
  for (const [name, at, rot] of [
    ['door_in', ANCHORS.door_in, [0, Math.SQRT1_2, 0, Math.SQRT1_2]],
    ['emitter_mount', ANCHORS.emitter_mount],
    ['kneel_mark', ANCHORS.kneel_mark.at, [0, Math.SQRT1_2, 0, Math.SQRT1_2]],
  ]) {
    const o = new T.Object3D();
    o.name = name;
    o.position.fromArray(at);
    if (rot) o.quaternion.fromArray(rot);
    scene.add(o);
  }
  for (const z of [-0.42, 0.42]) {
    const leaf = new T.Mesh(new T.BoxGeometry(0.06, 2.66, 0.78), new T.MeshStandardMaterial());
    leaf.name = `VestibulePanel_0${Math.round(Math.abs(z) * 100)}`;
    leaf.position.set(DOOR.plane, 1.36, z);
    scene.add(leaf);
  }
  const ring = new T.MeshStandardMaterial({ name: EMITTER.ring, emissive: 0x9ac2de, emissiveIntensity: 2 });
  const dais = new T.Mesh(new T.CylinderGeometry(0.44, 0.44, 0.02), ring);
  dais.position.fromArray(ANCHORS.emitter_mount);
  scene.add(dais);
  return { scene, animations: [] };
}
const lightsOf = (scene) => {
  const out = [];
  scene.traverse((o) => o.isLight && out.push(o));
  return out;
};

describe('the holocomm chamber, built', () => {
  it('loads the owner’s chamber through the site’s loader, its door, its mount and its mark from the file’s anchors', async () => {
    const load = vi.fn(() => Promise.resolve(chamberFile()));
    const room = await holocomm(null, { load, base: '/' });
    expect(load).toHaveBeenCalledWith('/' + MODELS.room);
    expect(room.holocomm.mount.position.toArray()).toEqual([...ANCHORS.emitter_mount]);
    expect(room.holocomm.kneel).toMatchObject({ x: -0.8, y: -0.9, z: 0 });
    expect(room.holocomm.kneel.yaw).toBeCloseTo(-Math.PI / 2, 6);
    expect(room.holocomm.anchors.found).toEqual(['door_in', 'emitter_mount', 'kneel_mark']);
    // (the cameras the file does not hold: the plan's)
    expect(room.holocomm.anchors.cam_kneel.at).toEqual([...ANCHORS.cam_kneel.at]);
    expect(room.floorAt).toBe(floorY);
    expect(room.walkable).toBe(walkable);
    for (const spot of room.spots) {
      const [x, , z] = spot.position;
      if (spot.name !== 'Holocomm chamber') expect(walkable(x, z), spot.name).toBe(true);
    }
    room.dispose();
  });
  it('slides the vestibule’s two leaves along the wall as the hatch opens, one each way', async () => {
    const room = await holocomm(null, { load: () => Promise.resolve(chamberFile()), base: '/' });
    const { leaves, half, height } = room.doors['holocomm-hatch'];
    expect({ half, height }).toEqual({ half: DOOR.half, height: DOOR.height });
    expect(leaves).toHaveLength(2);
    expect(leaves.map((l) => l.dir).sort()).toEqual([-1, 1]);
    for (const l of leaves) {
      expect(l).toMatchObject({ axis: 'z', travel: DOOR.travel });
      expect(l.group.position.toArray()).toEqual([0, 0, 0]);
      // (each leaf where the file stood it, now in a group of its own the door slides)
      const at = new T.Box3().setFromObject(l.group).getCenter(new T.Vector3());
      expect(at.x).toBeCloseTo(DOOR.plane, 5);
      expect(Math.sign(at.z)).toBe(l.dir);
    }
  });
  it('is lit by its own fittings alone: no ambient, no hemisphere, every light a row of its table, the Emperor’s spot apart', async () => {
    const room = await holocomm(null, { load: () => Promise.resolve(chamberFile()), base: '/' });
    const lights = lightsOf(room.scene);
    expect(lights.length).toBe(HOLOCOMM_FIXTURES.length);
    for (const l of lights) {
      expect(l.isAmbientLight || l.isHemisphereLight, l.type).toBeFalsy();
      expect(l.userData.fixture).toBeTruthy();
    }
    expect(unlit(HOLOCOMM_FIXTURES)).toEqual([]);
    expect(HOLOCOMM_FIXTURES.map((f) => f.id)).not.toContain(HOLO_SPOT);
    // (low and cool: no lamp in it a quarter as strong as the passage's)
    for (const f of HOLOCOMM_FIXTURES) {
      expect(f.power).toBeLessThan(2);
      expect(f.colour[2]).toBeGreaterThan(f.colour[0]);
    }
    const before = lights.map((l) => l.intensity);
    room.holocomm.dim(0.35);
    lights.forEach((l, i) => expect(l.intensity).toBeLessThan(before[i]));
    room.holocomm.dim(1);
    lights.forEach((l, i) => expect(l.intensity).toBeCloseTo(before[i], 9));
  });
  it('lights the dais’s emitter ring by the beam, over its own glow, and on the room’s own copy of it', async () => {
    const file = chamberFile();
    const room = await holocomm(null, { load: () => Promise.resolve(file), base: '/' });
    let ring = null;
    room.scene.traverse((o) => { if (o.material?.name === EMITTER.ring) ring = o.material; });
    let cached = null;
    file.scene.traverse((o) => { if (o.material?.name === EMITTER.ring) cached = o.material; });
    expect(ring).not.toBe(cached);
    expect(ring.emissiveIntensity).toBe(2);
    room.holocomm.glow(1);
    expect(ring.emissiveIntensity).toBeCloseTo(2 * (1 + EMITTER.boost), 9);
    expect(cached.emissiveIntensity).toBe(2);
    room.holocomm.glow(0);
    expect(ring.emissiveIntensity).toBe(2);
  });
  it('stands as a dark room with its lamps and its floor when its file will not load, never a throw', async () => {
    const room = await holocomm(null, { load: () => Promise.reject(new Error('no file')), base: '/' });
    expect(room.holocomm.anchors.found).toEqual([]);
    expect(room.holocomm.mount.position.toArray()).toEqual([...ANCHORS.emitter_mount]);
    expect(room.doors['holocomm-hatch'].leaves).toEqual([]);
    expect(lightsOf(room.scene).length).toBe(HOLOCOMM_FIXTURES.length);
    expect(() => room.holocomm.glow(1)).not.toThrow();
    expect(() => room.dispose()).not.toThrow();
  });
});
