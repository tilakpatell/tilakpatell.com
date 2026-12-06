// The forest worlds' and Yavin 4's own rules (forest.js, yavin.js,
// deathstar2.js), beside sites.test.js's and validity.test.js's for every
// world: what the audit of 2026-12-06 found and set right, held.
import { describe, expect, it } from 'vitest';
import { siteOf } from '.';
import { heightFor } from './validity';
import { ASSAULTS } from '../missions/assaults';
import { missionOf } from '../missions';
import { DEATHSTAR_ZONE } from './deathstar2';

const near = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const placeOf = (site, id) => site.places.find((p) => p.id === id);
const thingOf = (site, place, kind) => site.things_all.find((t) => t.place === place && t.kind === kind);
const stepsOf = (site, id) => site.quests.find((q) => q.id === id).steps;

describe('Endor on the game’s ground', () => {
  const site = siteOf('endor');
  // (Endor_01's heightmap is the game's only east of x = 46: the pack's edge
  // carried west meets itself in a wall at x = −83, from z = −170 to 310)
  it('has the seam in the heightmap inside a pad, where the ground is the pad’s height', () => {
    const pads = site.ground.flats.filter((f) => f.r >= 200);
    expect(pads.length).toBeGreaterThan(0);
    for (let z = -170; z <= 310; z += 10) expect(pads.some((f) => near(f.at, [-83, z]) <= f.r), `z ${z}`).toBe(true);
  });
  it('says the height of every place that stands on a pad (a flat left to find its own takes the heightmap’s under it)', () => {
    const pads = site.ground.flats.filter((f) => f.r >= 200);
    for (const p of site.places.filter((q) => q.flat && pads.some((f) => near(f.at, q.at) <= f.r))) {
      expect(typeof p.flat.h, p.id).toBe('number');
      // (within the pads' own swing, so no place is a pit or a table on one)
      expect(Math.abs(p.flat.h), p.id).toBeLessThan(10);
    }
    expect(site.places.filter((q) => pads.some((f) => near(f.at, q.at) <= f.r)).map((p) => p.id).sort()).toEqual(['nettrap', 'pyre', 'village']);
  });
  it('keeps the pads off the game’s own ground and the landing', () => {
    for (const f of site.ground.flats.filter((g) => g.h != null && g.at[0] < -100)) expect(f.at[0] + f.r + (f.edge ?? 0), `${f.at}`).toBeLessThan(-10);
  });
  it('stands the dish, the platform and the shuttle on the generator’s flat', () => {
    const g = placeOf(site, 'generator');
    const pad = thingOf(site, 'generator', 'pad');
    const dish = thingOf(site, 'generator', 'shieldgen');
    expect(near(pad.at, g.at) + pad.opts.r).toBeLessThanOrEqual(g.flat.r);
    expect(near(dish.at, g.at) + dish.solid.r).toBeLessThanOrEqual(g.flat.r);
    // (and the two apart: the shuttle's wings clear of the dish)
    expect(near(pad.at, dish.at)).toBeGreaterThan(pad.opts.r + dish.solid.r);
  });
  it('boards the Death Star’s shuttle at the shuttle', () => {
    const lambda = thingOf(site, 'generator', 'lambda');
    expect(near(DEATHSTAR_ZONE.door.at, lambda.at)).toBeLessThan(DEATHSTAR_ZONE.door.r);
    expect(site.zones.find((z) => z.id === DEATHSTAR_ZONE.id).door.at).toEqual(DEATHSTAR_ZONE.door.at);
  });
  it('sends each quest to the place its words name', () => {
    const at = (id) => placeOf(site, id).at;
    const pad = thingOf(site, 'generator', 'pad').at;
    const camp = stepsOf(site, 'scoutcamp');
    expect(camp[0].at).toEqual(at('scoutcamp'));
    expect(near(camp[1].spawn.at, at('scoutcamp'))).toBeLessThan(10);
    expect(camp[2].at).toEqual(at('scoutcamp'));
    const war = stepsOf(site, 'ewokwar');
    for (const s of war[0].spots) expect(near(s, at('logtrap'))).toBeLessThan(30);
    expect(near(war[1].at, at('generator'))).toBeLessThan(placeOf(site, 'generator').r);
    expect(war[3].at).toEqual(at('logtrap'));
    expect(war[4].at).toEqual(at('logtrap'));
    const codes = stepsOf(site, 'tydirium');
    expect(near(codes[0].at, pad)).toBeLessThan(4);
    for (const s of codes[1].spawn) expect(near(s.at, pad)).toBeLessThan(12);
    expect(near(codes[2].at, pad)).toBeLessThan(4);
    const chase = stepsOf(site, 'bikechase');
    expect(near(chase[1].gates[0], at('scoutcamp'))).toBeLessThan(60);
    expect(near(chase[1].gates.at(-1), at('bunker'))).toBeLessThan(30);
  });
  it('has a bike at the scouts’ camp, and the scout who sends you after them', () => {
    const camp = placeOf(site, 'scoutcamp').at;
    expect(site.rides.filter((r) => r.kind === 'speederbike' && near(r.at, camp) < 20).length).toBeGreaterThanOrEqual(2);
    expect(near(site.life.find((l) => l.id === 'scout').at, camp)).toBeLessThan(20);
  });
  it('holds the battle’s posts and the chase’s start at the places they are named for', () => {
    const posts = ASSAULTS.endor.posts;
    for (const id of ['village', 'scoutcamp', 'logtrap', 'bunker', 'generator']) expect(posts.find((p) => p.id === id).at, id).toEqual(placeOf(site, id).at);
    expect(near(posts.find((p) => p.id === 'platform').at, thingOf(site, 'generator', 'pad').at)).toBeLessThan(4);
    const chase = missionOf('endor', 'chase');
    expect(chase.waypoints[0]).toEqual(placeOf(site, 'scoutcamp').at);
    expect(near(chase.start, placeOf(site, 'scoutcamp').at)).toBeLessThan(20);
  });
  it('walks the bunker’s guard in front of its door, not up the cutting’s banks', () => {
    // (the game's door is at the bunker place; its cutting's floor is 16 m wide, x 240 to 256)
    const beat = site.life.find((l) => l.kind === 'scouttrooper' && l.path && near(l.path[0], placeOf(site, 'bunker').at) < 30);
    for (const [x] of beat.path) expect(x).toBeGreaterThanOrEqual(240);
    for (const [x] of beat.path) expect(x).toBeLessThanOrEqual(252);
  });
});

describe('Kashyyyk on the game’s ground', () => {
  const site = siteOf('kashyyyk');
  // (the game's shore at Kachirho is the map's x = 34: west of it is surf.
  // The site's island had it 40 m further out.)
  const SHORE_X = 34;
  it('stands Kachirho’s fire, stores and people up the shore from the surf', () => {
    const k = placeOf(site, 'kachirho');
    for (const t of site.things_all.filter((x) => x.place === 'kachirho' && !x.game)) expect(t.at[0], t.kind).toBeGreaterThan(SHORE_X + 10);
    for (const l of site.life.filter((x) => x.at && near(x.at, k.at) < 60)) expect(l.at[0] - (l.spread ?? 0), l.name ?? l.kind).toBeGreaterThan(SHORE_X);
  });
  it('keeps Kachirho’s fire and stores clear of the flight’s tree', () => {
    const k = placeOf(site, 'kachirho');
    // (props/forest.js's kachirho: 24 m at the foot)
    for (const t of site.things_all.filter((x) => x.place === 'kachirho' && !x.game)) expect(near(t.at, k.at), t.kind).toBeGreaterThan(24);
  });
  it('has the escape pod’s parts and Chewbacca on the pod’s own flat', () => {
    const pod = placeOf(site, 'pod');
    const steps = stepsOf(site, 'escapepod');
    for (const s of steps[0].spots) expect(near(s, pod.at)).toBeLessThan(pod.flat.r + 4);
    expect(steps[1].at).toEqual(pod.at);
    expect(near(site.life.find((l) => l.name === 'Chewbacca').at, pod.at)).toBeLessThan(pod.flat.r);
  });
});

describe('Yavin 4’s river', () => {
  const site = siteOf('yavin');
  const h = heightFor(site);
  const level = site.water.level;
  const fall = ([x, z], d = 3) => Math.max(...[[d, 0], [-d, 0], [0, d], [0, -d]].map(([dx, dz]) => Math.abs(h(x + dx, z + dz) - h(x, z))));
  it('lays its drift logs on the bank’s shelf, not down the channel’s side', () => {
    const logs = site.things_all.filter((t) => t.place === 'river' && t.kind === 'log');
    expect(logs.length).toBe(2);
    // (one on the shelf whole; one run aground, its middle still on it)
    for (const l of logs) expect(h(...l.at), `${l.at}`).toBeGreaterThan(level + 0.2);
    expect(Math.min(...logs.map((l) => fall(l.at)))).toBeLessThan(0.3);
  });
  it('stands the scouts who draw from it on level ground over the water', () => {
    const scouts = site.life.find((l) => l.name === 'Rebel scout');
    expect(h(...scouts.at)).toBeGreaterThan(level + 0.4);
    expect(fall(scouts.at, scouts.spread)).toBeLessThan(0.5);
  });
});

describe('Dagobah’s floor', () => {
  const site = siteOf('dagobah');
  it('is grown over near the landing: low cover close set, casting no shadow of its own', () => {
    const close = site.scatter.filter((s) => s.within?.[1] <= 90 && s.solid === false && ['reeds', 'fungus', 'fern'].includes(s.kind));
    expect(close.reduce((n, s) => n + s.n, 0)).toBeGreaterThanOrEqual(700);
    for (const s of close) expect(s.shadow, s.kind).toBe(false);
  });
});

describe('Dagobah’s great trees, stood one by one', () => {
  const site = siteOf('dagobah');
  it('are solid over their trunks, not their crowns', () => {
    const trees = site.things_all.filter((t) => t.kind === 'dagocypress' || t.kind === 'dagoroots');
    expect(trees.length).toBeGreaterThan(20);
    for (const t of trees) expect(t.solid?.r, `${t.kind} ${t.at}`).toBeLessThanOrEqual(t.kind === 'dagoroots' ? 0.7 : 2.3);
    // (its crown is some 12 m across: anything near that is the wall it was)
  });
});
