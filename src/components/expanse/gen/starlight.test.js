import { describe, expect, it } from 'vitest';
import { DEAD, GIANT, WARM, ZONES, kindsAt, radiusAt, zoneOf } from './starlight';
import { PLANET_TYPES, STAR_CLASSES } from './tables';

const G = { class: 'G', size: 160 };
const at = (star, x) => x * star.size * WARM[star.class];

describe('starlight', () => {
  it('has a warm orbit for every class of star, further out the hotter the star, the dead ones faint', () => {
    for (const c of STAR_CLASSES) expect(WARM[c.class], c.class).toBeGreaterThan(0);
    const order = ['O', 'B', 'A', 'F', 'G', 'K', 'M'].map((c) => WARM[c]);
    expect(order).toEqual([...order].sort((a, b) => b - a));
    for (const c of DEAD) expect(WARM[c]).toBeLessThan(WARM.M);
  });

  it('lays its zones innermost first, the last open-ended, and Sol where Sol is', () => {
    expect(ZONES.map((z) => z.upTo)).toEqual([...ZONES.map((z) => z.upTo)].sort((a, b) => a - b));
    expect(ZONES.at(-1).upTo).toBe(Infinity);
    // (Mercury, Venus, Earth, Jupiter, Saturn, Uranus, by the share of the warm orbit each is at)
    expect([0.55, 0.8, 1, 2.3, 3.1, 4.4].map((x) => zoneOf(G, at(G, x)).zone)).toEqual(['scorched', 'hot', 'temperate', 'giants', 'giants', 'far']);
  });

  it('forms only what each zone can: lava and no oceans close in, oceans and forests where it is temperate, no forest past the frost line', () => {
    const w = (x, type) => kindsAt(G, at(G, x)).find((k) => k.type === type).weight;
    expect(w(0.5, 'lava')).toBeGreaterThan(w(0.5, 'rock'));
    expect(w(0.5, 'ocean')).toBe(0);
    expect(w(1, 'ocean')).toBeGreaterThan(0);
    expect(w(1, 'forest')).toBeGreaterThan(0);
    expect(w(1, 'ice')).toBe(0);
    expect(w(3, 'gas')).toBeGreaterThan(w(3, 'rock'));
    expect(w(3, 'forest')).toBe(0);
    expect(w(6, 'ice')).toBeGreaterThan(w(6, 'gas'));
    // (every row of PLANET_TYPES, in its order, so weighted reads a draw as it reads the table's)
    expect(kindsAt(G, at(G, 1)).map((k) => k.type)).toEqual(PLANET_TYPES.map((k) => k.type));
  });

  it('forms nothing alive round a dead star', () => {
    for (const c of DEAD) {
      const star = { class: c, size: 70 };
      for (const x of [0.5, 1, 1.5, 3, 6]) for (const k of kindsAt(star, at(star, x))) if (k.type === 'ocean' || k.type === 'forest') expect(k.weight).toBe(0);
    }
  });

  it('keeps a giant smaller than its star, and sizes the rest by their kind as the table always did', () => {
    const gas = PLANET_TYPES.find((k) => k.type === 'gas');
    const rock = PLANET_TYPES.find((k) => k.type === 'rock');
    for (const v of [0, 0.3, 0.999]) {
      for (const size of [60, 110, 160, 380]) expect(radiusAt(gas, { size }, v)).toBeLessThanOrEqual(Math.round(GIANT.most * size));
      expect(radiusAt(rock, { size: 60 }, v)).toBe(Math.round(rock.radius[0] + v * (rock.radius[1] - rock.radius[0])));
    }
    // (a big star's giants keep the table's sizes)
    expect(radiusAt(gas, { size: 380 }, 0)).toBe(gas.radius[0]);
  });
});
