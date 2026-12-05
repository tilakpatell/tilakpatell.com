import { describe, expect, it } from 'vitest';
import { createJump } from '../universe/shared/foot';
import { BODY, PACE, STEP, box, clearView, forwardOf, groundAt, pathAt, round, stride } from './walk';

const still = (at) => ({ x: at.x, z: at.z, yaw: at.yaw ?? 0, y: at.y ?? 0, vy: 0, speed: 0, side: 0 });
const walk = (plan, from, input, seconds) => {
  let h = still(from);
  for (let i = 0; i < seconds * 60; i++) h = stride(h, input, 1 / 60, plan);
  return h;
};
// a jump, pressed once, then `seconds` of `input`
const hop = (plan, from, input, seconds) => {
  const { press } = createJump();
  press.press();
  let h = still(from);
  let top = 0;
  for (let i = 0; i < seconds * 60; i++) {
    h = stride(h, { ...input, press }, 1 / 60, plan);
    top = Math.max(top, h.y);
  }
  return { h, top };
};
const open = { floor: 30, solids: [] };

describe('a walker’s paces', () => {
  it('walks, runs, backs away and steps aside at its own pace, and stands still with nothing held', () => {
    const pace = (input) => {
      const a = walk(open, { x: 0, z: 0 }, input, 1);
      const b = walk(open, { x: 0, z: 0 }, input, 2);
      return Math.hypot(b.x - a.x, b.z - a.z);
    };
    expect(pace({ move: 1 })).toBeCloseTo(PACE.walk, 1);
    expect(pace({ move: 1, run: true })).toBeCloseTo(PACE.run, 1);
    expect(pace({ move: -1 })).toBeCloseTo(PACE.back, 1);
    expect(pace({ strafe: 1 })).toBeCloseTo(PACE.side, 1);
    expect(stride(still({ x: 1, z: 2 }), {}, 0.1, open)).toEqual(still({ x: 1, z: 2 }));
  });

  it('goes no faster on the slant than straight ahead', () => {
    const a = walk(open, { x: 0, z: 0 }, { move: 1, strafe: 1 }, 1);
    const b = walk(open, { x: 0, z: 0 }, { move: 1, strafe: 1 }, 2);
    expect(Math.hypot(b.x - a.x, b.z - a.z)).toBeLessThanOrEqual(PACE.walk + 0.05);
  });

  it('faces down −z at a yaw of nought, turns right with the key, and steps to the right of where it faces', () => {
    expect(forwardOf(0)[2]).toBeCloseTo(-1);
    const turned = walk(open, { x: 0, z: 0 }, { turn: 1 }, 0.5);
    expect(turned.yaw).toBeCloseTo(-PACE.turn * 0.5, 5);
    expect(forwardOf(turned.yaw)[0]).toBeGreaterThan(0);
    expect(walk(open, { x: 0, z: 0 }, { strafe: 1 }, 1).x).toBeGreaterThan(0.5);
    expect(walk(open, { x: 0, z: 0 }, { move: 1 }, 1).z).toBeLessThan(-0.5);
  });

  it('is up to pace within a third of a second, and stopped as soon after', () => {
    const going = walk(open, { x: 0, z: 0 }, { move: 1 }, 0.34);
    expect(going.speed).toBeGreaterThan(0);
    const a = walk(open, { x: 0, z: 0 }, { move: 1 }, 1);
    let h = a;
    for (let i = 0; i < 20; i++) h = stride(h, {}, 1 / 60, open);
    const rest = { ...h };
    for (let i = 0; i < 30; i++) h = stride(h, {}, 1 / 60, open);
    expect(Math.hypot(h.x - rest.x, h.z - rest.z)).toBeLessThan(0.01);
  });

  it('keeps to the floor, however long it walks and whichever way it faces', () => {
    for (const yaw of [0, 1.3, 2.6, -2]) {
      const h = walk({ floor: 5, solids: [] }, { x: 0, z: 0, yaw }, { move: 1, run: true }, 6);
      expect(Math.hypot(h.x, h.z)).toBeLessThanOrEqual(5 + 1e-9);
    }
  });
});

describe('what’s in a walker’s way', () => {
  const wall = { floor: 30, solids: [box(0, -5, 6, 0.5, 4)] };

  it('stops at a wall, a body’s width off it, and no nearer', () => {
    const h = walk(wall, { x: 0, z: 0 }, { move: 1 }, 5);
    expect(h.z).toBeCloseTo(-4.5 + BODY, 2);
    expect(h.speed).toBe(0);
  });

  it('slides along a wall met on the slant, losing none of the way along it', () => {
    const h = walk(wall, { x: -3, z: -3, yaw: -0.7 }, { move: 1 }, 2.5);
    expect(h.z).toBeGreaterThan(-4.5 + BODY - 0.01);
    expect(h.x).toBeGreaterThan(0);
  });

  it('slides round a turned board as it does a straight one, and round a pillar', () => {
    const board = { floor: 30, solids: [box(0, -4, 2, 0.2, 5, 0.6)] };
    const h = walk(board, { x: 0.4, z: 0 }, { move: 1 }, 6);
    // (held off it all the way, and carried along its face past its end)
    expect(h.z).toBeLessThan(-6);
    const pillar = { floor: 30, solids: [round(0, -4, 1, 5)] };
    const p = walk(pillar, { x: 0.3, z: 0 }, { move: 1 }, 5);
    expect(p.z).toBeLessThan(-6);
    for (let t = 0.2; t < 5; t += 0.2) {
      const at = walk(pillar, { x: 0.3, z: 0 }, { move: 1 }, t);
      expect(Math.hypot(at.x, at.z + 4)).toBeGreaterThan(1 + BODY - 0.02);
    }
  });

  it('is put outside whatever it finds itself inside', () => {
    const h = stride(still({ x: 0.1, z: -5 }), {}, 1 / 60, wall);
    expect(Math.abs(h.z + 5)).toBeGreaterThanOrEqual(0.5 + BODY - 1e-6);
  });

  it('passes between two rows a seat’s knee room apart', () => {
    // (rows as the hall has them: 0.87 m between one row’s back and the next row’s seats)
    const rows = { floor: 30, solids: [box(0, 0, 5, 0.1, 1.3), box(0, 0.97 + 0.45, 5, 0.45, 0.6)] };
    const h = walk(rows, { x: -6.5, z: 0.535, yaw: -Math.PI / 2 }, { move: 1 }, 5);
    expect(h.x).toBeGreaterThan(5);
  });
});

describe('what a walker can stand on', () => {
  const stage = { floor: 30, solids: [box(0, -6, 5, 1, 0.5), box(0, -8, 5, 1, 6), box(3, 0, 0.5, 0.5, STEP - 0.02)] };

  it('is stopped by a stage on the level, and lands on it from a jump', () => {
    const blocked = walk(stage, { x: 0, z: -3 }, { move: 1 }, 3);
    expect(blocked.z).toBeCloseTo(-5 + BODY, 2);
    expect(blocked.y).toBe(0);
    const { h, top } = hop(stage, { x: 0, z: -4.2 }, { move: 1 }, 1.2);
    expect(top).toBeGreaterThan(0.7);
    expect(top).toBeLessThan(1.1);
    expect(h.y).toBe(0.5);
    expect(h.vy).toBe(0);
    expect(h.z).toBeLessThan(-5);
    // (and the wall at the back of it still stops you)
    const far = walk(stage, { ...h }, { move: 1 }, 3);
    expect(far.y).toBe(0.5);
    expect(far.z).toBeCloseTo(-7 + BODY, 2);
  });

  it('steps up onto a kerb without a jump, and down off it', () => {
    const on = walk(stage, { x: 1.5, z: 0, yaw: -Math.PI / 2 }, { move: 1 }, 0.6);
    expect(on.y).toBeCloseTo(STEP - 0.02);
    const off = walk(stage, { x: 1.5, z: 0, yaw: -Math.PI / 2 }, { move: 1 }, 2);
    expect(off.x).toBeGreaterThan(4);
    expect(off.y).toBe(0);
  });

  it('walks off a stage’s edge and falls to the floor', () => {
    const h = walk(stage, { x: 0, z: -5.6, yaw: Math.PI, y: 0.5 }, { move: 1 }, 2);
    expect(h.z).toBeGreaterThan(-4);
    expect(h.y).toBe(0);
  });

  it('says what’s underfoot: the floor, or the top of what the feet have reached', () => {
    expect(groundAt(stage, 0, -6, 0)).toBe(0);
    expect(groundAt(stage, 0, -6, 0.5)).toBe(0.5);
    expect(groundAt(stage, 0, -6, 0.3)).toBe(0.5);
    expect(groundAt(stage, 0, 3, 2)).toBe(0);
  });

  it('jumps about a metre on the open floor and comes back down', () => {
    const { h, top } = hop(open, { x: 0, z: 0 }, {}, 2);
    expect(top).toBeGreaterThan(0.7);
    expect(top).toBeLessThan(1.1);
    expect(h.y).toBe(0);
    expect(h.vy).toBe(0);
  });
});

describe('the camera behind a walker', () => {
  const wall = { floor: 30, solids: [box(0, 3, 6, 0.5, 4), box(8, 0, 1, 1, 0.5)] };

  it('stays where it’s wanted with nothing between it and the walker', () => {
    expect(clearView(wall, [0, 1.7, 0], [0.4, 2.2, 2.2])).toEqual([0.4, 2.2, 2.2]);
  });

  it('comes in front of a wall that would be between them', () => {
    const [, , z] = clearView(wall, [0, 1.7, 0], [0.4, 2.4, 4.2]);
    expect(z).toBeLessThan(2.5);
    expect(z).toBeGreaterThan(0);
  });

  it('looks over what’s lower than it', () => {
    expect(clearView(wall, [5, 1.7, 0], [8, 2.6, 0])).toEqual([8, 2.6, 0]);
  });
});

describe('a stairway round a floor’s edge', () => {
  // from the +x side round toward +z, eight metres down
  const stair = { a0: 0, a1: 0.8, rIn: 11, rOut: 13, head: 0.1, foot: 0.1, y1: -8 };
  const plan = { floor: 10, solids: [], paths: [stair] };
  const at = (u, r) => ({ x: Math.cos(u * 0.8) * r, z: Math.sin(u * 0.8) * r });

  it('is stepped onto from the floor at its head, and nowhere else along it', () => {
    const on = walk(plan, { x: 8, z: 0.3, yaw: -Math.PI / 2 }, { move: 1 }, 2);
    expect(Math.hypot(on.x, on.z)).toBeGreaterThan(11);
    expect(on.y).toBe(0);
    const off = walk(plan, { ...at(0.5, 8), yaw: -Math.PI / 2 - 0.4 }, { move: 1, run: true }, 3);
    expect(Math.hypot(off.x, off.z)).toBeLessThanOrEqual(10 + 1e-9);
  });

  it('is walked down to its foot without a fall, and back up again', () => {
    // (round the arc: turning as it goes)
    let h = { ...at(0.05, 12), yaw: Math.PI, y: 0, vy: 0, speed: 0, side: 0 };
    let fell = 0;
    for (let i = 0; i < 60 * 14; i++) {
      const a = Math.atan2(h.z, h.x);
      h = stride({ ...h, yaw: -a - Math.PI }, { move: 1 }, 1 / 60, plan);
      fell = Math.min(fell, h.vy);
    }
    expect(h.y).toBeCloseTo(-8, 5);
    expect(fell).toBeGreaterThan(-0.5);
    expect(pathAt(plan, h.x, h.z)).toBe(stair);
    for (let i = 0; i < 60 * 14; i++) {
      const a = Math.atan2(h.z, h.x);
      h = stride({ ...h, yaw: -a }, { move: 1 }, 1 / 60, plan);
    }
    expect(h.y).toBe(0);
  });

  it('keeps a walker on its treads: no stepping off either side, or past its foot', () => {
    for (const yaw of [0, 1, 2, 3, 4, 5]) {
      // (a second and a half: not long enough to reach the floor at its head)
      const h = walk(plan, { ...at(0.6, 12), yaw, y: -5 }, { move: 1 }, 1.5);
      expect(pathAt(plan, h.x, h.z)).toBe(stair);
      const r = Math.hypot(h.x, h.z);
      expect(r).toBeGreaterThanOrEqual(11 - 1e-6);
      expect(r).toBeLessThanOrEqual(13 + 1e-6);
    }
  });

  it('says the height of each tread: level at the head and the foot, falling between', () => {
    expect(groundAt(plan, ...Object.values(at(0.05, 12)), 0)).toBe(0);
    expect(groundAt(plan, ...Object.values(at(0.5, 12)), -4)).toBeCloseTo(-4, 5);
    expect(groundAt(plan, ...Object.values(at(0.97, 12)), -8)).toBeCloseTo(-8, 5);
  });
});
