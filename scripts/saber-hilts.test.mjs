import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { BUDGET, WHICH, measure, problems } from './saber-hilts.mjs';

describe('the saber fighters’ hilts as shipped', () => {
  for (const which of WHICH) {
    it(`hilt-${which}.glb: 0.29 m down +y, its emitter at the top on the axis, packed under ${BUDGET / 1024} KB`, async () => {
      const m = await measure(readFileSync(new URL(`../public/models/seven-forms/hilt-${which}.glb`, import.meta.url)));
      expect(problems(m)).toEqual([]);
      expect(m.length).toBeCloseTo(0.29, 2);
      expect(m.emitter[1]).toBeCloseTo(0.145, 3);
      expect(m.meshopt).toBe(true);
    });
  }
});

describe('what keeps a hilt from shipping', () => {
  const fine = { bytes: 400_000, length: 0.29, across: 0.05, emitter: [0, 0.145, 0], top: 0.145, triangles: 40_000, meshopt: true };
  it('passes a hilt at its size, its emitter at its top', () => {
    expect(problems(fine)).toEqual([]);
  });
  it('names each fault', () => {
    expect(problems({ ...fine, bytes: BUDGET + 1 })[0]).toMatch(/bytes/);
    expect(problems({ ...fine, meshopt: false })).toEqual(['not meshopt-compressed']);
    expect(problems({ ...fine, emitter: null })).toEqual(['no emitter node']);
    expect(problems({ ...fine, emitter: [0, 0, 0] })[0]).toMatch(/not at the top/);
    expect(problems({ ...fine, emitter: [0.01, 0.145, 0] })[0]).toMatch(/axis/);
    expect(problems({ ...fine, length: 0.5 })[0]).toMatch(/long/);
  });
});
