import { describe, expect, it } from 'vitest';
import { BRIDGES, RIVER, WATER_Y, buildWorld, groundAt } from './map';
import { RIVER_KINDS, riverBoatAt, riverBoats } from './waterLife';
import { BRIDGE, PIER, ROAD, bridgeLamps, bridgeTiles, deckY, parapets, piers } from './bridges';

describe('the bridges from the Street Pack', () => {
  it('lay a run of tiles across the river at every bridge, end to end over the whole span', () => {
    for (const z of BRIDGES) {
      const tiles = bridgeTiles().filter((t) => t.z === z);
      expect(tiles.length).toBe(BRIDGE.tiles);
      const xs = tiles.map((t) => t.x).sort((a, b) => a - b);
      expect(xs[0] - BRIDGE.len / 2).toBeCloseTo(RIVER.x0 - BRIDGE.over, 5);
      expect(xs.at(-1) + BRIDGE.len / 2).toBeCloseTo(RIVER.x1 + BRIDGE.over, 5);
      for (let i = 1; i < xs.length; i++) expect(xs[i] - xs[i - 1]).toBeCloseTo(BRIDGE.len, 5);
    }
  });

  it('puts the road at the streets’ height and the deck’s underside over the river’s boats', () => {
    expect(deckY(ROAD.surface)).toBeCloseTo(0.02, 5);
    const under = deckY(ROAD.under);
    const tallest = Math.max(...Object.values(RIVER_KINDS).map((k) => k.top));
    expect(under).toBeGreaterThan(WATER_Y + tallest + 0.3);
    // (and is a slab, not a sliver)
    expect(deckY(ROAD.surface) - under).toBeGreaterThan(0.25);
  });

  it('stands the pillars on the river’s bed', () => {
    expect(deckY(ROAD.foot)).toBeLessThanOrEqual(groundAt((RIVER.x0 + RIVER.x1) / 2, 0));
    // a pillar is the whole way down, the mapping steady up it
    expect(deckY(ROAD.foot)).toBeLessThan(deckY((ROAD.foot + ROAD.under) / 2));
    expect(deckY((ROAD.foot + ROAD.under) / 2)).toBeLessThan(deckY(ROAD.under));
  });

  it('agrees with the map’s collisions: he stands on the road, not over or under it', () => {
    const world = buildWorld();
    const decks = world.boxes.filter((b) => b.bridge);
    expect(decks.length).toBe(BRIDGES.length);
    for (const b of decks) {
      expect(Math.abs(b.y1 - deckY(ROAD.surface))).toBeLessThan(0.06);
      expect(b.y0).toBeGreaterThanOrEqual(deckY(ROAD.under) - 0.05);
      expect(b.x0).toBeCloseTo(RIVER.x0 - BRIDGE.over, 5);
      expect(b.x1).toBeCloseTo(RIVER.x1 + BRIDGE.over, 5);
    }
  });

  it('runs a stone parapet along both edges of every deck, end to end, on its shoulders', () => {
    const runs = parapets();
    expect(runs.length).toBe(BRIDGES.length * 2);
    for (const r of runs) {
      expect(r.x1 - r.x0).toBeCloseTo(RIVER.x1 - RIVER.x0 + 2 * BRIDGE.over, 5);
      expect(Math.abs(Math.abs(r.z - r.bridge) - BRIDGE.edge)).toBeLessThan(0.6);
      expect(r.y).toBeCloseTo(deckY(ROAD.shoulder), 5);
      // (outside the road, which runs BRIDGE.road wide)
      expect(Math.abs(r.z - r.bridge)).toBeGreaterThan(BRIDGE.road / 2 + 2);
    }
  });

  it('stands lamps along the shoulders, alternate sides, off the road and inside the parapets', () => {
    const lamps = bridgeLamps();
    expect(lamps.length).toBeGreaterThanOrEqual(BRIDGES.length * 4);
    for (const l of lamps) {
      const off = Math.abs(l.z - BRIDGES.find((b) => Math.abs(l.z - b) < 20));
      expect(off).toBeGreaterThan(BRIDGE.road / 2 + 0.5);
      expect(off).toBeLessThan(BRIDGE.edge - 0.4);
      expect(l.x).toBeGreaterThan(RIVER.x0 - BRIDGE.over);
      expect(l.x).toBeLessThan(RIVER.x1 + BRIDGE.over);
    }
  });

  it('stands its piers only where no boat on the river passes, and some on each side of the middle', () => {
    const lanes = Object.values(RIVER_KINDS).map((k) => [k.lane, 6]);
    const xs = piers(lanes);
    const mid = (RIVER.x0 + RIVER.x1) / 2;
    expect(xs.filter((x) => x > RIVER.x0 && x < mid).length).toBeGreaterThan(1);
    expect(xs.filter((x) => x < RIVER.x1 && x > mid).length).toBeGreaterThan(1);
    // every boat, as it passes under each bridge, clear of every pier
    for (const b of riverBoats())
      for (let t = 0; t < 4000; t += 0.5) {
        const at = riverBoatAt(b, t);
        if (!BRIDGES.some((z) => Math.abs(at.z - z) < 10)) continue;
        for (const x of xs) expect(Math.abs(at.x - x)).toBeGreaterThan(PIER + 1);
      }
  });
});
