import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { existsSync } from 'node:fs';
import { BY_SPAN } from './shipFit';
import { imperialHull } from '../../lib/three/imperial';
import { farCut } from '../galaxy/shared/models';
import { GLB, IMPERIAL_KINDS, createFleet } from './glbFleet';

// a model as GLTFLoader gives one: twice as wide as it is long, off centre
const wide = () => {
  const scene = new THREE.Group();
  const m = new THREE.Mesh(new THREE.BoxGeometry(4, 1, 2), new THREE.MeshStandardMaterial());
  m.position.set(3, 0, 1);
  scene.add(m);
  return { scene, animations: [] };
};
const settle = async () => {
  for (let i = 0; i < 5; i++) await new Promise((r) => setTimeout(r, 0));
};
// a built one, made 1 long in z as buildTraffic's are (`size` its box)
const built = (x, y) => () => {
  const group = new THREE.Group();
  group.add(new THREE.Mesh(new THREE.BoxGeometry(x, y, 1), new THREE.MeshStandardMaterial()));
  return { group, size: new THREE.Vector3(x, y, 1), update() {}, dispose() {} };
};
// how it's drawn: scaled by its fit, as the hunters, the wingmen and the traffic scale it (times their size)
const drawn = (made) => {
  made.group.scale.setScalar(made.fit);
  made.group.updateMatrixWorld(true);
  return new THREE.Box3().setFromObject(made.group, true).getSize(new THREE.Vector3());
};

describe('the fleet’s models, fitted to their size', () => {
  const glb = { xwing: { url: '/x.glb', nose: 0, built: true }, slave1: { url: '/s.glb', nose: 0, built: false } };

  it('waits for the galaxy’s paint on the copy before preparing its shader', async () => {
    const source = wide();
    const ready = Promise.withResolvers();
    const prepare = vi.fn();
    const finish = vi.fn(async (_kind, root) => {
      await ready.promise;
      root.children[0].material.roughness = 0.95;
    });
    const fleet = createFleet({ glb, load: async () => source, prepare: async (holder) => prepare(holder), finish });
    fleet.want(['xwing']);
    await settle();
    expect(fleet.loaded('xwing')).toBe(false);
    expect(prepare).not.toHaveBeenCalled();
    ready.resolve();
    await settle();
    expect(fleet.loaded('xwing')).toBe(true);
    expect(finish.mock.calls[0][0]).toBe('xwing');
    expect(source.scene.children[0].material.roughness).toBe(1);
    expect(prepare.mock.calls[0][0].getObjectByProperty('isMesh', true).material.roughness).toBe(0.95);
    fleet.dispose();
  });

  it('leaves a material the capital restore baked its own glow and roughness, and turns up a plain one (docs/assets/capital-restore.md)', async () => {
    const restored = () => {
      const scene = new THREE.Group();
      const drive = new THREE.MeshStandardMaterial({ name: 'M_VenatorStarDestroyer_Engine_01_lods', emissive: 0xffffff, emissiveIntensity: 10, roughness: 0.9 });
      drive.userData.capitalRestore = { ship: 'venator', role: 'engine', version: 'stage2-v1' };
      const plain = new THREE.MeshStandardMaterial({ name: 'EngineGlow', emissive: 0xffffff, emissiveIntensity: 1, roughness: 0.9 });
      scene.add(new THREE.Mesh(new THREE.BoxGeometry(1, 1, 2), drive), new THREE.Mesh(new THREE.BoxGeometry(1, 1, 2), plain));
      return { scene, animations: [] };
    };
    const fleet = createFleet({ glb: { venator: { url: '/v.glb', nose: 0 } }, load: async () => restored() });
    fleet.want(['venator']);
    await settle();
    const mats = {};
    fleet.make('venator').group.traverse((o) => o.isMesh && (mats[o.material.name] = o.material));
    expect(mats.M_VenatorStarDestroyer_Engine_01_lods.emissiveIntensity).toBe(10);
    expect(mats.M_VenatorStarDestroyer_Engine_01_lods.roughness).toBe(0.9);
    expect(mats.EngineGlow.emissiveIntensity).toBe(3.2);
    expect(mats.EngineGlow.roughness).toBe(0.7);
    fleet.dispose();
  });

  it('fits a loaded ship by its length, nose to tail, its wings out past it', async () => {
    const fleet = createFleet({ glb, build: built(2, 0.5), load: async () => wide() });
    fleet.want(['xwing']);
    await settle();
    expect(fleet.loaded('xwing')).toBe(true);
    const made = fleet.make('xwing');
    expect(made.model).toBe(true);
    const s = drawn(made);
    expect(s.z).toBeCloseTo(1, 5);
    expect(s.x).toBeCloseTo(2, 5);
    expect(made.size.z).toBeCloseTo(1, 5); // (its box, in the units it's fitted in)
    fleet.dispose();
  });

  it('fits Slave I by its biggest side: it flies upright, its length standing up', async () => {
    const fleet = createFleet({ glb, load: async () => wide() });
    fleet.want(['slave1']);
    await settle();
    const s = drawn(fleet.make('slave1'));
    expect(Math.max(s.x, s.y, s.z)).toBeCloseTo(1, 5);
    fleet.dispose();
  });

  it('fits a built one the same way, so a ship keeps its length when its model comes', () => {
    const fleet = createFleet({ glb, build: built(2, 0.5), load: () => new Promise(() => {}) });
    const ship = fleet.make('xwing');
    expect(ship.fit).toBeCloseTo(1);
    expect(drawn(ship).z).toBeCloseTo(1, 5);
    const meeseeks = createFleet({ glb: {}, build: built(0.4, 2.4) }).make('meeseeks'); // (as tall as his size)
    expect(meeseeks.fit).toBeCloseTo(1 / 2.4);
    fleet.dispose();
  });

  it('says when one made ahead is taken, and only then', () => {
    const took = [];
    const fleet = createFleet({ glb, build: built(2, 0.5), load: () => new Promise(() => {}), taken: (k) => took.push(k) });
    fleet.make('tie');
    expect(took).toEqual([]);
    fleet.stock('tie', built(2, 3)());
    fleet.make('tie');
    expect(took).toEqual(['tie']);
    fleet.dispose();
  });

  it('fits one made ahead the same way', () => {
    const fleet = createFleet({ glb, build: built(2, 0.5), load: () => new Promise(() => {}) });
    fleet.stock('tie', built(2, 3)());
    const made = fleet.make('tie');
    // built(2, 3) has x=2, y=3, z=1; tie is in BY_SPAN so it fits by max(x, y, z) = 3
    expect(made.fit).toBeCloseTo(1 / 3);
    fleet.dispose();
  });
});

describe('the Star Wars fleet on the map', () => {
  it('shares the Imperial cuts, and flies none built in code while its file is coming', async () => {
    expect(IMPERIAL_KINDS).toEqual(['destroyer', 'tie', 'interceptor', 'tieadvanced', 'tiebomber', 'tiestriker', 'tiedefender']);
    for (const kind of IMPERIAL_KINDS) expect(GLB[kind]).toEqual({ ...imperialHull(kind), built: false });
    const urls = [];
    const build = vi.fn(built(1, 1));
    const fleet = createFleet({ load: async (url) => { urls.push(url); return wide(); }, build });
    fleet.want(IMPERIAL_KINDS);
    fleet.want(IMPERIAL_KINDS);
    expect(urls).toEqual(IMPERIAL_KINDS.map((k) => GLB[k].url));
    // (asked for early: a place with nothing drawn in it, and no stand-in taken on to the stock)
    const early = fleet.make('tie');
    expect(early.model).toBeFalsy();
    expect(early.waiting).toBe(true);
    let meshes = 0;
    early.group.traverse((o) => (meshes += o.isMesh ? 1 : 0));
    expect(meshes).toBe(0);
    expect(fleet.has('tie')).toBe(false);
    expect(fleet.builds('tie')).toBe(false);
    // (nor any other kind with a file: the X-wing waits for its own too, the owner's first-sight rule)
    expect(fleet.builds('xwing')).toBe(false);
    const spare = { group: new THREE.Group(), dispose: vi.fn() };
    fleet.stock('tie', spare);
    expect(spare.dispose).toHaveBeenCalled();
    expect(fleet.stocked('tie')).toBe(0);
    expect(build).not.toHaveBeenCalled();
    await settle();
    for (const kind of IMPERIAL_KINDS) {
      const ship = fleet.make(kind);
      expect(ship.model).toBe(true);
      expect(BY_SPAN.has(kind) ? Math.max(ship.size.x, ship.size.y, ship.size.z) : ship.size.z).toBeCloseTo(1);
      const nose = new THREE.Vector3(0, 0, kind === 'destroyer' ? -1 : 1);
      const turn = ship.group.children[0].children[0];
      expect(nose.applyQuaternion(turn.quaternion).z).toBeCloseTo(1);
    }
    expect(build).not.toHaveBeenCalled();
    fleet.dispose();
  });

  it.each(['tiedefender', 'tiestriker'])('measures %s exactly through rotated and scaled children in small turns', async (kind) => {
    const { scene } = wide();
    const hull = scene.children[0];
    const wing = new THREE.Mesh(new THREE.SphereGeometry(2, 96, 64), new THREE.MeshStandardMaterial());
    hull.add(wing);
    hull.scale.set(1, 2, 0.5);
    hull.rotation.y = 0.7;
    wing.scale.set(1, 1, 3);
    wing.rotation.x = 0.4;
    const size = new THREE.Box3().setFromObject(scene, true).getSize(new THREE.Vector3());
    const reads = vi.spyOn(wing.geometry.attributes.position, 'getX');
    const batches = [];
    const pause = async () => {
      batches.push(reads.mock.calls.length);
      reads.mockClear();
    };
    const fleet = createFleet({ load: async () => ({ scene }), pause, prepare: async () => {} });
    fleet.want([kind]);
    await settle();
    expect(batches.reduce((sum, n) => sum + n, 0)).toBe(wing.geometry.attributes.position.count);
    expect(Math.max(...batches)).toBeLessThanOrEqual(2048);
    const made = fleet.make(kind);
    const divisor = BY_SPAN.has(kind) ? Math.max(size.x, size.y, size.z) : size.z;
    expect(made.size).toEqual(size.multiplyScalar(1 / divisor));
    expect(new THREE.Box3().setFromObject(made.group, true).getCenter(new THREE.Vector3()).length()).toBeCloseTo(0);
    fleet.dispose();
  });

  it('streams reserve hulls a mesh at a time and stops when the map goes', async () => {
    const turns = [];
    const pause = () => new Promise((resolve) => turns.push(resolve));
    const prepare = vi.fn(async () => {});
    const load = async () => {
      const { scene } = wide();
      const other = wide().scene.children[0];
      scene.add(other);
      return { scene };
    };
    const fleet = createFleet({ load, prepare, pause });
    fleet.want(['tiedefender', 'tiestriker']);
    await settle();
    expect(prepare).not.toHaveBeenCalled();
    for (let i = 0; i < 12 && !fleet.loaded('tiedefender'); i++) {
      expect(turns).toHaveLength(1);
      const n = prepare.mock.calls.length;
      turns.shift()();
      await settle();
      expect(prepare.mock.calls.length - n).toBeLessThanOrEqual(1);
    }
    expect(fleet.loaded('tiedefender')).toBe(true);
    expect(fleet.loaded('tiestriker')).toBe(false);
    expect(prepare.mock.calls.filter(([o]) => o.isMesh)).toHaveLength(2);
    const n = prepare.mock.calls.length;
    fleet.dispose();
    turns.shift()();
    await settle();
    expect(prepare).toHaveBeenCalledTimes(n);
    expect(fleet.loaded('tiestriker')).toBe(false);
  });

  it('flies the built one only when an Imperial file never comes', async () => {
    const build = vi.fn(built(1, 1));
    const fleet = createFleet({ load: async () => null, build });
    fleet.want(['tie']);
    expect(fleet.make('tie').waiting).toBe(true);
    await settle();
    expect(fleet.has('tie')).toBe(true);
    expect(fleet.builds('tie')).toBe(true);
    expect(fleet.make('tie').waiting).toBeUndefined();
    expect(build).toHaveBeenCalledWith('tie');
    fleet.dispose();
  });

  it('shares the lit hull but releases each ship’s own instance buffers', async () => {
    const scene = new THREE.Group();
    scene.name = 'Imperial_II';
    const hull = new THREE.InstancedMesh(new THREE.BoxGeometry(800, 200, 1600), new THREE.MeshStandardMaterial(), 1);
    scene.add(hull);
    const fleet = createFleet({ load: async () => ({ scene }) });
    fleet.want(['destroyer']);
    await settle();
    const a = fleet.make('destroyer');
    const b = fleet.make('destroyer');
    expect(a.size.z).toBeCloseTo(1);
    expect(a.group.userData.ownExhaust).toBe(true);
    const parts = a.group.getObjectByProperty('isInstancedMesh', true);
    expect(parts.geometry).toBe(hull.geometry);
    expect(parts.instanceMatrix).not.toBe(b.group.getObjectByProperty('isInstancedMesh', true).instanceMatrix);
    let released = 0;
    parts.addEventListener('dispose', () => released++);
    a.dispose();
    expect(released).toBe(1);
    b.dispose();
    fleet.dispose();
  });

  it('flies no kind with a file built in code while it comes: each waits unseen, the first sight of it the ship', () => {
    for (const [kind, def] of Object.entries(GLB)) expect(def.built, kind).toBe(false);
  });

  it('flies the other fighters in the galaxy’s far copies, lent through its face', () => {
    for (const kind of ['slave1', 'ywing', 'awing']) {
      expect(GLB[kind], kind).toEqual({ ...farCut(kind), built: false });
      expect(GLB[kind].url, kind).toBe(`/models/galaxy/lod/${kind}.glb`);
      expect(existsSync(new URL(`../../../public${GLB[kind].url}`, import.meta.url)), kind).toBe(true);
    }
    // (the X-wing keeps the game's light cut; the corvette stays the map’s own)
    expect(GLB.xwing.url).toBe('/models/galaxy/surface/xwing.lod1.glb');
    expect(GLB.corvette.url).toBe('/models/universe/cr90.glb');
    for (const row of Object.values(GLB)) expect(row.url).not.toMatch(/gen3d|universe\/slave1/);
  });
});
