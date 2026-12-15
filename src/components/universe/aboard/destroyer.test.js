import { describe, expect, it } from 'vitest';
import { buildLayout } from '../../../lib/rooms/layout';
import { createDoors, passable, stepDoors } from '../../../lib/rooms/doors';
import { createBody, stepBody } from '../../../lib/rooms/walker';
import { createNav, route } from '../../../lib/rooms/nav';
import { lampsOf, lightProblems } from '../places/homeLights';
import { COPIED, COPIES, DECK, FLOORS, GRADE, H, LEAVES, LIGHTS, LININGS, COMPARTMENTS, SOLIDS, HANGAR_DOOR, deckProblems, roomOfKit } from './destroyer';

const layout = buildLayout(DECK);

describe('the Star Destroyer’s deck', () => {
  it('is a station the rooms library can walk', () => {
    expect(deckProblems()).toEqual([]);
  });

  it('starts you in the turbolift’s lobby, on its floor, facing the junction', () => {
    const pad = DECK.starts.rebel;
    expect(layout.roomAt(pad.x, 0, pad.z)).toBe('lift');
    expect(layout.floorAt('lift', pad.x, pad.z)).toBe(0);
    expect(pad.yaw).toBe(0);
  });

  it('has a way from the turbolift to every room', () => {
    const nav = createNav(layout);
    const from = { ...DECK.starts.rebel };
    for (const r of DECK.rooms) {
      const way = route(nav, from, { x: r.x, z: r.z, room: r.id });
      expect(way, r.id).not.toBeNull();
    }
  });

  it('uses every leaf once, including all eight compartment doors', () => {
    expect(Object.keys(LEAVES).sort()).toEqual(DECK.doors.map((d) => d.id).sort());
    const moved = Object.values(LEAVES).flatMap((l) => l.leaves);
    expect(new Set(moved).size).toBe(moved.length);
    const small = moved.filter((n) => n.startsWith('Venator_Door'));
    expect(small.sort()).toEqual(Array.from({ length: 8 }, (_, i) => 'Venator_Door' + (i || '')));
    expect(moved.filter((n) => n.startsWith('L_Door_Part')).length).toBe(10);
  });

  it('has eight distinct compartments and a hangar lift at the end of the spur', () => {
    expect(COMPARTMENTS.map((r) => r.id).sort()).toEqual(['barracks', 'briefing', 'comms', 'engineering', 'medbay', 'mess', 'navigation', 'quarters']);
    expect(layout.roomAt(HANGAR_DOOR.x, 0, HANGAR_DOOR.z)).toBe('spur');
  });

  it('walks from the bridge lift to every compartment and back through the actual doorways, with furniture in place', () => {
    const pad = DECK.starts.imperial;
    for (const r of COMPARTMENTS) {
      const doors = createDoors(layout);
      const p = createBody({ ...pad, y: 0 });
      const world = { layout, open: (id) => passable(doors, id), solids: SOLIDS };
      const move = (x, z, room) => {
        for (let i = 0; i < 200; i++) {
          const dx = x - p.x, dz = z - p.z;
          const distance = Math.hypot(dx, dz);
          if (distance < 0.09) break;
          stepDoors(doors, layout, 1 / 30, { near: [p] });
          stepBody(p, { dir: { x: dx / distance, z: dz / distance }, run: true }, 1 / 30, world);
        }
        expect(p.room, r.id).toBe(room);
        expect(Math.hypot(p.x - x, p.z - z), r.id).toBeLessThan(0.09);
      };
      // Turn only on the centreline of a passage. The door must open on the
      // approach, admit the whole body both ways and close again behind it.
      const x = r.door.axis === 'x' ? r.door.x : pad.x;
      const z = r.door.axis === 'z' ? r.door.z : 0;
      move(pad.x, 0, 'cross');
      move(x, z, r.passage);
      expect(world.open(r.door.id)).toBe(false);
      move(r.x, r.z, r.id);
      move(x, z, r.passage);
      move(pad.x, 0, 'cross');
      move(pad.x, pad.z, 'lift');
      expect(doors[r.door.id].open).toBe(0);
      expect(p.falls).toBe(0);
    }
  });

  it('copies only walls and roof by region, into rooms that are there', () => {
    const ids = new Set(DECK.rooms.map((r) => r.id));
    for (const c of COPIES) {
      expect(ids.has(c.room)).toBe(true);
      expect(Number.isInteger(c.turn)).toBe(true);
      if (c.region) expect(c.region.x1 > c.region.x0 && c.region.z1 > c.region.z0).toBe(true);
    }
    for (const yes of ['WallPanel12', 'VenatorLights3', 'VenatorLight28', 'VenatorPipe', 'VenatorPipe4']) expect(COPIED.test(yes), yes).toBe(true);
    for (const no of ['Small_DoorFrame3', 'Venator_Door2', 'LargeDoorFrame1', 'L_Door_Part1', 'pPlane28', 'LargeDoor_End']) expect(COPIED.test(no), no).toBe(false);
  });

  it('floors every new room under the whole of it', () => {
    for (const id of ['lift', ...COMPARTMENTS.map((r) => r.id)]) {
      const r = layout.rooms.get(id);
      const f = FLOORS.find((x) => x.room === id);
      expect(f, id).toBeTruthy();
      expect(f.x0).toBeLessThanOrEqual(r.box.x0 + 1e-9);
      expect(f.x1).toBeGreaterThanOrEqual(r.box.x1 - 1e-9);
      expect(f.z0).toBeLessThanOrEqual(r.box.z0 + 1e-9);
      expect(f.z1).toBeGreaterThanOrEqual(r.box.z1 - 1e-9);
    }
  });

  it('cuts through both the passage and compartment linings', () => {
    expect(LININGS).toHaveLength(32);
    // (a lining stands in the room it names, and leaves the passage its panels' width)
    for (const l of LININGS) {
      expect(layout.roomAt((l.box.x0 + l.box.x1) / 2, 0.5, (l.box.z0 + l.box.z1) / 2)).toBe(l.room);
      const { x0, x1, z0, z1 } = l.box;
      expect(Math.min(x1 - x0, z1 - z0)).toBeCloseTo(0.24);
    }
  });

  it('lights every room, with rows the lamps’ rules accept', () => {
    const station = { id: 'destroyer', lights: LIGHTS, grade: GRADE };
    const things = { props: [], panels: [], spots: [], solids: [] };
    expect(lightProblems(station, DECK, things)).toEqual([]);
    const lamps = lampsOf(station, DECK, things);
    for (const r of DECK.rooms) expect(lamps.some((l) => l.room === r.id), r.id).toBe(true);
    for (const l of lamps) {
      expect(layout.roomAt(l.focus.x, 1, l.focus.z), l.id).toBe(l.room);
      if (l.kind !== 'strip') expect(l.at[1]).toBeLessThan(H);
    }
  });

  it('puts a piece of the set in the room it stands in or against', () => {
    expect(roomOfKit(0, 0)).toBe('mid');
    expect(roomOfKit(15.74, 2.2)).toBe('fore');
    expect(roomOfKit(8.985, -6)).toBe('spur');
    expect(roomOfKit(-10.87, 0)).toBe('aft');
    expect(roomOfKit(8.985, 0.1)).toBe('cross');
  });
});
