import { describe, expect, it } from 'vitest';
import { buildLayout } from '../../../../lib/rooms/layout';
import { UNIVERSES } from '../../universes';
import { homeInteriorOf, homeThingsOf } from '../homePlan';
import { homeCards } from '../homeWords';
import contact, { BOOTH, TUBES, WORLDS, boothsOf, tubesOf } from './contact';

const plan = homeInteriorOf('contact');
const layout = buildLayout(plan);
const box = (id) => layout.rooms.get(id).box;
const things = homeThingsOf('contact', plan);
const words = homeCards('contact');

describe('the comms array’s plan', () => {
  it('has a control room at least twice the old comms room’s floor, no deeper than it was, and five wings', () => {
    expect(contact.hall.w * contact.hall.d).toBeGreaterThanOrEqual(2 * 16 * 16);
    // (the walk from the ship to the screen is the spine’s: as long as the hall is deep)
    expect(contact.hall.d).toBeLessThanOrEqual(16);
    expect([...layout.rooms.keys()].slice(4)).toEqual(['row', 'lounge', 'post', 'listen', 'deck']);
  });

  it('keeps the aisle from the lobby’s door to the screen room’s clear of everything', () => {
    const H = box('hall');
    for (const s of things.solids) if (s.room === 'hall') expect(s.box.x0 >= 2.5 || s.box.x1 <= -2.5, JSON.stringify(s.box)).toBe(true);
    expect(H.z1 - H.z0).toBe(contact.hall.d);
  });

  it('gives the hall’s east wall, the deck’s north and east and nothing else to space', () => {
    // (a window is a wall of a space kind’s room with no room behind it: every other side of the hall has a wing)
    const H = box('hall');
    const behind = (x, z) => layout.roomAt(x, 1, z);
    for (let x = H.x0 + 1; x < H.x1; x += 2) {
      expect(behind(x, H.z0 - 0.5), `north of the hall at ${x}`).toBeTruthy();
      expect(behind(x, H.z1 + 0.5), `south of the hall at ${x}`).toBeTruthy();
    }
    for (let z = H.z0 + 1; z < H.z1; z += 2) {
      expect(behind(H.x0 - 0.5, z)).toBe('row');
      expect(behind(H.x1 + 0.5, z)).toBeNull();
    }
  });
});

describe('embassy row', () => {
  const R = box('row');
  const booths = boothsOf(R);

  it('has a booth for every world on the map, each once, in the map’s order', () => {
    expect(WORLDS.map((w) => w.id)).toEqual(UNIVERSES.filter((u) => u.kind === 'fandom').map((u) => u.id));
    expect(booths.map((b) => b.id)).toEqual(WORLDS.map((w) => w.id));
  });

  it('stands each against a wall inside the row, facing into it, clear of its neighbours and of the hall’s door', () => {
    const door = layout.doors.get('hall-row');
    booths.forEach((b, i) => {
      expect(b.x - BOOTH.d / 2).toBeGreaterThan(R.x0);
      expect(b.x + BOOTH.d / 2).toBeLessThan(R.x1);
      expect(b.z - BOOTH.w / 2).toBeGreaterThan(R.z0);
      expect(b.z + BOOTH.w / 2).toBeLessThan(R.z1);
      expect(Math.sign(Math.sin(b.yaw))).toBe(b.side === 'w' ? 1 : -1);
      if (b.side === 'e') expect(Math.abs(b.z - door.z) - BOOTH.w / 2, b.id).toBeGreaterThan(door.w / 2 + 1.5);
      for (const o of booths.slice(i + 1)) if (o.side === b.side) expect(Math.abs(o.z - b.z), `${b.id} and ${o.id}`).toBeGreaterThan(BOOTH.w + 0.8);
    });
  });

  it('gives every booth its sign, its words and a place to read them', () => {
    for (const w of WORLDS) {
      const slot = `embassy-${w.id}`;
      const u = UNIVERSES.find((x) => x.id === w.id);
      expect(words[slot].panel.title).toBe(u.label);
      expect(words[slot].card.links[0]).toMatchObject({ href: u.to, page: true });
      expect(things.panels.some((p) => p.id === `row-${slot}`)).toBe(true);
      expect(things.spots.some((s) => s.id === `row-${slot}` && s.kind === 'read')).toBe(true);
    }
  });
});

describe('the post room’s tubes', () => {
  it('are one a channel, against its north wall, each with its channel’s own words', () => {
    const P = box('post');
    const heads = tubesOf(P);
    expect(heads.map((h) => h.slot)).toEqual([...TUBES]);
    for (const h of heads) {
      expect(h.x).toBeGreaterThan(P.x0 + 1);
      expect(h.x).toBeLessThan(P.x1 - 1);
      expect(h.z - P.z0).toBeLessThan(2);
      expect(words[h.slot].card.links.length).toBeGreaterThan(0);
      expect(things.spots.some((s) => s.id === `post-${h.slot}`)).toBe(true);
    }
  });
});
