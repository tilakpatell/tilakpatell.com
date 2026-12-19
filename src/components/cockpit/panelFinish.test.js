import { describe, expect, it } from 'vitest';
import { COAT, plateCoat } from './panelFinish';

describe('a cockpit plate’s coat', () => {
  it('is paint, so no metal at all, fresh or weathered, clean or grimed', () => {
    for (const weather of [0, 0.5, 1])
      for (const grime of [0, 0.35, 1]) {
        const c = plateCoat(weather, grime);
        expect(c.metal).toBe(0);
        expect(c.grimeMetal).toBe(0);
      }
  });

  it('packs metal binary: paint 0, bare metal 255, no part-metal byte between', () => {
    expect(COAT.metal).toEqual([0, 0]);
    expect(COAT.bare.metal).toBe(255);
  });

  it('roughens with the weather, and more where grime settles', () => {
    expect(plateCoat(1, 0.3).satin).toBeGreaterThan(plateCoat(0, 0.3).satin);
    const c = plateCoat(0.5, 0.6);
    expect(c.grimeRough).toBeGreaterThan(c.satin);
    expect(plateCoat(1, 10).grimeRough).toBeLessThanOrEqual(220);
  });

  it('is worn through to a bare metal smoother and far more metal than any coat', () => {
    const coat = plateCoat(0, 0);
    expect(COAT.bare.metal / 255).toBeGreaterThan(0.95);
    expect(COAT.bare.metal).toBeGreaterThan(coat.metal);
    expect(COAT.bare.rough).toBeLessThan(COAT.satin[0]);
  });
});
