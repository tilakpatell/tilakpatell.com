import { describe, expect, it } from 'vitest';
import { buildLayout, validateStation } from '../../../../../lib/rooms/layout';
import { homeInteriorOf } from '../../homePlan';
import { AT, DOORS, PAD, POCKETS, ROOMS, TURN, fromDock, solidsOf, toDock, yawToDock } from './plan';

describe('the Projects station, stood in the dock', () => {
  it('is turned half round and moved: its door to space at the dock’s mouth, its back wall at the dock’s', () => {
    expect(TURN).toBe(Math.PI);
    expect(toDock([0, 0, -30])).toEqual([AT[0], 0, 60]);
    expect(toDock([0, 0, 30])).toEqual([0, 0, 0]);
    expect(toDock([22, 3, 12])).toEqual([-22, 3, 18]);
    // (a half turn and a move is its own inverse)
    for (const p of [[1, 2, 3], [-40, 0, 17.5], [100, 8, -2]]) expect(fromDock(toDock(p))).toEqual(p);
    expect(yawToDock(0.5) - 0.5).toBeCloseTo(Math.PI, 12);
  });

  it('has the reference’s seven rooms, the hangar the dock’s bay: 44 by 60 m under 16', () => {
    expect(ROOMS.map((r) => r.id)).toEqual(['bay', 'prom', 'bayA', 'bayB', 'bayC', 'bayD', 'deck']);
    const bay = ROOMS[0];
    expect([bay.x0, bay.z0, bay.w, bay.d, bay.h]).toEqual([-22, 0, 44, 60, 16]);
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

  it('stands the ship on the reference’s pad 01, in the bay', () => {
    expect([PAD.x, PAD.z]).toEqual([2, 33]);
    expect(PAD.room).toBe('bay');
    expect(PAD.yaw).toBeCloseTo(2.5 + Math.PI, 12);
  });

  it('fills the walls’ own thickness inside the rooms’ boxes, but for the doorways', () => {
    // (the promenade’s box takes in the metre of wall at the hangar’s end: solid either side of the doorway)
    const prom = POCKETS.filter((p) => p.room === 'prom').map((p) => p.box);
    expect(prom).toHaveLength(2);
    for (const b of prom) expect([b.x0, b.x1]).toEqual([-23, -22]);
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
    expect(s[0].circle).toMatchObject({ x: 2, z: 33, r: 4.2 });
  });
});
