import { expect, it } from 'vitest';
import { catalogFrame, PC_PER_DRIFT } from './catalogFrame';

it('keeps the eye in the same Galactic frame as the plate at every bearing', () => {
  const drift = [-.11, .045, .28];
  for (const angle of [-Math.PI, -.4, 0, Math.PI / 2, Math.PI]) {
    const c = Math.cos(angle), s = Math.sin(angle);
    const { bearing, eye: [x,y,z] } = catalogFrame({ core: [c, .7, s], drift });
    expect(bearing).toBeCloseTo(angle, 12);
    expect((c*x - s*z) / PC_PER_DRIFT).toBeCloseTo(drift[0], 12);
    expect(y / PC_PER_DRIFT).toBeCloseTo(drift[1], 12);
    expect((s*x + c*z) / PC_PER_DRIFT).toBeCloseTo(drift[2], 12);
  }
  expect(PC_PER_DRIFT * .48 * 3.26156).toBeCloseTo(840, 10);
});
