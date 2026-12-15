// (the switched-on state: Astra's worlds, lib/space/astraWorlds.js, mocked on for this file)
import { vi } from 'vitest';
vi.mock('../../../lib/space/astraWorlds.js', () => ({ ASTRA_WORLDS: true }));
import { describe, expect, it } from 'vitest';
import { MOONS_SEEN, moonsSeen } from './moonsSeen';
import { placeOf } from '../gen/space.js';
import { UNIVERSE } from '../gen/seed.js';
import { moonRowOf, planetLook, planetRowOf } from '../../../lib/space/planetLook';
import { worldOf } from '../../../lib/space/world';
import { planetSpecOf } from './planets';

// Astra's worlds: a gas giant with five moons, and a rock with two (e:-14,-20's first systems, as Astra makes them)
const GIANT = 'e:-14,-20:0:7';
const ROCK = 'e:-14,-20:2:1';
const rowOf = (id) => placeOf(UNIVERSE, id.toUpperCase()).row;

describe('what hangs in a generated world’s sky', () => {
  it('over a planet, its own moons, three at most, each in its look’s colour and as big as it is that far out', () => {
    const p = rowOf(GIANT);
    const world = worldOf(GIANT);
    // (its own: the moons Astra gives the world, one for one, as the map lays them round it)
    expect(world.k).toBe(3);
    expect(world.moons).toHaveLength(5);
    expect(p.moonList.map((m) => m.astra)).toEqual(world.moons.map((m) => m.id));
    for (const m of world.moons) expect(m.primary).toBe(world);
    const seen = moonsSeen(planetSpecOf(GIANT));
    expect(seen).toHaveLength(MOONS_SEEN.most);
    seen.forEach((m, i) => {
      const row = p.moonList[i];
      expect(m.colour).toBe(planetLook(moonRowOf(row, p)).swatch);
      expect(m.size).toBeCloseTo(Math.asin(row.radius / row.orbit), 9);
      expect(m.size).toBeGreaterThanOrEqual(MOONS_SEEN.least);
      expect(m.planet).toBeUndefined();
    });
    // (however the id is written)
    expect(moonsSeen({ id: GIANT.toUpperCase() })).toEqual(seen);
    expect(moonsSeen({ id: GIANT })).toEqual(seen);
    // (a world Astra gives no moon has none in its sky, not the seeded ones)
    const bare = 'e:-14,-20:0:0';
    expect(worldOf(bare).moons).toHaveLength(0);
    expect(moonsSeen(planetSpecOf(bare))).toEqual([]);
  });

  it('over a moon, its planet first, big, and the moons it goes round with', () => {
    const p = rowOf(ROCK);
    const world = worldOf(ROCK);
    expect(world.moons).toHaveLength(2);
    // (the moon is Astra's moon of that world, and the world its primary)
    const spec = planetSpecOf(`${ROCK}:0`);
    expect(spec.address).toBe(world.moons[0].id);
    expect(spec.kind).toBe('moon');
    expect(spec.parent).toBe(world.id);
    expect(worldOf(`${ROCK}:0`).primary).toBe(world);
    const seen = moonsSeen(spec);
    expect(seen).toHaveLength(world.moons.length);
    expect(seen).toHaveLength(p.moonList.length);
    const [up, ...others] = seen;
    expect(up.planet).toBe(true);
    expect(up.colour).toBe(planetLook(planetRowOf(p)).swatch);
    expect(up.size).toBeGreaterThan(MOONS_SEEN.planet[0]);
    expect(up.size).toBeLessThanOrEqual(MOONS_SEEN.planet[1]);
    expect(others).toHaveLength(1);
    for (const o of others) expect(o.size).toBeLessThan(up.size);
    expect(moonsSeen(planetSpecOf(`${GIANT}:0`))[0].size).toBe(MOONS_SEEN.planet[1]); // (a giant close by: as big as the sky gives one)
  });
});
