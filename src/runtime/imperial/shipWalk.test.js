import { describe, expect, it } from 'vitest';
import { plan } from '../../lib/rooms/stream';
import { ROOMS } from './shipPlan';
import { HOLOCOMM_ENTRY, JOINS, SHIP, TRAINING_DOOR, arrive, crossing, gap, toHull, toRoom, walked } from './shipWalk';
import { frameOf } from './deckDoor';
import { ENTRANCE } from './bridge';
import { CORRIDOR_DOOR } from './corridor';

describe('the Destroyer walked as one ship', () => {
  it('puts a room’s point in the hull’s frame, and back', () => {
    const p = [1.2, 1.62, -3];
    const hull = toHull('bridge', p);
    expect(hull).toEqual([1.2 + ROOMS.bridge.at[0], 1.62 + ROOMS.bridge.at[1], -3 + ROOMS.bridge.at[2]]);
    expect(toRoom('bridge', hull).map((v) => Math.round(v * 1e6) / 1e6)).toEqual(p);
    expect(toHull('cockpit', p)).toBe(null);
    // the training room is turned: its door's way out is the hull's +x, onto the passage's port hatch
    const [mx, mz] = TRAINING_DOOR.mid, [dx, dz] = TRAINING_DOOR.dir;
    const door = toHull('training', [mx, 0, mz]), out = toHull('training', [mx + dx, 0, mz + dz]);
    expect(out[0] - door[0]).toBeCloseTo(1);
    expect(out[2] - door[2]).toBeCloseTo(0);
    expect(toRoom('training', toHull('training', p)).map((v) => Math.round(v * 1e6) / 1e6)).toEqual(p);
    // flight control is built in the hangar's frame: its deck is the plan's own height for the room
    expect(toHull('control', [0, 9.4, 34.05])).toEqual([...ROOMS.control.at]);
  });

  it.each(JOINS)('$id: two placed rooms meet at one doorway, on one deck, a door’s depth apart', (join) => {
    const fa = frameOf(join.a), fb = frameOf(join.b);
    const a = toHull(join.a.room, [fa.mid[0], 0, fa.mid[1]]);
    const b = toHull(join.b.room, [fb.mid[0], 0, fb.mid[1]]);
    expect(a[1]).toBeCloseTo(b[1], 6);
    // the two rooms’ frames stand back to back: a step, not a walk
    expect(gap(join)).toBeLessThan(1);
    // and the far plane lies the way the walker was going, its way out straight back against his
    const out = toHull(join.a.room, [fa.mid[0] + fa.dir[0], 0, fa.mid[1] + fa.dir[1]]);
    const way = [out[0] - a[0], out[2] - a[2]];
    expect(way[0] * (b[0] - a[0]) + way[1] * (b[2] - a[2])).toBeGreaterThanOrEqual(0);
    const back = toHull(join.b.room, [fb.mid[0] + fb.dir[0], 0, fb.mid[1] + fb.dir[1]]);
    expect(way[0] * (back[0] - b[0]) + way[1] * (back[2] - b[2])).toBeCloseTo(-1);
    // (along the doorway the two middles are one line)
    expect(Math.abs(-way[1] * (b[0] - a[0]) + way[0] * (b[2] - a[2]))).toBeLessThan(1e-6);
    expect(join.half * 2).toBeGreaterThanOrEqual(1.5);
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
    expect(at).toEqual({ room: 'corridor', x: 0.4, z: -17.94, turn: 0 });
    // and walking on does not cross straight back
    expect(crossing(at.room, at.x, at.z, 0.03)).toBe(null);
    const back = crossing('corridor', 0.4, -17.99, -0.03);
    expect(arrive(back.to, back.from, 0.4)).toEqual({ room: 'bridge', x: 0.4, z: 9.04, turn: 0 });
  });

  it('walks the passage’s port hatch into the training room, turning with its door, and back', () => {
    // walking west (−x) out of the passage, on the hatch's plane, half a metre aft of its middle
    const out = crossing('corridor', -1.9, 5.0, [-0.03, 0]);
    expect(out?.to.room).toBe('training');
    expect(crossing('corridor', -1.9, 5.0, [0.03, 0])).toBe(null);
    expect(crossing('corridor', -1.9, 6.0, [-0.03, 0])).toBe(null);
    const at = arrive(out.to, out.from, [-1.9, 5.0]);
    expect(at.room).toBe('training');
    expect(at.turn).toBeCloseTo(-(3 * Math.PI) / 8);
    // just inside the door's plane, toward the room's middle, half a metre along the doorway
    const [ox, oz] = TRAINING_DOOR.dir;
    expect(at.x * ox + at.z * oz).toBeCloseTo(8.31 - 0.05, 4);
    expect(Math.abs(at.x * -oz + at.z * ox)).toBeCloseTo(0.5, 4);
    // the same place in the hull, a door's depth on
    const there = toHull('training', [at.x, 0, at.z]), here = toHull('corridor', [-1.9, 0, 5.0]);
    expect(Math.hypot(there[0] - here[0], there[2] - here[2])).toBeLessThan(1);
    expect(there[2]).toBeCloseTo(here[2], 1);
    // and back out through it into the passage, on the hatch's plane, half a metre aft again
    const [dx, dz] = TRAINING_DOOR.dir;
    const back = crossing('training', at.x + dx * 0.05, at.z + dz * 0.05, [dx, dz]);
    expect(back?.to.room).toBe('corridor');
    const home = arrive(back.to, back.from, [at.x + dx * 0.05, at.z + dz * 0.05]);
    expect(home.x).toBeCloseTo(-1.85);
    expect(home.z).toBeCloseTo(5.0);
    expect(home.turn).toBeCloseTo((3 * Math.PI) / 8);
  });

  it('walks the passage’s starboard hatch into the holocomm chamber’s vestibule, and back', () => {
    const out = crossing('corridor', 1.9, 4.8, [0.03, 0]);
    expect(out?.to.room).toBe('holocomm');
    expect(crossing('corridor', 1.9, 4.8, [-0.03, 0])).toBe(null);
    const at = arrive(out.to, out.from, [1.9, 4.8]);
    expect(at).toMatchObject({ room: 'holocomm', turn: 0 });
    expect(at.x).toBeCloseTo(HOLOCOMM_ENTRY.mid[0] + 0.05, 4);
    expect(at.z).toBeCloseTo(0.3, 4);
    // the same place in the hull, a vestibule's depth on
    const there = toHull('holocomm', [at.x, 0, at.z]), here = toHull('corridor', [1.9, 0, 4.8]);
    expect(there[0] - here[0]).toBeGreaterThan(0);
    expect(there[0] - here[0]).toBeLessThan(1);
    expect(there[2]).toBeCloseTo(here[2], 4);
    const back = crossing('holocomm', at.x - 0.05, at.z, [-0.03, 0]);
    expect(back?.to.room).toBe('corridor');
    expect(arrive(back.to, back.from, [at.x - 0.05, at.z]).x).toBeCloseTo(1.85);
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
    // (within two doors: the passage, and the training room and the holocomm chamber off it)
    expect([...onBridge.build].sort()).toEqual(['bridge', 'corridor', 'holocomm', 'training']);
    expect([...onBridge.free]).toEqual(['hangar']);
    const below = plan(SHIP, 'hangar', shut, ['bridge', 'corridor', 'hangar']);
    expect([...below.free].sort()).toEqual(['bridge', 'corridor']);
  });
});
