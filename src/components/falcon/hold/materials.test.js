import { describe, expect, it } from 'vitest';
import { SCAN } from './materials.js';

describe('the hold’s scanned finishes', () => {
  it('are each paint or metal, never between', () => {
    for (const k of ['shell', 'skin', 'crates', 'rust', 'ivory']) {
      const v = SCAN[k];
      expect(v <= 0.05 || v >= 0.9, `${k} at ${v}`).toBe(true);
    }
  });
});
