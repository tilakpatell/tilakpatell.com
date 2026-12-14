import { describe, expect, it } from 'vitest';
import { buildLayout } from '../../../lib/rooms/layout';
import { createNav, route } from '../../../lib/rooms/nav';
import { lampsOf, lightProblems } from '../places/homeLights';
import { COPIED, COPIES, DECK, FLOORS, GRADE, H, LEAVES, LIGHTS, LININGS, SEALED, deckProblems, roomOfKit } from './destroyer';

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

  it('gives every door its leaves, and seals the doors that open on nothing', () => {
    expect(Object.keys(LEAVES).sort()).toEqual(DECK.doors.map((d) => d.id).sort());
    const moved = Object.values(LEAVES).flatMap((l) => l.leaves);
    expect(new Set(moved).size).toBe(moved.length);
    for (const name of SEALED) expect(moved).not.toContain(name);
    // (the set has eight small leaves and five pairs of large ones: each is moved or sealed, none left over)
    expect(moved.filter((n) => n.startsWith('Venator_Door')).length + SEALED.length).toBe(8);
    expect(moved.filter((n) => n.startsWith('L_Door_Part')).length).toBe(10);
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

  it('floors the rooms the set has no deck for, under the whole room', () => {
    for (const id of ['lift', 'ready', 'quarters']) {
      const r = layout.rooms.get(id);
      const f = FLOORS.find((x) => x.room === id);
      expect(f, id).toBeTruthy();
      expect(f.x0).toBeLessThanOrEqual(r.box.x0 + 1e-9);
      expect(f.x1).toBeGreaterThanOrEqual(r.box.x1 - 1e-9);
    }
  });

  it('lines the walls without closing a doorway', () => {
    for (const d of DECK.doors) {
      for (const l of LININGS) {
        const inX = d.x > l.box.x0 && d.x < l.box.x1;
        const inZ = d.z >= l.box.z0 - 1e-9 && d.z <= l.box.z1 + 1e-9;
        expect(inX && inZ && d.axis === 'x', `${d.id} behind a lining of ${l.room}`).toBe(false);
      }
    }
    // (a lining stands in the room it names)
    for (const l of LININGS) expect(layout.roomAt((l.box.x0 + l.box.x1) / 2, 0.5, (l.box.z0 + l.box.z1) / 2)).toBe(l.room);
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
