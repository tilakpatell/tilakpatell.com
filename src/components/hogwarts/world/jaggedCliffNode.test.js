import { describe, expect, it } from 'vitest';
import { float, positionWorld, vec3 } from 'three/tsl';
import { FRACTURE, LEDGE, createJaggedCliff } from './jaggedCliffNode';

describe('the jagged Scottish cliff node', () => {
  it('builds its nodes on every tier', () => {
    for (const tier of ['low', 'mid', 'high', 'ultra']) {
      const cliff = createJaggedCliff({ tier });
      const out = cliff.shade(positionWorld, vec3(0.9, 0.1, 0.2), { mask: float(1), keep: float(0), base: float(0) });
      for (const k of ['albedo', 'normal', 'ao', 'wet', 'tread']) expect(out[k], `${tier} ${k}`).toBeTruthy();
      expect(cliff.seed.value.isVector3).toBe(true);
      cliff.dispose();
    }
  });

  it('stands the ledges and the fractures as tall beds and joints', () => {
    expect(1 / LEDGE.rate).toBeGreaterThan(2);
    expect(FRACTURE.scale[1]).toBeLessThan(FRACTURE.scale[0]); // (cells drawn tall)
  });
});
