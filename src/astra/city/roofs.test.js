import { describe, expect, it } from 'vitest';
import { hash, unit } from './hash.js';
import { LAWS } from './districts.js';
import { buildingOn, massOf } from './massing.js';
import { PLANT_MAX, PLANT_ROOM, plantOf, plantTop } from './roofs.js';

// Lots of every built kind, sized as their laws size them.
const lots = [];
for (const [kind, law] of Object.entries(LAWS)) {
  if (!law.built) continue;
  for (let k = 0; k < 400; k++) {
    const id = hash(k, kind.length, 3), width = law.lot * (0.5 + 2 * unit(id, 1)), depth = law.depth * (0.6 + unit(id, 2));
    const { height } = buildingOn(law, unit(id, 3), 1, width, depth, Infinity, id);
    lots.push({ kind, width, depth, height, tiers: massOf(width, depth, height, law.local, law, id), id });
  }
}

describe('what stands on a roof', () => {
  it('stands every box on the top tier, inside it, above its roof, and no more than PLANT_MAX', () => {
    let boxes = 0;
    for (const lot of lots) {
      const top = lot.tiers.at(-1), plant = plantOf(lot.width, lot.depth, lot.tiers, lot.id);
      expect(plant.length).toBeLessThanOrEqual(PLANT_MAX);
      for (const [x0, y0, z0, x1, y1, z1] of plant) {
        expect(x0).toBeGreaterThanOrEqual(top.inset - 1e-9); expect(y0).toBeGreaterThanOrEqual(top.inset - 1e-9);
        expect(x1).toBeLessThanOrEqual(lot.width - top.inset + 1e-9); expect(y1).toBeLessThanOrEqual(lot.depth - top.inset + 1e-9);
        expect(x1).toBeGreaterThan(x0); expect(y1).toBeGreaterThan(y0);
        expect(z0).toBe(top.top); expect(z1).toBeGreaterThan(z0);
        boxes++;
      }
      expect(plantTop(plant)).toBe(plant.length ? Math.max(...plant.map((p) => p[5])) : 0);
    }
    expect(boxes).toBeGreaterThan(lots.length);
  });
  it('gives a small roof a stair hut at most, a big one its plant room and units, and a mast only to a tall tower', () => {
    let masts = 0, rooms = 0;
    for (const lot of lots) {
      const top = lot.tiers.at(-1), least = Math.min(lot.width, lot.depth) - 2 * top.inset, plant = plantOf(lot.width, lot.depth, lot.tiers, lot.id);
      if (least < PLANT_ROOM) expect(plant.length).toBeLessThanOrEqual(1);
      else { expect(plant.length).toBeGreaterThanOrEqual(1); rooms++; }
      for (const [x0, y0, z0, x1, y1, z1] of plant) if (z1 - z0 > 12) { expect(top.top).toBeGreaterThan(140); expect(Math.max(x1 - x0, y1 - y0)).toBeLessThan(2); masts++; }
    }
    expect(rooms).toBeGreaterThan(500);
    expect(masts).toBeGreaterThan(0);
  });
  it('answers the same lot the same way, whatever was asked before', () => {
    const lot = lots[123];
    expect(plantOf(lot.width, lot.depth, lot.tiers, lot.id)).toEqual(plantOf(lot.width, lot.depth, lot.tiers, lot.id));
  });
});
