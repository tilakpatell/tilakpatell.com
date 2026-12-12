import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { installCanvas } from './fixtures/canvas';
import { createMats } from './mats';
import { pageIndex } from './pages';
import { buildSpread, glareSize, lightOf } from './spread';

let uninstall;
beforeAll(() => {
  uninstall = installCanvas();
});
afterAll(() => uninstall());

const run = (s, sp, t) => {
  for (let i = 0; i < Math.round(t * 30); i++) sp.tick(1 / 30, 0);
};

describe('a light on the pop-up', () => {
  it('draws its glare the size of what shines, a bulb’s on a piece it hangs on', () => {
    expect(glareSize({ size: 0.16 })).toBe(0.16);
    expect(glareSize({ size: 0.16, of: 'tree' })).toBeLessThan(0.05);
    expect(glareSize({ size: 0.16, of: 'tree', glare: 0.02 })).toBe(0.02);
  });

  it('lights further the bigger it is, within its bounds, or as it is told', () => {
    const small = lightOf({ size: 0.02 });
    const big = lightOf({ size: 0.4 });
    expect(big.strength).toBeGreaterThan(small.strength);
    expect(small.reach).toBe(0.12);
    expect(big.reach).toBe(0.6);
    expect(lightOf({ size: 0.1, light: { strength: 1, reach: 0.3 } })).toEqual({ strength: 1, reach: 0.3 });
  });
});

describe('Bag End’s spread', () => {
  let mats;
  let sp;
  beforeAll(() => {
    mats = createMats();
    sp = buildSpread(pageIndex('bag-end'), { mats, size: 0.5 });
    sp.set(1);
  });

  it('hangs a bulb at every lantern in the party tree, unlit, and gives no light till touched', () => {
    run(0, sp, 1);
    const lanterns = sp.pieceOf('lanterns');
    expect(lanterns.bulbs).toHaveLength(12);
    expect(lanterns.bulbs.every((b) => b.sprite.parent && !b.sprite.visible)).toBe(true);
    expect(sp.lights()).toHaveLength(0);
  });

  it('lights the lanterns one by one from the lowest, and sheds a real light as they do', () => {
    sp.act('tree', [{ act: 'light', target: ['lanterns'] }]);
    run(0, sp, 0.3);
    const lanterns = sp.pieceOf('lanterns');
    const lit = lanterns.bulbs.filter((b) => b.sprite.visible);
    expect(lit.length).toBeGreaterThan(0);
    expect(lit.length).toBeLessThan(12);
    // (the lit ones hang lower on the tree than the unlit)
    const lowestUnlit = Math.min(...lanterns.bulbs.filter((b) => !b.sprite.visible).map((b) => b.sprite.position.y));
    for (const b of lit) expect(b.sprite.position.y).toBeLessThanOrEqual(lowestUnlit + 1e-9);
    run(0, sp, 3);
    expect(lanterns.bulbs.every((b) => b.sprite.visible)).toBe(true);
    const lights = sp.lights();
    expect(lights).toHaveLength(1);
    expect(lights[0].strength).toBeGreaterThan(0);
    expect(lights[0].reach).toBeGreaterThan(0.1);
  });

  it('lights Bag End’s round windows when the door is knocked on', () => {
    sp.act('hill', [{ act: 'light', target: ['door'] }]);
    run(0, sp, 2);
    expect(sp.pieceOf('door').bulbs).toHaveLength(2);
    expect(sp.pieceOf('door').bulbs.every((b) => b.sprite.visible)).toBe(true);
    expect(sp.lights()).toHaveLength(2);
  });

  it('puts them out again, and lets go of what it made', () => {
    sp.act('tree', [{ act: 'light', target: ['lanterns'] }]);
    sp.act('hill', [{ act: 'light', target: ['door'] }]);
    run(0, sp, 3);
    expect(sp.lights()).toHaveLength(0);
    expect(() => sp.dispose()).not.toThrow();
    mats.dispose();
  });
});
