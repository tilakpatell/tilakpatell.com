import { describe, expect, it } from 'vitest';
import { buildLayout, validateStation } from '../../../../lib/rooms/layout';
import { createNav, route } from '../../../../lib/rooms/nav';
import { BODY } from '../../../../lib/rooms/walker';
import { kitOf } from '../insideKit';
import { homeInteriorOf, homeThingsOf } from '../homePlan';
import { homeCards } from '../homeWords';
import { castOf } from '../homeCast';
import resume, { ARCHIVE, CASE, archiveOf, bookcasesOf } from './resume';

// The archive’s own rules (Résumé’s inside): big, two decks, the way to the screen as straight and as short as it was.
const plan = homeInteriorOf('resume');
const layout = buildLayout(plan);
const things = homeThingsOf('resume', plan);
const room = (id) => layout.rooms.get(id);
const boxes = Object.fromEntries([...layout.rooms.values()].map((r) => [r.id, r.box]));
const a = archiveOf({ hall: boxes.hall, stacks: boxes.stacks, vault: boxes.vault, print: boxes.print });
const WAS = { w: 16, d: 20 }; // the hall before it was the archive (docs/superpowers/evidence/home-landing-bays/)

describe('the archive', () => {
  it('has a reading room at least twice the floor it had, no deeper than it was, and three wings on the upper deck', () => {
    expect(validateStation(plan)).toEqual([]);
    expect(resume.hall.w * resume.hall.d).toBeGreaterThanOrEqual(2 * WAS.w * WAS.d);
    expect(resume.hall.d).toBeLessThanOrEqual(WAS.d);
    expect([...layout.rooms.keys()]).toEqual(['bay', 'lobby', 'hall', 'screen', 'stacks', 'vault', 'print']);
    for (const id of ['stacks', 'vault', 'print']) expect(room(id).y, id).toBe(ARCHIVE.DECK);
    expect(room('vault').round).toBe(true);
    // (each wing’s door stands on the deck it opens from)
    for (const id of ['hall-stacks', 'stacks-vault', 'hall-print']) expect(layout.doors.get(id).y, id).toBe(ARCHIVE.DECK);
  });

  it('is two decks: galleries over the book walls, a stair up each side that a walker’s step takes', () => {
    expect(layout.floorAt('hall', 0, -18)).toBe(0);
    expect(layout.floorAt('hall', 15.5, -18)).toBe(ARCHIVE.DECK);
    expect(layout.floorAt('hall', -15.5, -18)).toBe(ARCHIVE.DECK);
    expect(a.stairs).toHaveLength(2);
    for (const s of a.stairs) {
      const ys = [0, ...s.treads.map((t) => t.y), s.landing.y];
      for (let i = 1; i < ys.length; i++) {
        expect(ys[i] - ys[i - 1]).toBeGreaterThan(0);
        expect(ys[i] - ys[i - 1]).toBeLessThanOrEqual(BODY.step);
      }
      expect(s.landing.y).toBe(ARCHIVE.DECK);
    }
  });

  it('keeps the way from the lobby’s door to the screen’s straight ahead: nothing stands in the nave', () => {
    const { solids: kit } = kitOf(layout, { seed: plan.seed, family: 'own', tier: 'high' });
    const H = boxes.hall;
    const inNave = (s) => s.room === 'hall' && s.box && s.box.y0 < 1.8 && s.box.x0 < 1.6 && s.box.x1 > -1.6 && s.box.z0 < H.z1 - 0.9 && s.box.z1 > H.z0 + 0.9;
    expect([...kit, ...things.solids].filter(inNave)).toEqual([]);
    // (and the way the paths give is the straight one: from the lobby’s door to where you stand at the screen)
    const nav = createNav(layout);
    const screen = things.spots.find((s) => s.kind === 'page');
    const from = { x: 0, z: -4, room: 'lobby' };
    const way = route(nav, from, { x: screen.x, z: screen.z, room: screen.room }, { solidsOf: (r) => [...kit, ...things.solids].filter((s) => s.room === r) });
    const length = way.reduce((n, p, i) => (i ? n + Math.hypot(p.x - way[i - 1].x, p.z - way[i - 1].z) : 0), 0);
    expect(length).toBeCloseTo(Math.hypot(screen.x - from.x, screen.z - from.z), 1);
  });

  it('stands every bookcase on a floor of its room, clear of the next one', () => {
    const cases = things.props.filter((p) => p.piece === 'resume/bookcase');
    expect(cases.length).toBeGreaterThanOrEqual(40);
    for (const c of cases) expect(layout.floorAt(c.room, c.x, c.z), `${c.room} ${c.x}, ${c.z}`).toBe(c.y);
    for (const run of a.runs) {
      const row = bookcasesOf([run]);
      for (let i = 1; i < row.length; i++) expect(Math.hypot(row[i].x - row[i - 1].x, row[i].z - row[i - 1].z)).toBeCloseTo(CASE.bookcase.w, 6);
    }
  });

  it('rails every open edge of the galleries', () => {
    for (const r of a.rails) {
      const [mx, mz] = [(r.x0 + r.x1) / 2, (r.z0 + r.z1) / 2];
      expect(things.solids.some((s) => s.box && s.box.y0 === r.y && mx >= s.box.x0 && mx <= s.box.x1 && mz >= s.box.z0 && mz <= s.box.z1), `${mx}, ${mz}`).toBe(true);
    }
  });

  it('has words for every exhibit, the owner’s own', () => {
    const words = homeCards('resume');
    for (const s of things.spots.filter((x) => x.kind === 'read')) expect(words[s.slot]?.card?.title, s.slot).toBeTruthy();
    for (const p of things.panels.filter((x) => x.style === 'paper')) expect(words[p.slot]?.panel?.title, p.slot).toBeTruthy();
    expect(things.spots.filter((s) => s.kind === 'read').map((s) => s.slot).sort()).toEqual(['catalogue', 'enquiry', 'globe', 'lectern', 'press', 'roles', 'school', 'skills', 'vault', 'work']);
  });

  it('keeps its regulars on the ground deck, clear of everything, off the nave, and the walker’s round a way it can walk', () => {
    const { solids: kit } = kitOf(layout, { seed: plan.seed, family: 'own', tier: 'high' });
    const solid = [...kit, ...things.solids].filter((s) => s.room === 'hall' && s.box && s.box.y0 < 1.8);
    const folk = castOf(resume, plan, things, { tier: 'high' });
    expect(folk.map((p) => p.who)).toEqual(['quill', 'dumbledore', 'hermione', 'galadriel', 'elrond', 'lupin', 'flitwick', 'astromech']);
    const ground = (x, z) => layout.floorAt('hall', x, z) === 0 && !solid.some((s) => x > s.box.x0 - 0.3 && x < s.box.x1 + 0.3 && z > s.box.z0 - 0.3 && z < s.box.z1 + 0.3);
    for (const p of folk) {
      expect(p.room, p.who).toBe('hall');
      expect(ground(p.x, p.z), p.who).toBe(true);
      expect(Math.abs(p.x), p.who).toBeGreaterThan(1.6);
      for (const s of p.stops ?? []) expect(ground(s.x, s.z), `${p.who}’s round`).toBe(true);
    }
    // (the walker’s round, leg by leg, on the ground: the rooms library’s way, never up a stair)
    const nav = createNav(layout);
    const walker = folk.find((p) => p.does === 'walk');
    for (let i = 0; i < walker.stops.length; i++) {
      const [from, to] = [walker.stops[i], walker.stops[(i + 1) % walker.stops.length]];
      const way = route(nav, from, to, { solidsOf: (r) => [...kit, ...things.solids].filter((s) => s.room === r) });
      expect(way, `leg ${i}`).toBeTruthy();
      for (const q of way) expect(layout.floorAt(q.room, q.x, q.z), `leg ${i}`).toBe(0);
    }
  });
});
