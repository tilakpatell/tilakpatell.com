import { beforeAll, describe, expect, it } from 'vitest';
import { SECTOR } from '../../../lib/space/address.js';
import { SECTOR_EXTRAS, THING_KINDS, UNIVERSE, WONDER_KINDS, fullSector, gargantuanSectors, rowAt, thingRow, universeOf } from '../../expanse/shared/gen';
import { WONDERS } from '../deep';
import { MAW } from '../maw';
import { SIDES } from '../sides';
import { EXTRA_WHAT, HANDMADE, NEED_NEAR, WHAT_OF, WONDER_WHAT, ZONE, nearestOf, systemAt, whereFor, zonesAround } from './zones';

const s = fullSector(UNIVERSE, 1, 0, 0);
const sectors = new Map([[s.id, s]]);
const len = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
// a seeded random, so a run is the same every time
const seeded = (seed = 7) => () => {
  seed = (seed * 16807) % 2147483647;
  return seed / 2147483647;
};
const home = new Map();
beforeAll(() => {
  for (let sx = -1; sx <= 1; sx++) for (let sy = -1; sy <= 1; sy++) for (let sz = -1; sz <= 1; sz++) {
    const x = fullSector(UNIVERSE, sx, sy, sz);
    home.set(x.id, x);
  }
}, 120000);

describe('what is round the ship', () => {
  it('has a row for every kind of thing, wonder and list there is', () => {
    for (const row of THING_KINDS) expect(Object.hasOwn(WHAT_OF, row.kind), row.kind).toBe(true);
    for (const kind of WONDER_KINDS) expect(Object.hasOwn(WONDER_WHAT, kind), kind).toBe(true);
    for (const e of SECTOR_EXTRAS) expect(typeof EXTRA_WHAT[e.list], e.list).toBe('function');
  });
  it('lists every system within reach, with its faction, traffic and hazard, nearest first', () => {
    const p = [s.systems[3].at[0] + 4000, s.systems[3].at[1], s.systems[3].at[2]];
    const zones = zonesAround(sectors, p);
    const want = s.systems.filter((x) => len(x.at, p) - x.reach <= ZONE.near).map((x) => x.id).sort();
    expect(zones.filter((z) => z.what === 'system').map((z) => z.id).sort()).toEqual(want);
    expect(zones.find((z) => z.id === s.systems[3].id)).toMatchObject({ reach: s.systems[3].reach, faction: s.systems[3].faction, traffic: s.systems[3].traffic, hazard: s.systems[3].hazard });
    for (let i = 1; i < zones.length; i++) expect(zones[i].gap).toBeGreaterThanOrEqual(zones[i - 1].gap);
  });
  it('lists the stations and the derelicts near enough, and no more lattice things than its cap', () => {
    const st = s.stations[0];
    const zones = zonesAround(sectors, st.at);
    expect(zones.find((z) => z.id === st.id)).toMatchObject({ what: 'station', system: st.system });
    expect(zones.filter((z) => z.src === 'thing').length).toBeLessThanOrEqual(ZONE.things);
    expect(zones.filter((z) => z.src === 'thing').every((z) => z.what === WHAT_OF[z.row.kind])).toBe(true);
  });
  it('lists the nearest lattice things an event reads, up to its cap', () => {
    const p = s.stations[0].at;
    const t = s.things;
    const all = [];
    for (let i = 0; i < t.count; i++) {
      if (!WHAT_OF[THING_KINDS[t.kind[i]].kind]) continue;
      const at = [0, 1, 2].map((a) => s.origin[a] + t.at[i * 3 + a]);
      const gap = Math.max(0, len(at, p) - t.size[i]);
      if (gap <= ZONE.near) all.push({ i, gap });
    }
    all.sort((a, b) => a.gap - b.gap);
    expect(all.length).toBeGreaterThan(ZONE.things);
    const got = zonesAround(sectors, p).filter((z) => z.src === 'thing');
    expect(got.map((z) => z.id).sort()).toEqual(all.slice(0, ZONE.things).map(({ i }) => thingRow(s, i).id).sort());
  });
  it('lists a legacy wonder by its kind', () => {
    const w = s.wonders.find((x) => WONDER_WHAT[x.kind]) ?? [...home.values()].flatMap((x) => x.wonders).find((x) => WONDER_WHAT[x.kind]);
    expect(zonesAround(home, w.at).find((z) => z.src === 'wonder' && z.row === w)).toMatchObject({ what: WONDER_WHAT[w.kind], reach: w.size, gap: 0 });
  });
  it('knows the Maw for a black hole, in the core', () => {
    expect(HANDMADE.find((z) => z.what === 'blackhole')).toMatchObject({ at: MAW.at, reach: MAW.reach });
    expect(nearestOf(zonesAround(new Map(), MAW.at), 'blackhole', MAW.at)?.at).toEqual(MAW.at);
  });
  it('knows the hand-made nebulae by how far their gas spreads', () => {
    const clouds = WONDERS.filter((w) => w.kind === 'nebula');
    expect(clouds.length).toBeGreaterThan(0);
    for (const w of clouds) {
      expect(HANDMADE.find((z) => z.id === w.id), w.id).toMatchObject({ what: 'nebula', src: 'handmade', at: w.at, reach: w.cloud, name: w.name });
      const inside = [w.at[0] + w.cloud - 10, w.at[1], w.at[2]];
      expect(zonesAround(new Map(), inside).find((z) => z.id === w.id)?.gap, w.id).toBe(0);
    }
  });
  it('says which system holds a point, by its reach and the link past it', () => {
    const sys = s.systems[0];
    const zones = zonesAround(sectors, sys.at);
    expect(systemAt(zones, [sys.at[0] + sys.reach + 2000, sys.at[1], sys.at[2]])?.id).toBe(sys.id);
    expect(systemAt(zones, [sys.at[0] + sys.reach + 99999, sys.at[1], sys.at[2]])).toBeNull();
  });
  it('reads a pocket universe’s own sectors', () => {
    const pocket = fullSector(universeOf('marble'), 1, 0, 0);
    const zones = zonesAround(new Map([[pocket.id, pocket]]), pocket.systems[0].at);
    expect(zones.find((z) => z.what === 'system').name).toBe(pocket.systems[0].name);
  });
  it('tells the director what may happen here', () => {
    const st = s.stations[0];
    const zones = zonesAround(sectors, st.at);
    const ship = { x: st.at[0] + 100, y: st.at[1], z: st.at[2] };
    expect(whereFor({ zones, ship, side: SIDES.starwars }).near).toEqual(expect.arrayContaining(['open', 'station', 'merchant', 'police']));
    expect(whereFor({ zones, ship, side: SIDES.rickmorty }).near).not.toContain('merchant');
    expect(whereFor({ zones, ship, side: SIDES.starwars, docked: true }).near).not.toContain('open');
    expect(whereFor({ zones, ship, side: SIDES.starwars, jumping: true }).near).toContain('jump');
    expect(whereFor({ zones: [], ship, side: SIDES.starwars }).near).not.toContain('station');
    expect(NEED_NEAR.derelict).toBe(4000);
    const cloud = { id: 'n', what: 'nebula', src: 'handmade', at: [0, 0, 0], reach: 500, gap: 0 };
    expect(whereFor({ zones: [cloud], ship: { x: 10, y: 0, z: 0 }, side: SIDES.starwars }).near).toContain('nebula');
    expect(whereFor({ zones: [{ ...cloud, gap: 20 }], ship: { x: 520, y: 0, z: 0 }, side: SIDES.starwars }).near).not.toContain('nebula');
  });
  it('hands withWhere what it takes, and brings a derelict or a black hole only within its need', () => {
    const ship = { x: 0, y: 0, z: 0 };
    expect(whereFor({ zones: [], ship, side: SIDES.starwars, sun: true, station: true, gate: false })).toMatchObject({ sun: true, station: true, gate: false });
    expect(whereFor({ zones: [], ship, side: SIDES.starwars, station: true }).near).not.toContain('open');
    expect(whereFor({ zones: [], ship, side: SIDES.starwars, gate: true }).near).not.toContain('open');
    const wreck = (x) => ({ id: 'd', what: 'derelict', src: 'thing', at: [x, 0, 0], reach: 100, gap: 0 });
    expect(whereFor({ zones: [wreck(NEED_NEAR.derelict + 99)], ship, side: SIDES.starwars }).near).toContain('derelict');
    expect(whereFor({ zones: [wreck(NEED_NEAR.derelict + 101)], ship, side: SIDES.starwars }).near).not.toContain('derelict');
    const hole = (x) => ({ id: 'h', what: 'blackhole', src: 'handmade', at: [x, 0, 0], reach: 750, gap: 0 });
    expect(whereFor({ zones: [hole(750 * NEED_NEAR.blackhole - 1)], ship, side: SIDES.starwars }).near).toContain('blackhole');
    expect(whereFor({ zones: [hole(750 * NEED_NEAR.blackhole + 1)], ship, side: SIDES.starwars }).near).not.toContain('blackhole');
    // (no side: nothing of a side's, and no ship: nothing near, and neither throws)
    expect(whereFor({ zones: [wreck(0)], ship, side: null }).near).toEqual(['open', 'derelict']);
    expect(whereFor({ zones: [wreck(0)], ship: null, side: SIDES.starwars }).near).not.toContain('derelict');
  });
  it('gives a rig its system’s id, though it lies past the system’s reach, puts a mover where it is now, and knows a black hole', () => {
    // (4a's real rows: its rigs sit at a field, 1.2 to 1.4 of the system's reach out on E:1,0)
    const rig = s.extras.rig[0];
    const sys = s.systems.find((x) => x.id === rig.system);
    expect(len(rig.at, sys.at)).toBeGreaterThan(sys.reach);
    expect(zonesAround(sectors, rig.at).find((z) => z.row === rig)).toMatchObject({ what: 'port', src: 'extra', system: rig.system });
    const storm = s.extras.storm[0]; // (on a loop: rowAt moves it)
    expect(zonesAround(sectors, rowAt(storm, 500), { t: 500, rowAt }).find((z) => z.row === storm).at).toEqual(rowAt(storm, 500));
    // (no hole is in the 3 × 3 × 3 round home on main: the nearest is three sectors off)
    const [hx, hy, hz] = gargantuanSectors(UNIVERSE, [0, 0, 0], { form: 'hole' })[0];
    const hs = fullSector(UNIVERSE, hx, hy, hz, { lattice: false });
    const hole = hs.extras.gargantuan[0];
    expect(zonesAround(new Map([[hs.id, hs]]), hole.at).find((z) => z.row === hole)).toMatchObject({ what: 'blackhole', src: 'extra', reach: hole.size });
  });
  it('sweeps only the sectors that come near, and finds a mover that has strayed past its own', () => {
    // (a point at the far side of E:-1,0 from E:1,0: nothing of E:1,0's is within reach)
    const far = [s.origin[0] - 2 * SECTOR, s.origin[1], s.origin[2]];
    expect(zonesAround(sectors, far).filter((z) => z.src !== 'handmade')).toEqual([]);
    // (a storm carried well out past its sector's cube is still found where it is)
    const storm = s.extras.storm[0];
    const out = [s.origin[0] + SECTOR / 2 + 20000, s.origin[1], s.origin[2]];
    const stray = { ...storm, path: { ...storm.path, centre: out, radius: 0 } };
    const moved = { ...s, extras: { ...s.extras, storm: [stray] } };
    expect(zonesAround(new Map([[moved.id, moved]]), [out[0] + 25000, out[1], out[2]], { t: 0, rowAt }).find((z) => z.row === stray)?.at).toEqual(out);
  });
  it('takes any iterable of sectors, and none', () => {
    const p = s.systems[3].at;
    const ids = (zones) => zones.map((z) => z.id);
    expect(ids(zonesAround([s], p))).toEqual(ids(zonesAround(sectors, p)));
    expect(ids(zonesAround(null, p))).toEqual(ids(zonesAround(new Map(), p)));
  });
  it('sweeps 27 sectors in a few milliseconds', () => {
    const rand = seeded(2026);
    const points = Array.from({ length: 20 }, () => [0, 1, 2].map(() => (rand() * 3 - 1.5) * SECTOR));
    for (const p of points) zonesAround(home, p, { t: 500, rowAt }); // (warmed)
    // (the best of three rounds' means: a collection or a busy machine can stall one round)
    const means = [0, 1, 2].map(() => {
      const t0 = performance.now();
      for (const p of points) zonesAround(home, p, { t: 500, rowAt });
      return (performance.now() - t0) / points.length;
    });
    expect(Math.min(...means)).toBeLessThan(2);
  });
});
