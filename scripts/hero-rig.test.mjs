import { describe, expect, it } from 'vitest';
import { SKIRT, hemOf, skirtShare, smoothstep } from './hero-rig.mjs';

describe('the hero’s cloth bones', () => {
  it('finds the hem where the coat flares out over the legs', () => {
    const slices = [];
    for (let y = 0.2; y < 0.9; y += 0.01) slices.push({ y, r: y < 0.505 ? 0.18 : 0.25 });
    const hem = hemOf(slices);
    expect(hem.y).toBeCloseTo(0.51, 2);
    expect(hem.leg).toBeCloseTo(0.18, 3);
    // (no flare, no hem)
    expect(hemOf(slices.map((s) => ({ ...s, r: 0.18 })))).toBeNull();
  });

  it('shares a point between the ring’s two nearest bones', () => {
    expect(skirtShare(0)).toEqual([
      [0, 1],
      [1, 0],
    ]);
    // halfway between the front and the front-left
    const [[a, sa], [b, sb]] = skirtShare(Math.PI / SKIRT.length);
    expect([a, b]).toEqual([0, 1]);
    expect(sa).toBeCloseTo(0.5);
    expect(sb).toBeCloseTo(0.5);
    // just right of the front: the front-right and the front
    const [[c], [d]] = skirtShare(-0.1);
    expect([c, d]).toEqual([SKIRT.length - 1, 0]);
  });

  it('eases in and out', () => {
    expect(smoothstep(0, 1, -1)).toBe(0);
    expect(smoothstep(0, 1, 0.5)).toBe(0.5);
    expect(smoothstep(0, 1, 2)).toBe(1);
  });
});
