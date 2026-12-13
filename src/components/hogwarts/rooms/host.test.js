import { describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { ROOM_ORIGIN, createRoomHost, solidsOf } from './host';
import { countOf } from './kit';

// a room as a room module builds one: a group, a spawn, walls, a door
const roomOf = (extra = {}) => ({
  build: () => ({
    id: 'test',
    name: 'The test room',
    group: new THREE.Group(),
    spawn: { at: [1, 0, 2], yaw: 0 },
    colliders: [{ kind: 'circle', at: [3, 0], r: 1 }],
    bounds: { x0: -5, x1: 5, z0: -5, z1: 5 },
    floorAt: () => 0,
    doors: [],
    step() {},
    dispose() {},
    ...extra,
  }),
});

function hostWith(mod, outside = [], rt = null) {
  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(0x000000, 0.01);
  const camera = new THREE.PerspectiveCamera();
  const told = [];
  const host = createRoomHost({ rt, scene, camera, house: null, outside, load: async () => mod, tell: (type, data) => told.push([type, data]) });
  return { host, scene, told, camera };
}

describe('the room host', () => {
  it('stands a room far below the grounds and hides the grounds while you’re in it', async () => {
    const shore = new THREE.Group();
    const { host, scene } = hostWith(roomOf(), [shore]);
    const room = await host.enter('test', { walk: false });
    expect(room.group.position.toArray()).toEqual(ROOM_ORIGIN);
    expect(shore.visible).toBe(false);
    expect(scene.fog).toBeNull();
    host.leave();
    expect(shore.visible).toBe(true);
    expect(scene.fog).not.toBeNull();
  });

  it('lights a room by its own light: outside lights put out, its hemisphere’s sky overhead, the lawn’s bounce off', async () => {
    const group = new THREE.Group();
    const fill = new THREE.HemisphereLight(0xffffff, 0x000000, 1);
    const lamp = new THREE.PointLight(0xffffff, 5);
    group.add(fill, lamp);
    const scene = new THREE.Scene();
    const sun = new THREE.DirectionalLight(0xffffff, 3);
    const boat = new THREE.PointLight(0xffffff, 9);
    const off = new THREE.PointLight(0xffffff, 9);
    off.visible = false;
    scene.add(sun, boat, off);
    const bounce = new THREE.Vector3(1.5, 0.5, 0.6);
    const looks = [];
    const house = { uniforms: { uLookBounce: { value: bounce } }, set: (o) => looks.push(o), light: (o) => looks.push(o) };
    const renderer = { toneMappingExposure: 0.4 };
    const host = createRoomHost({ rt: { gfx: { renderer } }, scene, camera: new THREE.PerspectiveCamera(), house, lights: [sun], load: async () => roomOf({ group, exposure: 1.9 }) });
    await host.enter('test', { walk: false });
    // (not turned down to nothing: a light at no strength is still in every material’s loop)
    expect([sun.visible, boat.visible, off.visible]).toEqual([false, false, false]);
    expect([fill.visible, lamp.visible]).toEqual([true, true]);
    scene.updateMatrixWorld(true);
    const at = fill.getWorldPosition(new THREE.Vector3());
    expect(at.y).toBeGreaterThan(0);
    expect([at.x, at.z]).toEqual([0, 0]);
    expect(bounce.y).toBe(0);
    expect(renderer.toneMappingExposure).toBe(1.9);
    expect(looks.some((o) => o.ambient)).toBe(true);
    host.leave();
    // (what was out before stays out; the bounce is the grounds’ again)
    expect([sun.visible, boat.visible, off.visible]).toEqual([true, true, false]);
    expect(bounce.y).toBe(0.5);
  });

  it('tells the renderer every mesh of a room is gone as it is left', async () => {
    const group = new THREE.Group();
    const wall = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1));
    const inner = new THREE.Group();
    const cup = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1));
    inner.add(cup);
    group.add(wall, inner);
    const gone = [];
    wall.addEventListener('dispose', () => gone.push('wall'));
    cup.addEventListener('dispose', () => gone.push('cup'));
    const { host } = hostWith(roomOf({ group }));
    await host.enter('test', { walk: false });
    expect(gone).toEqual([]);
    host.leave();
    expect(gone.sort()).toEqual(['cup', 'wall']);
  });

  it('brings a room in a few meshes a frame on the WebGL 2 backend, the largest first, and all at once elsewhere', async () => {
    const make = () => {
      const group = new THREE.Group();
      const small = Array.from({ length: 7 }, () => new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1)));
      const wall = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1, 8, 8, 8));
      const hidden = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1));
      hidden.visible = false;
      group.add(...small, wall, hidden);
      return { group, small, wall, hidden };
    };
    const a = make();
    const scene = new THREE.Scene();
    const slow = createRoomHost({ rt: { gfx: { backend: 'nodes-webgl' } }, scene, camera: new THREE.PerspectiveCamera(), house: null, load: async () => roomOf({ group: a.group }) });
    await slow.enter('test', { walk: false });
    expect(a.wall.visible).toBe(true);
    expect(a.small.filter((m) => m.visible).length).toBe(2);
    await new Promise((done) => setTimeout(done, 60));
    expect(a.small.every((m) => m.visible)).toBe(true);
    // (what the room itself had hidden stays hidden)
    expect(a.hidden.visible).toBe(false);
    const b = make();
    const fast = createRoomHost({ rt: { gfx: { backend: 'webgpu' } }, scene: new THREE.Scene(), camera: new THREE.PerspectiveCamera(), house: null, load: async () => roomOf({ group: b.group }) });
    await fast.enter('test', { walk: false });
    expect(b.small.every((m) => m.visible)).toBe(true);
  });

  it('puts the look on what comes into a room after it is built, and stops once the room is left', async () => {
    const group = new THREE.Group();
    const adopted = [];
    const house = { adopt: (root) => adopted.push(root.children.length), set() {}, light() {} };
    const host = createRoomHost({ rt: null, scene: new THREE.Scene(), camera: new THREE.PerspectiveCamera(), house, load: async () => roomOf({ group }) });
    vi.useFakeTimers();
    try {
      await host.enter('test', { walk: false });
      const atBuild = adopted.length;
      group.add(new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1)));
      vi.advanceTimersByTime(1000);
      expect(adopted.length).toBe(atBuild + 1);
      expect(adopted.at(-1)).toBe(1);
      host.leave();
      vi.advanceTimersByTime(3000);
      expect(adopted.length).toBe(atBuild + 1);
    } finally {
      vi.useRealTimers();
    }
  });

  it('never takes a room’s own at(…) for where it stands (the staircase has one)', async () => {
    const { host } = hostWith(roomOf({ at: () => {} }));
    const room = await host.enter('test', { walk: false });
    expect(room.group.position.toArray()).toEqual(ROOM_ORIGIN);
  });

  it('stands a room with an origin in the world, keeps the grounds up round it, and reads its frame back', async () => {
    const shore = new THREE.Group();
    const origin = [94, 147, -642];
    const { host, scene } = hostWith(roomOf({ origin }), [shore]);
    const room = await host.enter('test', { walk: false });
    expect(room.group.position.toArray()).toEqual(origin);
    expect(shore.visible).toBe(true);
    expect(scene.fog).not.toBeNull();
    expect(host.frame([95, -640])).toEqual([1, 2]);
    host.leave();
    expect(shore.visible).toBe(true);
  });

  it('fetches a room’s code ahead once, as you come within reach of its door', async () => {
    const asked = [];
    const scene = new THREE.Scene();
    const mod = roomOf({ doors: [{ id: 'd', at: [1, 4], r: 1, to: 'library', name: 'The library' }, { id: 'o', at: [1, -4], r: 1, to: 'out', name: 'Out' }] });
    const host = createRoomHost({ scene, camera: new THREE.PerspectiveCamera(), house: null, load: async (id) => (asked.push(id), mod) });
    await host.enter('test', { walk: false });
    expect(asked).toEqual(['test']);
    // (stood by the library's door: its code asked for, once however long you stand there)
    host.walk([ROOM_ORIGIN[0] + 1, ROOM_ORIGIN[2] + 3], 0);
    host.step(0.016, {}, null);
    host.step(0.016, {}, null);
    expect(asked).toEqual(['test', 'library']);
    // (a way out fetches nothing)
    host.walker.place([ROOM_ORIGIN[0] + 1, ROOM_ORIGIN[2] - 3], 0);
    host.step(0.016, {}, null);
    expect(asked).toEqual(['test', 'library']);
    // (a fetch that fails is quiet: the door says it is locked when it is gone through)
    const failing = createRoomHost({ scene: new THREE.Scene(), camera: new THREE.PerspectiveCamera(), house: null, load: (id) => (id === 'test' ? Promise.resolve(mod) : Promise.reject(new Error('no room'))) });
    await failing.enter('test', { walk: false });
    failing.walk([ROOM_ORIGIN[0] + 1, ROOM_ORIGIN[2] + 3], 0);
    expect(() => failing.step(0.016, {}, null)).not.toThrow();
    await new Promise((r) => setTimeout(r, 0));
  });

  it('lays a box collider as a row of circles down its longer side', () => {
    const c = solidsOf([{ kind: 'box', at: [0, 0], w: 4, d: 1, turn: 0 }]);
    expect(c).toHaveLength(4);
    for (const s of c) expect(s.r).toBe(0.5);
    expect(Math.min(...c.map((s) => s.at[0]))).toBeCloseTo(-1.5, 5);
  });
});

describe('a room’s count', () => {
  it('counts what draws: nothing hidden, nor anything under it', () => {
    const root = new THREE.Group();
    const shown = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1));
    const trees = new THREE.Group();
    trees.visible = false;
    trees.add(new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1)));
    root.add(shown, trees);
    expect(countOf(root)).toEqual({ draws: 1, triangles: 12 });
    trees.visible = true;
    expect(countOf(root)).toEqual({ draws: 2, triangles: 24 });
  });

  it('grades a room by its own light, not the grounds’ hour: the night’s moonlit drain off while it is up, back on leaving', async () => {
    // (the grounds’ grade drains colour toward a moonlit blue by the hour; a shop lit by its lamps took it at
    // night and went grey, and by day stood at its own saturated orange: the hour reached the room)
    const graded = [];
    const scene = new THREE.Scene();
    const host = createRoomHost({ rt: null, scene, camera: new THREE.PerspectiveCamera(), house: null, load: async () => roomOf(), grade: (inside) => graded.push(inside) });
    await host.enter('test', { walk: false });
    expect(graded.at(-1)).toBe(true);
    host.leave();
    expect(graded.at(-1)).toBe(false);
  });

  it('leaves a room standing out in the world on the grounds’ grade', async () => {
    const graded = [];
    const host = createRoomHost({ rt: null, scene: new THREE.Scene(), camera: new THREE.PerspectiveCamera(), house: null, load: async () => roomOf({ origin: [0, 0, 0] }), grade: (inside) => graded.push(inside) });
    await host.enter('test', { walk: false });
    expect(graded.includes(true)).toBe(false);
  });

  describe('the door’s cover', () => {
    // (a frame every turn of the event loop, as fast as it comes: every frame inside budget)
    const withFrames = async (fn) => {
      vi.stubGlobal('requestAnimationFrame', (cb) => setTimeout(() => cb(performance.now()), 0));
      try {
        await fn();
      } finally {
        vi.unstubAllGlobals();
      }
    };
    const veilOf = (scene) => scene.getObjectByName('rooms:cover');
    const settle = () => new Promise((r) => setTimeout(r, 60));

    it('covers a walked-in room, holds the walk and the room while it is up, and gives both back with the eye as it was', () =>
      withFrames(async () => {
        const steps = [];
        const { host, scene } = hostWith(roomOf({ step: () => steps.push(1), doors: [{ id: 'out', at: [1, 2], r: 2, to: 'elsewhere' }] }));
        const pending = host.enter('test');
        await new Promise((r) => setTimeout(r, 5));
        expect(host.covered).toBe(true);
        expect(veilOf(scene)?.visible).toBe(true);
        expect(host.hold).toBe(true);
        // (nothing done behind it: the room's life, a door, the way back)
        host.step(0.016, {}, null, () => true);
        expect(steps).toEqual([]);
        expect(host.act()).toBe(true);
        expect(host.back()).toBe(true);
        await pending;
        await settle();
        expect(host.covered).toBe(false);
        expect(host.hold).toBe(false);
        expect(veilOf(scene)).toBeUndefined();
        host.step(0.016, {}, null);
        expect(steps.length).toBe(1);
      }));

    it('puts the eye back exactly, position, turn and field of view', () =>
      withFrames(async () => {
        const { host, camera } = hostWith(roomOf());
        // (the eye as the walk stood it, taken the moment before the cover first turns it)
        let before = null;
        const lookAt = camera.lookAt.bind(camera);
        camera.lookAt = (...a) => {
          before ??= { p: camera.position.clone(), q: camera.quaternion.clone(), fov: camera.fov };
          return lookAt(...a);
        };
        const pending = host.enter('test');
        await new Promise((r) => setTimeout(r, 3));
        camera.fov = 20;
        await pending;
        expect(before).not.toBeNull();
        expect(camera.position.distanceTo(before.p)).toBeLessThan(1e-9);
        expect(camera.quaternion.angleTo(before.q)).toBeLessThan(1e-9);
        expect(camera.fov).toBe(before.fov);
      }));

    it('leaves the walk free and the veil down when a second room is gone into under the first one’s cover', () =>
      withFrames(async () => {
        const { host, scene } = hostWith(roomOf());
        const a = host.enter('test');
        await new Promise((r) => setTimeout(r, 3));
        expect(host.covered).toBe(true);
        const b = host.enter('test');
        await Promise.all([a, b]);
        await settle();
        expect(host.covered).toBe(false);
        expect(host.hold).toBe(false);
        expect(veilOf(scene)).toBeUndefined();
      }));

    it('puts the veil away and frees the walk when the room is left under it', () =>
      withFrames(async () => {
        const { host, scene } = hostWith(roomOf());
        const a = host.enter('test');
        await new Promise((r) => setTimeout(r, 3));
        host.leave();
        await a;
        await settle();
        expect(host.covered).toBe(false);
        expect(host.hold).toBe(false);
        expect(veilOf(scene)).toBeUndefined();
      }));

    it('keeps a hold the checks had set before it', () =>
      withFrames(async () => {
        const { host } = hostWith(roomOf());
        host.hold = true;
        await host.enter('test');
        await settle();
        expect(host.covered).toBe(false);
        expect(host.hold).toBe(true);
      }));

    it('links the room ahead behind the veil where the runtime can: four quarters, the whole scene, the eye given back each time', () =>
      withFrames(async () => {
        const calls = [];
        const compile = (root, cam, sc) => {
          calls.push({ root, cam, sc, at: cam.position.clone(), yaw: cam.rotation.y, fov: cam.fov, veil: sc.getObjectByName('rooms:cover')?.visible });
          return new Promise((r) => setTimeout(r, 1));
        };
        const { host, scene, camera } = hostWith(roomOf(), [], { gfx: { compile } });
        const pending = host.enter('test');
        await new Promise((r) => setTimeout(r, 2));
        // (between the compiles, the frames draw from the real eye)
        const between = camera.fov;
        await pending;
        expect(calls.length).toBe(4);
        for (const c of calls) {
          expect(c.root).toBe(scene);
          expect(c.sc).toBe(scene);
          expect(c.cam).toBe(camera);
          expect(c.fov).toBe(100);
          expect(c.veil).toBe(true);
          expect(c.at.x).toBeCloseTo(1, 6);
          expect(c.at.z).toBeCloseTo(2, 6);
        }
        expect(calls.map((c) => c.yaw.toFixed(3))).toEqual([0, 1, 2, 3].map((q) => ((q * Math.PI) / 2).toFixed(3)));
        expect(between).not.toBe(100);
        expect(host.covered).toBe(false);
        expect(host.hold).toBe(false);
      }));

    it('lifts the veil even if a link ahead fails', () =>
      withFrames(async () => {
        const { host, scene } = hostWith(roomOf(), [], { gfx: { compile: () => Promise.reject(new Error('lost')) } });
        await host.enter('test');
        await new Promise((r) => setTimeout(r, 60));
        expect(host.covered).toBe(false);
        expect(veilOf(scene)).toBeUndefined();
      }));

    it('puts the veil up, whole black and drawn, before the room is built: the build’s freeze is seen as black', () =>
      withFrames(async () => {
        const seen = [];
        let scene = null;
        const mod = roomOf();
        const build = mod.build;
        mod.build = (...a) => {
          const v = veilOf(scene);
          seen.push({ covered: host.covered, visible: v?.visible ?? false, opacity: v?.material.opacity ?? 0, hold: host.hold });
          return build(...a);
        };
        const made = hostWith(mod);
        const { host } = made;
        scene = made.scene;
        await host.enter('test');
        expect(seen).toEqual([{ covered: true, visible: true, opacity: 1, hold: true }]);
      }));

    it('fades the veil in over the grounds before the build, a frame at a time, and draws one frame black', () =>
      withFrames(async () => {
        const frames = [];
        let scene = null;
        let built = false;
        vi.stubGlobal('requestAnimationFrame', (cb) =>
          setTimeout(() => {
            const v = veilOf(scene);
            if (!built && v?.visible) frames.push(v.material.opacity);
            cb(performance.now());
          }, 0),
        );
        const mod = roomOf();
        const build = mod.build;
        mod.build = (...a) => ((built = true), build(...a));
        const made = hostWith(mod);
        scene = made.scene;
        await made.host.enter('test');
        // (rising to black, then at least one frame drawn at black before the build)
        expect(frames.length).toBeGreaterThanOrEqual(3);
        expect(frames[0]).toBeLessThan(1);
        expect(frames.at(-1)).toBe(1);
        for (let i = 1; i < frames.length; i++) expect(frames[i]).toBeGreaterThanOrEqual(frames[i - 1]);
      }));

    it('keeps the veil square in front of the eye as it is drawn, wherever the eye went meanwhile', () =>
      withFrames(async () => {
        let scene = null;
        let camera = null;
        let at = null;
        const mod = roomOf();
        const build = mod.build;
        mod.build = (...a) => {
          // (the grounds’ walk moved the eye after the veil was put up: the draw puts it back in front)
          camera.position.set(40, 2, -7);
          camera.updateMatrixWorld(true);
          const v = veilOf(scene);
          v.onBeforeRender();
          at = v.getWorldPosition(new THREE.Vector3());
          return build(...a);
        };
        const made = hostWith(mod);
        ({ scene, camera } = made);
        await made.host.enter('test');
        expect(at.distanceTo(new THREE.Vector3(40, 2, -7))).toBeLessThan(0.5);
      }));

    it('disposes a room whose build finished after it was left under the veil, and enters nothing', () =>
      withFrames(async () => {
        let disposed = 0;
        let host = null;
        const mod = roomOf({ dispose: () => disposed++ });
        const build = mod.build;
        // (a build that takes a while, left in the middle of it)
        mod.build = async (...a) => {
          host.leave();
          await new Promise((r) => setTimeout(r, 5));
          return build(...a);
        };
        const made = hostWith(mod);
        host = made.host;
        const { scene } = made;
        expect(await host.enter('test')).toBeNull();
        await settle();
        expect(disposed).toBe(1);
        expect(host.room).toBeNull();
        expect(host.covered).toBe(false);
        expect(veilOf(scene)).toBeUndefined();
      }));

    it('keeps the veil in every frame: the pipeline guard never holds it back, as it does not the chain’s quads', () =>
      withFrames(async () => {
        let veil = null;
        let scene = null;
        const mod = roomOf();
        const build = mod.build;
        mod.build = (...a) => ((veil = veilOf(scene)), build(...a));
        const made = hostWith(mod);
        scene = made.scene;
        await made.host.enter('test');
        expect(veil.isQuadMesh).toBe(true);
        expect(veil.material.fog).toBe(false);
      }));

    it('takes the veil down and gives the walk back when a build fails', () =>
      withFrames(async () => {
        const { host, scene } = hostWith({
          build: () => {
            throw new Error('broken');
          },
        });
        await expect(host.enter('test')).rejects.toThrow('broken');
        expect(host.covered).toBe(false);
        expect(host.hold).toBe(false);
        expect(veilOf(scene)).toBeUndefined();
      }));

    it('does not cover a room gone into without the walk (the arrival’s own black covers that one)', () =>
      withFrames(async () => {
        const { host, scene } = hostWith(roomOf());
        await host.enter('test', { walk: false });
        expect(host.covered).toBe(false);
        expect(veilOf(scene)).toBeUndefined();
      }));
  });
});
