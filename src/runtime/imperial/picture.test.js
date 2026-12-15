import { describe, expect, it } from 'vitest';
import { LEVELS } from '../../lib/device';
import { PICTURE, pictureFor } from './picture';

describe('the tour’s picture, every level', () => {
  it('has the occlusion and the bloom on each level, cheaper going down', () => {
    for (const level of LEVELS) {
      const row = pictureFor(level);
      expect(row.occlusion.samples).toBeGreaterThan(0);
      expect(row.occlusion.share).toBeGreaterThan(0);
      expect(row.bloom).toBeGreaterThan(0);
    }
    const down = [...LEVELS].reverse();
    for (let i = 1; i < down.length; i++) {
      expect(PICTURE[down[i]].occlusion.samples).toBeLessThanOrEqual(PICTURE[down[i - 1]].occlusion.samples);
      expect(PICTURE[down[i]].occlusion.share).toBeLessThanOrEqual(PICTURE[down[i - 1]].occlusion.share);
    }
    expect(pictureFor('nonsense')).toBe(PICTURE.high);
  });
});
