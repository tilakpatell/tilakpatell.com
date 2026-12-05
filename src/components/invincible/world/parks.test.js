import { describe, expect, it } from 'vitest';
import { BELT, GRID, LOT, RIVER, blockAt, blockKind, buildWorld, near, parkRole, waterAt, zoneAt, addBoxes, SPAWN } from './map';
import { inPlazaWay, parkBlocks, personAt, planParks, ptileOf, sportsLayout } from './parks';
import { placeOf } from './missions';
import { ANGSTROM_AT } from './season2';

const W = buildWorld();
const P = planParks(W);
const all = (list) => [...P.tiles.values()].flatMap((b) => b[list]);
// everything that stands still, with how far it reaches from its middle
const SOLID = { benches: 1.1, lamps: 0.3, fountains: 0, ponds: 0, bandstands: 4.6, stalls: 1.8, play: 3, beds: 2.7, flags: 0.2, goals: 1, hoops: 1, sculptures: 1.2, bushes: 1.2, flowers: 0.6, grass: 0.6, trees: 0.5, streets: 0.3, rocks: 0.8 };
const things = Object.entries(SOLID).flatMap(([list, r]) => all(list).map((t) => ({ ...t, list, r: t.r ?? r })));
// how far a point is from the nearest town street's centre line (streets at 80i + 40)
const offStreet = (v) => Math.abs(v - (Math.round((v - GRID.cell / 2) / GRID.cell) * GRID.cell + GRID.cell / 2));
const inRoad = (x, z) => zoneAt(x, z) === 'city' && Math.min(offStreet(x), offStreet(z)) < 7.5;
// the original map's boxes (before the parks' own are added)
const own = new Set();
const boxesAt = (x, z, r) => near(W, x, z, r + 2, []).filter((b) => !own.has(b.id) && x > b.x0 - r && x < b.x1 + r && z > b.z0 - r && z < b.z1 + r && b.y0 < 2);
const SPOTS = [placeOf('plaza').p, placeOf('bank').door, ANGSTROM_AT, placeOf('school').door, placeOf('home').door, placeOf('gda').door, placeOf('hangar').door, placeOf('pad').p];

describe('the parks, planned', () => {
  it('gives every park block a role, the big park its pond and bandstand, and one market square', () => {
    const blocks = parkBlocks();
    expect(blocks.length).toBeGreaterThan(100);
    const roles = blocks.map((b) => b.role);
    for (const r of ['pond', 'bandstand', 'playground', 'garden', 'square', 'grove', 'lawn']) expect(roles).toContain(r);
    expect(roles.filter((r) => r === 'market')).toHaveLength(1);
    expect(parkRole(-3, -11)).toBe('pond');
    expect(parkRole(0, 0)).toBe(null);
  });
  it('is the same every time from the same map', () => {
    const again = planParks(buildWorld());
    expect(again.people.length).toBe(P.people.length);
    expect(JSON.stringify(all('stalls'))).toBe(JSON.stringify([...again.tiles.values()].flatMap((b) => b.stalls)));
    expect(personAt(again.people[40], 12.5)).toEqual(personAt(P.people[40], 12.5));
  });
  it('fills the parks: trees, bushes, flowers, benches, fountains, a pond, stalls, people', () => {
    expect(all('trees').length).toBeGreaterThan(1500);
    expect(all('bushes').length).toBeGreaterThan(300);
    expect(all('flowers').length).toBeGreaterThan(300);
    expect(all('benches').length).toBeGreaterThan(400);
    expect(all('fountains').length).toBeGreaterThan(8);
    expect(all('stalls')).toHaveLength(28);
    expect(all('bandstands').length).toBeGreaterThan(0);
    expect(all('flags')).toHaveLength(8);
    // (and the pavements' trees, the kit's now: ./streetPlan.js's places, every one)
    expect(all('streets').length).toBeGreaterThan(3000);
    expect(P.people.length).toBeGreaterThan(900);
  });
  it('keeps every tile’s things in that tile', () => {
    for (const [key, b] of P.tiles) for (const list of ['benches', 'stalls', 'trees', 'flowers']) for (const t of b[list]) expect(ptileOf(t.x, t.z)).toBe(key);
  });
  it('puts nothing in a road, the river or the water', () => {
    for (const t of things) {
      expect(inRoad(t.x, t.z), `${t.list} at ${t.x}, ${t.z}`).toBe(false);
      expect(zoneAt(t.x, t.z) === 'river' || waterAt(t.x, t.z), `${t.list} at ${t.x}, ${t.z}`).toBe(false);
      expect(t.x > RIVER.x0 - 20 && t.x < RIVER.x1 + 20).toBe(false);
    }
  });
  it('puts nothing inside a building, a house, the hall or a landmark', () => {
    for (const t of things) expect(boxesAt(t.x, t.z, Math.min(t.r, 1)).map((b) => b.id), `${t.list} at ${t.x}, ${t.z}`).toEqual([]);
  });
  it('keeps the park blocks’ things on their own block, inside its pavement', () => {
    for (const t of things) {
      if (zoneAt(t.x, t.z) !== 'city' || t.list === 'streets') continue;
      const b = blockAt(t.x, t.z);
      expect(b, `${t.list} at ${t.x}, ${t.z}`).not.toBe(null);
      expect(['park', 'plaza']).toContain(b.kind);
      expect(Math.abs(t.x - b.cx) + (t.r ?? 0) * 0).toBeLessThanOrEqual(LOT);
    }
  });
  it('leaves the plaza’s four ways in open and the missions’ spots clear', () => {
    for (const t of things) expect(inPlazaWay(t.x, t.z), `${t.list} at ${t.x}, ${t.z}`).toBe(false);
    for (const p of P.people) {
      if (p.move.shape !== 'still') continue;
      expect(inPlazaWay(p.move.x, p.move.z), `someone at ${p.move.x}, ${p.move.z}`).toBe(false);
    }
    for (const s of SPOTS) {
      const [x, z] = [s[0], s[2]];
      for (const t of things) expect(Math.hypot(t.x - x, t.z - z) - (t.r ?? 0), `${t.list} at ${t.x}, ${t.z} by ${s}`).toBeGreaterThan(3);
      for (const p of P.people) if (p.move.shape === 'still') expect(Math.hypot(p.move.x - x, p.move.z - z)).toBeGreaterThan(3);
    }
  });
  it('keeps the green belt’s things off its path, the arterial and the streets’ ends', () => {
    const belt = things.filter((t) => zoneAt(t.x, t.z) === 'green' && t.x > BELT.x0 - 10 && t.x < BELT.x1 + 10);
    expect(belt.length).toBeGreaterThan(100);
    for (const t of belt) {
      expect(t.x, `${t.list} at ${t.x}, ${t.z}`).toBeGreaterThan(BELT.x0);
      expect(t.x).toBeLessThan(BELT.x1 + 1);
    }
    expect(all('paths').length).toBeGreaterThan(300);
  });
  it('lays the sports ground out inside its block: a track round a pitch, two courts', () => {
    const g = W.landmarks.find((l) => l.id === 'sports');
    expect(g).toBeTruthy();
    const S = sportsLayout(g);
    const outer = S.track.L / 2 + S.track.r + S.track.lanes * S.track.lane;
    expect(S.track.cx - outer).toBeGreaterThan(g.x - g.w / 2);
    for (const c of S.courts) expect(c.x + c.w / 2).toBeLessThan(g.x + g.w / 2);
    expect(S.pitch.w).toBeLessThan(S.track.L + 2 * S.track.r);
    // (its block is open ground: no house stands on it)
    expect(W.houses.some((h) => Math.abs(h.x - g.x) < g.w / 2 && Math.abs(h.z - g.z) < g.d / 2)).toBe(false);
  });
  it('walks its people on their ways, off the roads and out of every building, all day', () => {
    for (const p of P.people)
      for (const t of [0, 7.3, 31, 95, 400]) {
        const a = personAt(p, t);
        expect(Number.isFinite(a.x) && Number.isFinite(a.z) && Number.isFinite(a.yaw)).toBe(true);
        expect(inRoad(a.x, a.z), `person ${p.id} at ${a.x}, ${a.z}`).toBe(false);
        if (!p.duck && a.pose !== 'bench') expect(boxesAt(a.x, a.z, 0.2).map((b) => b.id), `person ${p.id} at ${a.x}, ${a.z}`).toEqual([]);
      }
  });
  it('faces a walker the way they go', () => {
    const p = P.people.find((q) => q.move.shape === 'ring' && q.gait === 1);
    const a = personAt(p, 10);
    const b = personAt(p, 10.1);
    expect(Math.abs(Math.atan2(Math.sin(Math.atan2(b.x - a.x, b.z - a.z) - a.yaw), Math.cos(Math.atan2(b.x - a.x, b.z - a.z) - a.yaw)))).toBeLessThan(0.1);
  });
  it('gives the flying the bandstands, the fountains and the stalls as boxes, and leaves the start clear', () => {
    expect(P.boxes.length).toBeGreaterThan(30);
    const world = buildWorld();
    const before = world.boxes.length;
    addBoxes(world, P.boxes);
    expect(world.boxes.length).toBe(before + P.boxes.length);
    const s = all('stalls')[0];
    expect(near(world, s.x, s.z, 1, []).some((b) => b.park === 'stall')).toBe(true);
    for (const b of P.boxes) expect(Math.hypot(b.x0 - SPAWN.x, b.z0 - SPAWN.z)).toBeGreaterThan(50);
    for (const b of P.boxes) expect(blockKind(Math.round(b.x0 / GRID.cell), Math.round(b.z0 / GRID.cell)) ?? 'green').not.toBe('built');
  });
});
