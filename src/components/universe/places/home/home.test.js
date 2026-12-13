import { describe, expect, it } from 'vitest';
import { buildLayout } from '../../../../lib/rooms/layout';
import { homeInteriorOf, homeThingsOf } from '../homePlan';
import { homeCards } from '../homeWords';
import { systemOf, worldAt } from '../../systems';
import { UNIVERSES } from '../../universes';
import { FOLK, WORLDS } from '../homeCast';
import { roles } from '../../../../data/roles';
import { projects } from '../../../../data/projects';
import { checkRows } from '../homeDo';
import home, { POSTCARDS, postcardsOf, ATRIUM, BED, ORRERY, bedsOf, furnitureOf, orreryPlace } from './home';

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

describe('its own pieces', () => {
  it('has the made pieces a visitor stops at, each in its room, and no found whale in the pool', () => {
    const f = furnitureOf(B);
    const where = Object.fromEntries(f.filter((p) => ['crown', 'console', 'backbar', 'bronze', 'telescope'].includes(p.piece)).map((p) => [p.piece, p]));
    expect(Object.fromEntries(Object.entries(where).map(([k, p]) => [k, p.room]))).toEqual({ crown: 'hall', console: 'hall', backbar: 'cantina', bronze: 'garden', telescope: 'gallery' });
    expect(f.some((p) => p.piece === 'statue')).toBe(false);
    // (the crown hangs over the orrery’s sun, clear of it; the bar back stands between the bar and the wall)
    expect(where.crown.y).toBeGreaterThan(ORRERY.y + ORRERY.sun);
    expect(where.backbar.x).toBeLessThan(B.cantina.x0 + 0.95);
  });
});

describe('its regulars', () => {
  // (a true thing is one the site’s own data says: a role’s company or its short name, a project’s title, the school)
  const TRUE = [...roles.flatMap((r) => [r.company, r.short]), ...projects.map((p) => p.title), 'Northeastern'].filter(Boolean).map((w) => w.toLowerCase());
  const said = (row) => [row.line ?? []].flat();

  it('has someone from every world the cast draws on', () => {
    const worlds = new Set(home.cast.map((r) => FOLK[r.who]?.world));
    for (const w of Object.keys(WORLDS)) expect(worlds.has(w), w).toBe(true);
  });

  it('gives everyone who talks one true thing about the owner’s work', () => {
    for (const row of home.cast.filter((r) => FOLK[r.who]?.rig !== 'still')) {
      expect(said(row).length, row.who).toBeGreaterThan(0);
      expect(said(row).some((l) => TRUE.some((w) => l.toLowerCase().includes(w))), row.who).toBe(true);
    }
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

describe('its things to do', () => {
  const uses = things.spots.filter((s) => s.kind === 'use');
  const inside = (b, x, z, m) => x > b.x0 + m && x < b.x1 - m && z > b.z0 + m && z < b.z1 - m;
  const clearOf = (sol, x, z) => (sol.circle ? Math.hypot(x - sol.circle.x, z - sol.circle.z) > sol.circle.r : !(x > sol.box.x0 && x < sol.box.x1 && z > sol.box.z0 && z < sol.box.z1));

  it('has four, each a good row: a course, the regulars, the bar, the postcards', () => {
    expect(things.todo.map((r) => r.id)).toEqual(['course', 'regulars', 'bar', 'postcards']);
    expect(checkRows(things.todo)).toEqual([]);
    const regulars = things.todo.find((r) => r.id === 'regulars');
    expect(regulars.need).toBeLessThanOrEqual(regulars.of.length);
    for (const who of regulars.of) expect(home.cast.some((r) => r.who === who && r.line), who).toBe(true);
  });

  it('opens the course and the bar in their sheets, at the console and at the bar', () => {
    expect(uses.find((s) => s.use === 'course')).toMatchObject({ room: 'hall', sheet: 'course', verb: 'Set' });
    expect(uses.find((s) => s.use === 'bar')).toMatchObject({ room: 'cantina', sheet: 'bar', verb: 'Order' });
    const console = furnitureOf(B).find((f) => f.piece === 'console');
    const at = uses.find((s) => s.use === 'course');
    expect([at.px, at.pz]).toEqual([console.x, console.z]);
  });

  it('lays a postcard from a different world on a table top each, read from a place you can stand', () => {
    const cards = postcardsOf(B);
    expect(new Set(cards.map((c) => c.world)).size).toBe(POSTCARDS.length);
    const tops = furnitureOf(B).filter((f) => f.piece === 'table' || f.piece === 'sidetable');
    for (const c of cards) {
      expect(tops.some((t) => t.room === c.room && Math.hypot(t.x - c.x, t.z - c.z) < 0.5), c.id).toBe(true);
      expect(uses.some((s) => s.use === c.id), c.id).toBe(true);
    }
  });

  it('stands you at every thing to use inside its room and clear of what the walker goes round', () => {
    for (const s of uses) {
      expect(inside(B[s.room], s.x, s.z, 0.4), s.id).toBe(true);
      for (const sol of things.solids.filter((o) => o.room === s.room)) expect(clearOf(sol, s.x, s.z), `${s.id} in ${JSON.stringify(sol)}`).toBe(true);
    }
  });
});
