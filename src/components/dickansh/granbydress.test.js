import { describe, expect, it } from 'vitest';
import { dressPlan } from './granbydress';
import { COURT, lotOf } from './granbyplan';
import { planHorizon } from './granbyhorizonplan';

describe('the houses dressed from the city kit', () => {
  const houses = planHorizon('mid').houses;

  it('hangs a pair of doors in a frame on the front of every house, the court’s too', () => {
    const plan = dressPlan(houses, COURT.houses);
    const frames = plan.filter((p) => p.name === 'DoorFrame_Wooden');
    expect(frames).toHaveLength(houses.length + COURT.houses.length);
    expect(plan.filter((p) => p.name === 'Door_1')).toHaveLength(frames.length * 2);
    // (a door stands on the plinth, at its house’s front, turned out of it)
    const h = houses.find((x) => x.face === '-x');
    const f = frames.find((p) => Math.abs(p.x - (h.x - h.w / 2 - 0.02)) < 1e-6 && Math.abs(p.z - h.z) < 1e-6);
    expect(f).toMatchObject({ y: 0.6 });
    expect(f.yaw).toBeCloseTo(-Math.PI / 2);
    const lot = lotOf(COURT.houses[0]);
    expect(frames.some((p) => Math.abs(p.x - (lot.door[0] + lot.s * 0.02)) < 1e-6 && p.z === lot.door[1])).toBe(true);
  });

  it('puts the pair side by side in the frame, a metre apart along the wall', () => {
    const [frame, a, b] = dressPlan(houses.slice(0, 1), []);
    expect([a.x, a.z]).toEqual([frame.x, frame.z]);
    expect(Math.hypot(b.x - a.x, b.z - a.z)).toBeCloseTo(1);
    // (along the wall, not out of it)
    expect(Math.abs((b.x - a.x) * Math.sin(a.yaw) + (b.z - a.z) * Math.cos(a.yaw))).toBeLessThan(1e-9);
  });
});
