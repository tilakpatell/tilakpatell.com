import { describe, expect, it } from 'vitest';
import { holdAt, holdOff } from './holdOff';

const station = { id: 'experience', at: [0, 0, 0], r: 16 };
const world = { id: 'marvel', at: [1000, 0, 0], r: 150, air: 180 };
const ship = (o) => ({ x: 0, y: 0, z: 100, heading: 0, pitch: 0, speed: 3, ...o });

describe('a ship too big for any bay holds station outside', () => {
  it('is put back on its own length clear of a station, and stopped with its nose into it', () => {
    const { ship: s, body } = holdOff(ship({ z: 30 }), [station], 43.2);
    expect(body).toBe('experience');
    expect(Math.hypot(s.x, s.y, s.z)).toBeCloseTo(holdAt(station, 43.2), 9);
    expect(s.speed).toBe(0); // (heading 0 is −z: toward the station from +z)
  });

  it('keeps its speed turned away, so it can leave', () => {
    const { ship: s } = holdOff(ship({ z: 30, heading: Math.PI }), [station], 43.2);
    expect(s.speed).toBe(3);
  });

  it('holds off a world by the top of its air, not its ground', () => {
    const { ship: s, body } = holdOff(ship({ x: 1000, z: 150 }), [world], 43.2);
    expect(body).toBe('marvel');
    expect(Math.hypot(s.x - 1000, s.y, s.z)).toBeCloseTo(180 + 43.2, 9);
  });

  it('leaves a ship outside alone, and one of no length', () => {
    const out = ship({ z: 500 });
    expect(holdOff(out, [station], 43.2)).toEqual({ ship: out, body: null });
    const inside = ship({ z: 5 });
    expect(holdOff(inside, [station], 0)).toEqual({ ship: inside, body: null });
  });
});
