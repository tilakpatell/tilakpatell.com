import { describe, expect, it } from 'vitest';
import { buildLayout, validateStation } from '../../../../../../lib/rooms/layout';
import { homeInteriorOf } from '../../../homePlan';
import { padFor } from '../../../hangarRun';
import { AB, AT, BAY, BERTH, CANTINA_SEATS, CANTINA_TABLES, CB, DOORS, HANGAR, HB, HULL, LB, PAD, PANELS, POCKETS, ROOMS, SHELLS, TURN, fromDock, roomOf, solidsOf, toDock, yawToDock } from './plan';
import { BERTH as PROJECTS } from '../projects/plan';

describe('the Home station, stood in the dock', () => {
  it('is turned half round: its mouth at the dock’s far end, its bay’s back wall the dock’s, his rooms behind it as he put them', () => {
    expect(TURN).toBe(Math.PI);
    expect(AT).toEqual([0, 0, 0]);
    expect(toDock([0, 0, HB.z0])).toEqual([0, 0, 104]);
    expect(toDock([0, 0, HB.z1])).toEqual([0, 0, 0]);
    for (const p of [[1, 2, 3], [-40, 0, 17.5], [12, 8, -60]]) expect(fromDock(toDock(p))).toEqual(p);
    expect(yawToDock(0.5) - 0.5).toBeCloseTo(Math.PI, 12);
    // (his boxes but the bay’s: the lobby, the atrium and the screen room on the way straight in)
    expect([LB.z0, LB.z1, AB.z0, AB.z1]).toEqual([1.2, 9.2, 10.4, 26.4]);
    expect(Object.keys(SHELLS)).toEqual(['hangar', 'lobby', 'atrium', 'cantina', 'garden', 'gallery', 'screen']);
  });

  it('builds the bay for a ship its true size, as Projects’: 72 by 104 m under 24, a mouth 50 by 16, the pads the same', () => {
    const bay = ROOMS[0];
    expect([bay.id, bay.x0, bay.z0, bay.w, bay.d, bay.h]).toEqual(['bay', -36, 0, 72, 104, 24]);
    expect([HANGAR.door.half * 2, HANGAR.door.h]).toEqual([50, 16]);
    expect([BAY.mouth.a, BAY.mouth.b, BAY.mouth.y1]).toEqual([-25, 25, 16]);
    expect(BERTH.pads.map((p) => [p.id, p.r])).toEqual([['01', 21], ['02', 9], ['03', 9]]);
    // (the same bay as Projects’: its pads as far from the mouth, its door, its speeds and its launches)
    expect(BERTH.door).toEqual(PROJECTS.door);
    expect(BERTH.pads.map((p) => [p.x, p.z, p.r])).toEqual(PROJECTS.pads.map((p) => [p.x - PROJECTS.pads[0].x, p.z, p.r]));
    expect([BERTH.speeds, BERTH.launch, BERTH.reach, BERTH.back]).toEqual([PROJECTS.speeds, PROJECTS.launch, PROJECTS.reach, PROJECTS.back]);
    for (const p of BERTH.pads) {
      expect(p.x - p.r, p.id).toBeGreaterThan(bay.x0 + 3);
      expect(p.x + p.r, p.id).toBeLessThan(bay.x0 + bay.w - 3);
      expect(p.z - p.r, p.id).toBeGreaterThan(bay.z0 + 3);
      expect(Math.abs(p.x), p.id).toBeLessThan(HANGAR.door.half - p.r * 0.5);
    }
    for (const a of BERTH.pads) for (const b of BERTH.pads) if (a.id < b.id) expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeGreaterThan(a.r + b.r);
    // (a 35 m freighter takes pad 01, a fighter the smallest that holds it)
    expect(padFor(BERTH, 35)?.id).toBe('01');
    expect(padFor(BERTH, 12)?.id).toMatch(/0[23]/);
    expect([PAD.x, PAD.z, PAD.room]).toEqual([0, 66, 'bay']);
  });

  it('is a station the rooms library takes: every room reached through an open arch on a wall both rooms share', () => {
    const plan = homeInteriorOf('home');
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

  it('fills the walls’ own thickness inside the rooms’ boxes, but for the doorways', () => {
    for (const p of POCKETS) expect(p.box.x1 > p.box.x0 && p.box.z1 > p.box.z0, p.room).toBe(true);
    // (the lobby’s box takes in the walls between it and the bay: solid either side of its 4 m door)
    const lobby = POCKETS.filter((p) => p.room === 'lobby').map((p) => p.box);
    expect(lobby).toHaveLength(2);
    expect(lobby.reduce((s, b) => s + (b.x1 - b.x0), 0)).toBeCloseTo(12 - 4, 9);
    for (const b of lobby) expect(b.z1 - b.z0).toBeCloseTo(1.2, 9);
  });

  it('hands his blocks to the walker on their own floors, each in the room it stands in', () => {
    const s = solidsOf([[0, 0, -66, 4], [-33, 0, 17.4, 1], [31, 0, 14, 2], [0, 3, 33, 1]]);
    expect(s.map((x) => x.room)).toEqual(['bay', 'cantina', 'garden', 'screen']);
    expect(s[0].circle).toMatchObject({ x: 0, z: 66, r: 4, y0: 0 });
    expect(s[3].circle.y0).toBe(3);
    expect([roomOf('hangar'), roomOf('atrium'), roomOf('garden')]).toEqual(['bay', 'hall', 'garden']);
  });

  it('meets the map with a hull round every room, open where the bay is and through its mouth', () => {
    const [room, slot] = HULL.open;
    expect([room.x1 - room.x0, room.y1 - room.y0, room.z1 - room.z0]).toEqual([72, 24, 104]);
    expect([slot.x1 - slot.x0, slot.y1 - slot.y0]).toEqual([50, 16]);
    expect(HULL.solid).toHaveLength(ROOMS.length);
    for (const o of HULL.open) expect(HULL.solid.some((b) => b.x0 <= o.x0 && b.x1 >= o.x1 && b.z0 <= o.z0 && b.z1 >= o.z1 - 0.2), JSON.stringify(o)).toBe(true);
  });

  it('hangs every panel on a wall of its own room, inside the wall’s length and under its roof', () => {
    for (const [key, p] of Object.entries(PANELS)) {
      const b = SHELLS[p.zone].box;
      const [lo, hi] = p.side === 'n' || p.side === 's' ? [b.x0, b.x1] : [b.z0, b.z1];
      expect(p.a - p.w / 2, key).toBeGreaterThanOrEqual(lo);
      expect(p.a + p.w / 2, key).toBeLessThanOrEqual(hi);
      expect(p.y + p.h / 2, key).toBeLessThan(b.h);
      expect(p.y - p.h / 2, key).toBeGreaterThan(0);
    }
  });
});

describe('the cantina’s seats, for its crowd', () => {
  it('has a seat at each of the counter’s five stools, round each table and on the two sofas, all in the cantina', () => {
    const round = CANTINA_TABLES.reduce((n, t) => n + (t[2] ? 3 : 2), 0);
    expect(CANTINA_SEATS.length).toBe(5 + round + 4);
    for (const [x, z] of CANTINA_SEATS) {
      expect(x).toBeGreaterThan(CB.x0);
      expect(x).toBeLessThan(CB.x1);
      expect(z).toBeGreaterThan(CB.z0);
      expect(z).toBeLessThan(CB.z1);
    }
  });

  it('turns each seat round a table toward it', () => {
    for (const [x, z, yaw] of CANTINA_SEATS.slice(5, -4)) {
      const t = CANTINA_TABLES.find(([tx, tz]) => Math.hypot(tx - x, tz - z) < 0.9);
      expect(t).toBeTruthy();
      expect(Math.sin(yaw) * (t[0] - x) + Math.cos(yaw) * (t[1] - z)).toBeGreaterThan(0.8);
    }
  });
});
