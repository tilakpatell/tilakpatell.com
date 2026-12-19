import { describe, expect, it } from 'vitest';
import { buildLayout } from '../../../../lib/rooms/layout';
import { UNIVERSES } from '../../universes';
import { homeInteriorOf, homeThingsOf } from '../homePlan';
import { homeCards } from '../homeWords';
import { FOLK, castOf } from '../homeCast';
import { homeDo } from '../homeDo';
import contact, { BOOTH, ENVOYS, LOW_ENVOYS, TUBES, WORLDS, beaconAt, beamTurn, boothsOf, coordsOf, envoyAt, tubesOf } from './contact';
import { lampNow, lampsOf, lightProblems } from '../homeLights';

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
      // (each a thing to use: E there opens the sheet the word is sent from)
      expect(things.spots.some((s) => s.id === `post-use-tube-${h.slot}` && s.kind === 'use' && s.sheet === 'send')).toBe(true);
    }
  });
});

describe('embassy row’s envoys', () => {
  const R = box('row');
  const booths = boothsOf(R);
  const people = castOf(contact, plan, things, { tier: 'high' });

  it('has an envoy a world, each a figure of the folk table, no two the same', () => {
    expect(Object.keys(ENVOYS).sort()).toEqual(WORLDS.map((w) => w.id).sort());
    for (const who of Object.values(ENVOYS)) expect(FOLK[who], who).toBeTruthy();
    expect(new Set(Object.values(ENVOYS)).size).toBe(WORLDS.length);
    for (const b of booths) expect(people.some((p) => p.who === ENVOYS[b.id] && p.room === 'row')).toBe(true);
  });

  it('stands each beside its booth, clear of every booth, the walls and the hall’s door, on the row', () => {
    for (const b of booths) {
      const [x, z] = envoyAt(b, R);
      expect(x > R.x0 + 1.5 && x < R.x1 - 1.5 && z > R.z0 + 1.3 && z < R.z1 - 1.3, b.id).toBe(true);
      for (const o of booths) expect(Math.abs(x - o.x) > BOOTH.d / 2 + 0.3 || Math.abs(z - o.z) > BOOTH.w / 2 + 0.3, `${b.id} by ${o.id}`).toBe(true);
      // (the hall’s door is on the east wall at the hall’s middle, 4 m wide)
      const door = R.z0 + 16 + 8;
      if (b.side === 'e') expect(Math.abs(z - door)).toBeGreaterThan(2.5);
    }
  });

  it('leaves the booth’s card to whoever faces the booth: its envoy is off to one side', () => {
    for (const b of booths) {
      const spot = things.spots.find((s) => s.id === `row-embassy-${b.id}`);
      const [x, z] = envoyAt(b, R);
      const [fx, fz] = [spot.px - spot.x, spot.pz - spot.z];
      const [dx, dz] = [x - spot.x, z - spot.z];
      // (homeCast.js’s FACED: within this cosine you face someone)
      expect((dx * fx + dz * fz) / Math.hypot(dx, dz) / Math.hypot(fx, fz)).toBeLessThan(0.45);
    }
  });

  it('stands every envoy on every level, the lightest among them (a level cuts who is alive, never who is there)', () => {
    const row = castOf(contact, plan, things).filter((p) => p.room === 'row' && Object.values(ENVOYS).includes(p.who));
    expect(row.map((p) => p.who)).toEqual(expect.arrayContaining(LOW_ENVOYS.map((w) => ENVOYS[w])));
    expect(row.length).toBeGreaterThanOrEqual(5);
  });

  it('gives each envoy their world’s coordinates from the map', () => {
    for (const w of WORLDS) {
      const c = coordsOf(w.id);
      expect(c.bearing >= 0 && c.bearing < 360).toBe(true);
      expect(c.text).toMatch(/^bearing \d{3}, mark [+−]\d{2}, range [\d.]+k$/);
      const envoy = people.find((p) => p.who === ENVOYS[w.id]);
      expect(envoy.lines[0]).toContain(c.text);
    }
  });
});

describe('the comms array’s things to do', () => {
  const rows = homeDo.at('contact').rows;
  it('tunes the dish, sends word, takes coordinates and says hello, each with a spot to do it at', () => {
    expect(rows.map((r) => r.id)).toEqual(['tune', 'send', 'coords', 'hello']);
    const uses = new Set(things.spots.filter((s) => s.kind === 'use').map((s) => s.use));
    expect(uses.has('dish') && TUBES.every((c) => uses.has(`tube-${c}`))).toBe(true);
    // (the envoys talked to are the row’s)
    expect(rows.find((r) => r.id === 'coords').of).toEqual(WORLDS.map((w) => ENVOYS[w.id]));
  });

  it('stands the dial’s spot in the listening post, before the wall of scopes', () => {
    const N = box('listen');
    const s = things.spots.find((x) => x.use === 'dish');
    expect(s.room).toBe('listen');
    expect(s.x > N.x0 && s.x < N.x1 && s.z > N.z0 && s.z < N.z1).toBe(true);
    expect(s.pz).toBeLessThan(s.z);
    for (const d of things.solids.filter((x) => x.room === 'listen')) expect(s.x < d.box.x0 - 0.3 || s.x > d.box.x1 + 0.3 || s.z < d.box.z0 - 0.3 || s.z > d.box.z1 + 0.3).toBe(true);
  });
});

describe('the dish’s beacon, a light', () => {
  const H = homeInteriorOf('contact').rooms.find((r) => r.id === 'hall');
  const B = { x0: H.x - H.w / 2, x1: H.x + H.w / 2, z0: H.z - H.d / 2, z1: H.z + H.d / 2 };
  it('comes in through the glass as the beam comes round, and is gone while it points away', () => {
    let on = 0;
    let off = 0;
    for (let t = 0; t < 120; t += 0.05) {
      const b = beaconAt(t, B);
      expect(b.k).toBeGreaterThanOrEqual(0);
      expect(b.k).toBeLessThanOrEqual(1);
      if (Math.abs(beamTurn(t)) > 0.6) expect(b.k).toBe(0);
      if (b.k > 0.5) on++;
      else off++;
      // (from the glass, down onto the hall’s floor, inside the hall)
      expect(b.at[0]).toBeLessThan(B.x1);
      expect(b.to[0]).toBeGreaterThan(B.x0);
      expect(b.to[1]).toBe(0);
    }
    expect(on).toBeGreaterThan(100);
    expect(off).toBeGreaterThan(on);
  });
  it('is one of the hall’s rows, sound, going round on the scene’s clock', () => {
    expect(lightProblems('contact')).toEqual([]);
    const row = lampsOf('contact').find((l) => l.path);
    expect(row.room).toBe('hall');
    expect(row.fitting).toBe(false);
    const seen = new Set(Array.from({ length: 40 }, (_, i) => lampNow(row, i * 0.1).to[2].toFixed(1)));
    expect(seen.size).toBeGreaterThan(3);
  });
});
