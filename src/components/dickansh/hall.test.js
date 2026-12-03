import { describe, expect, it } from 'vitest';
import { webcrypto } from 'node:crypto';
import { FOOT, METRE, createJump } from '../universe/shared/foot';
import { BODY, FADE, FLOOR, PERIOD, SOLID, START, forwardOf, reelAt, roomOf, stride } from './hall';

const still = (at) => ({ x: at.x, z: at.z, yaw: at.yaw ?? 0, y: 0, vy: 0, speed: 0, side: 0 });
const walk = (from, input, seconds) => {
  let h = still(from);
  for (let i = 0; i < seconds * 60; i++) h = stride(h, input, 1 / 60);
  return h;
};

describe('walking the picture hall', () => {
  it('starts you on the floor, clear of everything', () => {
    expect(Math.hypot(START.x, START.z)).toBeLessThan(FLOOR);
    for (const [x0, x1, z0, z1] of SOLID) expect(START.x > x0 - BODY && START.x < x1 + BODY && START.z > z0 - BODY && START.z < z1 + BODY).toBe(false);
  });

  it('keeps you on the terrace however long you walk, whichever way you face', () => {
    for (const yaw of [0, 1.3, 2.6, -2]) {
      const h = walk({ ...START, yaw }, { move: 1, run: true }, 20);
      expect(Math.hypot(h.x, h.z)).toBeLessThanOrEqual(FLOOR + 1e-9);
    }
  });

  it('stops you at the stage and the seats, and lets you slide along them', () => {
    const atStage = walk({ x: 6, z: -3, yaw: 0 }, { move: 1 }, 6);
    expect(atStage.z).toBeGreaterThan(-4.9 + BODY - 0.05);
    // (walking at the back row on a slant: held off it, and carried along it)
    const along = walk({ x: 0, z: 5.2, yaw: -0.55 }, { move: 1 }, 3);
    expect(along.z).toBeGreaterThan(4.4 + BODY - 0.05);
    expect(along.x).toBeGreaterThan(1);
  });

  it('walks at the universe’s paces: a walk, a run, a slower step back and sideways', () => {
    const pace = (input) => Math.hypot(...['x', 'z'].map((k) => walk({ x: 6, z: 6, yaw: Math.PI / 2 }, input, 1.5)[k] - walk({ x: 6, z: 6, yaw: Math.PI / 2 }, input, 0.5)[k]));
    expect(pace({ move: 1 })).toBeCloseTo(FOOT.walk / METRE, 1);
    expect(pace({ move: 1, run: true })).toBeCloseTo(FOOT.run / METRE, 1);
    expect(pace({ move: -1 })).toBeCloseTo(FOOT.back / METRE, 1);
    expect(pace({ strafe: 1 })).toBeCloseTo(FOOT.side / METRE, 1);
    expect(stride(still(START), {}, 0.1)).toEqual(still(START));
  });

  it('faces the screen at a yaw of nought, turns right with the key, and steps right of where it faces', () => {
    expect(forwardOf(0)[2]).toBeCloseTo(-1);
    const turned = walk(START, { turn: 1 }, 0.5);
    expect(turned.yaw).toBeCloseTo(START.yaw - FOOT.turn * 0.5, 5);
    expect(forwardOf(turned.yaw)[0]).toBeGreaterThan(forwardOf(START.yaw)[0]);
    expect(walk({ x: 0, z: 6, yaw: 0 }, { strafe: 1 }, 1).x).toBeGreaterThan(0.5);
    expect(walk({ x: 0, z: 6, yaw: 0 }, { move: 1 }, 1).z).toBeLessThan(5.5);
  });

  it('jumps about a metre and comes back down to the floor', () => {
    const { press } = createJump();
    press.press();
    let h = stride(still(START), { press }, 1 / 60);
    let top = 0;
    for (let i = 0; i < 120; i++) {
      h = stride(h, { press }, 1 / 60);
      top = Math.max(top, h.y);
    }
    expect(top).toBeGreaterThan(0.7);
    expect(top).toBeLessThan(1.1);
    expect(h.y).toBe(0);
    expect(h.vy).toBe(0);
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
