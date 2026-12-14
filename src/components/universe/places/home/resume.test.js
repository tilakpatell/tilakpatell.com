import { describe, expect, it } from 'vitest';
import { buildLayout, validateStation } from '../../../../lib/rooms/layout';
import { createNav, route } from '../../../../lib/rooms/nav';
import { BODY } from '../../../../lib/rooms/walker';
import { kitOf } from '../insideKit';
import { homeInteriorOf, homeThingsOf } from '../homePlan';
import { homeCards } from '../homeWords';
import { castOf } from '../homeCast';
import { checkRows } from '../homeDo';
import resume, { ARCHIVE, ASKS, CASE, RELIQUARY, SECTIONS, VAULT_FLAG, archiveOf, bookcasesOf, sealsOf, trailOf } from './resume';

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
    expect(things.spots.filter((s) => s.kind === 'read').map((s) => s.slot).sort()).toEqual(['catalogue', 'directory', 'enquiry', 'globe', 'lectern', 'press', 'roles', 'school', 'skills', 'vault', 'work']);
  });

  it('keeps its regulars on a floor of their room, clear of everything, off the nave, and the walker’s round a way it can walk', () => {
    const { solids: kit } = kitOf(layout, { seed: plan.seed, family: 'own', tier: 'high' });
    const folk = castOf(resume, plan, things, { tier: 'high' });
    expect(folk.map((p) => p.who)).toEqual(['quill', 'dumbledore', 'hermione', 'galadriel', 'elrond', 'lupin', 'flitwick', 'astromech', 'legolas', 'harry', 'mousedroid', 'mcgonagall', 'gonk']);
    const clear = (room, x, z, y) => layout.floorAt(room, x, z) === y && ![...kit, ...things.solids].some((s) => s.room === room && s.box && s.box.y0 < y + 1.8 && s.box.y1 > y + 0.1 && x > s.box.x0 - 0.3 && x < s.box.x1 + 0.3 && z > s.box.z0 - 0.3 && z < s.box.z1 + 0.3);
    const ground = (x, z) => clear('hall', x, z, 0);
    for (const p of folk) {
      expect(clear(p.room, p.x, p.z, p.y), p.who).toBe(true);
      if (p.room === 'hall') expect(Math.abs(p.x), p.who).toBeGreaterThan(1.6);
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

  it('has three things to do, each done where it can be: the archivist’s way, the four seals, the print', () => {
    expect(checkRows(things.todo)).toEqual([]);
    expect(things.todo.map((r) => r.id)).toEqual(['ask', 'seals', 'print']);
    const uses = things.spots.filter((s) => s.kind === 'use');
    // (every question leads to an exhibit that is there, and the way to it can be walked from the desk)
    const { solids: kit } = kitOf(layout, { seed: plan.seed, family: 'own', tier: 'high' });
    const nav = createNav(layout);
    const ask = uses.find((s) => s.use === 'ask');
    expect(ask.room).toBe('hall');
    for (const q of ASKS) {
      const to = things.spots.find((s) => s.id === q.to);
      expect(to, q.to).toBeTruthy();
      const way = route(nav, { x: ask.x, z: ask.z, room: ask.room }, { x: to.x, z: to.z, room: to.room }, { solidsOf: (r) => [...kit, ...things.solids].filter((s) => s.room === r) });
      expect(way, q.to).toBeTruthy();
    }
    // (a seal a section, each a deck up, each stood at from a floor of its room)
    const seals = sealsOf(boxes, boxes.hall, things.props.find((x) => x.piece === 'resume/desk' && x.room === 'stacks'));
    expect(seals.map((x) => x.section)).toEqual(SECTIONS);
    expect(things.todo.find((r) => r.id === 'seals').of).toEqual(seals.map((x) => x.id));
    for (const x of seals) {
      const spot = uses.find((s) => s.use === x.id);
      expect(spot, x.id).toBeTruthy();
      expect(layout.floorAt(spot.room, spot.x, spot.z), x.id).toBe(ARCHIVE.DECK);
      expect(x.y).toBeGreaterThan(ARCHIVE.DECK);
    }
    // (the press prints it: its sheet)
    expect(uses.find((s) => s.use === 'print').sheet).toBe('press');
    // (no use spot is where someone stands)
    const folk = castOf(resume, plan, things, { tier: 'high' });
    for (const s of uses) for (const p of folk) if (p.room === s.room) expect(Math.hypot(p.x - s.x, p.z - s.z), `${s.use} and ${p.who}`).toBeGreaterThan(1);
  });

  it('lays the archivist’s trail along the way, a mark a step, none at your feet', () => {
    const way = [{ x: 0, z: 0, room: 'hall' }, { x: 4, z: 0, room: 'hall' }, { x: 4, z: 3, room: 'stacks' }];
    const marks = trailOf(way, 1);
    expect(marks.length).toBe(7);
    expect(marks[0]).toMatchObject({ x: 1, z: 0, room: 'hall' });
    expect(marks.at(-1)).toMatchObject({ x: 4, z: 3, room: 'stacks' });
    for (let i = 1; i < marks.length; i++) expect(Math.hypot(marks[i].x - marks[i - 1].x, marks[i].z - marks[i - 1].z)).toBeCloseTo(1, 5);
    expect(trailOf([{ x: 0, z: 0, room: 'hall' }], 1)).toEqual([]);
    expect(trailOf(null, 1)).toEqual([]);
  });

  it('keeps the vault shut until the four seals are in: its door locked by their flag', () => {
    expect(layout.doors.get('stacks-vault').lock).toBe(`flag:${VAULT_FLAG}`);
    for (const id of ['hall-stacks', 'hall-print']) expect(layout.doors.get(id).lock, id).toBeUndefined();
  });

  it('asks the archivist from across the desk, facing him; reads the desk’s card from its corner', () => {
    const folk = castOf(resume, plan, things, { tier: 'high' });
    const quill = folk.find((p) => p.who === 'quill');
    const ask = things.spots.find((s) => s.kind === 'use' && s.use === 'ask');
    // (facing him: what the spot looks at is on the line from where you stand to him)
    const [ux, uz] = [quill.x - ask.x, quill.z - ask.z];
    const [vx, vz] = [ask.px - ask.x, ask.pz - ask.z];
    expect((ux * vx + uz * vz) / (Math.hypot(ux, uz) * Math.hypot(vx, vz))).toBeGreaterThan(0.99);
    const card = things.spots.find((s) => s.kind === 'read' && s.slot === 'enquiry');
    expect(Math.hypot(card.x - ask.x, card.z - ask.z)).toBeGreaterThan(1.2);
  });

  it('leaves the case in the vault to the scene to draw, its glass its own; its box and its card stay', () => {
    expect(things.props.some((p) => p.piece === 'resume/reliquary')).toBe(false);
    const V = boxes.vault;
    const [vx, vz] = [(V.x0 + V.x1) / 2, (V.z0 + V.z1) / 2];
    expect(things.solids.some((s) => s.room === 'vault' && s.box && s.box.x0 < vx && s.box.x1 > vx && s.box.z0 < vz && s.box.z1 > vz)).toBe(true);
    expect(things.spots.some((s) => s.slot === 'vault')).toBe(true);
    expect(RELIQUARY.glass).toBeGreaterThan(0.4);
    expect(RELIQUARY.glass).toBeLessThan(0.7);
  });

  it('stands someone on the floor of the deck they are put on: the ground, a gallery, a wing a deck up', () => {
    const H = boxes.hall;
    const S = boxes.stacks;
    const rows = [
      { who: 'gandalf', at: [0, (H.z0 + H.z1) / 2] },
      { who: 'legolas', at: [-15.5, (H.z0 + H.z1) / 2 + 2] },
      { who: 'bilbo', room: 'stacks', at: [(S.x0 + S.x1) / 2, (S.z0 + S.z1) / 2] },
    ];
    const folk = castOf({ ...resume, cast: rows }, plan, things, { tier: 'high' });
    expect(folk.map((p) => [p.who, p.y])).toEqual([['gandalf', 0], ['legolas', ARCHIVE.DECK], ['bilbo', ARCHIVE.DECK]]);
  });
});
