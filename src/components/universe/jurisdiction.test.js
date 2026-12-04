import { describe, expect, it } from 'vitest';
import { SECTOR } from '../../lib/space/address';
import { CURVE, inThe, jurisdictionAt, jurisdictionOf } from './jurisdiction';
import { SECTORS } from './layout';

describe('whose sector it is', () => {
  it('is the Core round the sun, and the chart’s own square everywhere else', () => {
    expect(jurisdictionAt(100, 0, -200)).toMatchObject({ key: 'E:0,0', cube: [0, 0, 0], name: 'The Core', lawless: false });
    const out = jurisdictionAt(4 * SECTOR + 10, 0, -2 * SECTOR);
    expect(out.key).toBe('E:4,-2');
    expect(out.cube).toEqual([4, 0, -2]);
    expect(out.name).toBe('Sector 4, 0, −2'); // (the law says a sector of the Expanse by its own number, a major area's too)
    expect(jurisdictionAt(0, SECTOR, 0).key).toBe('E:0,0,1'); // (a layer up is another sector)
  });

  it('keeps the Curve as a sector of its own, next to nothing', () => {
    const [x, y, z] = SECTORS.rickmorty.origin;
    expect(jurisdictionAt(x, y, z)).toBe(CURVE);
    expect(CURVE.cube).toBeNull();
    expect(jurisdictionOf(CURVE.key)).toBe(CURVE);
  });

  it('reads a stored key back into the same sector, and nonsense as nothing', () => {
    const at = jurisdictionAt(7 * SECTOR, 0, 3 * SECTOR);
    expect(jurisdictionOf(at.key)).toEqual(at);
    expect(jurisdictionOf('nowhere')).toBeNull();
  });

  it('finds a pirate haven lawless, the same every time', () => {
    let haven = null;
    for (let sx = 3; sx < 200 && !haven; sx += 3) {
      const j = jurisdictionOf(`E:${sx},0`);
      if (j.lawless) haven = j;
    }
    expect(haven).not.toBeNull();
    expect(jurisdictionOf(haven.key).lawless).toBe(true);
    expect(jurisdictionOf('E:0,0').lawless).toBe(false);
  });

  it('says a name inside a sentence', () => {
    expect(inThe('The Core')).toBe('the Core');
    expect(inThe('Hero Reach')).toBe('Hero Reach');
    expect(inThe(jurisdictionAt(4 * SECTOR, 0, -2 * SECTOR).name)).toBe('sector 4, 0, −2');
  });
});
