import { beforeAll, describe, expect, it } from 'vitest';
import { KINDS, THING_BASE, UNIVERSE, fullSector, gargantuanSectors, nearestOfKind, orbitAt, withMoons } from '../../expanse/shared/gen';
import { parseSpaceId, sectorCentre, sectorKey } from '../../../lib/space/address';
import { resolvePlace } from '../places/resolve';
import { THING_CARDS } from '../places/cards';
import { CHARTED, chartRow, generatedMarks, markPriority } from '../chart/generated';
import { KNOWN } from './known';
import { SPARE_CHARTS, chartOf, chartPlaces } from './pick';

const len = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const no = (id) => parseSpaceId(id);
// lane 3's cards that carry no chart (lane 4a's rogue card has its own): chartOf's spares stand for them
const UNCHARTED = ['rock', 'ice', 'derelict', 'nebula', 'pulsar'];
const FORMS = ['hole', 'arc', 'hulk', 'giant', 'dyson'];
const mid = sectorCentre(1, 0, 0);
let sectors;
let withHole;
let giantKey; // the sector gargantuanSectors gave
let byKind; // kind → { ss, found }: sectors holding a row of it, and that row
// (a gargantuan of the test's own, so the rule holds whichever sector has the real one)
const hole = { id: 'E:1,0:w3', kind: 'hole', gargantuan: true, name: 'Test hole', at: [mid[0] + 150000, mid[1], mid[2]], size: 9000 };
const big = (ss) => [...ss.values()].flatMap((s) => Object.values(s.extras ?? {}).flat()).filter((r) => r.gargantuan);

// ss with one real row's kind changed, its sector and that list copied and nothing else
function forced(ss, key, list, i, kind) {
  const s = ss.get(key);
  const copy = { ...s };
  if (list === 'wonders') copy.wonders = s.wonders.map((r, j) => (j === i ? { ...r, kind } : r));
  else copy.extras = { ...s.extras, [list]: s.extras[list].map((r, j) => (j === i ? { ...r, kind } : r)) };
  return new Map([...ss, [key, copy]]);
}

// ss itself when it holds a row of the kind; else a real row made one: a
// gargantuan form from the gargantuan sector's w3, a legacy nebula from the
// first legacy wonder, any other kind from a row of another kind of the same
// catalogue entry, which lane 4a keeps in the same list. A kind none of these
// reaches is left as it is, and the test fails on it by name.
function withKind(ss, kind) {
  if (nearestOfKind(ss.values(), kind, mid, 0)) return ss;
  if (FORMS.includes(kind)) {
    const rows = ss.get(giantKey)?.extras?.gargantuan ?? [];
    return rows.length ? forced(ss, giantKey, 'gargantuan', 0, kind) : ss;
  }
  if (kind === 'nebula') {
    const s = [...ss.values()].find((x) => x.wonders?.length);
    return s ? forced(ss, s.id, 'wonders', 0, kind) : ss;
  }
  for (const s of ss.values())
    for (const [list, rows] of Object.entries(s.extras ?? {})) {
      const i = rows.findIndex((r) => r.kind !== kind && KINDS[r.kind]?.n === KINDS[kind].n);
      if (i >= 0) return forced(ss, s.id, list, i, kind);
    }
  return ss;
}

beforeAll(() => {
  sectors = new Map([[1, 0, 0], [2, 0, 0], [1, 1, 0]].map(([x, y, z]) => fullSector(UNIVERSE, x, y, z)).map((s) => [s.id, s]));
  const s = sectors.get('E:1,0');
  withHole = new Map([...sectors, ['E:1,0', { ...s, extras: { ...s.extras, gargantuan: [hole] } }]]);
  const g = gargantuanSectors(UNIVERSE, [1, 0, 0], { n: 1 })[0];
  giantKey = sectorKey(...g);
  const giant = sectors.has(giantKey) ? sectors : new Map([...sectors, [giantKey, fullSector(UNIVERSE, ...g)]]);
  // (main's brown dwarfs are alone in their catalogue row, so no row of another kind is made one, and
  // none of the three has one: E:3,0 has a real one)
  const dwarfs = fullSector(UNIVERSE, 3, 0, 0);
  const all = new Map([...giant, [dwarfs.id, dwarfs]]);
  byKind = new Map(
    Object.keys(KINDS).map((kind) => {
      const ss = withKind(all, kind);
      return [kind, { ss, found: nearestOfKind(ss.values(), kind, mid, 0) }];
    }),
  );
});

describe('what a view of the chart lists', () => {
  it('in a neighbourhood: every gargantuan, the nearest systems, the things between them, and never the lattice, a station or a body', () => {
    const got = chartPlaces(withHole, mid, 0, { level: 'neighbourhood', range: 200000 });
    expect(got).toHaveLength(CHARTED.max);
    expect(got.map((r) => r.dist)).toEqual([...got.map((r) => r.dist)].sort((a, b) => a - b));
    expect(new Set(got.map((r) => r.id)).size).toBe(got.length);
    for (const g of big(withHole).filter((r) => len(r.at, mid) - r.size <= 200000)) expect(got.some((r) => r.id === g.id), g.id).toBe(true);
    const systems = got.filter((r) => no(r.id).system !== undefined);
    const room = CHARTED.max - big(withHole).filter((r) => len(r.at, mid) - r.size <= 200000).length;
    expect(systems.length).toBeGreaterThanOrEqual(Math.ceil(room * CHARTED.systems));
    const furthest = Math.max(...systems.map((r) => r.dist));
    for (const x of [...sectors.values()].flatMap((s) => s.systems)) if (!systems.some((r) => r.id === x.id)) expect(len(x.at, mid)).toBeGreaterThanOrEqual(furthest);
    for (const r of got) {
      expect(no(r.id).planet, r.id).toBeUndefined();
      if (no(r.id).wonder !== undefined) expect(no(r.id).wonder, r.id).toBeLessThan(THING_BASE);
      expect(r.dist, r.id).toBeLessThanOrEqual(200000);
    }
    expect(got.some((r) => no(r.id).wonder !== undefined && r.id !== hole.id)).toBe(true);
  });
  it('at a system: its star and its planets where they are now, nothing past the range', () => {
    const sys = sectors.get('E:1,0').systems.find((x) => x.planets.length > 2);
    const got = chartPlaces(sectors, sys.at, 500, { level: 'system', range: 7000 });
    expect(got.map((r) => r.id)).toContain(sys.id);
    const planets = got.filter((r) => r.id.startsWith(`${sys.id}:`) && no(r.id).moon === undefined);
    expect(planets.length).toBeGreaterThan(0);
    for (const r of planets) expect(r.at).toEqual(orbitAt(sys.planets[no(r.id).planet], 500));
    for (const r of got) expect(r.dist, r.id).toBeLessThanOrEqual(7000);
  });
  it('across the universe: only the gargantuans', () => {
    const ids = chartPlaces(withHole, mid, 0, { level: 'universe', range: 2e6 }).map((r) => r.id);
    expect(new Set(ids)).toEqual(new Set(big(withHole).map((r) => r.id)));
  });
  // (a sector whose cube is out of range is passed over, unless something of
  // it reaches in: a storm's loop, here 30,000 past its cube's face)
  it('lists a mover wherever its path takes it, past its own sector’s cube', () => {
    const o = sectorCentre(9, 0, 0);
    const storm = { id: 'E:9,0:w18', kind: 'storm', name: 'Test storm', size: 2000, at: [o[0] + 90000, o[1], o[2]], path: { type: 'loop', centre: [o[0] + 90000, o[1], o[2]], radius: 5000, revs: 1, phase: 0, normal: [0, 1, 0], ref: [1, 0, 0] } };
    const lone = new Map([['E:9,0', { id: 'E:9,0', sx: 9, sy: 0, sz: 0, origin: o, systems: [], wonders: [], stations: [], extras: { storm: [storm] } }]]);
    const here = storm.path.centre; // (the loop's middle: the storm is 5,000 off it, whenever)
    for (const t of [0, 300, 900]) {
      expect(chartPlaces(lone, here, t, { level: 'system', range: 7000 }).map((r) => r.id), String(t)).toContain(storm.id);
      expect(chartPlaces(lone, here, t, { level: 'neighbourhood', range: 7000 }).map((r) => r.id), String(t)).toEqual([storm.id]);
    }
  });
  // (the chart's circle is how far across, projection.js's `inside`: a height never takes a place off it,
  // its stem says it. So the range is how far across too, and the nearest still go first by the line)
  it('lists what the chart’s circle holds: a place far above or below at its rim, and nothing further across', () => {
    const o = sectorCentre(9, 0, 0);
    const R = 100000;
    const sys = (i, [dx, dy, dz]) => ({ id: `E:9,0:${i}`, name: `S${i}`, at: [o[0] + dx, o[1] + dy, o[2] + dz], reach: 80, star: { size: 40 }, planets: [] });
    const high = sys(0, [0.9 * R, 0.6 * R, 0]); // (0.9 R across, 1.08 R by the line)
    const low = sys(1, [0, -0.85 * R, -0.6 * R]); // (0.6 R across, 1.04 R by the line)
    const level = sys(2, [0.3 * R, 0, 0]);
    const wide = sys(3, [0, 0, 1.05 * R]); // (past the rim across, though level)
    const giant = { id: 'E:9,0:w3', kind: 'hole', gargantuan: true, name: 'Test hole', at: [o[0] - 3.7 * R, o[1] + 2 * R, o[2]], size: 9000 }; // (3.61 R to its edge across, 4.11 R by the line)
    const lone = new Map([['E:9,0', { id: 'E:9,0', sx: 9, sy: 0, sz: 0, origin: o, systems: [high, low, level, wide], wonders: [], stations: [], extras: { gargantuan: [giant] } }]]);
    const got = chartPlaces(lone, o, 0, { level: 'neighbourhood', range: R });
    expect(got.map((r) => r.id)).toEqual([level.id, low.id, high.id]);
    for (const [i, x] of [level, low, high].entries()) expect(got[i].dist, x.id).toBeCloseTo(len(x.at, o), 6); // (by the line)
    expect(chartPlaces(lone, o, 0, { level: 'universe', range: 3.7 * R }).map((r) => r.id)).toEqual([giant.id]);
  });
  // (so a sector is read when its column comes within the range across, not its cube: the cube above is
  // 60,000 off the focus, far past a range of 10,000, but its column holds the focus)
  it('reads the sector above for what is straight over the focus, however near the range', () => {
    const o = sectorCentre(9, 0, 0);
    const up = sectorCentre(9, 1, 0);
    const high = { id: 'E:9,0,1:0', name: 'High', at: [up[0], up[1] + 30000, up[2]], reach: 80, star: { size: 40 }, planets: [] };
    const sector = (id, [sx, sy, sz], origin, systems) => [id, { id, sx, sy, sz, origin, systems, wonders: [], stations: [], extras: {} }];
    const two = new Map([sector('E:9,0', [9, 0, 0], o, []), sector('E:9,0,1', [9, 1, 0], up, [high])]);
    const got = chartPlaces(two, o, 0, { level: 'neighbourhood', range: 10000 });
    expect(got.map((r) => r.id)).toEqual([high.id]);
    expect(got[0].dist).toBeCloseTo(len(high.at, o), 6); // (150,000 by the line)
  });
  // (lane 2's sectors come from the worker without their moons, and make a
  // planet's when first asked for: a view makes only those it comes near)
  it('makes no planet’s moons it doesn’t come near', () => {
    // (as lane 2's sectorJob sends them: each planet's moons left behind)
    const bare = (p) => {
      const q = { ...p };
      delete q.moonList;
      return q;
    };
    const worker = () => new Map([...sectors].map(([k, s]) => [k, withMoons({ ...s, systems: s.systems.map((x) => ({ ...x, planets: x.planets.map(bare) })) })]));
    const made = (ss) => [...ss.values()].flatMap((s) => s.systems.filter((x) => x.planets.some((p) => !Object.getOwnPropertyDescriptor(p, 'moonList').get)));
    const ss = worker();
    const sys = ss.get('E:1,0').systems.find((x) => x.planets.length > 2);
    expect(made(ss)).toEqual([]);
    chartPlaces(ss, sys.at, 0, { level: 'system', range: 7000 });
    expect(made(ss).map((x) => x.id)).toContain(sys.id);
    for (const x of made(ss)) expect(len(x.at, sys.at), x.id).toBeLessThanOrEqual(7000 + 2 * x.reach);
    const far = worker();
    chartPlaces(far, mid, 0, { level: 'neighbourhood', range: 200000 });
    chartPlaces(far, mid, 0, { level: 'universe', range: 2e6 });
    expect(made(far)).toEqual([]);
  });
  it('is nothing off in empty space or for a broken view, and the same every time', () => {
    expect(chartPlaces(sectors, [1e9, 0, 0], 0, { level: 'neighbourhood', range: 200000 })).toEqual([]);
    for (const bad of [[NaN, 0, 0], null]) expect(chartPlaces(sectors, bad, 0, { level: 'system', range: 5000 })).toEqual([]);
    expect(chartPlaces(sectors, mid, 0, { level: 'neighbourhood', range: 0 })).toEqual([]);
    expect(chartPlaces(sectors, mid, 0, { level: 'nowhere', range: 5000 })).toEqual([]);
    expect(chartPlaces(sectors, mid, 0, { level: 'neighbourhood', range: 200000 })).toEqual(chartPlaces(sectors, mid, 0, { level: 'neighbourhood', range: 200000 }));
  });
  // (spec B's "shows on the map", for every kind lane 4a draws: the neighbourhood
  // leaves out the lattice and the lists round systems, so the system level is
  // where each must come, by lane 3's placesAround)
  it('lists every kind of thing at the system level, each a mark carrying its card’s chart', () => {
    expect(byKind.size).toBe(34); // (with main's brown dwarfs and quasars: the catalogue's 24 and 25)
    for (const [kind, { ss, found }] of byKind) {
      expect(found, kind).not.toBeNull();
      expect(chartPlaces(ss, found.at, 0, { level: 'system', range: 7000 }).map((r) => r.id), kind).toContain(found.id);
      const dest = resolvePlace(found.id, { t: 0, sectors: ss, build: false });
      expect(dest?.id, kind).toBe(found.id);
      const own = kind === 'system' || kind === 'station'; // (chartRow's own chart, by place: a star, a station)
      const card = own ? null : (THING_CARDS[kind]?.chart ?? null);
      if (!own && !UNCHARTED.includes(kind)) expect(card, kind).not.toBeNull(); // (lane 4a's kinds each carry one)
      const chart = chartOf(dest);
      expect(chart, kind).toEqual(own ? null : (card ?? SPARE_CHARTS[kind]));
      const row = chartRow(dest, { chart });
      if (!own) expect(row.chart, kind).toEqual(chart);
      expect(generatedMarks([row])[0], kind).toMatchObject({ id: found.id, pickable: true, shape: row.chart.shape, priority: markPriority(row) });
    }
  });
  // (finding 21: what's drawn and what's known by name agree, a passing rock under KNOWN.least, a rogue planet at it)
  it('gives lane 3’s five cards with none a chart of their own, borrowed from lane 4a’s nearest kinds, and lets a card’s own win', () => {
    expect(Object.keys(SPARE_CHARTS).sort()).toEqual([...UNCHARTED].sort());
    expect(Object.isFrozen(SPARE_CHARTS)).toBe(true);
    for (const k of UNCHARTED) expect(chartOf({ place: 'thing', sub: k }), k).toEqual(THING_CARDS[k]?.chart ?? SPARE_CHARTS[k]);
    if (!THING_CARDS.rock?.chart) expect(chartOf({ place: 'thing', sub: 'rock' }).priority).toBeLessThan(KNOWN.least);
    expect(chartOf({ place: 'thing', sub: 'rogue' })).toEqual(THING_CARDS.rogue.chart); // (lane 4a's own: a dot of 20)
    expect(chartOf({ place: 'thing', sub: 'rogue' }).priority).toBeGreaterThanOrEqual(KNOWN.least);
    expect([chartOf({ place: 'system', sub: 'G' }), chartOf(null)]).toEqual([null, null]);
    expect([chartOf({ place: 'extra', sub: 'constructor' }), chartOf({ place: 'wonder', sub: 'default' })]).toEqual([null, null]);
  });
});
