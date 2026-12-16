import { describe, expect, it } from 'vitest';
import { BOLT_LOOK, boltLights, colourOf, ION_COLOUR, shieldSize, SIDE_COLOUR, sideOf } from './fightDraw';

const most = (c) => c.indexOf(Math.max(...c));

describe('a bolt’s colour is whose it is', () => {
  it('Imperial fire is green, Rebel fire red, ion fire blue-white whoever fires it', () => {
    expect(most(SIDE_COLOUR.empire)).toBe(1);
    expect(most(SIDE_COLOUR.rebel)).toBe(0);
    expect(most(ION_COLOUR)).toBe(2);
    for (const kind of ['heavy', 'defence', 'fighter']) {
      expect(colourOf(kind, 'empire')).toBe(SIDE_COLOUR.empire);
      expect(colourOf(kind, 'rebel')).toBe(SIDE_COLOUR.rebel);
    }
    expect(colourOf('ion', 'empire')).toBe(ION_COLOUR);
    expect(colourOf('ion', 'rebel')).toBe(ION_COLOUR);
  });

  it('the ship’s own bolts, her squadron’s and her strike’s are hers; the enemy’s are the other side’s', () => {
    expect(sideOf({ by: 'ship' })).toBe('empire');
    expect(sideOf({ by: 'strike' })).toBe('empire');
    expect(sideOf({ by: 'moncal-1' })).toBe('rebel');
    expect(sideOf({ by: 'ship' }, { own: 'rebel', enemy: 'empire' })).toBe('rebel');
    // a foe whose side the galaxy names fires in its own colour: Republic blue
    expect(sideOf({ by: 'venator-1', side: 'republic' })).toBe('republic');
    expect(most(colourOf('heavy', 'republic'))).toBe(2);
    expect(most(colourOf('heavy', 'separatist'))).toBe(0);
    expect(sideOf({ by: 'destroyer-1' }, { own: 'rebel', enemy: 'empire' })).toBe('empire');
  });

  it('each bolt lights what it passes in its own colour, the newest few of each kind', () => {
    const bolt = (kind, by, x) => ({ kind, by, at: [x, 0, 0] });
    const lights = boltLights([bolt('heavy', 'ship', 1), bolt('heavy', 'moncal-1', 2), bolt('ion', 'ship', 3)]);
    expect(lights).toHaveLength(3);
    const at = (x) => lights.find((l) => l.at.x === x);
    expect(most(at(1).colour)).toBe(1);
    expect(most(at(2).colour)).toBe(0);
    expect(most(at(3).colour)).toBe(2);
    expect(at(1).strength).toBe(BOLT_LOOK.heavy.candela);
    const many = Array.from({ length: 40 }, (_, i) => bolt('defence', 'ship', i));
    expect(boltLights(many, 12)).toHaveLength(12);
    expect(boltLights(many, 12)[0].at.x).toBe(39);
  });

  it('sizes a shield’s shell to its ship', () => {
    expect(shieldSize(1000)).toEqual([360, 200, 560]);
  });
});
