import { describe, expect, it } from 'vitest';
import { SPAWN, SUBURB, buildWorld, near, zoneAt } from './map';
import { KINDS, YTILE, houseFrame, planYards, yardTileOf, yardTilesNear } from './yards';

const world = buildWorld();
const plan = planYards(world);
const all = [...plan.tiles.values()];
const every = (kind) => all.flatMap((t) => t[kind]);
const home = world.houses.find((h) => h.home);
const DOOR = world.places.find((p) => p.id === 'home').door;
// the street centre lines the houses face (E–W, every 70 m) and cross (N–S, every 140 m)
const offEW = (z) => Math.abs(z - (Math.round((z - SUBURB.cz / 2) / SUBURB.cz) * SUBURB.cz + SUBURB.cz / 2));
const offNS = (x) => Math.abs(x - (Math.round((x - SUBURB.x1) / SUBURB.cx) * SUBURB.cx + SUBURB.x1));

describe('the suburb’s yards', () => {
  it('is the same every time from the same map', () => {
    const again = planYards(buildWorld());
    expect(JSON.stringify([...again.tiles.entries()])).toBe(JSON.stringify([...plan.tiles.entries()]));
    expect(again.trees).toEqual(plan.trees);
  });

  it('dresses most houses: hedges, beds of flowers, bushes, paths, porch lights and cars', () => {
    const n = world.houses.length;
    expect(every('porch').length).toBe(n);
    expect(every('beds').length).toBeGreaterThan(n * 0.6);
    expect(every('hedges').length).toBeGreaterThan(n * 0.4);
    expect(every('cars').length).toBeGreaterThan(n * 0.6);
    expect(every('flowers').length).toBeGreaterThan(n);
    expect(every('bushes').length).toBeGreaterThan(n);
    expect(every('paths').length).toBeGreaterThan(n * 4);
  });

  it('hedges the back fence between the rows, behind every south-row house', () => {
    const hedges = every('hedges');
    const south = world.houses.filter((h) => h.yaw === 0);
    const missing = south.filter((h) => {
      const z = houseFrame(h).back - 9;
      return !hedges.some((g) => Math.abs(g.z - z) < 0.01 && Math.abs(g.x - h.x) < 13);
    });
    expect(missing.length).toBeLessThan(south.length * 0.02);
  });

  it('files each thing under the tile it stands in', () => {
    for (const [key, t] of plan.tiles) for (const k of KINDS) for (const it of t[k]) expect(yardTileOf(it.x, it.z)).toBe(key);
    expect(yardTilesNear(0, 0, YTILE / 2)).toHaveLength(4);
  });

  it('keeps everything in the suburb, out of the houses and off the streets (the kerb’s parked cars aside)', () => {
    const out = [];
    const bad = [];
    for (const k of KINDS) {
      for (const it of every(k)) {
        const at = `${k} at ${it.x.toFixed(1)}, ${it.z.toFixed(1)}`;
        if (zoneAt(it.x, it.z) !== 'suburb') bad.push(`${at}: not in the suburb`);
        // (a porch light is on the wall: everything else stands clear of every box)
        if (k !== 'porch' && near(world, it.x, it.z, 1, out).some((b) => it.x > b.x0 - 0.2 && it.x < b.x1 + 0.2 && it.z > b.z0 - 0.2 && it.z < b.z1 + 0.2)) bad.push(`${at}: in a box`);
        if (offNS(it.x) < 8.2) bad.push(`${at}: on a N–S street`);
        // a parked car in the strip by the kerb, clear of the lane; nothing else in the road
        if (k === 'cars' && it.kerb) {
          if (offEW(it.z) < 1.6 || offEW(it.z) > 2.2) bad.push(`${at}: off the kerb`);
        } else if (offEW(it.z) < 6) bad.push(`${at}: in the road or on the pavement`);
      }
    }
    expect(bad).toEqual([]);
  });

  it('leaves the Graysons’ lawn where he lands, the door, Mom’s car and the photo spot clear', () => {
    const clear = [
      [SPAWN.x, SPAWN.z, 3.5],
      [DOOR[0], DOOR[1], 2.5],
      [-2050.2, 240, 4], // (the photo of home from the street)
    ];
    const bad = [];
    for (const k of KINDS) for (const it of every(k)) for (const [x, z, r] of clear) if (Math.hypot(it.x - x, it.z - z) <= r) bad.push(`${k} at ${it.x.toFixed(1)}, ${it.z.toFixed(1)}`);
    // (and no car parked at the kerb in the photo)
    for (const c of every('cars').filter((c) => c.kerb)) if (Math.hypot(c.x + 2050.2, c.z - 240) <= 7) bad.push(`a car at ${c.x.toFixed(1)}, ${c.z.toFixed(1)}`);
    expect(bad).toEqual([]);
    // the landmarks draw the home's own walk and mailbox: the plan adds neither
    const f = houseFrame(home);
    const mine = (it) => Math.abs(it.x - home.x) < 13 && Math.abs(it.z - f.face) < 12;
    expect(every('paths').filter(mine)).toHaveLength(0);
    // (but Mom's car in their drive, where the landmarks' was)
    const drive = every('cars').filter((c) => mine(c) && !c.kerb);
    expect(drive).toHaveLength(1);
    expect(drive[0].mom).toBe(true);
    expect(drive[0].x).toBeCloseTo(f.drive, 5);
  });

  it('gives the Graysons and their street the best of it', () => {
    const f = houseFrame(home);
    const at = (k) => every(k).filter((it) => Math.abs(it.x - home.x) < 13 && Math.abs(it.z - home.z) < 22);
    expect(at('hedges').length).toBeGreaterThan(0);
    expect(at('beds').length).toBeGreaterThan(0);
    expect(at('bushes').length).toBeGreaterThanOrEqual(2);
    expect(at('flowers').length).toBeGreaterThanOrEqual(4);
    // every house on the street gets a hedge or beds, and bushes
    const street = world.houses.filter((h) => !h.home && h.yaw === home.yaw && Math.abs(h.z - home.z) < 1 && Math.abs(h.x - home.x) < 140);
    expect(street.length).toBeGreaterThan(3);
    for (const h of street) {
      const mine = (k) => every(k).filter((it) => Math.abs(it.x - h.x) < 12 && Math.abs(it.z - h.z) < 22);
      expect(mine('beds').length + mine('hedges').length).toBeGreaterThan(0);
      expect(mine('bushes').length).toBeGreaterThan(0);
    }
    expect(f.s).toBe(-1);
  });

  it('parks no two cars on top of each other, and none across a drive’s mouth', () => {
    const cars = every('cars').sort((a, b) => a.x - b.x);
    const bad = [];
    for (let i = 0; i < cars.length; i++)
      for (let j = i + 1; j < cars.length && cars[j].x - cars[i].x < 5; j++) if (Math.hypot(cars[i].x - cars[j].x, cars[i].z - cars[j].z) <= 4.6) bad.push([cars[i], cars[j]]);
    const mouths = world.houses.map((h) => houseFrame(h)).map((f) => [f.drive, f.front + f.s * 4]);
    for (const c of cars.filter((c) => c.kerb)) for (const [x, z] of mouths) if (Math.abs(c.x - x) <= 4 && Math.abs(c.z - z) <= 1) bad.push(c);
    expect(bad).toEqual([]);
  });

  it('puts a kit tree on each of the map’s yard trees, sized to the tree it stands for', () => {
    const yard = world.trees.filter((t) => t[3] === 1);
    expect(plan.trees).toHaveLength(yard.length);
    plan.trees.forEach((t, i) => {
      expect([t.x, t.z, t.s]).toEqual(yard[i].slice(0, 3));
      expect(t.pick).toBeGreaterThanOrEqual(0);
      expect(t.pick).toBeLessThan(1);
      expect(yardTileOf(t.x, t.z)).toBe(t.tile);
    });
  });
});
