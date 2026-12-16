import { describe, expect, it } from 'vitest';
import { buildLayout, validateStation } from '../../../../../../lib/rooms/layout';
import { homeInteriorOf } from '../../../homePlan';
import { AT, BERTH, DOORS, HANGAR, HULL, PAD, POCKETS, ROOMS, TURN, fromDock, solidsOf, toDock, yawToDock } from './plan';

describe('the Projects station, stood in the dock', () => {
  it('is turned half round and moved: its door to space at the dock’s mouth, its back wall at the dock’s', () => {
    expect(TURN).toBe(Math.PI);
    // (the hangar’s middle line the dock’s, its door at the far end of the bay, its back wall at z 0)
    expect(AT).toEqual([HANGAR.cx, 0, HANGAR.z1]);
    expect(toDock([HANGAR.cx, 0, HANGAR.z0])).toEqual([0, 0, HANGAR.z1 - HANGAR.z0]);
    expect(toDock([HANGAR.cx, 0, HANGAR.z1])).toEqual([0, 0, 0]);
    expect(toDock([22, 3, 12])).toEqual([-36, 3, 62]);
    // (a half turn and a move is its own inverse)
    for (const p of [[1, 2, 3], [-40, 0, 17.5], [100, 8, -2]]) expect(fromDock(toDock(p))).toEqual(p);
    expect(yawToDock(0.5) - 0.5).toBeCloseTo(Math.PI, 12);
  });

  it('has the reference’s seven rooms, the hangar the dock’s bay, built for a ship its true size: 72 by 104 m under 24', () => {
    expect(ROOMS.map((r) => r.id)).toEqual(['bay', 'prom', 'bayA', 'bayB', 'bayC', 'bayD', 'deck']);
    const bay = ROOMS[0];
    expect([bay.x0, bay.z0, bay.w, bay.d, bay.h]).toEqual([-36, 0, 72, 104, 24]);
    // (the east wall, where the promenade leaves, and the door’s wall stand where the reference’s stood)
    expect([HANGAR.x1, HANGAR.z0]).toEqual([22, -30]);
    // (a door a 35 m freighter’s 26 m beam goes through with room, twice as tall as it is)
    expect(HANGAR.door.half * 2).toBeGreaterThanOrEqual(50);
    expect(HANGAR.door.h).toBeGreaterThanOrEqual(16);
    const deck = ROOMS.find((r) => r.id === 'deck');
    expect([deck.w, deck.d, deck.h]).toEqual([26, 28, 8]);
    // the front bays (their windows to space) toward the mouth’s side, the back ones toward the back wall
    expect(ROOMS.find((r) => r.id === 'bayA').z0).toBeGreaterThan(ROOMS.find((r) => r.id === 'bayC').z0);
  });

  it('is a station the rooms library takes: every room reached through an open doorway on a wall both rooms share', () => {
    const plan = homeInteriorOf('projects');
    expect(validateStation(plan)).toEqual([]);
    const layout = buildLayout(plan);
    for (const d of DOORS) {
      expect(d.kind).toBe('arch');
      const [a, b] = [layout.rooms.get(d.a).box, layout.rooms.get(d.b).box];
      const on = (box) => (d.axis === 'z' ? [box.x0, box.x1].some((x) => Math.abs(x - d.x) < 1e-9) : [box.z0, box.z1].some((z) => Math.abs(z - d.z) < 1e-9));
      expect(on(a) && on(b), d.id).toBe(true);
      expect(d.h, d.id).toBeLessThan(Math.min(layout.rooms.get(d.a).h, layout.rooms.get(d.b).h));
    }
  });

  it('has pad 01 on the middle line for the largest ship the bay admits, and two a fighter’s size behind it', () => {
    expect([PAD.x, PAD.z, PAD.room]).toEqual([0, 66, 'bay']);
    expect(PAD.yaw).toBeCloseTo(2.5 + Math.PI, 12);
    expect(BERTH.pads.map((p) => [p.id, p.r])).toEqual([['01', 21], ['02', 9], ['03', 9]]);
    const bay = ROOMS[0];
    for (const p of BERTH.pads) {
      // every pad’s paint inside the room, off its walls
      expect(p.x - p.r, p.id).toBeGreaterThan(bay.x0 + 3);
      expect(p.x + p.r, p.id).toBeLessThan(bay.x0 + bay.w - 3);
      expect(p.z - p.r, p.id).toBeGreaterThan(bay.z0 + 3);
      // and on a line through the door (a ship comes in on its pad’s line)
      expect(Math.abs(p.x), p.id).toBeLessThan(HANGAR.door.half - p.r * 0.5);
    }
    // no two pads’ paint overlap
    for (const a of BERTH.pads) for (const b of BERTH.pads) if (a.id < b.id) expect(Math.hypot(a.x - b.x, a.z - b.z), a.id + b.id).toBeGreaterThan(a.r + b.r);
    // the door stands just outside the bay’s far end, a ship crossing it at half its height
    // (the door's middle on the middle line, pad 01's: x 0)
    expect(BERTH.door).toEqual({ x: 0, y: 8, z: 105 });
    // (the hull the map meets: the hangar's room open in it, and the door's slot through its wall, the door's size)
    const [room, slot] = HULL.open;
    expect([room.x1 - room.x0, room.y1 - room.y0, room.z1 - room.z0]).toEqual([72, 24, 104]);
    expect([slot.x1 - slot.x0, slot.y1 - slot.y0]).toEqual([50, 16]);
    for (const o of HULL.open) expect(HULL.solid.some((b) => b.x0 <= o.x0 && b.x1 >= o.x1 && b.z0 <= o.z0 && b.z1 >= o.z1 - 0.2), JSON.stringify(o)).toBe(true);
  });

  it('fills the walls’ own thickness inside the rooms’ boxes, but for the doorways', () => {
    // (the promenade’s box takes in the metre of wall at the hangar’s end: solid either side of the doorway)
    const prom = POCKETS.filter((p) => p.room === 'prom').map((p) => p.box);
    expect(prom).toHaveLength(2);
    for (const b of prom) expect([b.x0, b.x1]).toEqual([-37, -36]);
    const open = DOORS.find((d) => d.id === 'bay-prom');
    for (const b of prom) expect(b.z1 <= open.z - open.w / 2 + 1e-9 || b.z0 >= open.z + open.w / 2 - 1e-9).toBe(true);
    // a bay’s wall to the promenade, 0.6 m, either side of its 8.6 m doorway
    const a = POCKETS.filter((p) => p.room === 'bayA').map((p) => p.box);
    expect(a).toHaveLength(2);
    expect(a.reduce((s, b) => s + (b.x1 - b.x0), 0)).toBeCloseTo(16 - 8.6, 9);
    for (const b of a) expect(b.z1 - b.z0).toBeCloseTo(0.6, 9);
    for (const p of POCKETS) expect(p.box.x1 > p.box.x0 && p.box.z1 > p.box.z0, p.room).toBe(true);
  });

  it('hands the reference’s own blocks to the walker, each in the room it stands in', () => {
    const s = solidsOf([[-2, 0, -3, 4.2], [36, 0, 0.5, 1.5], [87, 0, 12, 2]]);
    expect(s.map((x) => x.room)).toEqual(['bay', 'bayA', 'deck']);
    expect(s[0].circle).toMatchObject({ x: -12, z: 77, r: 4.2 });
  });
});
