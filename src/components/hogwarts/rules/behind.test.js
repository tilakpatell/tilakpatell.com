import { describe, expect, it } from 'vitest';
import { BEHIND, NEAR, behindOf } from './behind';

const eye = [0, 1.45, 0];
// looking down −z, level, as the walk's yaw 0 does
const f = [0, 0, -1];
const u = [0, 1, 0];
const flat = { floorAt: () => 0 };

describe('the camera behind you', () => {
  it('stands back and up in the open, aimed ahead of the eye', () => {
    const v = behindOf(eye, f, u, flat);
    expect(v.pos[2]).toBeCloseTo(BEHIND.foot.back);
    expect(v.pos[1]).toBeCloseTo(1.45 + BEHIND.foot.up);
    expect(v.look).toEqual([0, 1.45, -BEHIND.foot.reach]);
    expect(v.room).toBeCloseTo(Math.hypot(BEHIND.foot.back, BEHIND.foot.up));
  });

  it('stands further off a broom, and banks with it', () => {
    const rolled = [Math.sin(0.5), Math.cos(0.5), 0];
    const v = behindOf([0, 30, 0], f, rolled, flat, BEHIND.ride);
    expect(v.pos[2]).toBeCloseTo(BEHIND.ride.back);
    expect(v.pos[0]).toBeCloseTo(Math.sin(0.5) * BEHIND.ride.up);
  });

  it('stops short of a wall’s circle behind you', () => {
    const v = behindOf(eye, f, u, { ...flat, solids: [{ at: [0, 2], r: 0.5 }] });
    expect(v.pos[2]).toBeLessThan(1.5);
    expect(v.pos[2]).toBeGreaterThanOrEqual(0);
    expect(v.room).toBeLessThan(Math.hypot(BEHIND.foot.back, BEHIND.foot.up));
  });

  it('keeps inside a room’s edge', () => {
    const v = behindOf(eye, f, u, { ...flat, bounds: { x0: -3, x1: 3, z0: -3, z1: 1 } });
    expect(v.pos[2]).toBeLessThan(1);
  });

  it('never goes under the ground: looking up a slope, it comes in over it', () => {
    // looking up steeply, the line back goes down toward the floor
    const up = [0, Math.sin(1), -Math.cos(1)];
    const upU = [0, Math.cos(1), Math.sin(1)];
    const v = behindOf(eye, up, upU, flat);
    expect(v.pos[1]).toBeGreaterThan(0);
  });

  it('has no room with your back to the wall: you aren’t drawn', () => {
    const v = behindOf(eye, f, u, { ...flat, bounds: { x0: -3, x1: 3, z0: -3, z1: 0.3 } });
    expect(v.room).toBeLessThan(NEAR);
  });

  it('is open air without a world', () => {
    expect(behindOf(eye, f, u).room).toBeCloseTo(Math.hypot(BEHIND.foot.back, BEHIND.foot.up));
  });
});
