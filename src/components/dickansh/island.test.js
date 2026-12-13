import { describe, expect, it } from 'vitest';
import { ISLAND, RING, exhibitNear, exhibitSpot, islandPlan, nearestLamps, underFloor } from './island';
import { BODY, PACE, groundAt, stride } from './walk';

const still = (at) => ({ x: at.x, z: at.z, yaw: at.yaw ?? 0, y: 0, vy: 0, speed: 0, side: 0 });
const walk = (plan, from, input, seconds) => {
  let h = still(from);
  for (let i = 0; i < seconds * 60; i++) h = stride(h, input, 1 / 60, plan);
  return h;
};

describe('where the exhibits stand', () => {
  it('puts Exhibit Zero in the middle, twice the size, and the rest evenly round the ring, facing out', () => {
    expect(exhibitSpot(0, 13)).toEqual({ x: 0, z: 0, yaw: 0, s: 1.9 });
    for (const count of [2, 7, 13, 20]) {
      for (let i = 1; i < count; i++) {
        const at = exhibitSpot(i, count);
        expect(Math.hypot(at.x, at.z)).toBeCloseTo(RING);
        // (its plaque side is the way out from the middle)
        expect(Math.sin(at.yaw)).toBeCloseTo(at.x / RING);
        expect(Math.cos(at.yaw)).toBeCloseTo(at.z / RING);
      }
      const a = exhibitSpot(1, count);
      const b = exhibitSpot(count > 2 ? 2 : 1, count);
      if (count > 2) expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeCloseTo(2 * RING * Math.sin(Math.PI / (count - 1)));
    }
  });
});

describe('walking the island', () => {
  it('starts you on the floor, clear of everything, facing the middle', () => {
    for (const count of [1, 13, 24]) {
      const plan = islandPlan(count);
      const h = still(plan.start);
      expect(stride(h, {}, 1 / 60, plan)).toEqual(h);
      expect(groundAt(plan, h.x, h.z, 0)).toBe(0);
      expect(Math.hypot(h.x, h.z)).toBeLessThan(plan.floor);
    }
  });

  it('keeps you inside the gold lip, and off every case', () => {
    const plan = islandPlan(13);
    expect(plan.floor + BODY).toBeLessThan(ISLAND);
    for (const yaw of [0, 0.9, 2.2, -1.4, Math.PI]) {
      let h = still({ ...plan.start, yaw });
      for (let i = 0; i < 60 * 30; i++) {
        h = stride(h, { move: 1, run: true }, 1 / 60, plan);
        expect(Math.hypot(h.x, h.z)).toBeLessThanOrEqual(plan.floor + 1e-9);
        for (let k = 0; k < 13; k++) {
          const at = exhibitSpot(k, 13);
          expect(Math.hypot(h.x - at.x, h.z - at.z)).toBeGreaterThan(0.98 * at.s + BODY - 0.02);
        }
      }
    }
  });

  it('walks you straight in between the first two cases, as far as Exhibit Zero', () => {
    const plan = islandPlan(13);
    const h = walk(plan, plan.start, { move: 1 }, 23 / PACE.walk + 1);
    // (nothing on the ring stopped you: you're at Zero's glass, or its lectern)
    expect(Math.hypot(h.x, h.z)).toBeLessThan(4.2);
    expect(exhibitNear(13, h.x, h.z)).toBe(0);
  });

  it('lets you between a case and its own lectern, and between one case and the next', () => {
    const plan = islandPlan(20);
    // (round the ring just inside the cases: nothing in the way)
    const a = exhibitSpot(1, 20);
    const b = exhibitSpot(2, 20);
    const mid = { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 };
    const h = walk(plan, { x: mid.x * 0.5, z: mid.z * 0.5, yaw: Math.atan2(-mid.x, -mid.z) }, { move: 1 }, 6);
    expect(Math.hypot(h.x, h.z)).toBeGreaterThan(RING + 2);
  });

  it('says which exhibit you’re standing at, and none out on the open floor', () => {
    const { start } = islandPlan(13);
    expect(exhibitNear(13, start.x, start.z)).toBe(-1);
    expect(exhibitNear(13, 0, 4)).toBe(0);
    const at = exhibitSpot(5, 13);
    expect(exhibitNear(13, at.x * 1.15, at.z * 1.15)).toBe(5);
    expect(exhibitNear(13, at.x * 0.5, at.z * 0.5)).toBe(-1);
  });
});

describe('what the island’s floor hides', () => {
  const thing = { x: RING, z: 0, r: 1.1, h: 2.5 };
  it('hides nothing from above the floor', () => {
    expect(underFloor({ x: 0, y: 0.2, z: 60 }, thing)).toBe(false);
    expect(underFloor({ x: RING, y: 40, z: 0 }, thing)).toBe(false);
  });
  it('hides what stands on it from right under it, and from low down out past the rim', () => {
    expect(underFloor({ x: RING, y: -10, z: 0 }, thing)).toBe(true);
    expect(underFloor({ x: 0, y: -3, z: 0 }, thing)).toBe(true);
    // (a station hangs under the rim, a few metres down and out)
    expect(underFloor({ x: 0, y: -6, z: ISLAND + 8 }, thing)).toBe(true);
  });
  it('lets a tall thing near the rim show over it, seen from a little under it', () => {
    expect(underFloor({ x: ISLAND + 30, y: -0.5, z: 0 }, thing)).toBe(false);
    expect(underFloor({ x: ISLAND + 2, y: -0.4, z: 0 }, { x: ISLAND - 3, z: 0, r: 1, h: 8 })).toBe(false);
  });
  it('hides a thing only if every line to it crosses the floor', () => {
    // (the line to its top, near the eye, just clears the rim: shown)
    const eye = { x: ISLAND + 10, y: -2, z: 0 };
    const k = 2 / (thing.h + 2);
    const edge = (RING + thing.r) + (eye.x - RING - thing.r) * (1 - k);
    expect(edge).toBeGreaterThan(ISLAND - 1);
    expect(underFloor(eye, thing)).toBe(false);
  });
});

describe('the real lamps the cases share', () => {
  const spots = [{ x: 0, z: 0 }, { x: 10, z: 0 }, { x: 20, z: 0 }, { x: 30, z: 0 }];
  it('lights the cases nearest the eye, nearest first, and never more than there are', () => {
    expect(nearestLamps({ x: 21, z: 1 }, spots, 2)).toEqual([2, 3]);
    expect(nearestLamps({ x: -5, z: 0 }, spots, 9)).toEqual([0, 1, 2, 3]);
  });
  it('keeps a lit case lit until another is nearer by more than a metre', () => {
    // (halfway between 1 and 2, a little toward 2: 1 keeps its lamp)
    expect(nearestLamps({ x: 15.4, z: 0 }, spots, 1, [1])).toEqual([1]);
    expect(nearestLamps({ x: 15.4, z: 0 }, spots, 1)).toEqual([2]);
    expect(nearestLamps({ x: 17, z: 0 }, spots, 1, [1])).toEqual([2]);
  });
});
