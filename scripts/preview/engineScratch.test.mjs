import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { GLOW_CAP, LIGHT_SCALE, createScratchEngines, lightOf, scratchPeak } from './engineScratch.js';

describe('the engines drawn from scratch (to compare with the bank)', () => {
  it('never lets the glow pass its cap, and lights as the thrust', () => {
    expect(scratchPeak(1)).toBeCloseTo(GLOW_CAP);
    expect(scratchPeak(0.6)).toBeLessThan(scratchPeak(1));
    expect(lightOf(0.6, 2)).toBeCloseTo(LIGHT_SCALE * 0.6 * 4);
    expect(lightOf(Number.NaN, 2)).toBe(0);
  });

  it('puts a glow in each nozzle and shares its lights along a long row of slots', () => {
    const frame = new THREE.Group();
    const round = [-5, 5].map((x) => ({ at: [x, 0, 15], aft: [0, 0, 1], r: 2, depth: 1 }));
    const a = createScratchEngines(frame, { kind: 'destroyer', nozzles: round });
    expect(a.glows).toHaveLength(2);
    expect(a.lights).toHaveLength(2);
    a.set(1);
    expect(a.lights[0].intensity).toBeCloseTo(lightOf(1, 2));
    const slots = Array.from({ length: 13 }, (_, i) => ({ at: [i, 0, 0], aft: [0, 0, -1], r: 0.5, depth: 0.12, side: [1, 0, 0], wide: 0.5 }));
    const b = createScratchEngines(frame, { kind: 'falcon', nozzles: slots });
    expect(b.glows).toHaveLength(13);
    expect(b.lights.length).toBeLessThanOrEqual(8);
    a.dispose();
    b.dispose();
    expect(frame.children).toHaveLength(0);
  });
});
