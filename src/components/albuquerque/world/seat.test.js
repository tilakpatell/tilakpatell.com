import { describe, expect, it } from 'vitest';
import { SEAT, createSeat, seatPose } from './seat';

// a camera as the seat needs one: somewhere, looking at a point
const fakeCamera = (pos) => {
  const at = [...pos];
  const cam = { looked: null, position: { toArray: () => [...at], fromArray: (a) => at.splice(0, 3, ...a) }, lookAt: (x, y, z) => (cam.looked = [x, y, z]), at };
  return cam;
};
const point = (p) => ({ toArray: () => [...p] });

describe('the driver’s seat', () => {
  it('sits on the car’s left, eye high, looking down its nose', () => {
    // (yaw 0: the nose down +z, the left +x)
    const a = seatPose({ x: 10, z: 20, yaw: 0 }, 3);
    expect(a.pos[0]).toBeCloseTo(10 + SEAT.left, 9);
    expect(a.pos[1]).toBeCloseTo(3 + SEAT.up, 9);
    expect(a.pos[2]).toBeCloseTo(20 + SEAT.ahead, 9);
    expect(a.look[2] - a.pos[2]).toBeGreaterThan(SEAT.reach * 0.99);
    expect(a.look[0]).toBeCloseTo(a.pos[0], 9);
    // (a quarter turn to the left: the nose down +x, the left −z)
    const b = seatPose({ x: 0, z: 0, yaw: Math.PI / 2 }, 0);
    expect(b.pos[0]).toBeCloseTo(SEAT.ahead, 9);
    expect(b.pos[2]).toBeCloseTo(-SEAT.left, 9);
    expect(b.look[0] - b.pos[0]).toBeGreaterThan(SEAT.reach * 0.99);
  });

  it('looks up a rise as the car noses up it', () => {
    const flat = seatPose({ x: 0, z: 0, yaw: 0 }, 0, 0);
    const up = seatPose({ x: 0, z: 0, yaw: 0 }, 0, 0.3);
    expect(up.look[1]).toBeGreaterThan(flat.look[1] + 3);
  });

  it('leaves the chase alone until asked, eases to the seat, and back', () => {
    const seat = createSeat();
    const car = { x: 0, z: 0, yaw: 0 };
    const chase = [0, 4.4, -9.5];
    const cam = fakeCamera(chase);
    expect(seat.place(cam, point([0, 2.3, 5]), car, 0, 0, false, 1 / 60)).toBe(false);
    expect(cam.at).toEqual(chase);
    expect(cam.looked).toBeNull();
    // (part of the way a frame on, all of it a second on: the car is out of sight by then)
    seat.place(cam, point([0, 2.3, 5]), car, 0, 0, true, 1 / 60);
    expect(cam.at[2]).toBeGreaterThan(chase[2]);
    expect(cam.at[2]).toBeLessThan(0);
    const there = fakeCamera(chase);
    expect(seat.place(there, point([0, 2.3, 5]), car, 0, 0, true, 1)).toBe(true);
    expect(seat.k).toBe(1);
    expect(there.at).toEqual(seatPose(car, 0, 0).pos);
    expect(there.looked).toEqual(seatPose(car, 0, 0).look);
    const back = fakeCamera(chase);
    expect(seat.place(back, point([0, 2.3, 5]), car, 0, 0, false, 1)).toBe(false);
    expect(seat.k).toBe(0);
    expect(back.at).toEqual(chase);
  });
});
