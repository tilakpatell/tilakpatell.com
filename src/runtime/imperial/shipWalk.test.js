import { describe, expect, it } from 'vitest';
import { plan } from '../../lib/rooms/stream';
import { ROOMS, SIZES } from './shipPlan';
import { JOINS, SHIP, arrive, crossing, gap, toHull, toRoom, walked } from './shipWalk';

describe('the Destroyer walked as one ship', () => {
  it('puts a room’s point in the hull’s frame, and back', () => {
    const p = [1.2, 1.62, -3];
    const hull = toHull('bridge', p);
    expect(hull).toEqual([1.2 + ROOMS.bridge.at[0], 1.62 + ROOMS.bridge.at[1], -3 + ROOMS.bridge.at[2]]);
    expect(toRoom('bridge', hull).map((v) => Math.round(v * 1e6) / 1e6)).toEqual(p);
    expect(toHull('training', p)).toBe(null);
    // flight control is built in the hangar's frame: its deck is the plan's own height for the room
    expect(toHull('control', [0, 9.4, 34.05])).toEqual([...ROOMS.control.at]);
  });

  it.each(JOINS)('$id: two placed rooms meet at one doorway, on one deck, a door’s depth apart', (join) => {
    const a = toHull(join.a.room, [join.a.x, 0, join.a.z]);
    const b = toHull(join.b.room, [join.b.x, 0, join.b.z]);
    expect(a[1]).toBeCloseTo(b[1], 6);
    expect(a[0]).toBeCloseTo(b[0], 6);
    // the two rooms’ frames stand back to back: a step, not a walk
    expect(gap(join)).toBeLessThan(3);
    // and the far threshold lies the way the walker was going
    expect(Math.sign(b[2] - a[2])).toBe(join.a.out);
    expect(join.half * 2).toBeGreaterThanOrEqual(SIZES.door.width);
    expect(join.a.out).toBe(-join.b.out);
  });

  it('crosses only on the threshold, inside the doorway, walking out', () => {
    expect(crossing('bridge', 0.4, 8.05, 0.03)?.to.room).toBe('corridor');
    expect(crossing('bridge', 0.4, 8.05, -0.03)).toBe(null);
    expect(crossing('bridge', 0.4, 7.5, 0.03)).toBe(null);
    expect(crossing('bridge', 2.4, 8.05, 0.03)).toBe(null);
    expect(crossing('corridor', -0.3, -17.3, -0.03)?.to.room).toBe('bridge');
    expect(crossing('corridor', -0.3, 17.3, 0.03)).toBe(null);
    expect(crossing('hangar', 0, 30.8, 0.03)).toBe(null);
  });

  it('arrives at the same place across the ship, just inside the far door', () => {
    const out = crossing('bridge', 0.4, 8.05, 0.03);
    const at = arrive(out.to, out.from, 0.4);
    expect(at).toEqual({ room: 'corridor', x: 0.4, z: -17.25 });
    // and walking on does not cross straight back
    expect(crossing(at.room, at.x, at.z, 0.03)).toBe(null);
    const back = crossing('corridor', 0.4, -17.3, -0.03);
    expect(arrive(back.to, back.from, 0.4)).toEqual({ room: 'bridge', x: 0.4, z: 8 });
  });

  it('builds the room a doorway away before it is reached, and frees one out of reach', () => {
    expect(walked('bridge', 'corridor')).toBe(true);
    expect(walked('corridor', 'hangar')).toBe(false);
    const shut = () => false;
    const onBridge = plan(SHIP, 'bridge', shut, ['bridge', 'hangar']);
    expect([...onBridge.build].sort()).toEqual(['bridge', 'corridor']);
    expect([...onBridge.free]).toEqual(['hangar']);
    const below = plan(SHIP, 'hangar', shut, ['bridge', 'corridor', 'hangar']);
    expect([...below.free].sort()).toEqual(['bridge', 'corridor']);
  });
});
