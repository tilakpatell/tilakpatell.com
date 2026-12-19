import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { METEOR_SIZE, STORM_ROCK, createMeteors, meetsRock, meteorTurn, stormPlan } from './meteors';
import { HERO_LEVEL, heroFrom, heroUrl } from './heroRocks';
import { stone } from '../../lib/three/stone';
import { faceGridOf } from '../../lib/three/faceGrid';
import { parseGlb } from '../../lib/three/fixtures/glb.js';
import { fitted, fromScene } from './meshyProps';
import { ROCK_SCALE } from './scale';

// (how far a storm scatters its rocks across its lane and up from it: four and three, grown by ROCK_SCALE)
const ACROSS = 4 * ROCK_SCALE;
const UP = 3 * ROCK_SCALE;

const seeded = (seed = 1) => () => {
  seed = (seed * 16807) % 2147483647;
  return seed / 2147483647;
};

describe('a meteor storm', () => {
  it('is a stream of rocks along its lane, all going its way, none on top of another, each a size', () => {
    const lane = [
      [-70, 2, 60],
      [70, 2, 60],
    ];
    const rocks = stormPlan(lane, seeded(4), 24);
    expect(rocks).toHaveLength(24);
    for (const r of rocks) {
      // along the lane's first stretch, scattered a little across and up
      expect(r.at[0]).toBeGreaterThanOrEqual(-70 - 4);
      expect(r.at[0]).toBeLessThanOrEqual(-70 + 40 + 4);
      expect(Math.abs(r.at[2] - 60)).toBeLessThanOrEqual(ACROSS);
      expect(Math.abs(r.at[1] - 2)).toBeLessThanOrEqual(UP);
      // moving the lane's way, 12 to 16 a second
      const speed = Math.hypot(...r.vel);
      expect(speed).toBeGreaterThanOrEqual(12);
      expect(speed).toBeLessThanOrEqual(16);
      expect(r.vel[0] / speed).toBeGreaterThan(0.99);
      // (each rock grown against the ship as the home belt’s are: 0.25 to 0.7 till then)
      expect(METEOR_SIZE).toEqual([0.25 * ROCK_SCALE, 0.7 * ROCK_SCALE]);
      expect(r.size).toBeGreaterThanOrEqual(METEOR_SIZE[0]);
      expect(r.size).toBeLessThanOrEqual(METEOR_SIZE[1]);
    }
    for (const a of rocks) for (const b of rocks) if (a !== b) expect(Math.hypot(a.at[0] - b.at[0], a.at[1] - b.at[1], a.at[2] - b.at[2])).toBeGreaterThan(a.size + b.size);
  });

  it('hits the ship it tunnels through between two frames, and frees its draw when disposed', () => {
    const parent = new THREE.Group();
    const m = createMeteors(parent, { small: true });
    // a stream across a ship's path far out in the open, so a lane is found
    const ship = { x: 2000, y: 100, z: -1500, heading: 2.2, speed: 0 };
    let seed = 8;
    const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    expect(m.storm(ship, rand)).toBe(true);
    const rock = m.targets[0];
    // the ship a frame before: well short of the rock; a frame on: well past it, straight through
    const before = { x: rock.at.x, y: rock.at.y, z: rock.at.z + 3 };
    m.update(1 / 60, before);
    const after = { x: rock.at.x, y: rock.at.y, z: rock.at.z - 3 };
    const events = m.update(1 / 60, after);
    expect(events.map((e) => e.type)).toContain('meteor');
    expect(m.count).toBeLessThan(m.targets.length + 1);
    const mesh = parent.children.find((o) => o.name === 'meteors');
    let freed = false;
    mesh.dispose = () => (freed = true);
    m.dispose();
    expect(freed).toBe(true);
    expect(parent.children).toHaveLength(0);
  });
});

describe('a meteor storm out there', () => {
  it('runs clear of the solids it is given (a generated planet’s, the frame’s)', () => {
    const m = createMeteors(new THREE.Group(), { small: true });
    const ship = { x: 2000, y: 100, z: -1500, heading: 2.2, speed: 0 };
    // (the ship by a planet that fills everything round it: no room for a stream)
    expect(m.storm(ship, seeded(3), [{ id: 'planet', at: [ship.x, ship.y - 4000, ship.z], r: 4100 }])).toBe(false);
    expect(m.count).toBe(0);
    expect(m.storm(ship, seeded(3), [])).toBe(true);
    m.dispose();
  });
});

describe('a shower along a lane it’s handed, in ice', () => {
  const lane = [
    [5000, 100, -2000],
    [5400, 100, -2000],
  ];
  const ship = { x: 5200, y: 100, z: -1950, heading: 0, speed: 0 };
  const shown = (parent, name) => parent.children.find((o) => o.name === name);

  it('runs the lane it’s handed, pale ice drawn apart from the rock, each shard hitting for what it’s told', () => {
    const parent = new THREE.Group();
    const m = createMeteors(parent);
    // (handed its lane, it's the caller's: no lane of its own, and no say in where)
    expect(m.storm(ship, seeded(5), [{ id: 'planet', at: lane[0], r: 50 }], { lane, look: 'ice', damage: 4, n: 36 })).toBe(true);
    expect(m.count).toBe(36);
    for (const r of m.targets) {
      expect(r.at.x).toBeGreaterThanOrEqual(5000 - 4);
      expect(r.at.x).toBeLessThanOrEqual(5000 + 40 + 4);
      expect(Math.abs(r.at.z + 2000)).toBeLessThanOrEqual(ACROSS);
      expect(r.vel.x).toBeGreaterThan(0);
    }
    const ice = shown(parent, 'meteors ice');
    const rock = shown(parent, 'meteors');
    expect(ice.count).toBe(36);
    expect(rock.count).toBe(0);
    expect(ice.material).not.toBe(rock.material);
    expect(new THREE.Color(ice.material.color).getHSL({}).l).toBeGreaterThan(new THREE.Color(rock.material.color).getHSL({}).l);
    // (a shard through the ship: its own damage)
    const shard = m.targets[0];
    m.update(1 / 60, { x: shard.at.x, y: shard.at.y, z: shard.at.z + 3 });
    const events = m.update(1 / 60, { x: shard.at.x, y: shard.at.y, z: shard.at.z - 3 });
    expect(events.find((e) => e.type === 'meteor').damage).toBe(4);
    // (and rock alongside it, today's, drawn in the rock)
    expect(m.storm(ship, seeded(3), [])).toBe(true);
    expect(rock.count).toBeGreaterThan(0);
    m.clear();
    expect(ice.count).toBe(0);
    expect(rock.count).toBe(0);
    m.dispose();
    expect(parent.children).toHaveLength(0);
  });

  it('takes no more than its ice can hold, fewer on a phone, and draws nothing at rest', () => {
    const parent = new THREE.Group();
    const m = createMeteors(parent, { small: true });
    expect(shown(parent, 'meteors ice').count).toBe(0);
    m.storm(ship, seeded(7), [], { lane, look: 'ice', n: 99 });
    expect(m.count).toBe(24);
    m.clear();
    // (handed a count of rock, that many: a black hole's debris)
    m.storm(ship, seeded(7), [], { lane, n: 10 });
    expect(m.count).toBe(10);
    expect(shown(parent, 'meteors').count).toBe(10);
    m.dispose();
  });
});

describe('the ice at rest', () => {
  const lane = [
    [5000, 100, -2000],
    [5400, 100, -2000],
  ];
  const ship = { x: 5200, y: 100, z: -1950, heading: 0, speed: 0 };
  // (an instanced mesh of none still makes a draw call: three counts it, and sends it)
  it('is hidden while it has no shards, so it makes no draw at rest, and shown while it has', () => {
    const parent = new THREE.Group();
    const m = createMeteors(parent);
    const ice = parent.children.find((o) => o.name === 'meteors ice');
    expect(ice.visible).toBe(false);
    m.storm(ship, seeded(5), [], { lane, look: 'ice', n: 12 });
    expect(ice.visible).toBe(true);
    m.clear();
    expect(ice.visible).toBe(false);
    // (rock alone leaves it hidden)
    m.storm(ship, seeded(3), []);
    expect(ice.visible).toBe(false);
    m.dispose();
  });
});

describe('rocks near an open rift', () => {
  const mouth = [0, 0, 0];
  const axis = [0, 0, 1];
  const fly = (m, secs, open = 1) => {
    const gone = [];
    for (let i = 0; i < secs * 60; i++) {
      gone.push(...m.well(mouth, axis, 4, open, 1 / 60));
      m.update(1 / 60, null);
    }
    return gone;
  };

  it('puts the rocks it’s handed where it’s told, as many as it holds', () => {
    const m = createMeteors(new THREE.Group(), { small: true });
    const ids = m.add(Array.from({ length: 30 }, (_, i) => ({ at: [i, 0, 20], vel: [0, 0, 0], size: 0.5 })), { damage: 3 });
    expect(ids).toHaveLength(16);
    expect(m.count).toBe(16);
    expect(m.targets[3].at.toArray()).toEqual([3, 0, 20]);
    expect(m.targets[3].damage).toBe(3);
  });

  it('draws them in and swallows them, drawn out along their fall as they speed', () => {
    const m = createMeteors(new THREE.Group());
    m.add([
      { at: [20, 0, 0], vel: [0, 0, 0], size: 0.5 },
      { at: [-12, 9, 0], vel: [0, 6, 0], size: 0.3 },
      { at: [500, 0, 0], vel: [0, 0, 0], size: 0.5 },
    ]);
    let stretched = 0;
    for (let i = 0; i < 6 * 60; i++) {
      m.well(mouth, axis, 4, 1, 1 / 60);
      for (const r of m.targets) stretched = Math.max(stretched, r.stretch ?? 0);
      m.update(1 / 60, null);
    }
    expect(stretched).toBeGreaterThan(1);
    // (the one out of its reach is left alone, and not drawn out)
    expect(m.count).toBe(1);
    expect(m.targets[0].at.x).toBe(500);
    expect(m.targets[0].stretch).toBe(0);
  });

  it('says which it swallowed, and where, and leaves them be while it is shut', () => {
    const m = createMeteors(new THREE.Group());
    const [id] = m.add([{ at: [10, 0, 0], vel: [0, 0, 0], size: 0.4 }]);
    expect(fly(m, 2, 0)).toHaveLength(0);
    const gone = fly(m, 6);
    expect(gone.map((g) => g.id)).toEqual([id]);
    expect(Math.hypot(...gone[0].at.toArray())).toBeLessThan(2);
  });

  it('gives up one it’s asked for, once', () => {
    const m = createMeteors(new THREE.Group());
    const [id] = m.add([{ at: [10, 2, 0], vel: [0, 0, 0], size: 2 }]);
    expect(m.take(id)).toEqual({ at: new THREE.Vector3(10, 2, 0), size: 2 });
    expect(m.take(id)).toBeNull();
    expect(m.count).toBe(0);
  });
});

describe('a meteor met where it’s drawn', () => {
  const T = 3.7;
  // (the rock as it's drawn: its shape, turned and scaled by meteorTurn at the clock, where it is)
  const drawn = (r, geometry) => {
    const q = new THREE.Quaternion();
    const sc = new THREE.Vector3();
    meteorTurn(r, T, q, sc);
    const mesh = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
    mesh.matrixAutoUpdate = false;
    mesh.matrix.compose(r.at, q, sc);
    mesh.matrixWorld.copy(mesh.matrix);
    return mesh;
  };
  // (how far the drawn face stands from its middle along the line out through p: the outermost three's raycaster meets)
  const faceThrough = (mesh, at, p) => {
    const u = p.clone().sub(at).normalize();
    const far = 50;
    const hits = new THREE.Raycaster(at.clone().addScaledVector(u, far), u.clone().negate(), 0, far).intersectObject(mesh, false);
    return hits.length ? far - hits[0].distance : 0;
  };
  const rockOf = (o) => ({ at: new THREE.Vector3(4, -2, 9), vel: new THREE.Vector3(0.3, 0, 1), size: 0.6, spin: [0.7, -1.1, 0.4], stretch: 0, ...o });
  let seed = 3;
  const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) * 2 - 1;

  it('holds a point as inside where it lies within the drawn face along the line from the middle: stone, Meshy’s, the hero rock, turned and drawn out', async () => {
    const base = stone(4242, { detail: 3, smooth: true });
    const shapes = { stone: base };
    for (const name of ['asteroid', 'ice']) shapes[name] = fitted(fromScene((await parseGlb(`public/models/universe/props/${name}.glb`)).scene).geometry, base);
    // (the storm's rock as it is drawn: the hero rock's Low rung, fitted to the stone)
    shapes[STORM_ROCK.id] = fitted(heroFrom(await parseGlb(`public${heroUrl(STORM_ROCK.id, HERO_LEVEL.low)}`)).geometry, base);
    let inside = 0;
    let outside = 0;
    for (const [name, geometry] of Object.entries(shapes))
      for (const stretch of [0, 1.6]) {
        const r = rockOf({ stretch });
        const mesh = drawn(r, geometry);
        for (let n = 0; n < 300; n++) {
          const p = r.at.clone().add(new THREE.Vector3(rand(), rand(), rand()).multiplyScalar(r.size * 1.3 * (stretch ? 2.2 : 1)));
          const face = faceThrough(mesh, r.at, p);
          const d = p.distanceTo(r.at);
          // (well clear of the face either way: the instance's matrix is 32-bit, and a point on the face is either)
          if (Math.abs(d - face) < 1e-3) continue;
          const met = meetsRock(r, p, p, 0, geometry, T);
          expect(met, `${name} stretch ${stretch} ${n}`).toBe(d < face);
          if (met) inside++;
          else outside++;
        }
      }
    expect(inside).toBeGreaterThan(200);
    expect(outside).toBeGreaterThan(200);
  }, 120000);

  it('hits a ship that passes a lump past the old ball, and not one through a hollow inside it', () => {
    const geometry = stone(4242, { detail: 3, smooth: true });
    const grid = faceGridOf(geometry);
    // (a still rock, unturned: its face along a way is the shape's own)
    const r = { at: new THREE.Vector3(0, 0, 0), vel: new THREE.Vector3(), size: 1, spin: [0, 0, 0], stretch: 0 };
    let lump = null;
    let hollow = null;
    for (let n = 0; n < 4000 && !(lump && hollow); n++) {
      const u = new THREE.Vector3(rand(), rand(), rand()).normalize();
      const f = grid.face(u.x, u.y, u.z);
      if (!lump && f > 1.25) lump = { u, f };
      if (!hollow && f < 0.7) hollow = { u, f };
    }
    expect(lump && hollow).toBeTruthy();
    // (the ship's way, a short straight across the line out at distance d: its nearest point to the middle is there)
    const across = (u, d) => {
      const side = new THREE.Vector3().crossVectors(u, Math.abs(u.y) < 0.9 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0)).normalize();
      const at = u.clone().multiplyScalar(d);
      return [at.clone().addScaledVector(side, 0.5), at.clone().addScaledVector(side, -0.5)];
    };
    const old = (a, b) => {
      // (main's test: the ship's way within SHIP_R + the size of the middle)
      const ab = b.clone().sub(a);
      const t = Math.min(1, Math.max(0, -a.dot(ab) / ab.lengthSq()));
      return a.clone().addScaledVector(ab, t).length() < 0.3 + r.size;
    };
    // past the old ball (1 + 0.3), inside the lump's face and the ship's reach
    const [la, lb] = across(lump.u, (lump.f + 0.3 + 1.3) / 2);
    expect(old(la, lb)).toBe(false);
    expect(meetsRock(r, la, lb, 0.3, geometry, 0)).toBe(true);
    // inside the old ball, past the hollow's face and the ship's reach
    const [ha, hb] = across(hollow.u, (hollow.f + 0.3 + 1.3) / 2);
    expect(old(ha, hb)).toBe(true);
    expect(meetsRock(r, ha, hb, 0.3, geometry, 0)).toBe(false);
    // and the stream itself, a ship flown across each in a frame
    for (const [{ u, f }, want] of [[lump, true], [hollow, false]]) {
      const m = createMeteors(new THREE.Group());
      m.add([{ at: [0, 0, 0], vel: [0, 0, 0], size: 1 }]);
      m.targets[0].spin = [0, 0, 0];
      const [a, b] = across(u, (f + 0.3 + 1.3) / 2);
      m.update(1 / 60, { x: a.x, y: a.y, z: a.z });
      const events = m.update(1 / 60, { x: b.x, y: b.y, z: b.z });
      expect(events.some((e) => e.type === 'meteor'), String(want)).toBe(want);
    }
  });

  it('pops a rock a bolt meets at its drawn face, not one it passes in a hollow of the old ball', () => {
    const geometry = stone(4242, { detail: 3, smooth: true });
    const grid = faceGridOf(geometry);
    let lump = null;
    for (let n = 0; n < 4000 && !lump; n++) {
      const u = new THREE.Vector3(rand(), rand(), rand()).normalize();
      if (grid.face(u.x, u.y, u.z) > 1.25) lump = u;
    }
    const m = createMeteors(new THREE.Group());
    m.add([{ at: [0, 0, 0], vel: [0, 0, 0], size: 1 }]);
    m.targets[0].spin = [0, 0, 0];
    m.update(1 / 60, null);
    // (a bolt across the lump at 1.2 of the size: past the old ball's 1 + BOLT_R, inside the lump)
    const side = new THREE.Vector3().crossVectors(lump, Math.abs(lump.y) < 0.9 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0)).normalize();
    const at = lump.clone().multiplyScalar(1.2);
    expect(m.hit(at.clone().addScaledVector(side, 2), at.clone().addScaledVector(side, -2))).not.toBeNull();
    expect(m.count).toBe(0);
  });

  it('fades meteors smoothly in and out over 0.8 seconds', () => {
    const parent = new THREE.Group();
    const m = createMeteors(parent, { small: true });
    m.add([{ at: [0, 0, 0], vel: [0, 0, 0], size: 1 }]);
    const mesh = parent.children.find((o) => o.name === 'meteors');
    const m4 = new THREE.Matrix4();
    const pos = new THREE.Vector3();
    const q = new THREE.Quaternion();
    const sc = new THREE.Vector3();
    mesh.getMatrixAt(0, m4);
    m4.decompose(pos, q, sc);
    const startScale = sc.x;
    m.update(1, null);
    mesh.getMatrixAt(0, m4);
    m4.decompose(pos, q, sc);
    const fullScale = sc.x;
    expect(startScale).toBeLessThan(fullScale * 0.05);
    m.update(28.6, null);
    mesh.getMatrixAt(0, m4);
    m4.decompose(pos, q, sc);
    expect(sc.x).toBeLessThan(fullScale);
    expect(sc.x).toBeGreaterThan(fullScale * 0.05);
    m.dispose();
  });
});

