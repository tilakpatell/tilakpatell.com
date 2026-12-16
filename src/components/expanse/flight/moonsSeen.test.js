import { describe, expect, it } from 'vitest';
import { MOONS_SEEN, moonsSeen } from './moonsSeen';
import { placeOf } from '../gen/space.js';
import { UNIVERSE } from '../gen/seed.js';
import { moonRowOf, planetLook, planetRowOf } from '../../../lib/space/planetLook';
import { planetSpecOf } from './planets';

// a gas giant with five moons, and a rock with two (e:-14,-20's first systems)
const GIANT = 'e:-14,-20:2:5';
const ROCK = 'e:-14,-20:2:1';
const rowOf = (id) => placeOf(UNIVERSE, id.toUpperCase()).row;

describe('what hangs in a generated world’s sky', () => {
  it('over a planet, its own moons, three at most, each in its look’s colour and as big as it is that far out', () => {
    const p = rowOf(GIANT);
    const seen = moonsSeen({ id: GIANT });
    expect(p.moonList.length).toBeGreaterThan(3);
    expect(seen).toHaveLength(MOONS_SEEN.most);
    seen.forEach((m, i) => {
      const row = p.moonList[i];
      expect(m.colour).toBe(planetLook(moonRowOf(row, p)).swatch);
      expect(m.size).toBeCloseTo(Math.asin(row.radius / row.orbit), 9);
      expect(m.planet).toBeUndefined();
    });
    // (however the id is written)
    expect(moonsSeen({ id: GIANT.toUpperCase() })).toEqual(seen);
  });

  it('over a moon, its planet first, big, and the moons it goes round with', () => {
    const p = rowOf(ROCK);
    const seen = moonsSeen({ id: `${ROCK}:0` });
    expect(seen).toHaveLength(p.moonList.length);
    const [up, ...others] = seen;
    expect(up.planet).toBe(true);
    expect(up.colour).toBe(planetLook(planetRowOf(p)).swatch);
    expect(up.size).toBeGreaterThan(MOONS_SEEN.planet[0]);
    expect(up.size).toBeLessThanOrEqual(MOONS_SEEN.planet[1]);
    for (const o of others) expect(o.size).toBeLessThan(up.size);
    expect(moonsSeen({ id: `${GIANT}:0` })[0].size).toBe(MOONS_SEEN.planet[1]); // (a giant close by: as big as the sky gives one)
  });

  it('keeps the resolved sky on saved moon links even when the moon wraps onto a planet', () => {
    expect(moonsSeen({ id: `${ROCK}:8` })).toEqual(moonsSeen({ id: `${ROCK}:0` }));
    expect(moonsSeen({ id: 'e:1,0:0:6:0' })).toEqual(moonsSeen({ id: 'e:1,0:0:2' }));
  });

  it('knows nothing of a rogue world, the fifty’s named worlds, a system or junk', () => {
    expect(moonsSeen({ id: 'e:-14,-20:w0' })).toBeNull();
    expect(moonsSeen(planetSpecOf('hoth'))).toBeNull();
    expect(moonsSeen({ id: 'e:-14,-20:0' })).toBeNull();
    expect(moonsSeen({ id: 'nonsense' })).toBeNull();
    expect(moonsSeen(null)).toBeNull();
  });
});
