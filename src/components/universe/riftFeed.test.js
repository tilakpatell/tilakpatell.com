import { describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { createMeteors } from './meteors';
import { createRiftFeed } from './riftFeed';
import { RIFT_WELL } from './riftRules';

const seeded = (seed = 1) => () => {
  seed = (seed * 16807) % 2147483647;
  return seed / 2147483647;
};
const R = 4;
const AT = [200, 10, -300];
const SHIP = { x: 200, y: 12, z: -240 };
const far = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const rift = (open = 1, seed = 0.3) => ({ at: [...AT], r: R, open, seed });

// a ship dragged along its path at its speed, as traffic.js flies it (its lead where it is; gone at its end)
const fakeTraffic = () => {
  let g = null;
  return {
    pulled: vi.fn((path, speed) => {
      g = { id: 7, path, speed, t: 0, ended: false };
      return 7;
    }),
    step(dt) {
      if (g && !g.ended) g.t = Math.min(1.0001, g.t + (g.speed * dt) / 40);
      if (g && g.t > 1) g.ended = true;
    },
    progress: (id) => (g && g.id === id && !g.ended ? g.t : null),
    get chart() {
      if (!g || g.ended) return [];
      const [a, b, c] = g.path;
      const t = g.t;
      const p = [0, 1, 2].map((k) => (1 - t) ** 2 * a[k] + 2 * (1 - t) * t * b[k] + t * t * c[k]);
      return [{ id: g.id, kind: 'freighter', x: p[0], y: p[1], z: p[2] }];
    },
    end: vi.fn(() => {
      if (g) g.ended = true;
      return true;
    }),
  };
};
// hunters held by the pull, dragged toward where it holds them at its speed (hunterRules.js's)
const fakeHunters = (at) => {
  const live = at.map((p, i) => ({ id: `h${i}`, at: new THREE.Vector3(...p), size: 1, held: null }));
  return {
    pull: vi.fn((to, r, speed) => {
      for (const h of live) if (h.at.distanceTo(new THREE.Vector3(to.x, to.y, to.z)) <= r) h.held = { to: new THREE.Vector3(to.x, to.y, to.z), speed };
    }),
    step(dt) {
      for (const h of live) if (h.held) h.at.add(h.held.to.clone().sub(h.at).clampLength(0, h.held.speed * dt));
    },
    damage: vi.fn((id) => {
      const i = live.findIndex((h) => h.id === id);
      if (i < 0) return null;
      const [h] = live.splice(i, 1);
      return { id, at: h.at.clone(), size: h.size, down: true };
    }),
    get targets() {
      return live;
    },
    get count() {
      return live.length;
    },
  };
};
const run = (feed, { meteors, traffic, hunters }, secs, r = rift()) => {
  const events = [];
  for (let i = 0; i < secs * 60; i++) {
    events.push(...feed.update(1 / 60, r, SHIP));
    meteors.update(1 / 60, null);
    traffic?.step(1 / 60);
    hunters?.step(1 / 60);
  }
  return events;
};

describe('the rift, as a black hole', () => {
  it('brings nothing and takes nothing while there is none', () => {
    const meteors = createMeteors(new THREE.Group());
    const feed = createRiftFeed({ meteors, rand: seeded(3) });
    expect(feed.update(1 / 60, null, SHIP)).toEqual([]);
    expect(meteors.count).toBe(0);
  });

  it('brings rocks and a moonlet round its mouth once it is open, and drags a ship in a moment later', () => {
    const meteors = createMeteors(new THREE.Group());
    const traffic = fakeTraffic();
    const feed = createRiftFeed({ meteors, traffic, rand: seeded(3) });
    feed.update(1 / 60, rift(0.5), SHIP);
    expect(meteors.count).toBe(0); // (still tearing open)
    feed.update(1 / 60, rift(), SHIP);
    expect(meteors.count).toBeGreaterThan(10);
    for (const rock of meteors.targets) expect(far(rock.at.toArray(), AT)).toBeLessThan(RIFT_WELL.reach * R);
    expect(Math.max(...meteors.targets.map((x) => x.size))).toBeGreaterThan(1.5); // (the moonlet)
    expect(traffic.pulled).not.toHaveBeenCalled();
    run(feed, { meteors, traffic }, 1);
    expect(traffic.pulled).toHaveBeenCalledTimes(1);
    const [path, speed] = traffic.pulled.mock.calls[0];
    expect(path[2]).toEqual(AT);
    expect(speed).toBe(RIFT_WELL.ship);
  });

  it('swallows every rock, breaks the moonlet up at its lip and swallows its pieces, in seconds', () => {
    const meteors = createMeteors(new THREE.Group());
    const feed = createRiftFeed({ meteors, rand: seeded(5) });
    const events = run(feed, { meteors }, 12);
    const gulps = events.filter((e) => e.type === 'gulp');
    const torn = events.filter((e) => e.type === 'torn');
    expect(torn.map((e) => e.what)).toEqual(['moon']);
    expect(far(torn[0].at, AT)).toBeLessThan(RIFT_WELL.lip * R + 3);
    expect(gulps.length).toBeGreaterThan(15); // (its rocks and the moonlet's pieces)
    for (const g of gulps) expect(far(g.at, AT)).toBeLessThan(RIFT_WELL.gulp * R + 1);
    expect(meteors.count).toBe(0);
  });

  it('tears the ship it drags in apart at its lip, or swallows it whole, by the throw', () => {
    const torn = (() => {
      const meteors = createMeteors(new THREE.Group());
      const traffic = fakeTraffic();
      const feed = createRiftFeed({ meteors, traffic, rand: () => 0.01 });
      return { traffic, events: run(feed, { meteors, traffic }, 8) };
    })();
    expect(torn.traffic.end).toHaveBeenCalledWith(7);
    const ship = torn.events.find((e) => e.type === 'torn' && e.what === 'ship');
    expect(ship).toBeTruthy();
    expect(far(ship.at, AT)).toBeLessThan(RIFT_WELL.lip * R * 1.3 + 1);

    const meteors = createMeteors(new THREE.Group());
    const traffic = fakeTraffic();
    const feed = createRiftFeed({ meteors, traffic, rand: () => 0.99 });
    const events = run(feed, { meteors, traffic }, 8);
    expect(traffic.end).not.toHaveBeenCalled();
    expect(events.filter((e) => e.type === 'torn' && e.what === 'ship')).toHaveLength(0);
    expect(events.some((e) => e.type === 'gulp' && e.size === 1.5 && far(e.at, AT) < 1e-9)).toBe(true);
  });

  it('catches hunters near it, drags them in, and takes each at its mouth; none far off', () => {
    const meteors = createMeteors(new THREE.Group());
    const near = [AT[0] + 12, AT[1], AT[2]];
    const off = [AT[0] + 400, AT[1], AT[2]];
    const hunters = fakeHunters([near, off]);
    const feed = createRiftFeed({ meteors, hunters, reduced: true, rand: () => 0.01 });
    const events = run(feed, { meteors, hunters }, 6);
    expect(hunters.pull).toHaveBeenCalled();
    expect(hunters.damage).toHaveBeenCalledWith('h0', expect.any(Number));
    expect(events.filter((e) => e.type === 'torn').map((e) => e.what)).toEqual(['hunter']);
    expect(hunters.targets.map((h) => h.id)).toEqual(['h1']);
  });

  it('brings nothing of its own with reduced motion, and again for the next rift', () => {
    const meteors = createMeteors(new THREE.Group());
    const traffic = fakeTraffic();
    const calm = createRiftFeed({ meteors, traffic, reduced: true, rand: seeded(2) });
    run(calm, { meteors, traffic }, 2);
    expect(meteors.count).toBe(0);
    expect(traffic.pulled).not.toHaveBeenCalled();

    const feed = createRiftFeed({ meteors, rand: seeded(2) });
    run(feed, { meteors }, 12, rift(1, 0.3));
    expect(meteors.count).toBe(0);
    feed.update(1 / 60, null, SHIP);
    feed.update(1 / 60, rift(1, 0.8), SHIP);
    expect(meteors.count).toBeGreaterThan(10);
  });
});
