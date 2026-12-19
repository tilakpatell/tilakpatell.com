// The traffic as a population (lib/ai/population.js), in Node: stand-in
// models, a fake fleet, Math.random seeded. Nothing everyday comes into
// being where the camera sees it, nor goes while it's in sight (for a
// while); a shock out here sends the civilians near it off their way and
// keeps new ones from coming near it; someone's script feels none of it.
import * as THREE from 'three';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('./glbFleet', () => ({ createFleet: () => null }));
vi.mock('./trafficModels', () => ({
  TRAFFIC: { starwars: ['tie', 'interceptor', 'xwing', 'shuttle', 'destroyer'], rickmorty: ['patrol', 'federation', 'gromflomite', 'meeseeks', 'birdperson'] },
}));

const { CROWD, TYPES, createTraffic } = await import('./traffic');
const { SIDES } = await import('./sides');
const { PLACES } = await import('./deep');
const { SOLIDS } = await import('./ship');
const { dockable } = await import('./lanes');
const { SHOCK } = await import('../../lib/ai/population');

const seeded = (seed = 7) => () => {
  seed = (seed * 1664525 + 1013904223) >>> 0;
  return seed / 4294967296;
};
let random;
beforeEach(() => {
  random = vi.spyOn(Math, 'random').mockImplementation(seeded(11));
});
afterEach(() => random.mockRestore());

function fakeFleet() {
  const made = [];
  return {
    made,
    has: () => true,
    loaded: () => false,
    want() {},
    make(kind) {
      const m = { kind, group: new THREE.Group(), size: new THREE.Vector3(1, 1, 1), update() {}, dispose() {} };
      made.push(m);
      return m;
    },
  };
}
const DT = 0.1;
const PX = 900;
const planet = PLACES.find((p) => p.kind === 'planet' && dockable(p));
const parked = { x: planet.at[0] + planet.reach + 5, y: planet.at[1], z: planet.at[2], heading: 0, speed: 0 };
const setup = (yaw = 0) => {
  const fleet = fakeFleet();
  const parent = new THREE.Group();
  parent.rotation.y = yaw; // (the map turns under the camera, as the scene's does)
  parent.updateMatrixWorld(true);
  const traffic = createTraffic(parent, { fleet });
  traffic.setCrew('xwing');
  return { fleet, parent, traffic };
};
const cameraAt = (parent, from, to) => {
  const camera = new THREE.PerspectiveCamera(60, 16 / 9, 0.08, 45000);
  const w = (p) => parent.localToWorld(new THREE.Vector3(...p));
  camera.position.copy(w(from));
  camera.lookAt(w(to));
  camera.updateMatrixWorld(true);
  return camera;
};
// how many pixels across a ball in `parent`'s space is drawn, by three's
// own frustum: 0 out of it (the check the traffic's own sums must agree with)
const drawnPx = (camera, parent, local, r) => {
  const at = parent.localToWorld(local.clone());
  const frustum = new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
  if (!frustum.intersectsSphere(new THREE.Sphere(at, r))) return 0;
  const z = at.clone().sub(camera.position).dot(camera.getWorldDirection(new THREE.Vector3()));
  return z <= r ? Infinity : (r * PX) / (z * Math.tan(Math.PI / 6));
};

describe('nothing everyday comes into being where you can see it', () => {
  // the camera behind the ship, looking past it at the planet the traffic flies round
  const run = (withCamera) => {
    random.mockImplementation(seeded(5));
    const { fleet, parent, traffic } = setup(0.9);
    const camera = cameraAt(parent, [parked.x + 14, parked.y + 3, parked.z + 6], planet.at);
    const born = new Set();
    let popped = 0;
    let fresh = 0;
    for (let i = 0; i < 3000; i++) {
      traffic.update(DT, i * DT, parked, withCamera ? { camera, px: PX } : {});
      for (const g of traffic.groups) {
        if (born.has(g.id)) continue;
        born.add(g.id);
        if (g.event || g.port || g.dock || g.fade) continue; // (one that fades in, lands or launches comes in at nothing)
        fresh++;
        const ms = fleet.made.filter((m) => m.group.parent && g.ships.some((p) => m.group.position.distanceTo(new THREE.Vector3(...p)) < 1e-6));
        if (ms.some((m) => drawnPx(camera, parent, m.group.position, TYPES[m.kind].size * 0.5) >= 3)) popped++;
      }
    }
    return { popped, fresh, born: born.size };
  };

  it('without the camera some groups start in plain sight (so the test sees something)', () => {
    const { popped, fresh } = run(false);
    expect(fresh).toBeGreaterThan(20);
    expect(popped).toBeGreaterThan(0);
  });

  it('with it, every one starts out of sight or fades in, on a turned map', () => {
    const { popped, fresh } = run(true);
    expect(fresh).toBeGreaterThan(20);
    expect(popped).toBe(0);
  });
});

describe('nothing everyday goes while it is in sight (for a while)', () => {
  // follow one everyday group with the camera to the end of its way, and on
  const follow = (lookAway) => {
    random.mockImplementation(seeded(3));
    const { parent, traffic } = setup();
    let camera = cameraAt(parent, [0, 5000, 0], [0, 0, 0]);
    let id = null;
    let endedAt = null;
    let overAt = null;
    for (let i = 0; i < 6000 && endedAt === null; i++) {
      const t = i * DT;
      traffic.update(DT, t, parked, { camera, px: PX });
      const gs = traffic.groups;
      id ??= gs.find((g) => !g.event && !g.port && !g.dock && !g.fade && g.t > 0.5 && !TYPES[g.kind].big)?.id ?? null;
      if (id === null) continue;
      const g = gs.find((x) => x.id === id);
      if (!g) {
        endedAt = t;
        break;
      }
      if (g.t >= 1 && overAt === null) overAt = t;
      const lead = g.lead;
      // a little behind and above it, looking at it; or, past its end, the other way
      camera = lookAway && g.t >= 1 ? cameraAt(parent, [lead[0], lead[1] + 1, lead[2] + 3], [lead[0], lead[1] + 1, lead[2] + 50]) : cameraAt(parent, [lead[0], lead[1] + 1, lead[2] - 3], lead);
    }
    return { id, overAt, endedAt };
  };

  it('flies on past its end while it is watched, then shrinks away', () => {
    const { id, overAt, endedAt } = follow(false);
    expect(id).not.toBeNull();
    expect(overAt).not.toBeNull();
    expect(endedAt - overAt).toBeGreaterThanOrEqual(CROWD.linger - DT);
    expect(endedAt - overAt).toBeLessThanOrEqual(CROWD.linger + CROWD.gone + 3 * DT);
  });

  it('goes at once when nobody is looking', () => {
    const { overAt, endedAt } = follow(true);
    expect(endedAt - overAt).toBeLessThanOrEqual(2 * DT + 1e-9);
  });

  it('with no camera it goes at its end, as it always did', () => {
    const { parent, traffic } = setup();
    void parent;
    for (let i = 0; i < 2000; i++) traffic.update(DT, i * DT, parked);
    expect(traffic.groups.every((g) => g.over === 0)).toBe(true);
  });
});

describe('a shock out here', () => {
  // a freighter coming past, and a blast where its lead is
  const blastOnFreighter = () => {
    random.mockImplementation(seeded(11));
    const { traffic } = setup();
    traffic.soon('freighter', true);
    let g = null;
    for (let i = 0; i < 400 && !g; i++) {
      traffic.update(DT, i * DT, parked);
      g = traffic.groups.find((x) => x.kind === 'freighter' && x.flyby && x.t > 0.15 && x.t < 0.5) ?? null;
    }
    return { traffic, g };
  };

  it('sends a civilian off its way, away from it, at no more than half its speed, never into anything solid', () => {
    const { traffic, g } = blastOnFreighter();
    expect(g).not.toBeNull();
    traffic.shock('blast', g.lead);
    let most = 0;
    let last = traffic.groups.find((x) => x.id === g.id).veer;
    for (let i = 0; i < 30; i++) {
      traffic.update(DT, 100 + i * DT, parked);
      const now = traffic.groups.find((x) => x.id === g.id);
      if (!now) break;
      expect(now.mode).toBe('flee');
      most = Math.max(most, now.veer - last);
      last = now.veer;
      for (const p of now.ships) for (const o of SOLIDS) expect(Math.hypot(p[0] - o.at[0], p[1] - o.at[1], p[2] - o.at[2])).toBeGreaterThan(o.r);
    }
    expect(last).toBeGreaterThan(3);
    expect(most).toBeLessThanOrEqual(TYPES.freighter.speed * CROWD.aside * DT + 1e-9);
  });

  it('and once it is over the veer eases back on to its way', () => {
    const { traffic, g } = blastOnFreighter();
    traffic.shock('shots', g.lead); // (shots: over in a few seconds, while it's still flying)
    const veers = [];
    for (let i = 0; i < 600; i++) {
      traffic.update(DT, 100 + i * DT, parked);
      const now = traffic.groups.find((x) => x.id === g.id);
      if (!now) break;
      veers.push(now.veer);
    }
    const peak = Math.max(...veers);
    const at = veers.indexOf(peak);
    expect(peak).toBeGreaterThan(1);
    expect(veers.length - at).toBeGreaterThan(20); // (it flew on a good while after)
    expect(veers.at(-1)).toBeLessThan(peak * 0.25);
  });

  it('a ship shot down is a blast, and leaves a wreck', () => {
    const { traffic, g } = blastOnFreighter();
    const [x, y, z] = g.lead;
    const h = traffic.hit(new THREE.Vector3(x - 2, y, z), new THREE.Vector3(x + 2, y, z));
    expect(h).not.toBeNull();
    const kinds = traffic.shocks.map((s) => s.kind);
    expect(kinds).toContain('blast');
    expect(kinds).toContain('wreck');
  });

  it('touches nobody’s script: a convoy flies its way', () => {
    random.mockImplementation(seeded(2));
    const { traffic } = setup();
    expect(traffic.convoy(parked, SIDES.starwars)).toBe(true);
    traffic.update(DT, 0, parked);
    const c = traffic.groups.find((x) => x.event === 'convoy');
    traffic.shock('blast', c.ships[1]);
    for (let i = 0; i < 40; i++) {
      traffic.update(DT, (i + 1) * DT, parked);
      const now = traffic.groups.find((x) => x.id === c.id);
      expect(now.mode).toBe('hold');
      expect(now.veer).toBe(0);
    }
  });

  it('keeps every new civilian’s way clear of it while it lasts; fighters still come', () => {
    const near = (shocked, at) => {
      random.mockImplementation(seeded(9));
      const { traffic } = setup();
      const born = new Map(); // id → whether it was born while the shock was going
      let closest = Infinity;
      let where = null;
      let civil = 0;
      let armed = 0;
      for (let i = 0; i < 1500; i++) {
        if (shocked && i % 50 === 0) traffic.shock('blast', at); // (a fight going on where you are)
        traffic.update(DT, i * DT, parked);
        for (const g of traffic.groups) {
          if (!born.has(g.id)) {
            born.set(g.id, i > 0);
            if (g.event || !born.get(g.id)) continue;
            if (TYPES[g.kind].civil) civil++;
            else armed++;
          }
          if (!born.get(g.id) || g.event || !TYPES[g.kind].civil) continue;
          for (const p of g.ships) {
            const d = Math.hypot(p[0] - at[0], p[1] - at[1], p[2] - at[2]);
            if (d < closest) [closest, where] = [d, [p[0], p[1], p[2]]];
          }
        }
      }
      return { closest, where, civil, armed };
    };
    // (the fight where a civilian came nearest the parked ship with nothing
    // going on: one flies right through there without it. It was beside the
    // ship, under 25 off; the worlds grew half again, 2026-12-08, and the
    // lanes round them with their reach, and the nearest is now 56 off)
    const calm = near(false, [parked.x, parked.y, parked.z]);
    expect(calm.where).not.toBeNull();
    expect(calm.closest).toBeLessThan(SHOCK.blast.reach); // (and that's still where you are, in a blast's reach)
    const shaken = near(true, calm.where);
    expect(shaken.civil).toBeGreaterThan(0);
    expect(shaken.armed).toBeGreaterThan(0);
    expect(shaken.closest).toBeGreaterThan(SHOCK.blast.block * 0.5);
  });
});

// someone's script keeps its time and place, so its ship can't start further
// back out of sight as an everyday one does: one that would start in sight
// fades in where it starts, from nothing (the owner's rule: nothing pops in)
describe('an event’s ship doesn’t pop in either', () => {
  it('a distress call that starts in sight fades in there; one out of sight is drawn whole', () => {
    const { fleet, parent, traffic } = setup();
    const camera = cameraAt(parent, [parked.x + 14, parked.y + 3, parked.z + 6], planet.at);
    const seen = { in: 0, out: 0 };
    for (let i = 0; i < 40; i++) {
      traffic.clear();
      traffic.update(DT, i - DT, parked, { camera, px: PX }); // (the view it's called in: a frame's)
      traffic.clear();
      const ship = traffic.distress(parked, SIDES.starwars);
      if (!ship) continue;
      traffic.update(DT, i, parked, { camera, px: PX });
      const g = traffic.groups.find((x) => x.event === 'distress');
      const m = fleet.made.find((x) => x.group === ship); // (kept models are used again)
      const px = drawnPx(camera, parent, ship.position, TYPES[m.kind].size * 0.5);
      if (px >= 3) {
        seen.in++;
        expect(g.fade).toBe(true);
        expect(ship.scale.z).toBeGreaterThan(ship.scale.x * 2);
        expect(parent.children.some((c) => c.name === 'a jump’s flash' && c.visible)).toBe(true);
      } else seen.out++;
    }
    expect(seen.in).toBeGreaterThan(0); // (so the test sees one)
  });

  it('an escort’s ship drops in out of hyperspace where it starts', () => {
    const { parent, traffic } = setup();
    const path = [
      [parked.x + 20, parked.y, parked.z],
      [parked.x + 20, parked.y, parked.z - 60],
      [parked.x + 20, parked.y, parked.z - 120],
    ];
    const run = traffic.escort(path, 2, SIDES.starwars);
    traffic.update(DT, DT, parked);
    expect(run.ship.scale.z).toBeGreaterThan(run.ship.scale.x * 2);
    expect(parent.children.some((c) => c.name === 'a jump’s flash' && c.visible)).toBe(true);
    for (let t = 2 * DT; t < 6; t += DT) traffic.update(DT, t, parked);
    expect(run.ship.scale.z).toBeCloseTo(run.ship.scale.x, 5);
    expect(traffic.groups.find((x) => x.event === 'escort').fade).toBe(true);
  });
});
