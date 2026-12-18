import { describe, expect, it } from 'vitest';
import { LEVEL, PHOTO, VIEWER, paintGain, paintLevel } from './hullLevel';
import { ASTRA } from './filmTone';

const FILE_MEAN = 0.5 * 0.9 * 0.58; // his paint map, his factor, his vertex colours

describe('the hull’s paint against the scene’s light', () => {
  it('keeps his viewer’s light as the record of what it was aimed at: a white face square to a key of 5.15', () => {
    expect(VIEWER.white).toBeCloseTo(5.15 / Math.PI, 12);
    expect(VIEWER.white).toBeCloseTo(1.639, 3);
  });
  it('aims at a photograph’s level, under his viewer’s now the key meets the deck', () => {
    expect(PHOTO.white).toBeLessThan(VIEWER.white);
    expect(PHOTO.white).toBeGreaterThan(ASTRA.exposure); // (his paint is still lifted a little on the map, never dimmed)
  });
  it('gives the map a touch over one: its one exposure shows a white face at 0.84', () => {
    expect(paintGain(ASTRA.exposure)).toBeCloseTo(PHOTO.white / ASTRA.exposure, 12);
    expect(paintGain(ASTRA.exposure)).toBeGreaterThan(1);
    expect(paintGain(ASTRA.exposure)).toBeLessThan(1.1);
  });
  it('follows the scene: a darker scene needs more, a photograph’s none, and it never darkens his paint', () => {
    expect(paintGain(0.6)).toBeCloseTo(PHOTO.white / 0.6, 12);
    expect(paintGain(0.6)).toBeGreaterThan(paintGain(0.84));
    expect(paintGain(PHOTO.white)).toBe(1);
    expect(paintGain(1.2)).toBe(1);
    expect(paintGain(4)).toBe(1);
    // a scene stopped far down is not chased past two and a half
    expect(paintGain(0.1)).toBe(LEVEL.most);
    for (const bad of [0, -1, NaN, Infinity, undefined]) expect(paintGain(bad)).toBe(1);
  });
  it('leaves his mean grey near his own: a plate square to the star reads as pale paint in hard sun, not chalk', () => {
    const on = paintLevel(FILE_MEAN, paintGain(ASTRA.exposure));
    expect(on).toBeCloseTo(FILE_MEAN * (PHOTO.white / ASTRA.exposure), 12); // (under the knee: a straight gain)
    expect(on).toBeGreaterThan(0.25);
    expect(on).toBeLessThan(0.3);
    expect(on * ASTRA.exposure).toBeCloseTo(FILE_MEAN * PHOTO.white, 12);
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
