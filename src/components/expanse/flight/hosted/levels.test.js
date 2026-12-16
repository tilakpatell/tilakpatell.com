import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { LEVEL, levelOf } from './levels';
import { ELEVATIONS, TERRAIN_ELEVATIONS } from '../../../../astra/elevate.js';

describe('what each level asks of Astra', () => {
  it('keeps Astra’s edge resolve at every level, and Ultra’s knob on High and Ultra', () => {
    // (render.js resolves its edges only over 0.39: under it, another picture)
    expect(readFileSync('src/astra/render.js', 'utf8')).toContain('if(v.quality>.39)resolve(');
    for (const row of Object.values(LEVEL)) expect(row.quality).toBeGreaterThan(0.39);
    expect(LEVEL.high.quality).toBe(1);
    expect(LEVEL.ultra.quality).toBe(1);
    expect(LEVEL.low.quality).toBeLessThanOrEqual(LEVEL.mid.quality);
  });

  it('names the same switches of Astra’s lifted picture at every level, each one Astra has', () => {
    expect(Object.keys(LEVEL)).toEqual(['low', 'mid', 'high', 'ultra']);
    for (const row of Object.values(LEVEL)) {
      expect(row.elevate).toEqual(LEVEL.ultra.elevate);
      for (const name of row.elevate) expect(ELEVATIONS).toContain(name);
      expect(new Set(row.elevate).size).toBe(row.elevate.length);
    }
    expect(LEVEL.ultra.elevate).toContain('plants');
    expect(LEVEL.ultra.elevate).toContain('sea-optics');
    // `air` is off until it draws on the site's own route (it drew the hosted frame black, 2026-12-16):
    // the clouds' light then reads Astra's baseline air
    expect(LEVEL.ultra.elevate).not.toContain('air');
    expect(LEVEL.ultra.elevate).toContain('clouds');
    expect(levelOf('nope')).toBe(LEVEL.mid);
  });

  it('moves the ground at every level or at none, so every visitor stands on the same ground', () => {
    const moving = (row) => row.elevate.filter((name) => TERRAIN_ELEVATIONS.includes(name)).sort();
    for (const row of Object.values(LEVEL)) expect(moving(row)).toEqual(moving(LEVEL.ultra));
    // relief and the dunes that ride it, since 2026-12-16: a saved visit names that ground (planetSpec.js's TERRAIN_VERSION 9)
    expect(moving(LEVEL.ultra)).toEqual(['dunes', 'relief']);
    // the near ground's layers go with the relief they lie on
    expect(LEVEL.ultra.elevate).toContain('cover');
  });
});
