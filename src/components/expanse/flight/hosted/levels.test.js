import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { LEVEL, levelOf } from './levels';

describe('what each level asks of Astra', () => {
  it('keeps Astra’s edge resolve at every level, and Ultra’s knob on High and Ultra', () => {
    // (render.js resolves its edges only over 0.39: under it, another picture)
    expect(readFileSync('vendor/astra/src/render.js', 'utf8')).toContain('if(v.quality>.39)resolve(');
    for (const row of Object.values(LEVEL)) expect(row.quality).toBeGreaterThan(0.39);
    expect(LEVEL.high.quality).toBe(1);
    expect(LEVEL.ultra.quality).toBe(1);
    expect(LEVEL.low.quality).toBeLessThanOrEqual(LEVEL.mid.quality);
  });

  it('turns on nothing of Astra’s lifted picture until it has been shown at that level', () => {
    expect(Object.keys(LEVEL)).toEqual(['low', 'mid', 'high', 'ultra']);
    for (const row of Object.values(LEVEL)) expect(row.elevate).toEqual([]);
    expect(levelOf('nope')).toBe(LEVEL.mid);
  });
});
