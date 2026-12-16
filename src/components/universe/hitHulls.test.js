import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { hullFromTriangles, segmentHit } from '../../lib/combat/hulls';
import { createFleet } from './glbFleet';
import { HULL_TRIS, createHitHulls } from './hitHulls';

const I = new Float32Array([1, 0, 0, 0, 1, 0, 0, 0, 1]);
const pose = (scale = 1) => ({ at0: [0, 0, 0], at1: [0, 0, 0], basis: I, scale });

// a fleet of boxes: a built `dart` (0.2 wide, 2 long in its own units, so
// fitted by a half) and, once `load()` is called, its model (0.6 wide, 1 long)
function fakeFleet() {
  let loaded = false;
  const stocked = [];
  let builds = 0;
  const box = (w, d) => new THREE.Mesh(new THREE.BoxGeometry(w, 0.1, d), new THREE.MeshStandardMaterial());
  return {
    load: () => (loaded = true),
    stocked,
    get builds() {
      return builds;
    },
    has: (kind) => kind !== 'ghost',
    loaded: (kind) => kind === 'dart' && loaded,
    make(kind) {
      if (kind === 'broken') throw new Error('no such ship');
      const group = new THREE.Group();
      if (loaded) {
        group.add(box(0.6, 1));
        return { group, fit: 1, model: true };
      }
      builds++;
      group.add(box(0.2, 2));
      return { group, fit: 0.5 };
    },
    stock: (kind, m) => stocked.push([kind, m]),
  };
}

// (idle work run by hand, a slice at a time)
function slices() {
  const jobs = [];
  return { idle: (fn) => jobs.push(fn), run: () => jobs.splice(0).forEach((fn) => fn()), jobs };
}

describe('the map’s hit shapes', () => {
  it('has none until one’s wanted and its slice has run', () => {
    const fleet = fakeFleet();
    const s = slices();
    const hulls = createHitHulls({ fleet, idle: s.idle });
    expect(hulls.get('dart')).toBeNull();
    hulls.want(['dart']);
    expect(hulls.get('dart')).toBeNull();
    expect(fleet.builds).toBe(0); // (never in the frame that asked)
    s.run();
    expect(hulls.get('dart')).not.toBeNull();
  });

  it('is the ship drawn, fitted: 1 long, and missed beside its body', () => {
    const fleet = fakeFleet();
    const s = slices();
    const hulls = createHitHulls({ fleet, idle: s.idle });
    hulls.want(['dart']);
    s.run();
    const hull = hulls.get('dart');
    // 2 long fitted by a half: its nose at z 0.5, its side at x 0.05
    expect(segmentHit(hull, pose(), [0, 1, 0.49], [0, -1, 0.49])).not.toBeNull();
    expect(segmentHit(hull, pose(), [0, 1, 0.52], [0, -1, 0.52])).toBeNull();
    expect(segmentHit(hull, pose(), [0.04, 1, 0], [0.04, -1, 0])).not.toBeNull();
    expect(segmentHit(hull, pose(), [0.07, 1, 0], [0.07, -1, 0])).toBeNull();
    // and at the size it flies at
    expect(segmentHit(hull, pose(10), [0.4, 5, 0], [0.4, -5, 0])).not.toBeNull();
  });

  it('gives a built ship back to the fleet, and keeps nothing of a model’s copy', () => {
    const fleet = fakeFleet();
    const s = slices();
    const hulls = createHitHulls({ fleet, idle: s.idle });
    hulls.want(['dart']);
    s.run();
    expect(fleet.stocked.map(([k]) => k)).toEqual(['dart']);
    fleet.load();
    hulls.want(['dart']);
    s.run();
    expect(fleet.stocked).toHaveLength(1);
  });

  it('makes one kind a slice, each once, the last asked for first', () => {
    const fleet = fakeFleet();
    const s = slices();
    const hulls = createHitHulls({ fleet, idle: s.idle });
    hulls.want(['dart', 'kite', 'dart']);
    hulls.want(['kite']);
    s.run();
    expect(fleet.builds).toBe(1);
    expect(hulls.get('kite')).not.toBeNull(); // (a ship that has just come in is nearer a shot than one asked for at the start)
    expect(hulls.get('dart')).toBeNull();
    s.run();
    expect(fleet.builds).toBe(2);
    expect(hulls.get('dart')).not.toBeNull();
    hulls.want(['dart', 'kite']);
    expect(s.jobs).toHaveLength(0);
  });

  it('is made again when the loaded model takes over from the built one', () => {
    const fleet = fakeFleet();
    const s = slices();
    const hulls = createHitHulls({ fleet, idle: s.idle });
    hulls.want(['dart']);
    s.run();
    const wide = (hull) => segmentHit(hull, pose(), [0.2, 1, 0], [0.2, -1, 0]) !== null;
    expect(wide(hulls.get('dart'))).toBe(false);
    fleet.load();
    // (the stand-in’s holds until the model’s own is made; asking is what queues it)
    expect(wide(hulls.get('dart'))).toBe(false);
    s.run();
    expect(wide(hulls.get('dart'))).toBe(true);
  });

  it('has nothing for the galaxy’s `hunter/` keys, a kind not here yet, or one that fails', () => {
    const fleet = fakeFleet();
    const s = slices();
    const hulls = createHitHulls({ fleet, idle: s.idle });
    hulls.want(['hunter/dart', 'ghost', 'broken', null]);
    s.run();
    s.run();
    expect(hulls.get('hunter/dart')).toBeNull();
    expect(hulls.get('ghost')).toBeNull();
    expect(hulls.get('broken')).toBeNull();
    // (a kind not here yet is asked for again later)
    hulls.want(['ghost']);
    expect(s.jobs).toHaveLength(1);
  });

  it('keeps more of a big ship', () => {
    const ball = () => {
      const group = new THREE.Group();
      group.add(new THREE.Mesh(new THREE.SphereGeometry(0.5, 96, 64), new THREE.MeshStandardMaterial()));
      return { group, fit: 1, model: true };
    };
    const fleet = { has: () => true, loaded: () => true, make: ball, stock() {} };
    const s = slices();
    const hulls = createHitHulls({ fleet, big: (k) => k === 'gunship', idle: s.idle });
    hulls.want(['gunship', 'dart']);
    s.run();
    s.run();
    expect(hulls.get('dart').rays.count).toBeLessThanOrEqual(HULL_TRIS.small);
    expect(hulls.get('gunship').rays.count).toBeGreaterThan(HULL_TRIS.small);
    expect(hulls.get('gunship').rays.count).toBeLessThanOrEqual(HULL_TRIS.big);
  });

  it('keeps every triangle of a capital ship, so a shot down onto a dome on its tower meets the dome', () => {
    // a long slab of a hull with a small dome standing on it, the slab cut fine (the grid that thins a hull melts the dome)
    const ship = () => {
      const group = new THREE.Group();
      const slab = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.1, 1, 30, 2, 60), new THREE.MeshStandardMaterial());
      const dome = new THREE.Mesh(new THREE.SphereGeometry(0.02, 24, 12), new THREE.MeshStandardMaterial());
      dome.position.set(0.1, 0.07, -0.4);
      group.add(slab, dome);
      return { group, fit: 1, model: true };
    };
    const fleet = { has: () => true, loaded: () => true, make: ship, stock() {} };
    const drawn = (() => {
      let n = 0;
      ship().group.traverse((o) => o.isMesh && (n += o.geometry.index.count / 3));
      return n;
    })();
    expect(drawn).toBeGreaterThan(HULL_TRIS.big);
    expect(drawn).toBeLessThanOrEqual(HULL_TRIS.capital);
    const s = slices();
    const hulls = createHitHulls({ fleet, big: () => true, capital: (k) => k === 'flagship', idle: s.idle });
    hulls.want(['flagship', 'freighter']);
    s.run();
    s.run();
    expect(hulls.get('flagship').rays.count).toBe(drawn);
    expect(hulls.get('freighter').rays.count).toBeLessThanOrEqual(HULL_TRIS.big);
    // straight down onto the dome's crown: met at the crown as drawn, where the thinned hull has it sunk
    const crown = (kind) => segmentHit(hulls.get(kind), pose(), [0.1, 1, -0.4], [0.1, -1, -0.4]).point[1];
    expect(crown('flagship')).toBeCloseTo(0.09, 4);
    expect(0.09 - crown('freighter')).toBeGreaterThan(0.001);
  });

  it('makes nothing once disposed', () => {
    const fleet = fakeFleet();
    const s = slices();
    const hulls = createHitHulls({ fleet, idle: s.idle });
    hulls.want(['dart']);
    hulls.dispose();
    s.run();
    expect(fleet.builds).toBe(0);
    expect(hulls.get('dart')).toBeNull();
  });

  it('makes one for a kind wanted before there was anything of it to draw, once there is', () => {
    const fleet = fakeFleet();
    let here = false;
    fleet.has = () => here;
    const s = slices();
    const hulls = createHitHulls({ fleet, idle: s.idle });
    hulls.want(['dart']);
    s.run();
    expect(hulls.get('dart')).toBeNull();
    expect(s.jobs.length).toBe(0); // (and nothing is asked while there is still nothing)
    here = true;
    expect(hulls.get('dart')).toBeNull(); // (not in the frame that asked)
    s.run();
    expect(hulls.get('dart').rays.count).toBeGreaterThan(0);
  });

  it('measures a built one the fleet still hides while its shaders are made, and leaves it hidden', () => {
    // (the real fleet: a kind that is only ever built, its shaders never done, none made ahead)
    const box = () => {
      const group = new THREE.Group();
      group.add(new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.1, 1), new THREE.MeshStandardMaterial()));
      return { group, size: { x: 0.2, y: 0.1, z: 1 }, update() {}, dispose() {} };
    };
    const fleet = createFleet({ glb: {}, build: box, prepare: () => new Promise(() => {}) });
    const s = slices();
    const hulls = createHitHulls({ fleet, idle: s.idle });
    hulls.want(['shuttle']);
    s.run();
    const hull = hulls.get('shuttle');
    expect(hull).not.toBeNull();
    expect(hull.rays.count).toBeGreaterThan(0);
    // (and still out of sight, as the fleet left it: it shows once its shaders are made)
    const stocked = fleet.make('shuttle');
    expect(stocked.group.children[0].visible).toBe(false);
  });
});

describe('the map’s hit shapes made elsewhere (a worker’s build)', () => {
  // (a build that answers when told: what lib/combat/hullBuilds.js does in a worker)
  function later() {
    const out = [];
    const build = (positions, indices, opts) =>
      new Promise((resolve) => out.push({ opts, answer: () => resolve(hullFromTriangles(positions, indices, opts)) }));
    return { build, out };
  }
  const flush = () => new Promise((r) => setTimeout(r, 0));

  it('has none while the hull is out, asks for it once, and has it once it is back', async () => {
    const fleet = fakeFleet();
    const s = slices();
    const b = later();
    const hulls = createHitHulls({ fleet, idle: s.idle, build: b.build });
    hulls.want(['dart']);
    s.run();
    expect(b.out).toHaveLength(1);
    expect(b.out[0].opts).toEqual({ maxTris: HULL_TRIS.small, name: 'dart' });
    expect(hulls.get('dart')).toBeNull();
    hulls.want(['dart']);
    s.run();
    expect(b.out).toHaveLength(1); // (on its way: not asked again)
    b.out[0].answer();
    await flush();
    const hull = hulls.get('dart');
    expect(segmentHit(hull, pose(), [0, 1, 0.49], [0, -1, 0.49])).not.toBeNull();
    expect(segmentHit(hull, pose(), [0, 1, 0.52], [0, -1, 0.52])).toBeNull();
  });

  it('sends the next kind once the last one’s hull is back: one out at a time', async () => {
    const fleet = fakeFleet();
    const s = slices();
    const b = later();
    const hulls = createHitHulls({ fleet, idle: s.idle, build: b.build });
    hulls.want(['dart', 'skiff']);
    s.run();
    s.run();
    expect(b.out).toHaveLength(1);
    b.out[0].answer();
    await flush();
    s.run();
    expect(b.out).toHaveLength(2);
    b.out[1].answer();
    await flush();
    expect(hulls.get('dart')).not.toBeNull();
    expect(hulls.get('skiff')).not.toBeNull();
  });

  it('keeps nothing that comes back after it is let go, and a failed build leaves the ball', async () => {
    const fleet = fakeFleet();
    const s = slices();
    const b = later();
    const hulls = createHitHulls({ fleet, idle: s.idle, build: b.build });
    hulls.want(['dart']);
    s.run();
    hulls.dispose();
    b.out[0].answer();
    await flush();
    expect(hulls.get('dart')).toBeNull();

    const warn = console.warn;
    console.warn = () => {};
    try {
      const h2 = createHitHulls({ fleet: fakeFleet(), idle: s.idle, build: () => Promise.reject(new Error('worker gone')) });
      h2.want(['dart']);
      s.run();
      await flush();
      expect(h2.get('dart')).toBeNull();
      h2.want(['dart']);
      expect(s.jobs).toHaveLength(0); // (made, as a ball: not asked for again)
    } finally {
      console.warn = warn;
    }
  });
});

describe('a measured kind', () => {
  it('keeps the budget lib/combat/shipParts.js measured for it', () => {
    const ball = () => {
      const group = new THREE.Group();
      group.add(new THREE.Mesh(new THREE.SphereGeometry(0.5, 128, 96), new THREE.MeshStandardMaterial()));
      return { group, fit: 1, model: true };
    };
    const fleet = { has: () => true, loaded: () => true, make: ball, stock() {} };
    const s = slices();
    const hulls = createHitHulls({ fleet, big: () => true, idle: s.idle });
    hulls.want(['cruiser']);
    s.run();
    expect(hulls.get('cruiser').rays.count).toBeGreaterThan(HULL_TRIS.big);
  });
});
