import { describe, expect, it } from 'vitest';
import { hullOf } from '../../../data/hulls';
import { BELOW, KEEL_CLEAR, centreHold, holdsAloft, keelHold } from './keel';
import { SITES } from './sites';

describe('a capital ship in a world’s air (keel.js)', () => {
  it('pins the Star Destroyer at 1,600 m and its keel 300 m over the ground', () => {
    expect(hullOf('destroyer').metres).toBe(1600);
    expect(KEEL_CLEAR).toBe(300);
    expect(holdsAloft(1600)).toBe(true);
    expect(holdsAloft(34.75)).toBe(false); // (the Falcon sets down)
    expect(holdsAloft(NaN)).toBe(false);
  });

  it('clears the highest ground anywhere under the hull, not only under its middle', () => {
    // a ridge 900 m off its middle, along its length: the keel clears it by 300
    const ridge = (x, z) => (Math.abs(z + 700) < 120 ? 480 : 20);
    expect(keelHold(ridge, [0, 0], 0, 1600)).toBe(480 + 300);
    expect(keelHold(() => 20, [0, 0], 0, 1600)).toBe(320);
    // a centre asked too low is raised; one high enough is left
    expect(centreHold(() => 20, [0, 100, 0], 0, 1600)).toBe(320 + BELOW * 1600);
    expect(centreHold(() => 20, [0, 5000, 0], 0, 1600)).toBe(5000);
    expect(keelHold(() => NaN, [0, 0], 0, 1600)).toBe(300);
  });

  it('draws every Star Destroyer over a world at its true length', () => {
    const ships = Object.values(SITES).flatMap((s) => s.skyships ?? []).filter((s) => s.kind === 'destroyer');
    expect(ships.length).toBeGreaterThan(0);
    for (const s of ships) expect(s.metres).toBe(1600);
  });
});
