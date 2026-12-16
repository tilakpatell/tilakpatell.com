import { describe, expect, it } from 'vitest';
import { validateStation } from '../../../../lib/rooms/layout';
import { COACH, RV, reachOf } from './rvPlan';

const inside = (x, z) => Math.abs(x) <= COACH.width / 2 + 1e-9 && z >= -1.7 - 1e-9 && z <= COACH.length + 1e-9;

describe('the RV’s coach as rooms', () => {
  it('is a station the rooms library walks', () => {
    expect(validateStation(RV)).toEqual([]);
  });

  it('keeps every room and solid inside the coach, under its 1.98 m roof', () => {
    for (const r of RV.rooms) {
      for (const [x, z] of [[r.x - r.w / 2, r.z - r.d / 2], [r.x + r.w / 2, r.z + r.d / 2]]) expect(inside(x, z), r.id).toBe(true);
      expect(r.y + r.h).toBeLessThanOrEqual(COACH.height);
    }
    for (const { box: b } of RV.solids) {
      expect(inside(b.x0, b.z0) && inside(b.x1, b.z1)).toBe(true);
      expect(b.y1).toBeLessThan(COACH.height);
    }
  });

  it('leaves a way through: the doors are at least 0.55 m and the saloon’s aisle 0.6 m', () => {
    for (const d of RV.doors) expect(d.w).toBeGreaterThanOrEqual(0.55);
    const galley = RV.solids.find(({ box: b }) => b.x0 > 0 && b.z0 === 1.3).box;
    const sofa = RV.solids.find(({ box: b }) => b.y1 === 0.45).box;
    expect(galley.x0 - sofa.x1).toBeGreaterThanOrEqual(0.6);
  });

  it('offers the wheel from behind the driver’s seat', () => {
    const { seat } = RV.spots;
    expect(reachOf(seat.x, seat.z, seat.room)?.id).toBe('seat');
    expect(reachOf(0, 6, 'saloon')).toBe(null);
  });
});
