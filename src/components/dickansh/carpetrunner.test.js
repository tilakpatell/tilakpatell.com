import { describe, expect, it } from 'vitest';
import { runnerBands } from './carpetrunner';

describe('the red carpet as a runner', () => {
  it('lays the border inside the edge and the worn band inside the border', () => {
    const { border, worn } = runnerBands(3.2);
    expect(border[1]).toBeLessThan(1.6);
    expect(border[0]).toBeLessThan(border[1]);
    expect(worn[0]).toBe(0);
    expect(worn[1]).toBeLessThanOrEqual(border[0]);
    expect(border[1] - border[0]).toBeCloseTo(0.2, 9);
  });

  it('never lays anything past the middle or the edge, however narrow the carpet', () => {
    for (const w of [0, 0.1, 0.5, 1, 3.2, 6]) {
      const { border, worn } = runnerBands(w);
      for (const v of [...border, ...worn]) {
        expect(v).toBeGreaterThanOrEqual(0);
        expect(v).toBeLessThanOrEqual(w / 2);
      }
      expect(worn[1]).toBeLessThanOrEqual(border[0]);
    }
  });
});
