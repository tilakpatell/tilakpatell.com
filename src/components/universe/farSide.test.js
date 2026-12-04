import { describe, expect, it } from 'vitest';
import { UNIVERSE, fullSector, gargantuanSectors } from '../expanse/shared/gen';
import { FAR_RING, farSide } from './farSide';

describe('the far side of a generated black hole', () => {
  const [home] = gargantuanSectors(UNIVERSE, [0, 0, 0], { form: 'hole' });

  it('is the nearest other black hole, by its place’s own id', () => {
    const far = farSide(UNIVERSE, home);
    expect(far.cube).not.toEqual(home);
    expect(far.sectors).toBeGreaterThan(0);
    expect(far.sectors).toBeLessThanOrEqual(Math.ceil(FAR_RING * Math.sqrt(3)));
    const row = fullSector(UNIVERSE, ...far.cube).extras.gargantuan[0];
    expect(row).toMatchObject({ kind: 'hole', id: far.id });
  });

  it('is another black hole from a sector with none of its own (a quasar’s), and the same every time', () => {
    const far = farSide(UNIVERSE, [0, 0, 0]);
    expect(far.cube).toEqual(home); // (the nearest to the core is the core's nearest)
    expect(farSide(UNIVERSE, [0, 0, 0])).toEqual(far);
    expect(farSide(UNIVERSE, far.cube).cube).not.toEqual(far.cube);
  });
});
