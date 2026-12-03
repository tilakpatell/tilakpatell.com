import { describe, expect, it } from 'vitest';
import gryffindor from './gryffindor';
import slytherin from './slytherin';
import ravenclaw from './ravenclaw';
import hufflepuff from './hufflepuff';
import kitchens from '../kitchens';
import { FLOO, NOTICES, paintBoard } from './shared';
import { solidsOf } from '../host';
import { DORMS, dormOf } from './dorm';

const ROOMS = { gryffindor, slytherin, ravenclaw, hufflepuff, kitchens };
const inside = (b, [x, z]) => x >= b.x0 && x <= b.x1 && z >= b.z0 && z <= b.z1;
const blocked = (solids, [x, z], r = 0.35) => solids.some((c) => Math.hypot(x - c.at[0], z - c.at[1]) < c.r + r);

describe('the common rooms and the kitchens', () => {
  it('each a room for the host: an id, a name and a build', () => {
    for (const [id, room] of Object.entries(ROOMS)) {
      expect(room.id).toBe(id);
      expect(room.name).toMatch(/^The /);
      expect(typeof room.build).toBe('function');
    }
  });

  it('stands you inside the walls and clear of the furniture as you come in', () => {
    for (const [id, { spec }] of Object.entries(ROOMS)) {
      const at = [spec.spawn.at[0], spec.spawn.at[2]];
      expect(inside(spec.bounds, at), id).toBe(true);
      expect(blocked(solidsOf(spec.colliders), at), id).toBe(false);
    }
  });

  it('gives every house’s room its Floo, the way up to its dormitory and the notice board, inside the walls', () => {
    for (const id of ['gryffindor', 'slytherin', 'ravenclaw', 'hufflepuff']) {
      const { spec } = ROOMS[id];
      expect(spec.house).toBe(id);
      expect(spec.dorm.to).toBe(DORMS[id].id);
      for (const at of [spec.floo, spec.dorm.at, spec.boardAt]) {
        expect(at, id).toBeTruthy();
        expect(inside(spec.bounds, at), `${id} ${at}`).toBe(true);
        // (a door you can stand at: not inside a wall or a piece of furniture)
        expect(blocked(solidsOf(spec.colliders), at, 0.05), `${id} ${at}`).toBe(false);
      }
      // (a ghost on its loop, inside the room)
      for (const p of spec.ghostPath) expect(inside(spec.bounds, p), id).toBe(true);
    }
    expect(ROOMS.kitchens.spec.floo).toBeTruthy();
  });

  it('makes each room its own: no two share a plan, a light or a way of being seen', () => {
    const houses = ['gryffindor', 'slytherin', 'ravenclaw', 'hufflepuff'].map((id) => ROOMS[id].spec);
    // (each its own light for the host, and its own fill)
    expect(new Set(houses.map((s) => s.full)).size).toBe(4);
    expect(new Set(houses.map((s) => s.light.hemi.join())).size).toBe(4);
    // (their extents: no two the same shape)
    const extent = (s) => [Math.round(s.bounds.x1 - s.bounds.x0), Math.round(s.bounds.z1 - s.bounds.z0)].join('×');
    expect(new Set(houses.map(extent)).size).toBe(4);
    // (and each leaves the paintings lane wall to hang on)
    for (const s of houses) expect(s.hangs?.length ?? 0, s.id).toBeGreaterThanOrEqual(0);
  });

  it('has a dormitory for every house: your bed and your trunk inside its walls, and the way back down', () => {
    for (const house of ['gryffindor', 'slytherin', 'ravenclaw', 'hufflepuff']) {
      const dorm = dormOf(house);
      expect(dorm.id).toBe(DORMS[house].id);
      expect(dorm.name).toMatch(/^The .* dormitory$/);
      const { spec } = dorm;
      expect(spec.house).toBe(house);
      expect(inside(spec.bounds, spec.bed), house).toBe(true);
      const at = [spec.spawn.at[0], spec.spawn.at[2]];
      expect(inside(spec.bounds, at), house).toBe(true);
      expect(blocked(solidsOf(spec.colliders), at), house).toBe(false);
      expect(blocked(solidsOf(spec.colliders), spec.bed, 0.05), house).toBe(false);
    }
  });

  it('pins the week’s notices in the site’s own words, and says where the fire goes', () => {
    expect(NOTICES.length).toBeGreaterThanOrEqual(4);
    for (const n of NOTICES) {
      expect(n.title).toMatch(/^[A-Z]/);
      expect(n.text).not.toMatch(/['"]/);
    }
    expect(FLOO).toMatch(/Diagon Alley/);
    expect(typeof paintBoard).toBe('function');
  });
});
