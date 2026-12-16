import { describe, expect, it } from 'vitest';
import { starOf } from './star';
import { PLANETS, planetSpecOf } from './planets';
import { makeSector } from '../gen/sector.js';
import { UNIVERSE } from '../gen/seed.js';
import { companionsOf } from '../gen/companions.js';

describe('a planet’s star', () => {
  it('is its system’s, a moon’s its planet’s', () => {
    const [system] = makeSector(UNIVERSE, -14, -20).systems;
    const star = starOf(planetSpecOf('e:-14,-20:0:0'));
    expect(star).toMatchObject({ color: system.star.color, size: system.star.size, class: system.star.class });
    expect(starOf({ id: 'e:-14,-20:0:0:0' })).toEqual(star);
    // (however the id is written)
    expect(starOf({ id: 'E:-14,-20:0:0' })).toEqual(star);
  });

  it('brings a binary’s or trinary’s companions, each where the planet sees it off its star', () => {
    const [plain] = makeSector(UNIVERSE, -14, -20).systems;
    expect(companionsOf(plain)).toEqual([]);
    expect(starOf({ id: 'e:-14,-20:0:0' }).companions).toEqual([]);
    const system = makeSector(UNIVERSE, -15, -21).systems[9];
    const cs = companionsOf(system);
    expect(cs).toHaveLength(2);
    const star = starOf({ id: 'e:-15,-21:9:0' });
    expect(star.companions.map((c) => [c.color, c.class])).toEqual(cs.map((c) => [c.color, c.class]));
    for (const c of star.companions) {
      // (inside the first planet's way: never further off its star than a right angle, and smaller)
      expect(c.angle).toBeGreaterThan(0);
      expect(c.angle).toBeLessThan(Math.PI / 2);
      expect([1, -1]).toContain(c.side);
      expect(c.k).toBeGreaterThan(0.05);
      expect(c.k).toBeLessThan(1);
    }
    // (a moon's are its planet's)
    expect(starOf({ id: 'e:-15,-21:9:0:0' }).companions).toEqual(star.companions);
  });

  it('is none for a rogue world, the fifty’s named worlds and junk', () => {
    expect(starOf({ id: 'e:-14,-20:w0' })).toBe(null);
    expect(starOf(planetSpecOf('hoth'))).toBe(null);
    expect(starOf({ id: 'nonsense' })).toBe(null);
    expect(starOf(null)).toBe(null);
    expect(PLANETS.length).toBe(50);
  });
});

describe('a named world Astra draws', () => {
  it('goes round its base’s star, so its sky has a day (Gazorpazorp: a moon of a giant round an F star)', () => {
    const star = starOf({ id: 'gazorpazorp', address: 'n1:gazorpazorp', hosted: {} });
    expect(star).toMatchObject({ class: 'F', companions: [] });
    expect(star.color).toMatch(/^#[0-9a-f]{6}$/);
    expect(star.size).toBeGreaterThan(0);
  });
  it('has none while it is the hand-made world', () => {
    expect(starOf({ id: 'gazorpazorp' })).toBe(null);
  });
});
