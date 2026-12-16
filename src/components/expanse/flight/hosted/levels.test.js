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
    // the air's tables and the cloud pass go together: the clouds' light reads the tables
    expect(LEVEL.ultra.elevate).toContain('air');
    expect(LEVEL.ultra.elevate).toContain('clouds');
    expect(levelOf('nope')).toBe(LEVEL.mid);
  });

  it('moves the ground at every level or at none, so every visitor stands on the same ground', () => {
    const moving = (row) => row.elevate.filter((name) => TERRAIN_ELEVATIONS.includes(name)).sort();
    for (const row of Object.values(LEVEL)) expect(moving(row)).toEqual(moving(LEVEL.ultra));
    // every switch that moves the ground, since the evening of 2026-12-16 (the owner: "nothing should be switched
    // off"): a saved visit names that ground (planetSpec.js's TERRAIN_VERSION 13)
    // (streams follows on its own once #3157 lands: astraSwitches.js's STREAMS_AFTER)
    expect(moving(LEVEL.ultra)).toEqual(TERRAIN_ELEVATIONS.filter((name) => name !== 'streams').sort());
    expect([...LEVEL.ultra.elevate, 'streams'].sort()).toEqual([...ELEVATIONS].sort());
    // the near ground's layers go with the relief they lie on
    expect(LEVEL.ultra.elevate).toContain('cover');
  });
});
