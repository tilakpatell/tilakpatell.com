import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { readSpot, spotQuery } from './spot';

const SPOTS = [
  { lat: 0, lon: 0, bearing: 0 },
  { lat: 12.5, lon: -40, bearing: 90 },
  { lat: -89.99, lon: 179.9999, bearing: 359.5 },
  { lat: 45.123456, lon: -179.98765, bearing: 12.34567 },
  { lat: 90, lon: -180, bearing: 180 },
];

describe('the spot in a link', () => {
  it('writes and reads a spot', () => {
    for (const s of SPOTS) {
      const back = readSpot(`?${spotQuery(s)}`);
      expect(Math.abs(back.lat - s.lat)).toBeLessThanOrEqual(1e-4);
      expect(Math.abs(back.lon - s.lon)).toBeLessThanOrEqual(1e-4);
      expect(Math.abs(back.bearing - s.bearing)).toBeLessThanOrEqual(1e-4);
    }
  });

  it('writes degrees to four places, the bearing clockwise from north', () => {
    expect(spotQuery({ lat: 12.5, lon: -40, bearing: 90 })).toBe('at=12.5000,-40.0000,90.0000');
    expect(spotQuery({ lat: -0.00001, lon: 0, bearing: -90 })).toBe('at=0.0000,0.0000,270.0000');
  });

  it('reads nothing from junk', () => {
    const junk = ['', '?at=abc', '?at=120,0', '?at=0,200,0', '?x=1', '?at=', '?at=1', '?at=1,2,3,4', '?at=1,,2', '?at=1,2,x', '?at=NaN,0', '?at=Infinity,0', '?at=1e400,0', '?at=%zz', '?at= 1,2', null, undefined, 42, {}];
    for (const s of junk) expect(readSpot(s), String(s)).toBeNull();
    expect(readSpot('?at=1,2')).toEqual({ lat: 1, lon: 2, bearing: 0, noon: null });
  });

  it('finds the spot among other words, and its commas encoded', () => {
    expect(readSpot('?from=universe&at=-10.25,170,45')).toEqual({ lat: -10.25, lon: 170, bearing: 45, noon: null });
    expect(readSpot('?at=1%2C2%2C3')).toEqual({ lat: 1, lon: 2, bearing: 3, noon: null });
    expect(readSpot('at=1,2')).toEqual({ lat: 1, lon: 2, bearing: 0, noon: null });
  });

  it('writes and reads where its sun stood, the noon, after the bearing', () => {
    const q = spotQuery({ lat: 12.5, lon: -40, bearing: 90, noon: { lat: -23.4, lon: 179.99999 } });
    expect(q).toBe('at=12.5000,-40.0000,90.0000,-23.4000,180.0000');
    expect(readSpot(`?${q}`)).toEqual({ lat: 12.5, lon: -40, bearing: 90, noon: { lat: -23.4, lon: 180 } });
    // (none, or half a one, writes none)
    for (const noon of [null, {}, { lat: 1 }, { lat: NaN, lon: 0 }]) expect(spotQuery({ lat: 1, lon: 2, bearing: 3, noon })).toBe('at=1.0000,2.0000,3.0000');
    // (a noon off the sphere, or not a number, reads the whole spot as nothing)
    for (const s of ['?at=1,2,3,91,0', '?at=1,2,3,0,-181', '?at=1,2,3,x,0', '?at=1,2,3,0,', '?at=1,2,3,0,0,0']) expect(readSpot(s), s).toBeNull();
  });

  it('wraps the bearing', () => {
    expect(readSpot('?at=1,2,-90').bearing).toBe(270);
    expect(readSpot('?at=1,2,720').bearing).toBe(0);
    expect(Object.is(readSpot('?at=1,2,360').bearing, 0)).toBe(true);
    expect(readSpot('?at=90,180,0')).toEqual({ lat: 90, lon: 180, bearing: 0, noon: null });
  });

  // (the universe's page reads it through the flight's face)
  it('imports nothing', () => {
    const text = readFileSync(new URL('./spot.js', import.meta.url), 'utf8');
    expect(text).not.toMatch(/^\s*import\b|\bfrom\s*['"]|\bimport\s*\(/m);
  });
});
