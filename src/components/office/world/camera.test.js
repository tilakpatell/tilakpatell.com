import { describe, expect, it } from 'vitest';
import { clearance } from './camera';
import { FORKLIFT } from './layout';

describe('the walking camera', () => {
  const above = (x, z) => clearance({ x, y: 1.5, z }, { x, y: 3.4, z });
  it('stays below the bullpen ceiling and can rise in the warehouse and car park', () => {
    expect(above(0, 0)).toBeLessThan(1);
    expect(above(39, 0)).toBe(1);
    expect(above(70, 0)).toBe(1);
  });

  it('stays clear of the forklift along its turned footprint', () => {
    const { x, z, turn } = FORKLIFT;
    const nose = { x: x + Math.sin(turn) * 1.3, z: z + Math.cos(turn) * 1.3 };
    expect(clearance({ ...nose, y: 1.5 }, { ...nose, y: 1.9 })).toBeLessThan(1);
  });
});
