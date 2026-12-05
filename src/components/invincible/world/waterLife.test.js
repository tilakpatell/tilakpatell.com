import { describe, expect, it } from 'vitest';
import { BRIDGES, RIVER, WATER_Y, buildWorld, groundAt, near, zoneAt } from './map';
import { surfaceAt } from './flight';
import { FERRY, RIVER_KINDS, SAILS, SHIP, addSolid, coastPlan, ferryAt, ferryBox, moveSolid, openWater, riverBoatAt, riverBoats, riverside, sailAt, solids, streetBoatAt, streetBoats } from './waterLife';

const world = buildWorld();
const plan = coastPlan();
const times = Array.from({ length: 160 }, (_, i) => i * 37.3);
// the decks' undersides (./map.js's bridge boxes)
const decks = world.boxes.filter((b) => b.bridge);

describe('the river’s boats', () => {
  const boats = riverBoats();

  it('stay between the embankments, on the water', () => {
    for (const b of boats)
      for (const t of times) {
        const { x, z } = riverBoatAt(b, t);
        const half = RIVER_KINDS[b.kind].len / 2;
        expect(x - half * 0.3).toBeGreaterThan(RIVER.x0 + 5);
        expect(x + half * 0.3).toBeLessThan(RIVER.x1 - 5);
        expect(groundAt(x, z)).toBeLessThan(WATER_Y);
      }
  });

  it('are low enough to pass under every bridge, and go the length of the river under them', () => {
    expect(decks.length).toBe(BRIDGES.length);
    for (const K of Object.values(RIVER_KINDS)) for (const d of decks) expect(WATER_Y + K.top).toBeLessThan(d.y0 - 0.15);
    for (const b of boats) {
      const K = RIVER_KINDS[b.kind];
      const lap = (2 * 4500) / K.speed;
      const zs = Array.from({ length: 400 }, (_, i) => riverBoatAt(b, (i / 400) * lap).z);
      for (const z of BRIDGES) expect(Math.min(...zs) < z && Math.max(...zs) > z).toBe(true);
    }
  });

  it('never run into one another', () => {
    for (const t of times)
      for (let i = 0; i < boats.length; i++)
        for (let j = i + 1; j < boats.length; j++) {
          const a = riverBoatAt(boats[i], t);
          const b = riverBoatAt(boats[j], t);
          expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeGreaterThan((RIVER_KINDS[boats[i].kind].len + RIVER_KINDS[boats[j].kind].len) / 2);
        }
  });

  it('head the way they move', () => {
    const b = boats[0];
    const a = riverBoatAt(b, 100);
    const c = riverBoatAt(b, 101);
    expect(Math.abs(Math.atan2(c.x - a.x, c.z - a.z) - a.yaw) % (Math.PI * 2)).toBeLessThan(0.05);
  });
});

describe('the bay', () => {
  const coast = solids(plan);
  const clearOf = (x, z, r, but) => coast.every((b) => b.solid === but || x < b.x0 - r || x > b.x1 + r || z < b.z0 - r || z > b.z1 + r);

  it('keeps the sails and the ferry on open water, clear of the pier, the marina and the ship', () => {
    for (const t of times) {
      for (let i = 0; i < SAILS.length; i++) {
        const s = sailAt(i, t);
        expect(openWater(s.x, s.z)).toBe(true);
        expect(clearOf(s.x, s.z, 20)).toBe(true);
      }
      const f = ferryAt(t);
      expect(openWater(f.x, f.z)).toBe(true);
      if (!f.berthed) expect(clearOf(f.x, f.z, FERRY.len / 2, 'stage')).toBe(true);
    }
  });

  it('lays the ferry alongside its stage a while, then takes it out and back', () => {
    const at0 = ferryAt(5);
    expect(at0.berthed).toBe(true);
    expect(at0.speed).toBe(0);
    const out = ferryAt(FERRY.dwell + 200);
    expect(out.berthed).toBe(false);
    expect(Math.hypot(out.x - at0.x, out.z - at0.z)).toBeGreaterThan(500);
    let far = 0;
    for (let t = 0; t < 1200; t += 5) far = Math.max(far, ferryAt(t).z);
    expect(far).toBeGreaterThan(3500);
  });

  it('anchors the ship in deep water', () => {
    expect(openWater(SHIP.x, SHIP.z, 5)).toBe(true);
    for (const b of coast.filter((q) => q.solid === 'ship')) expect(openWater((b.x0 + b.x1) / 2, (b.z0 + b.z1) / 2, 5)).toBe(true);
  });
});

describe('the coast', () => {
  it('puts the beach’s umbrellas, towels and sunbathers on dry sand, the swimmers in the sea', () => {
    const { umbrellas, towels, people } = plan.beach;
    expect(umbrellas.length).toBeGreaterThan(60);
    expect(towels.length).toBeGreaterThan(umbrellas.length);
    expect(people.length).toBeGreaterThan(100);
    for (const u of [...umbrellas, ...towels]) {
      expect(zoneAt(u.x, u.z)).toBe('beach');
      expect(groundAt(u.x, u.z)).toBeGreaterThan(WATER_Y + 0.3);
    }
    for (const p of people) {
      if (p.pose === 'swim') expect(groundAt(p.x, p.z)).toBeLessThan(WATER_Y);
      else expect(groundAt(p.x, p.z)).toBeGreaterThan(WATER_Y);
    }
  });

  it('keeps the sand clear round the pier, the ferry’s stage and episode 6’s card', () => {
    for (const u of [...plan.beach.umbrellas, ...plan.beach.towels]) {
      expect(Math.abs(u.x - plan.pier.x)).toBeGreaterThan(10);
      expect(Math.hypot(u.x - 420, u.z - 2160)).toBeGreaterThan(20);
      expect(Math.abs(u.x - plan.stage.x)).toBeGreaterThan(10);
    }
  });

  it('is the same from the same seed', () => {
    expect(JSON.stringify(coastPlan())).toBe(JSON.stringify(plan));
  });

  it('moors the marina’s boats in its water, inside the breakwater', () => {
    const M = plan.marina;
    expect(M.moored.length).toBeGreaterThan(20);
    for (const b of M.moored) {
      expect(b.x).toBeGreaterThan(M.x0);
      expect(b.x).toBeLessThan(M.x1);
      expect(b.z).toBeLessThan(M.z1 - 10);
      expect(groundAt(b.x, b.z)).toBeLessThan(WATER_Y);
    }
  });
});

describe('along the river', () => {
  const R = riverside();
  it('rails the embankment walls, open where the bridges cross', () => {
    expect(R.posts.length).toBeGreaterThan(2000);
    for (const [x, z] of R.posts) {
      expect(Math.min(Math.abs(x - (RIVER.x0 - 1)), Math.abs(x - (RIVER.x1 + 1)))).toBeLessThan(0.01);
      for (const b of BRIDGES) expect(Math.abs(z - b)).toBeGreaterThan(9);
    }
    for (const r of R.rails) expect(r.z1).toBeGreaterThan(r.z0);
  });
  it('plants the promenades’ trees on the land, out of every box and off the streets', () => {
    expect(R.trees.length).toBeGreaterThan(300);
    for (const t of R.trees) {
      expect(groundAt(t.x, t.z)).toBe(0);
      expect(near(world, t.x, t.z, 2, []).filter((b) => t.x > b.x0 - 1 && t.x < b.x1 + 1 && t.z > b.z0 - 1 && t.z < b.z1 + 1)).toEqual([]);
    }
  });
});

describe('what he can fly into', () => {
  it('puts the pier, the quay, the breakwater and the ship in the map’s grid: he stands on the pier', () => {
    const w = buildWorld();
    for (const b of solids(plan)) addSolid(w, b);
    const s = surfaceAt(w, plan.pier.x, 2300, 50);
    expect(s.water).toBe(false);
    expect(s.y).toBeCloseTo(plan.pier.deck, 5);
    expect(near(w, SHIP.x, SHIP.z, 5, []).some((b) => b.solid === 'ship')).toBe(true);
    // (and a fresh map is as it was)
    expect(world.boxes.some((b) => b.solid)).toBe(false);
  });

  it('carries the ferry’s box with it', () => {
    const w = buildWorld();
    const b = addSolid(w, ferryBox(0));
    const was = ferryAt(0);
    expect(near(w, was.x, was.z, 1, []).includes(b)).toBe(true);
    const t = FERRY.dwell + 300;
    moveSolid(w, b, ferryBox(t));
    const now = ferryAt(t);
    expect(near(w, now.x, now.z, 1, []).includes(b)).toBe(true);
    expect(near(w, was.x, was.z, 1, []).includes(b)).toBe(false);
    expect(surfaceAt(w, now.x, now.z, 50).water).toBe(false);
  });
});

describe('the drowned city’s boats', () => {
  it('go round the streets, never into a block', () => {
    const boats = streetBoats(11, 40);
    for (const b of boats)
      for (const t of times.slice(0, 60)) {
        const { x, z } = streetBoatAt(b, t);
        const inside = near(world, x, z, 2, []).filter((q) => !q.bridge && x > q.x0 - 1 && x < q.x1 + 1 && z > q.z0 - 1 && z < q.z1 + 1 && q.y1 > 12);
        expect(inside).toEqual([]);
      }
  });
});
