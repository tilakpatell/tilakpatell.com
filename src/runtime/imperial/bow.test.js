import { describe, expect, it } from 'vitest';
import { hullOf } from '../../data/hulls';
import { BRIDGE_AT, CLEAR, offsetOf, spaceOf } from './bow';

describe('the hull outside the bridge', () => {
  it('stands the bridge in the tower’s head, aft of midships, at the hull’s true size', () => {
    const half = hullOf('destroyer').metres / 2;
    expect(BRIDGE_AT[0]).toBe(0);
    // the model's tower head: y 255 … 330, its forward face z 496 … 503 (bow at −800, stern at +800)
    expect(BRIDGE_AT[1]).toBeGreaterThan(255);
    expect(BRIDGE_AT[1]).toBeLessThan(330);
    expect(BRIDGE_AT[2]).toBeGreaterThan(490);
    expect(BRIDGE_AT[2]).toBeLessThan(half);
  });
  it('moves the hull, never scales it, so the bow lies 1.3 km ahead and 285 m below', () => {
    const [x, y, z] = offsetOf();
    expect([x, y, z]).toEqual([-0, -285, -498.5]);
    expect(-800 + z).toBeCloseTo(-1298.5);
  });
  it('draws nothing of the hull aft of the rearmost window (the room stands where the tower is)', () => {
    // the windows' arc: radius 9, ±64°, so the rearmost glass is at z = −9 cos 64° = −3.95
    expect(CLEAR).toBeGreaterThan(-9 * Math.cos((64 * Math.PI) / 180));
    expect(CLEAR).toBeLessThan(0);
  });
});

describe('the space outside, for the fight', () => {
  it('hands a lane the room’s group in the hull’s frame, and nothing for a room with no hull round it', () => {
    const space = { name: 'outside-space' };
    expect(spaceOf({ bow: { space } })).toBe(space);
    expect(spaceOf({})).toBe(null);
    expect(spaceOf(null)).toBe(null);
  });
});
