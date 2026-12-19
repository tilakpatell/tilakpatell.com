import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { hullOf } from '../../data/hulls';
import { MOUTH } from './capital/sortieRules';
import { JOINS } from './shipWalk';
import { DECK_ROWS, ROOM_NAMES } from './shipSchematic';
import { BAY, PLANNED, ROOMS, SIZES, VISITOR, boxOf, launchPath, roomInHull, visitorPath } from './shipPlan';

const overlap = (a, b) => {
  const A = boxOf(a), B = boxOf(b);
  const along = (p, q, s, t) => Math.min(p + s / 2, q + t / 2) - Math.max(p - s / 2, q - t / 2);
  return along(A.x, B.x, A.w, B.w) > 1e-9 && along(A.z, B.z, A.d, B.d) > 1e-9 && Math.min(A.y + A.h, B.y + B.h) - Math.max(A.y, B.y) > 1e-9;
};
const ids = ['portHall', 'starboardHall', 'wellGallery', 'visitorBay'];

describe('the bay round the hangar, as a plan (docs/superpowers/specs/2026-12-17-the-bay-round-the-hangar-design.md)', () => {
  it('gives each planned section a box inside the hull, on the owner’s deck, clear of his room and of each other', () => {
    for (const id of ids) {
      const r = PLANNED[id];
      expect(r, id).toBeDefined();
      expect(r.made).toBe('site');
      expect(r.at[1]).toBe(ROOMS.hangar.at[1]);
      expect(roomInHull(id), id).toBe(true);
      expect(overlap(r, ROOMS.hangar), id).toBe(false);
      for (const other of ids) if (other !== id) expect(overlap(r, PLANNED[other]), `${id} ${other}`).toBe(false);
      for (const [k, placed] of Object.entries(ROOMS)) expect(overlap(r, placed), `${id} ${k}`).toBe(false);
    }
  });
  it('stands each hall a wall from his side wall, 40.6 m wide, its fore end flush with his aperture', () => {
    const his = boxOf(ROOMS.hangar);
    for (const [id, s] of [['portHall', -1], ['starboardHall', 1]]) {
      const b = boxOf(PLANNED[id]);
      expect(b.w).toBeCloseTo(40.6, 6);
      expect(s * (b.x - b.w / 2 * s) - his.w / 2).toBeCloseTo(1, 6);
      expect(b.z - b.d / 2).toBeCloseTo(BAY.apertureZ, 6);
    }
    expect(BAY.apertureZ).toBeCloseTo(ROOMS.hangar.at[2] - 33, 6);
    const g = boxOf(PLANNED.wellGallery);
    expect(g.z + g.d / 2).toBeCloseTo(BAY.apertureZ, 6);
  });
  it('sets the two side doors in his side walls, at a door’s size, between his racks and clear of his chests', () => {
    expect(BAY.joins.map((j) => j.rooms[1]).sort()).toEqual(['portHall', 'starboardHall']);
    const his = boxOf(ROOMS.hangar);
    for (const j of BAY.joins) {
      expect(j.rooms[0]).toBe('hangar');
      expect(j.half * 2).toBe(SIZES.door.width);
      expect(j.clear).toBe(SIZES.door.clear);
      expect(Math.abs(j.at[0])).toBeCloseTo(his.w / 2 + 0.5, 6);
      const z = j.at[2] - ROOMS.hangar.at[2];
      for (const row of BAY.rows) expect(Math.abs(z - row)).toBeGreaterThanOrEqual(6.4 - 1e-9);
      for (const chest of [24, -18]) expect(Math.abs(z - chest)).toBeGreaterThan(5);
    }
  });
  it('racks 24: his eight and eight in each hall at his pitch, the player’s craft the one nearest the aperture, squadrons of 6, 6, 6 and 5', () => {
    expect(BAY.berths).toHaveLength(24);
    expect(BAY.berths.filter((b) => b.room === 'hangar')).toHaveLength(8);
    expect(BAY.berths.find((b) => b.id === BAY.player).at).toEqual([-9.78, -52, -134.2]);
    const squads = [0, 1, 2, 3].map((n) => BAY.berths.filter((b) => b.squadron === n && b.id !== BAY.player).length);
    expect(squads).toEqual([6, 6, 6, 5]);
    for (const b of BAY.berths) {
      const r = b.room === 'hangar' ? ROOMS.hangar : PLANNED[b.room];
      const box = boxOf(r);
      expect(Math.abs(b.at[0] - box.x), b.id).toBeLessThan(box.w / 2 - hullOf('tie').metres / 2);
      expect(Math.abs(b.at[2] - box.z), b.id).toBeLessThan(box.d / 2 - hullOf('tie').metres / 2);
    }
  });
  it('runs each berth’s launch path through its own section’s aperture, the well’s middle, the mouth, and 400 m along its axis', () => {
    for (const b of BAY.berths) {
      const p = launchPath(b.id, MOUTH);
      expect(p[0]).toEqual(b.at);
      expect(p[1][2]).toBeCloseTo(BAY.apertureZ, 6);
      expect(p[1][0]).toBe(BAY.apertures[b.room].at[0]);
      expect(p[2]).toEqual(BAY.wellMiddle);
      expect(p[3]).toEqual([...MOUTH.at]);
      for (let i = 0; i < 3; i++) expect(p[4][i]).toBeCloseTo(MOUTH.at[i] + 400 * MOUTH.axis[i], 6);
      // (the aperture’s point is inside its opening)
      expect(Math.abs(p[1][0] - BAY.apertures[b.room].at[0])).toBeLessThan(BAY.apertures[b.room].width / 2);
    }
    expect(launchPath('nobody', MOUTH)).toBe(null);
  });
  it('puts a visiting ship on the pad: the largest row that fits, 2 m clear all round, its crew and door inside the bay', () => {
    const pad = boxOf(PLANNED.visitorBay);
    const row = hullOf(VISITOR.row);
    expect(VISITOR.row).toBe('ghost');
    expect(row.metres).toBeLessThanOrEqual(44);
    // it faces aft (+z): its length lies along z, its beam (no wider than it is long) along x
    expect(VISITOR.faces).toEqual([0, 0, 1]);
    expect(VISITOR.stands[2] - row.metres / 2).toBeGreaterThanOrEqual(pad.z - pad.d / 2 + 2);
    expect(VISITOR.stands[2] + row.metres / 2).toBeLessThanOrEqual(pad.z + pad.d / 2 - 2);
    expect(row.metres + 4).toBeLessThanOrEqual(pad.w);
    for (const p of [VISITOR.stands, VISITOR.steps]) {
      expect(Math.abs(p[0] - pad.x)).toBeLessThanOrEqual(pad.w / 2 - 2);
      expect(p[1]).toBe(pad.y);
    }
    expect(VISITOR.door[2]).toBe(pad.z + pad.d / 2);
    expect(Math.abs(VISITOR.door[0] - pad.x)).toBeLessThan(pad.w / 2 - SIZES.door.width);
  });
  // (the mouth the ruling puts at the well's middle fore of his room: #3388 moves sortieRules' MOUTH
  // there; until it is on main, the path is held through the plan's own well middle, straight down)
  it('brings the visitor in from a mouth in the well clear of every hall’s and his aperture', () => {
    const half = hullOf(VISITOR.row).metres / 2;
    const p = visitorPath({ at: BAY.wellMiddle, axis: [0, -1, 0] });
    expect(p[p.length - 1]).toEqual(VISITOR.stands);
    for (const q of p.slice(1)) expect(q[2] + half).toBeLessThan(BAY.apertureZ);
  });
  it('builds and streams none of it yet: no room, no join, no schematic row, no tour line names a planned section', () => {
    for (const id of ids) {
      expect(ROOMS[id], id).toBeUndefined();
      for (const j of JOINS) expect(JSON.stringify(j)).not.toContain(id);
      expect(JSON.stringify([DECK_ROWS, ROOM_NAMES])).not.toContain(id);
    }
    const tour = readFileSync('src/runtime/imperial/tour.js', 'utf8');
    for (const name of ['PLANNED', 'BAY', 'VISITOR', ...ids]) expect(tour).not.toMatch(new RegExp(`\\b${name}\\b`));
  });
});
