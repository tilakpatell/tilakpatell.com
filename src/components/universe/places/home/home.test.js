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
import { CONSOLE, ORR, POSTCARD_AT, SCOPE, toDock } from './station/home/plan';
import home, { POSTCARDS, orreryPlace, postcardsOf } from './home';

const plan = homeInteriorOf('home');
const layout = buildLayout(plan);
const B = Object.fromEntries([...layout.rooms].map(([id, r]) => [id, { ...r.box, h: r.h }]));
const things = homeThingsOf('home', plan);
const PAGES = UNIVERSES.filter((u) => u.kind === 'core');

describe('Home’s concourse, the owner’s station', () => {
  it('is his seven rooms, staged by itself, the bay its true size and the wings through doors of the atrium', () => {
    expect(home.staged).toBe(true);
    expect([...layout.rooms.keys()]).toEqual(['bay', 'lobby', 'hall', 'cantina', 'garden', 'gallery', 'screen']);
    // (the atrium his, 48 by 16; the bay a capital ship’s docking bay, half as large again as Projects’, its mouth the dock’s, its back wall at z 0)
    expect([home.hall.w, home.hall.d]).toEqual([48, 16]);
    expect([B.bay.x1 - B.bay.x0, B.bay.z1 - B.bay.z0, B.bay.h]).toEqual([108, 156, 36]);
    expect([B.bay.z0, B.bay.z1]).toEqual([0, 156]);
    for (const id of ['lobby', 'hall', 'screen']) expect(B[id].z1, id).toBeLessThanOrEqual(0);
    for (const id of ['cantina', 'garden', 'gallery', 'screen']) expect(layout.doors.get(`hall-${id}`), id).toMatchObject({ a: 'hall', b: id, kind: 'arch' });
    expect(layout.rooms.get('gallery').kind).toBe('observation');
    // (the dock’s three lights at nothing: it lights itself, each room at his exposure)
    for (const g of Object.values(home.grade.rooms)) expect([g.key, g.fill, g.ambient]).toEqual([0, 0, 0]);
    expect(home.lights).toEqual([]);
  });

  it('keeps the way from the bay through the lobby and the atrium to the screen clear, straight ahead', () => {
    for (const s of things.solids.filter((x) => ['lobby', 'hall', 'screen'].includes(x.room))) {
      const [x0, x1] = s.box ? [s.box.x0, s.box.x1] : [s.circle.x - s.circle.r, s.circle.x + s.circle.r];
      expect(x1 <= -2 || x0 >= 2, JSON.stringify(s)).toBe(true);
    }
    // (and the screen at the end of it, square on to it, the page’s way in)
    expect(home.screen).toMatchObject({ room: 'screen', x: 0 });
    expect(home.screen.z).toBeCloseTo(B.screen.z0 + 0.13, 9);
  });

  it('has the owner’s words on his panels in every room, the directory in the bay and the lobby, each read from inside its room', () => {
    const words = homeCards('home');
    const reads = things.spots.filter((s) => s.kind === 'read');
    expect([...new Set(reads.map((s) => s.room))].sort()).toEqual(['bay', 'cantina', 'gallery', 'garden', 'hall', 'lobby']);
    for (const slot of ['portrait', 'about', 'orrery', 'clock', 'study', 'focus', 'skill0', 'skill1', 'skill2', 'worlds', 'directory']) {
      expect(reads.some((s) => s.slot === slot), slot).toBe(true);
      expect(words[slot]?.card, slot).toBeTruthy();
    }
    for (const s of reads) {
      const b = B[s.room];
      expect(s.x > b.x0 && s.x < b.x1 && s.z > b.z0 && s.z < b.z1, s.id).toBe(true);
      // (stood out from the wall the panel is on, facing it)
      expect(Math.hypot(s.x - s.px, s.z - s.pz), s.id).toBeCloseTo(2.3, 6);
    }
    expect(words.directory.card.links.map((l) => l.href)).toEqual(PAGES.map((u) => u.to));
    expect(reads.filter((s) => s.slot === 'directory').map((s) => s.room).sort()).toEqual(['bay', 'lobby']);
  });

  it('hangs the board of things to do on the lobby’s wall, read from inside the lobby', () => {
    expect(things.board).toMatchObject({ room: 'lobby', yaw: Math.PI / 2 });
    const at = things.spots.find((s) => s.use === 'board');
    expect(at.room).toBe('lobby');
    expect(at.x).toBeGreaterThan(things.board.x);
    expect(at.x).toBeLessThan(B.lobby.x1);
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

  it('shows the six stations as the map has them: a hexagon, turning with the map’s clock (the course’s sheet)', () => {
    const centre = systemOf('home').ring.centre;
    for (const t of [0, 400, 1234.5]) {
      const at = PAGES.map((u) => orreryPlace(worldAt(u.id, t), centre, ORR.ring));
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

  it('has five, each a good row: a course, the regulars, the bar, the postcards, the telescope (his five, less the screen, which is the dock’s way into the page, with the regulars the site adds)', () => {
    expect(things.todo.map((r) => r.id)).toEqual(['course', 'regulars', 'bar', 'postcards', 'scope']);
    expect(checkRows(things.todo)).toEqual([]);
    const regulars = things.todo.find((r) => r.id === 'regulars');
    expect(regulars.need).toBeLessThanOrEqual(regulars.of.length);
    for (const who of regulars.of) expect(home.cast.some((r) => r.who === who && r.line), who).toBe(true);
  });

  it('opens the course and the bar in their sheets, at his console by the orrery and at his bar', () => {
    expect(uses.find((s) => s.use === 'course')).toMatchObject({ room: 'hall', sheet: 'course', verb: 'Set' });
    expect(uses.find((s) => s.use === 'bar')).toMatchObject({ room: 'cantina', sheet: 'bar', verb: 'Order' });
    const at = uses.find((s) => s.use === 'course');
    const [cx, , cz] = toDock([CONSOLE[0], 0, CONSOLE[1]]);
    expect([at.px, at.pz]).toEqual([cx, cz]);
    // (stood before its screen: the way it faces)
    expect(Math.hypot(at.x - cx, at.z - cz)).toBeCloseTo(1.4, 9);
  });

  it('has his telescope to look through, in the gallery, from a step back of its eyepiece', () => {
    const at = uses.find((s) => s.use === 'scope');
    expect(at).toMatchObject({ room: 'gallery', verb: 'Look', sheet: null });
    const [tx, , tz] = toDock([SCOPE.at[0], 0, SCOPE.at[1]]);
    expect([at.px, at.pz]).toEqual([tx, tz]);
    expect(Math.hypot(at.x - tx, at.z - tz)).toBeGreaterThan(1);
    expect(Math.hypot(at.x - tx, at.z - tz)).toBeLessThan(2.2);
    expect(things.todo.find((r) => r.id === 'scope')).toMatchObject({ by: 'use', of: ['scope'] });
  });

  it('lays a postcard from a different world on each of his tables, read from a place you can stand', () => {
    const cards = postcardsOf();
    expect(cards).toHaveLength(POSTCARDS.length);
    expect(new Set(cards.map((c) => c.world)).size).toBe(POSTCARDS.length);
    for (const w of cards.map((c) => c.world)) expect(WORLDS[w], w).toBeTruthy();
    cards.forEach((c, i) => {
      expect([c.x, c.y, c.z]).toEqual(toDock(POSTCARD_AT[i]).slice(0, 3));
      expect(c.y, c.id).toBeGreaterThan(0.4);
      expect(uses.some((s) => s.use === c.id), c.id).toBe(true);
      expect(Math.hypot(c.stand[0] - c.x, c.stand[1] - c.z), c.id).toBeGreaterThan(0.8);
      expect(Math.hypot(c.stand[0] - c.x, c.stand[1] - c.z), c.id).toBeLessThan(1.9);
    });
  });

  it('stands you at every thing to use inside its room and clear of what the walker goes round', () => {
    for (const s of uses) {
      expect(inside(B[s.room], s.x, s.z, 0.4), s.id).toBe(true);
      for (const sol of things.solids.filter((o) => o.room === s.room)) expect(clearOf(sol, s.x, s.z), `${s.id} in ${JSON.stringify(sol)}`).toBe(true);
    }
  });
});
