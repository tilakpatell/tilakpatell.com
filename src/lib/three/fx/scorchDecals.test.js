import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { SCORCH, scorchFile, scorchFor } from './scorchDecals';

describe('scorchDecals', () => {
  it('names six, each with its 4K file and its low cut in public/', () => {
    expect(SCORCH).toHaveLength(6);
    for (const name of SCORCH) {
      expect(existsSync(`public/${scorchFile(name, 'ultra')}`)).toBe(true);
      expect(existsSync(`public/${scorchFile(name, 'low')}`)).toBe(true);
    }
    expect(scorchFile('melt', 'mid')).toBe('textures/scorch/scorch-melt.lo.webp');
    expect(scorchFile('nonsense')).toBe('textures/scorch/scorch-strike.webp');
  });

  it('picks the same one for the same seed, and all six across seeds', () => {
    expect(scorchFor(7)).toBe(scorchFor(7));
    expect(new Set([0, 1, 2, 3, 4, 5].map(scorchFor)).size).toBe(6);
    expect(SCORCH).toContain(scorchFor(NaN));
  });
});
