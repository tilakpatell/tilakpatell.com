import { describe, expect, it } from 'vitest';
import { webcrypto } from 'node:crypto';
import { FOOT, METRE, createJump } from '../universe/shared/foot';
import { BODY, FADE, FLOOR, PERIOD, REACH, SCREEN_AT, SEAT, SEATS, SIT_LOOK, SOLID, START, forwardOf, reelAt, roomOf, seatAt, seatBeside, seatNear, sitView, stride } from './hall';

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

describe('the seats', () => {
  const blocked = (x, z) => SOLID.some(([x0, x1, z0, z1]) => x > x0 - BODY && x < x1 + BODY && z > z0 - BODY && z < z1 + BODY);

  it('are three rows of seven, each named as a ticket names it, the front row first', () => {
    expect(SEATS).toHaveLength(21);
    expect(SEATS[0].name).toBe('Row A, seat 1');
    expect(SEATS[20].name).toBe('Row C, seat 7');
    expect(SEATS[0].z).toBeLessThan(SEATS[7].z);
    expect(new Set(SEATS.map((s) => `${s.x},${s.z}`)).size).toBe(21);
  });

  it('stand where no walker can: someone at a seat’s middle is sat in it', () => {
    for (const s of SEATS) {
      expect(blocked(s.x, s.z)).toBe(true);
      expect(seatAt(s.x, s.z)).toBe(s);
      expect(seatAt(s.x + 0.1, s.z - 0.1)).toBe(s);
    }
    expect(seatAt(START.x, START.z)).toBe(null);
    expect(seatAt(SEATS[3].x + SEAT.dx / 2, SEATS[3].z)).toBe(null);
  });

  it('offer the nearest free one within reach, and none from across the hall', () => {
    const back = SEATS[17];
    expect(seatNear(back.x, back.z + 1)).toBe(back);
    expect(seatNear(back.x, back.z + 1, [17]).i).not.toBe(17);
    expect(seatNear(START.x, START.z + 1.5)).toBe(null);
    expect(seatNear(0, back.z + REACH + 0.1)).toBe(null);
    expect(seatNear(0, 0, SEATS.map((s) => s.i))).toBe(null);
  });

  it('can each be reached from somewhere a walker can stand', () => {
    // (along the aisles and behind the back row, then seat to seat: seatBeside)
    const ends = SEATS.filter((s) => s.col === 0 || s.col === SEAT.cols - 1 || s.row === SEAT.rows - 1);
    for (const s of ends) {
      const spots = [[s.x - 1.2, s.z], [s.x + 1.2, s.z], [s.x, s.z + 1.2]];
      expect(spots.some(([x, z]) => !blocked(x, z) && seatNear(x, z) === s)).toBe(true);
    }
  });

  it('lead to the next free seat along the row and a row over, and stop at the ends', () => {
    expect(seatBeside(0, 1, 0).i).toBe(1);
    expect(seatBeside(0, -1, 0)).toBe(null);
    expect(seatBeside(6, 1, 0)).toBe(null);
    expect(seatBeside(3, 0, 1).i).toBe(10);
    expect(seatBeside(3, 0, -1)).toBe(null);
    expect(seatBeside(17, 0, 1)).toBe(null);
    // (past a friend, to the seat beyond them)
    expect(seatBeside(0, 1, 0, [1, 2]).i).toBe(3);
    expect(seatBeside(4, 1, 0, [5, 6])).toBe(null);
    expect(seatBeside(99, 1, 0)).toBe(null);
  });

  it('look at the screen from every seat, out of your eyes or over the seat’s back', () => {
    for (const s of SEATS)
      for (const first of [true, false]) {
        const v = sitView(s, { first });
        const to = [v.look[0] - v.pos[0], v.look[1] - v.pos[1], v.look[2] - v.pos[2]];
        expect(to[2]).toBeLessThan(0); // toward the screen
        expect(to[1]).toBeGreaterThan(first ? 0 : -1.5); // and up at it
        expect(v.pos[1]).toBeGreaterThan(1);
        // (the camera never in front of the sitter's own face)
        if (!first) expect(v.pos[2]).toBeGreaterThan(s.z);
        // (the middle of the screen within a lens's width of where it looks)
        const at = Math.atan2(SCREEN_AT.x - v.pos[0], -(SCREEN_AT.z - v.pos[2]));
        expect(Math.abs(Math.atan2(to[0], -to[2]) - at)).toBeLessThan(0.3);
      }
  });

  it('turn a sitter’s head only so far', () => {
    const s = SEATS[10];
    const far = sitView(s, { yaw: 9, pitch: -9, first: true });
    const edge = sitView(s, { yaw: SIT_LOOK.yaw, pitch: SIT_LOOK.pitch[0], first: true });
    expect(far).toEqual(edge);
    expect(sitView(s, { yaw: 0.4, first: true }).look[0]).toBeLessThan(sitView(s, { yaw: 0, first: true }).look[0]);
  });
});
