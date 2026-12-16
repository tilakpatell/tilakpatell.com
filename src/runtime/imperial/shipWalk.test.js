import { describe, expect, it } from 'vitest';
import { plan } from '../../lib/rooms/stream';
import { ROOMS, SIZES } from './shipPlan';
import { JOINS, SHIP, arrive, crossing, gap, toHull, toRoom, walked } from './shipWalk';
import { ENTRANCE } from './bridge';
import { CORRIDOR_DOOR } from './corridor';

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

  it('crosses only at the door’s plane, inside the doorway, walking out', () => {
    expect(crossing('bridge', 0.4, 9.09, 0.03)?.to.room).toBe('corridor');
    expect(crossing('bridge', 0.4, 9.09, -0.03)).toBe(null);
    // (the edge of the bridge's walked floor is the doorway's own floor, not yet the door)
    expect(crossing('bridge', 0.4, 8.05, 0.03)).toBe(null);
    expect(crossing('bridge', 2.4, 9.09, 0.03)).toBe(null);
    expect(crossing('corridor', -0.3, -17.99, -0.03)?.to.room).toBe('bridge');
    expect(crossing('corridor', -0.3, -17.3, -0.03)).toBe(null);
    expect(crossing('corridor', -0.3, 17.3, 0.03)).toBe(null);
    expect(crossing('hangar', 0, 30.8, 0.03)).toBe(null);
  });

  it('arrives at the same place across the ship, just inside the far door’s plane', () => {
    const out = crossing('bridge', 0.4, 9.09, 0.03);
    const at = arrive(out.to, out.from, 0.4);
    expect(at).toEqual({ room: 'corridor', x: 0.4, z: -17.94 });
    // and walking on does not cross straight back
    expect(crossing(at.room, at.x, at.z, 0.03)).toBe(null);
    const back = crossing('corridor', 0.4, -17.99, -0.03);
    expect(arrive(back.to, back.from, 0.4)).toEqual({ room: 'bridge', x: 0.4, z: 9.04 });
  });

  it('has each door’s plane where its rooms draw their leaves, past the edge of their walked floors', () => {
    const [join] = JOINS;
    expect(join.a.plane).toBe(ENTRANCE.plane);
    expect(join.b.plane).toBe(-CORRIDOR_DOOR.plane);
    for (const side of [join.a, join.b]) expect((side.plane - side.z) * side.out).toBeGreaterThan(0);
    // the doorway is no wider than the narrower of the two openings
    expect(join.half).toBeLessThanOrEqual(Math.min(ENTRANCE.half, CORRIDOR_DOOR.half));
    // one door: the two planes stand a wall's depth apart in the hull, no more
    const a = toHull('bridge', [0, 0, join.a.plane]), b = toHull('corridor', [0, 0, join.b.plane]);
    expect(Math.abs(b[2] - a[2])).toBeLessThan(1);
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
