import { describe, expect, it } from 'vitest';
import { buildLayout } from '../../../../lib/rooms/layout';
import { homeInteriorOf, homeThingsOf } from '../homePlan';
import terminal, { AISLES, CORE, PLANT } from './terminal';

const plan = homeInteriorOf('terminal');
const layout = buildLayout(plan);
const things = homeThingsOf('terminal', plan);
const box = (id) => layout.rooms.get(id).box;
const OLD = { w: 16, d: 24 }; // the server room the landing built

describe('the Terminal, a mainframe', () => {
  it('has a hall at least twice the floor it had, no deeper, and three wings off it', () => {
    const { w, d } = terminal.hall;
    expect(w * d).toBeGreaterThanOrEqual(2 * OLD.w * OLD.d);
    // (the walk from the ship to the screen is the hall’s depth: no longer than it was)
    expect(d).toBeLessThanOrEqual(OLD.d);
    expect([...layout.rooms.keys()].slice(4)).toEqual(['core', 'den', 'plant']);
    for (const id of ['core', 'den', 'plant']) expect(layout.rooms.get(id).doors.length, id).toBeGreaterThan(0);
    expect(layout.rooms.get('core').round).toBe(true);
  });

  it('keeps the way from the lobby’s door to the screen’s clear: the middle aisle', () => {
    const H = box('hall');
    const [x0, x1] = AISLES.cold[1];
    expect(x0).toBeLessThan(-2);
    expect(x1).toBeGreaterThan(2);
    for (const s of things.solids.filter((s) => s.room === 'hall')) expect(s.box.x1 <= x0 + 1e-6 || s.box.x0 >= x1 - 1e-6, JSON.stringify(s.box)).toBe(true);
    expect(H.x0).toBeLessThan(x0);
  });

  it('stands its racks face to face over a cold aisle and back to back over a hot one', () => {
    const face = (x) => AISLES.rows.find((r) => r.x === x).face;
    for (const [x0, x1] of AISLES.hot) {
      const [a, b] = AISLES.rows.filter((r) => Math.abs(r.x - x0) < 1 || Math.abs(r.x - x1) < 1).map((r) => r.x);
      // (the row west of a hot aisle looks west, the row east of it east)
      expect([face(a), face(b)]).toEqual([-1, 1]);
      expect(x1 - x0).toBeGreaterThan(2);
    }
    const racks = things.props.filter((p) => p.piece === 'rack');
    expect(racks).toHaveLength(AISLES.rows.length * 10);
    // (each rack turned as its row says: facing (sin yaw, cos yaw))
    for (const r of racks) expect(Math.sign(Math.sin(r.yaw))).toBe(AISLES.rows.find((row) => row.x === r.x).face);
  });

  it('leaves a cross aisle before each wing’s door', () => {
    const H = box('hall');
    const doors = ['hall-core', 'hall-den', 'hall-plant'].map((id) => layout.doors.get(id));
    for (const d of doors) {
      const south = H.z1 - d.z; // metres north of the south wall
      expect(AISLES.cross.some((c) => Math.abs(c - south) < 0.5), d.id).toBe(true);
      // (no rack’s block reaches into the doorway’s width)
      for (const [b0, b1] of AISLES.blocks) expect(b1 <= south - d.w / 2 + 0.3 || b0 >= south + d.w / 2 - 0.3, `${d.id} ${b0}`).toBe(true);
    }
  });

  it('floors the core chamber as a ring round a well, a bridge and a platform, the column standing in the middle', () => {
    const C = layout.rooms.get('core');
    const [cx, cz] = [(C.box.x0 + C.box.x1) / 2, (C.box.z0 + C.box.z1) / 2];
    const floor = (x, z) => layout.floorAt('core', cx + x, cz + z);
    expect(floor(CORE.well + 1, 0)).toBe(0); // the ring, by the door
    expect(floor((CORE.well + CORE.platform) / 2, 0)).toBe(0); // the bridge
    expect(floor((CORE.well + CORE.platform) / 2, CORE.bridge + 0.5)).toBeNull(); // beside it, the well
    expect(floor(CORE.platform - 0.2, CORE.platform - 0.2)).toBe(0); // the platform
    expect(floor(-(CORE.well + CORE.platform) / 2, 0)).toBeNull(); // no bridge from the west
    // (the ring’s corners are wide enough to walk: the well’s corner well inside the wall)
    expect(C.w / 2 - Math.hypot(CORE.well, CORE.well)).toBeGreaterThan(2.4);
    const column = things.solids.find((s) => s.room === 'core');
    expect(column.box.x1 - column.box.x0).toBeCloseTo(CORE.column * 2);
    expect(things.spots.find((s) => s.id === 'core-core')).toMatchObject({ kind: 'read', slot: 'core' });
  });

  it('stands the plant’s chillers clear of its door’s aisle and its walls', () => {
    const P = box('plant');
    const d = layout.doors.get('hall-plant');
    for (const [x, z] of PLANT.chillers) {
      expect(Math.abs(P.z0 + z - d.z)).toBeGreaterThan(d.w / 2 + 0.9);
      expect(x).toBeGreaterThan(2);
      expect(P.x1 - P.x0 - x).toBeGreaterThan(2);
    }
  });

  it('says every panel’s words', async () => {
    const { homeCards } = await import('../homeWords');
    const words = homeCards('terminal');
    for (const p of things.panels) if (!['sign', 'way', 'screen', 'floor'].includes(p.style)) expect(words[p.slot]?.panel, p.id).toBeTruthy();
    for (const s of things.spots) if (s.kind === 'read') expect(words[s.slot]?.card, s.id).toBeTruthy();
  });
});
