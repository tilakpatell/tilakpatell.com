import { describe, expect, it } from 'vitest';
import { EXIT, EXIT_GLSL, FLUME_LENS, exitDepth, exitRadius } from './riftExit';
import { cornerOf } from './crossing';

describe('the exit at the flume’s far end', () => {
  it('starts far down the flume and comes on as the ride goes on, never past where it holds', () => {
    expect(exitDepth(0, 0)).toBeCloseTo(EXIT.start);
    let last = Infinity;
    for (let s = 0; s <= 30; s += 0.5) {
      const d = exitDepth(s, 0);
      expect(d).toBeLessThan(last + 1e-9);
      expect(d).toBeGreaterThanOrEqual(EXIT.hold);
      last = d;
    }
    expect(exitDepth(30, 0)).toBeCloseTo(EXIT.hold, 3);
  });

  it('is small in the distance inside, wherever the hold leaves it', () => {
    // (half-heights: a sixth of the screen's height across at its first, a third at the most)
    expect(exitRadius(0, 0)).toBeGreaterThan(0.08);
    expect(exitRadius(0.8, 0)).toBeLessThan(0.2);
    expect(exitRadius(60, 0)).toBeLessThan(0.34);
  });

  it('rushes up on the way out, its lip out past every corner before the end', () => {
    for (const aspect of [16 / 9, 4 / 3, 3 / 4]) {
      const corner = cornerOf(aspect);
      for (const s of [0.8, 2, 10]) {
        let last = 0;
        for (let o = 0; o <= 1; o += 0.05) {
          const r = exitRadius(s + o * 1.1, o, corner);
          expect(r).toBeGreaterThan(last);
          last = r;
        }
        // (the lip's inner edge past the corners by 0.85 of the way out, and not yet half way)
        expect(exitRadius(s + 0.94, 0.85, corner) * (1 - EXIT.lip)).toBeGreaterThan(corner);
        expect(exitRadius(s + 0.55, 0.5, corner) * (1 - EXIT.lip)).toBeLessThan(corner);
      }
      expect(Number.isFinite(exitRadius(3, 1, corner))).toBe(true);
    }
  });

  it('hands the shader the same sums', () => {
    expect(EXIT_GLSL).toContain(`const float FLUME_LENS = ${FLUME_LENS.toFixed(4)};`);
    expect(EXIT_GLSL).toContain('float exitDepth(float s, float o, float corner)');
    expect(EXIT_GLSL).toContain(EXIT.tau.toFixed(4));
  });
});
