import { describe, expect, it } from 'vitest';
import { buildLayout } from '../../../lib/rooms/layout';
import { createNav, route } from '../../../lib/rooms/nav';
import { createBody, stepBody } from '../../../lib/rooms/walker';
import { WALL, piecesOf } from './insideBuild';
import { PILLAR, TALL, kitOf } from './insideKit';
import { HOME_KINDS, SCREEN, homeInteriorOf, homeSpotNear, homeThingsOf, isHome } from './homePlan';
import { HALLS, homeCards } from './homeWords';
import { UNIVERSES } from '../universes';
import { stationOf } from './home';

const HOMES = UNIVERSES.filter((u) => u.kind === 'core').map((u) => u.id);
// (a station on the shared spine, and one whose rooms are all its own: home/index.js’s `plan`)
const SPINE = HOMES.filter((id) => !stationOf(id).plan);
const OWN = HOMES.filter((id) => stationOf(id).plan);
const DT = 1 / 30;
const STEP_OUT = 11; // dockScene.js's
const SHIP_R = 6;
const LIMIT = 2400;

const inBox = (b, x, z, pad = 0) => x >= b.x0 - pad && x <= b.x1 + pad && z >= b.z0 - pad && z <= b.z1 + pad;

describe('the home stations’ insides', () => {
  it('has one for each of the six stations round the sun, and none for anything else', () => {
    expect(HOMES).toHaveLength(6);
    for (const id of HOMES) expect(isHome(id), id).toBe(true);
    expect(homeInteriorOf('starwars')).toBeNull();
    expect(homeThingsOf('nowhere').props).toEqual([]);
  });

  it.each(SPINE)('lays %s on the spine: the bay, the lobby, its own hall and the screen room, each through a door', (id) => {
    const plan = homeInteriorOf(id);
    const layout = buildLayout(plan);
    // (the spine first, in its order; a station’s own wings after it: home/index.test.js)
    expect([...layout.rooms.keys()].slice(0, 4)).toEqual(['bay', 'lobby', 'hall', 'screen']);
    expect([...layout.doors.keys()].slice(0, 3)).toEqual(['bay-lobby', 'lobby-hall', 'hall-screen']);
    expect(plan.kinds).toContain(layout.rooms.get('hall').kind);
    expect(plan.kinds.slice(0, HOME_KINDS.length)).toEqual([...HOME_KINDS]);
    expect(layout.rooms.get('hall').name).toBe(HALLS[id].name);
    expect(plan.home).toBe(id);
  });

  it.each(HOMES)('puts everything of %s in its own room, and gives every exhibit its words', (id) => {
    const layout = buildLayout(homeInteriorOf(id));
    const { props, panels, spots } = homeThingsOf(id, homeInteriorOf(id));
    const words = homeCards(id);
    for (const p of [...props, ...panels]) {
      const r = layout.rooms.get(p.room);
      expect(inBox(r.box, p.x, p.z), `${id} ${p.piece ?? p.id}`).toBe(true);
    }
    for (const p of panels) if (!['sign', 'way', 'screen', 'floor'].includes(p.style) || p.slot === 'timeline') expect(words[p.slot]?.panel, `${id} ${p.id}`).toBeTruthy();
    for (const s of spots) if (s.kind === 'read') expect(words[s.slot]?.card, `${id} ${s.id}`).toBeTruthy();
    expect(spots.filter((s) => s.kind === 'page')).toHaveLength(1);
    if (SPINE.includes(id)) expect(spots.filter((s) => s.kind === 'read').length).toBeGreaterThanOrEqual(3);
  });

  it.each(HOMES)('lets you walk %s from beside the ship to every exhibit and to the screen', (id) => {
    const plan = homeInteriorOf(id);
    const layout = buildLayout(plan);
    const { solids: kit } = kitOf(layout, { seed: plan.seed, family: 'own', tier: 'high' });
    const things = homeThingsOf(id, plan);
    const pad = piecesOf(layout).pad;
    const all = [{ room: 'bay', circle: { x: pad.x, z: pad.z, r: SHIP_R, y0: 0, y1: 8 } }, ...kit, ...things.solids];
    const nav = createNav(layout);
    const solidsOf = (room) => all.filter((s) => s.room === room);
    const from = { x: pad.x + STEP_OUT, z: pad.z };
    const missed = [];
    for (const spot of things.spots) {
      const body = createBody({ x: from.x, y: 0, z: from.z, room: layout.roomAt(from.x, 0, from.z) });
      const way = route(nav, { ...from, room: body.room }, { x: spot.x, z: spot.z, room: spot.room }, { solidsOf });
      if (!way) {
        missed.push(`${spot.id}: no way`);
        continue;
      }
      let i = 0;
      for (let n = 0; i < way.length && n < LIMIT; n++) {
        const p = way[i];
        const d = Math.hypot(p.x - body.x, p.z - body.z);
        if (d < 0.35) {
          i += 1;
          continue;
        }
        stepBody(body, { dir: { x: (p.x - body.x) / d, z: (p.z - body.z) / d }, run: true, jump: false }, DT, { layout, open: () => true, solids: all });
      }
      if (Math.hypot(body.x - spot.x, body.z - spot.z) > spot.reach) missed.push(`${spot.id}: stopped at ${body.x.toFixed(1)}, ${body.z.toFixed(1)}`);
      // (and, stood there facing it, it’s the one you’re at)
      const yaw = Math.atan2(-(spot.px - body.x), -(spot.pz - body.z));
      if (homeSpotNear(things.spots, { x: body.x, z: body.z, yaw })?.id !== spot.id && spot.kind === 'page') missed.push(`${spot.id}: not found stood at it`);
    }
    expect(missed).toEqual([]);
  });

  it('puts the screen on the screen room’s far wall, the size of a wall, where you stand in front of it', () => {
    for (const id of SPINE) {
      const plan = homeInteriorOf(id);
      const layout = buildLayout(plan);
      const { panels, spots } = homeThingsOf(id, plan);
      const screen = panels.find((p) => p.style === 'screen');
      const room = layout.rooms.get('screen');
      // (the screen room is tall enough for ribs: the screen stands clear of their faces, insideKit.js's PILLAR)
      expect(screen.z).toBeCloseTo(room.box.z0 + WALL + PILLAR.d + 0.06);
      expect(screen.w / screen.h).toBeCloseTo(16 / 10);
      expect(screen.y + screen.h / 2).toBeLessThan(room.h);
      const at = spots.find((s) => s.kind === 'page');
      expect(at.z - screen.z).toBeCloseTo(SCREEN.stand);
    }
  });

  it('puts a directory of the site’s pages in every lobby, read there, each page a step away (the design’s part G, 5)', () => {
    const pages = UNIVERSES.filter((u) => u.kind === 'core');
    for (const id of SPINE) {
      const { panels, spots } = homeThingsOf(id);
      const at = panels.filter((p) => p.slot === 'directory');
      expect(at, id).toHaveLength(1);
      expect(at[0].room, id).toBe('lobby');
      expect(spots.some((s) => s.kind === 'read' && s.slot === 'directory' && s.room === 'lobby'), id).toBe(true);
      const words = homeCards(id).directory;
      expect(words.panel.title, id).toBe('Directory');
      expect(words.card.links.map((l) => l.href), id).toEqual(pages.map((u) => u.to));
    }
  });

  it('lays a station with a plan of its own as its own rooms alone, the spine’s things not hung in them', () => {
    expect(OWN).toEqual(['home', 'experience', 'projects']);
    const ROOMS_OF = { experience: ['bay', 'lobby', 'hall', 'rotunda', 'instruments', 'screen'], home: ['bay', 'lobby', 'hall', 'cantina', 'garden', 'gallery', 'screen'], projects: ['bay', 'prom', 'bayA', 'bayB', 'bayC', 'bayD', 'deck'] };
    for (const id of OWN) {
      const plan = homeInteriorOf(id);
      const layout = buildLayout(plan);
      expect([...layout.rooms.keys()]).toEqual(ROOMS_OF[id]);
      expect([...layout.doors.values()].every((d) => d.kind === 'arch')).toBe(true);
      expect(plan.kinds.slice(0, HOME_KINDS.length)).toEqual([...HOME_KINDS]);
      expect(plan.home).toBe(id);
      // (the ship on its pad in the bay, and the bay’s open side at its +z, where the dock’s mouth is)
      const pad = plan.starts.rebel;
      expect(layout.roomAt(pad.x, 0, pad.z)).toBe('bay');
      const { panels, props, spots, guide, board } = homeThingsOf(id, plan);
      expect(props).toEqual([]);
      expect(guide).toEqual([]);
      // (a board of things to do only where the station has them, where it says: Home’s and Experience’s in its lobby)
      if (id !== 'projects') expect(board).toMatchObject({ room: 'lobby' });
      else expect(board).toBeNull();
      expect(panels.map((p) => p.style)).toEqual(['screen']);
      // (its way into its page: stood before its screen, in a room of its own)
      const page = spots.find((s) => s.kind === 'page');
      expect(layout.roomAt(page.x, 0, page.z)).toBe(panels[0].room);
      expect(page.z - panels[0].z).toBeCloseTo(SCREEN.stand);
    }
  });

  it('finds the spot you are at and facing, not one behind you', () => {
    const spots = [{ id: 'a', x: 0, z: 0, px: 0, pz: -2, reach: 2 }];
    expect(homeSpotNear(spots, { x: 0, z: 0.5, yaw: 0 })?.id).toBe('a'); // (facing −z: toward it)
    expect(homeSpotNear(spots, { x: 0, z: 0.5, yaw: Math.PI })).toBeNull(); // (turned away)
    expect(homeSpotNear(spots, { x: 0, z: 3, yaw: 0 })).toBeNull(); // (too far)
  });
});

describe('the home stations’ panels and the kit’s ribs', () => {
  it('stands every wall panel and prop in a room tall enough for ribs clear of their faces', () => {
    const face = WALL + PILLAR.d;
    // (a station that stages its own rooms has no kit, so no ribs)
    for (const id of SPINE) {
      const plan = homeInteriorOf(id);
      const layout = buildLayout(plan);
      const { panels, props } = homeThingsOf(id, plan);
      for (const p of [...panels.filter((x) => x.style !== 'floor' && x.style !== 'badge' && x.style !== 'plaque'), ...props]) {
        const room = layout.rooms.get(p.room);
        if (room.h <= TALL) continue;
        const b = room.box;
        // (from the nearest wall, along the way it faces; a thing standing free is far from every wall)
        const off = Math.min(p.z - b.z0, b.z1 - p.z, p.x - b.x0, b.x1 - p.x);
        expect(off, `${id} ${p.id ?? p.piece}`).toBeGreaterThan(face);
      }
    }
  });
});
