import { describe, expect, it } from 'vitest';
import { LEVEL, VIEWER, paintGain, paintLevel } from './hullLevel';
import { ASTRA } from './filmTone';

const FILE_MEAN = 0.5 * 0.9 * 0.58; // his paint map, his factor, his vertex colours

describe('the hull’s paint against the scene’s light', () => {
  it('reads his viewer’s light: a white face square to a key of 5.15', () => {
    expect(VIEWER.white).toBeCloseTo(5.15 / Math.PI, 12);
    expect(VIEWER.white).toBeCloseTo(1.639, 3);
  });
  it('gives the map a little under two: its one exposure shows a white face at 0.84', () => {
    expect(paintGain(ASTRA.exposure)).toBeCloseTo(1.9516, 3);
  });
  it('follows the scene: a brighter scene needs less, his own viewer none, and it never darkens his paint', () => {
    expect(paintGain(1.2)).toBeCloseTo(VIEWER.white / 1.2, 12);
    expect(paintGain(1.2)).toBeLessThan(paintGain(0.84));
    expect(paintGain(VIEWER.white)).toBe(1);
    expect(paintGain(4)).toBe(1);
    // a scene stopped far down is not chased past two and a half
    expect(paintGain(0.1)).toBe(LEVEL.most);
    for (const bad of [0, -1, NaN, Infinity, undefined]) expect(paintGain(bad)).toBe(1);
  });
  it('lifts his mean grey to what his viewer showed, a pale grey paint’s', () => {
    const on = paintLevel(FILE_MEAN, paintGain(ASTRA.exposure));
    expect(on).toBeCloseTo(FILE_MEAN * 1.9516, 3); // (under the knee: a straight gain)
    expect(on).toBeGreaterThan(0.45);
    expect(on).toBeLessThan(0.55);
    // and on the map that plate, square to the star, reads what it read in his viewer
    expect(on * ASTRA.exposure).toBeCloseTo(FILE_MEAN * VIEWER.white, 3);
  });
  it('never passes white paint, never steps, never falls, and leaves his paint alone at a gain of one', () => {
    const g = paintGain(ASTRA.exposure);
    let last = 0;
    for (let a = 0; a <= 1.0001; a += 0.005) {
      const p = paintLevel(a, g);
      expect(p).toBeGreaterThanOrEqual(last - 1e-12);
      expect(p).toBeGreaterThanOrEqual(a - 1e-12);
      if (a <= LEVEL.ceiling) expect(p).toBeLessThanOrEqual(LEVEL.ceiling + 1e-12);
      expect(paintLevel(a, 1)).toBe(a);
      last = p;
    }
    const at = LEVEL.knee / g;
    expect(paintLevel(at + 1e-7, g) - paintLevel(at - 1e-7, g)).toBeLessThan(1e-6);
    expect(paintLevel(-1, g)).toBe(0);
  });
});
