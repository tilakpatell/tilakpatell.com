import { describe, expect, it } from 'vitest';
import { planetDistance, planetHeight } from './planetArrival';

describe('framing a planet at the end of a jump', () => {
  it('fits the whole globe ahead of the chase view and within the cockpit, in landscape and portrait', () => {
    for (const aspect of [16 / 9, 1, 390 / 844, 320 / 900]) {
      const d = planetDistance(100, aspect);
      const y = planetHeight(d);
      const radius = Math.asin(100 / Math.hypot(d, y));
      const elevation = Math.atan2(y, d);
      const halfFov = 17 * Math.PI / 180;
      expect(Math.abs(0.21 - elevation) + radius).toBeLessThan(halfFov);
      expect(radius).toBeLessThan(Math.atan(Math.tan(halfFov) * aspect));
      expect(elevation + radius).toBeLessThan(26 * Math.PI / 180);
    }
  });
});
