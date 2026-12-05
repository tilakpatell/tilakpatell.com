import { describe, expect, it } from 'vitest';
import { plainLit } from './forest';

describe('the forest path’s lanterns', () => {
  it('light their panes on thresholds the castle’s glass never stains, near the one asked for', () => {
    for (let k = 0; k < 200; k++) {
      const lit = 0.01 + (k / 200) * 0.03;
      const l = plainLit(lit);
      expect((l * 631.7) % 1).toBeLessThanOrEqual(0.66);
      expect(l).toBeGreaterThanOrEqual(lit);
      expect(l - lit).toBeLessThan(0.0025);
    }
  });
});
