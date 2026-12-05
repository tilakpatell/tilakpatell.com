import { describe, expect, it } from 'vitest';
import { starOf } from './star';
import { PLANETS, planetSpecOf } from './planets';
import { makeSector } from '../gen/sector.js';
import { UNIVERSE } from '../gen/seed.js';

describe('a planet’s star', () => {
  it('is its system’s, a moon’s its planet’s', () => {
    const [system] = makeSector(UNIVERSE, -14, -20).systems;
    const star = starOf(planetSpecOf('e:-14,-20:0:0'));
    expect(star).toEqual({ color: system.star.color, size: system.star.size, class: system.star.class });
    expect(starOf({ id: 'e:-14,-20:0:0:0' })).toEqual(star);
    // (however the id is written)
    expect(starOf({ id: 'E:-14,-20:0:0' })).toEqual(star);
  });

  it('is none for a rogue world, the fifty’s named worlds and junk', () => {
    expect(starOf({ id: 'e:-14,-20:w0' })).toBe(null);
    expect(starOf(planetSpecOf('hoth'))).toBe(null);
    expect(starOf({ id: 'nonsense' })).toBe(null);
    expect(starOf(null)).toBe(null);
    expect(PLANETS.length).toBe(50);
  });
});
