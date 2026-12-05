import { describe, expect, it } from 'vitest';
import { webcrypto } from 'node:crypto';
import { createJump } from '../universe/shared/foot';
import { BODY, FADE, FLOOR, HALL, PERIOD, RADIUS, RAIL, ROWS, START, reelAt, roomOf, stride } from './hall';
import { groundAt } from './walk';

const still = (at) => ({ x: at.x, z: at.z, yaw: at.yaw ?? 0, y: at.y ?? 0, vy: 0, speed: 0, side: 0 });
const walk = (from, input, seconds) => {
  let h = still(from);
  for (let i = 0; i < seconds * 60; i++) h = stride(h, input, 1 / 60);
  return h;
};
// a jump pressed once: `going` seconds of `input`, then standing until `seconds` are up
const hop = (from, input, seconds, going = seconds) => {
  const { press } = createJump();
  press.press();
  let h = still(from);
  for (let i = 0; i < seconds * 60; i++) h = stride({ ...h }, { ...(i < going * 60 ? input : {}), press }, 1 / 60);
  return h;
};

describe('walking the picture hall', () => {
  it('starts you on the floor, clear of everything', () => {
    expect(Math.hypot(START.x, START.z)).toBeLessThan(FLOOR);
    expect(stride(still(START), {}, 1 / 60)).toEqual(still(START));
    expect(groundAt(HALL, START.x, START.z, 0)).toBe(0);
  });

  it('keeps you inside the rope round the terrace however long you walk, whichever way you face', () => {
    expect(RAIL).toBeLessThan(RADIUS);
    expect(FLOOR + BODY).toBeLessThanOrEqual(RAIL);
    for (const yaw of [0, 1.3, 2.6, -2]) {
      const h = walk({ ...START, yaw }, { move: 1, run: true }, 20);
      expect(Math.hypot(h.x, h.z)).toBeLessThanOrEqual(FLOOR + 1e-9);
    }
  });

  it('lets you between the rows, from either aisle to the other', () => {
    // (the knee room behind each row: a seat’s depth and its back, then floor to the next row)
    for (const z of ROWS.slice(0, -1)) {
      const lane = z + 0.55 + (ROWS[1] - ROWS[0] - 1) / 2;
      const h = walk({ x: -6, z: lane, yaw: -Math.PI / 2 }, { move: 1 }, 6);
      expect(h.x, `behind the row at ${z}`).toBeGreaterThan(5.5);
    }
  });

  it('stops you at the stage on the level, and lets you up onto it with a jump, as far as the screen', () => {
    const atStage = walk({ x: 6, z: -3, yaw: 0 }, { move: 1 }, 4);
    expect(atStage.z).toBeCloseTo(-5 + BODY, 1);
    expect(atStage.y).toBe(0);
    const up = hop({ x: 2, z: -4.4, yaw: 0 }, { move: 1 }, 1.5);
    expect(up.y).toBe(0.5);
    const on = walk(up, { move: 1 }, 3);
    expect(on.y).toBe(0.5);
    expect(on.z).toBeCloseTo(-6.2 + BODY, 1);
  });

  it('holds you off a row’s seats and slides you along them, and lets you jump onto one', () => {
    // (walking at the back row on a slant: held off it, and carried along it)
    const along = walk({ x: 0, z: 5.4, yaw: -0.55 }, { move: 1 }, 2);
    expect(along.z).toBeGreaterThan(ROWS[2] + 0.55 + BODY - 0.05);
    expect(along.x).toBeGreaterThan(1);
    const seat = hop({ x: 0, z: ROWS[2] - 1, yaw: Math.PI }, { move: 1 }, 1.2);
    expect(seat.y).toBe(0.6);
    // (and its back still stops you there)
    expect(seat.z).toBeLessThan(ROWS[2] + 0.45);
  });

  it('lets you climb the stack of logs to the top, a jump at a time', () => {
    let h = still({ x: 6.6, z: -2.4, yaw: -Math.PI / 2 });
    const tops = [0];
    for (let n = 0; n < 6 && h.y < 2.24; n++) {
      h = hop(h, { move: 1 }, 1.2, 0.3);
      // (never up by more than a jump, and never inside a log)
      expect(h.y - tops.at(-1)).toBeLessThan(1.25);
      expect(h.y).toBe(groundAt(HALL, h.x, h.z, h.y));
      tops.push(h.y);
    }
    expect(h.y).toBe(2.24);
    expect(Math.abs(h.x - 8.5)).toBeLessThan(0.32);
  });
});

describe('the reel everyone watches', () => {
  it('shows the same still to everyone at the same second', () => {
    expect(reelAt(1700000000, 15)).toEqual(reelAt(1700000000, 15));
    expect(reelAt(0, 15)).toEqual({ i: 0, next: 1, k: 0 });
    expect(reelAt(PERIOD * 15 + 0.2, 15).i).toBe(0);
  });

  it('fades into the next one over the last of its time', () => {
    expect(reelAt(PERIOD - FADE - 0.01, 15).k).toBe(0);
    const mid = reelAt(PERIOD - FADE / 2, 15);
    expect(mid.k).toBeCloseTo(0.5, 1);
    expect(mid.next).toBe(1);
    expect(reelAt(10, 0)).toEqual({ i: 0, next: 0, k: 0 });
  });
});

describe('the hall’s room', () => {
  it('is the same for the same museum, another for another, and says nothing', async () => {
    const a = await roomOf('{"a":1}', webcrypto.subtle);
    const b = await roomOf('{"a":1}', webcrypto.subtle);
    const c = await roomOf('{"a":2}', webcrypto.subtle);
    expect(a.room).toBe(b.room);
    expect(a.room).not.toBe(c.room);
    expect(a.room).toMatch(/^h[0-9a-f]{14}$/);
    expect(a.key.type).toBe('secret');
    expect(await roomOf('', webcrypto.subtle)).toBe(null);
  });
});
