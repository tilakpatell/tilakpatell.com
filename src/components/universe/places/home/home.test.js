import { describe, expect, it } from 'vitest';
import { buildLayout } from '../../../../lib/rooms/layout';
import { homeInteriorOf, homeThingsOf } from '../homePlan';
import { homeCards } from '../homeWords';
import { systemOf, worldAt } from '../../systems';
import { UNIVERSES } from '../../universes';
import home, { ATRIUM, BED, ORRERY, bedsOf, furnitureOf, orreryPlace } from './home';

const plan = homeInteriorOf('home');
const layout = buildLayout(plan);
const B = Object.fromEntries([...layout.rooms].map(([id, r]) => [id, { ...r.box, h: r.h }]));
const things = homeThingsOf('home', plan);
const PAGES = UNIVERSES.filter((u) => u.kind === 'core');

describe('Home’s concourse', () => {
  it('is a hall at least twice the atrium it was, no deeper, and three wings each through a door of the hall', () => {
    expect(home.hall.w * home.hall.d).toBeGreaterThanOrEqual(2 * 24 * 16);
    // (the walk from the ship to the screen is as long as it was: the hall grew sideways)
    expect(home.hall.d).toBe(16);
    expect([...layout.rooms.keys()].slice(4)).toEqual(['cantina', 'garden', 'gallery']);
    for (const id of ['cantina', 'garden', 'gallery']) expect(layout.doors.get(`hall-${id}`)).toMatchObject({ a: 'hall', b: id });
    expect(layout.rooms.get('gallery').kind).toBe('observation');
  });

  it('keeps the way from the lobby’s door to the screen’s clear, straight ahead', () => {
    const H = B.hall;
    for (const s of things.solids.filter((x) => x.room === 'hall')) {
      const [x0, x1] = s.box ? [s.box.x0, s.box.x1] : [s.circle.x - s.circle.r, s.circle.x + s.circle.r];
      expect(x1 < -2 || x0 > 2, JSON.stringify(s)).toBe(true);
    }
    // (and the orrery hangs over heads, under the dome’s mouth)
    expect(ORRERY.y - ORRERY.sun - 1).toBeGreaterThan(3);
    expect(ORRERY.ring + 3 * ORRERY.step).toBeLessThan(ATRIUM.dome.r);
    expect(ATRIUM.dome.r).toBeLessThanOrEqual((H.z1 - H.z0) / 2);
    expect(ATRIUM.soffit + ATRIUM.dome.rise).toBeLessThan(home.hall.h);
  });

  it('stands every piece of furniture in its own room, clear of where an exhibit is read', () => {
    const all = furnitureOf(B);
    expect(all.length).toBeGreaterThan(60);
    for (const f of all) {
      const b = B[f.room];
      expect(f.x > b.x0 + 0.5 && f.x < b.x1 - 0.5 && f.z > b.z0 + 0.5 && f.z < b.z1 - 0.5, `${f.piece} in ${f.room}`).toBe(true);
      expect(f.y).toBeLessThan(b.h);
      if (!f.solid) continue;
      for (const s of things.spots.filter((x) => x.room === f.room)) expect(Math.hypot(s.x - f.x, s.z - f.z), `${f.piece} at ${s.id}`).toBeGreaterThan(f.solid + 0.5);
    }
    for (const bed of bedsOf(B)) for (const s of things.spots.filter((x) => x.room === 'garden')) expect(Math.hypot(s.x - bed.x, s.z - bed.z)).toBeGreaterThan(BED.r + 0.7);
  });

  it('has the owner’s words in every room, and the directory of the site’s pages in the lobby', () => {
    const words = homeCards('home');
    const rooms = new Set(things.spots.filter((s) => s.kind === 'read').map((s) => s.room));
    expect([...rooms].sort()).toEqual(['cantina', 'gallery', 'garden', 'hall', 'lobby']);
    expect(words.directory.card.links.map((l) => l.href)).toEqual(PAGES.map((u) => u.to));
    expect(words.directory.card.links.every((l) => l.page)).toBe(true);
    for (const slot of ['portrait', 'about', 'clock', 'study', 'focus', 'skill0', 'skill1', 'skill2']) expect(things.spots.some((s) => s.slot === slot), slot).toBe(true);
  });
});

describe('the orrery', () => {
  it('hangs a world on its ring on the bearing it has from its star', () => {
    const [x, z] = orreryPlace([30, 5, -40], [0, 0, 0], 2);
    expect(Math.hypot(x, z)).toBeCloseTo(2, 9);
    expect(x * -40 - z * 30).toBeCloseTo(0, 9);
    expect(x).toBeGreaterThan(0);
    expect(orreryPlace([1, 0, 1], [1, 0, 1], 3)).toEqual([0, 3]);
  });

  it('shows the six stations as the map has them: a hexagon, turning with the map’s clock', () => {
    const centre = systemOf('home').ring.centre;
    for (const t of [0, 400, 1234.5]) {
      const at = PAGES.map((u) => orreryPlace(worldAt(u.id, t), centre, ORRERY.ring));
      const bearings = at.map(([x, z]) => Math.atan2(x, z)).sort((a, b) => a - b);
      for (let i = 1; i < bearings.length; i++) expect(bearings[i] - bearings[i - 1]).toBeCloseTo(Math.PI / 3, 2);
    }
    const a = orreryPlace(worldAt('home', 0), centre, 1);
    const b = orreryPlace(worldAt('home', systemOf('home').year / 4), centre, 1);
    expect(a[0] * b[0] + a[1] * b[1]).toBeCloseTo(0, 2);
  });
});
