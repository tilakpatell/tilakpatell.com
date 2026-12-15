import { describe, expect, it } from 'vitest';
import { CABS, GAME_CABS, hasCab, seatFor } from './cabs';
import { SHIP_MODELS } from '../universe/shipModels';

describe('the cockpit each ship shows', () => {
  it('is the game’s own for the X-wing and the Falcon, the built cab for the RV and the cruiser', async () => {
    expect(Object.keys(CABS).sort()).toEqual(['cruiser', 'falcon', 'rv', 'xwing']);
    expect([...GAME_CABS].sort()).toEqual(['falcon', 'xwing']);
    // (four of the five ships: the Star Destroyer has no cockpit on purpose, its bridge not being built; V keeps it behind the ship)
    // (every ship flown: the four with a model file and the cruiser, which is built by its own page's code)
    expect([...Object.keys(CABS), 'destroyer'].sort()).toEqual([...Object.keys(SHIP_MODELS), 'cruiser'].sort());
    expect(hasCab('destroyer')).toBe(false);
    expect(seatFor('destroyer', 'cockpit')).toBe('chase');
    for (const kind of Object.keys(CABS)) expect(seatFor(kind, 'cockpit'), kind).toBe('cockpit');
    for (const kind of GAME_CABS) {
      const mod = await CABS[kind]();
      const game = await import('../cockpit/vehicles/game');
      expect(typeof mod.build).toBe('function');
      expect(game.COCKPITS[kind], kind).toMatch(/cockpit\.glb$/);
      // The game’s cockpit still fits the Falcon’s new exterior, and the
      // full-resolution X-wing’s (the hero-ship lane: its own cockpit is
      // drawn from outside; the seat keeps the game’s, docs/assets/hero-ships.md).
      expect(SHIP_MODELS[kind], kind).toBe(kind === 'falcon' ? '/models/universe/arrivals/falcon-sm.glb' : '/models/galaxy/hero/xwing.glb');
    }
    for (const kind of ['rv', 'cruiser']) {
      const mod = await CABS[kind]();
      expect(typeof mod.build, kind).toBe('function');
      expect(mod.cab, kind).toBeUndefined(); // (a built cab, not the game's)
    }
  });
});
