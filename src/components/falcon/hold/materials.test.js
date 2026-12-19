import { describe, expect, it } from 'vitest';
import { GRADE, SCAN } from './materials.js';

describe('the hold’s scanned finishes', () => {
  it('are each paint or metal, never between', () => {
    for (const k of ['shell', 'skin', 'crates', 'rust', 'ivory']) {
      const v = SCAN[k];
      expect(v <= 0.05 || v >= 0.9, `${k} at ${v}`).toBe(true);
    }
  });

  it('keeps the shared steel brushed, so the ceiling strip spreads over the console lip and does not clip', () => {
    // (0.30 clipped 1,582 pixels of the hold's Ultra frame on the lip; 0.46 left 21)
    expect(GRADE.steel).toBeGreaterThanOrEqual(0.46);
    expect(GRADE.steel).toBeLessThan(GRADE.paint + 0.05);
    expect(GRADE.alloy).toBeLessThan(GRADE.steel);
  });
});
