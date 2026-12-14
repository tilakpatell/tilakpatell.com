import { beforeAll, describe, expect, it } from 'vitest';
import { GARGANTUAN_FORMS, KINDS, THING_KINDS, UNIVERSE, fullSector, gargantuanKeeps, rowAt, rowSolids, thingRow, traitsOf } from '../../expanse/shared/gen';
import { LONE_KINDS, parkPlace } from '../places/park';
import { faceSoon } from '../../expanse/shared/loneShape';
import { PARK_GAP } from '../ship';
import { atTime } from '../places/ids';
import { resolvePlace } from '../places/resolve';
import { THING_CARDS, placeCard } from '../places/cards';
import { PLACE } from '../words';
import { CATALOGUE_CARDS } from './cards';

const s = fullSector(UNIVERSE, 1, 0, 0);
const rowsOf = (kind) => {
  const out = [];
  for (let i = 0; i < s.things.count; i++) if (THING_KINDS[s.things.kind[i]].kind === kind) out.push(thingRow(s, i));
  return out;
};

describe('lane 4a’s cards', () => {
  it('gives every lattice kind lane 3’s card, in the glossary’s words', () => {
    for (const { kind } of THING_KINDS) {
      expect(THING_CARDS[kind], kind).toBeDefined();
      expect(THING_CARDS[kind].type).toBe(PLACE.thing[kind]);
      expect(THING_CARDS[kind].about).toBe(PLACE.about[kind]);
    }
  });
  it('lands on a rocky rogue world, never on a gas one', () => {
    const rogues = rowsOf('rogue');
    const rocky = rogues.find((r) => traitsOf(r).land);
    const gas = rogues.find((r) => !traitsOf(r).land);
    expect(placeCard({ kind: 'thing', row: rocky, sector: s }).land).toBe(true);
    expect(placeCard({ kind: 'thing', row: gas, sector: s }).land).toBe(false);
    expect(placeCard({ kind: 'thing', row: rowsOf('rock')[0], sector: s }).land).toBe(false);
  });
  it('marks the four new kinds on the chart as dots', () => {
    for (const k of ['outpost', 'beacon', 'relay', 'monolith']) expect(CATALOGUE_CARDS[k].chart, k).toEqual({ shape: 'dot', priority: 20 });
  });
  it('gives the fields, comets and rigs their cards, and moves a comet where its path has it', () => {
    expect(CATALOGUE_CARDS.field).toMatchObject({ type: PLACE.thing.field, solid: false, chart: { shape: 'dot', priority: 15 } });
    expect(CATALOGUE_CARDS.icefield).toMatchObject({ type: PLACE.thing.icefield, solid: false, chart: { shape: 'dot', priority: 15 } });
    expect(CATALOGUE_CARDS.comet).toMatchObject({ type: PLACE.thing.comet, solid: true, chart: { shape: 'dot', priority: 25 } });
    expect(CATALOGUE_CARDS.rig).toMatchObject({ type: PLACE.thing.rig, solid: true, chart: { shape: 'dot', priority: 20 } });
    const comet = s.extras.comet[0];
    expect(atTime(resolvePlace(comet.id, { t: 0, sectors: [s] }), 5000)).toEqual(rowAt(comet, 5000));
  });
  it('gives fleets and shipyards their cards', () => {
    for (const k of ['fleet', 'shipyard']) expect(CATALOGUE_CARDS[k], k).toMatchObject({ type: PLACE.thing[k], about: PLACE.about[k], solid: true, chart: { shape: 'dot', priority: 30 } });
  });
  it('gives the clouds and the life between the systems their cards, the movers where their paths have them', () => {
    for (const k of ['pocket', 'remnant']) expect(CATALOGUE_CARDS[k], k).toMatchObject({ type: PLACE.thing[k], solid: false, chart: { shape: 'cloud', priority: 35 } });
    for (const k of ['storm', 'herd', 'swarm']) {
      expect(CATALOGUE_CARDS[k], k).toMatchObject({ type: PLACE.thing[k], solid: true, chart: { shape: 'dot', priority: 30 } });
      const row = s.extras[k][0];
      expect(CATALOGUE_CARDS[k].move(row, 777), k).toEqual(rowAt(row, 777));
    }
    expect(CATALOGUE_CARDS.debris).toMatchObject({ solid: false, chart: { shape: 'dot', priority: 15 } });
  });
  it('gives the dead stars, the young ones and the wormholes their cards', () => {
    for (const k of ['magnetar', 'protostar']) expect(CATALOGUE_CARDS[k], k).toMatchObject({ type: PLACE.thing[k], solid: true, chart: { shape: 'star', priority: 30 } });
    expect(CATALOGUE_CARDS.wormhole).toMatchObject({ type: PLACE.thing.wormhole, solid: true, chart: { shape: 'portal', priority: 40 } });
    // (the black hole's mark is the black holes' alone: what the chart shows is what's there)
    expect(Object.entries(CATALOGUE_CARDS).filter(([, c]) => c.chart.shape === 'hole').map(([k]) => k)).toEqual(['hole']);
    expect(THING_CARDS.pulsar.type).toBe(PLACE.thing.pulsar); // (lane 3's own, for the generated pulsars too)
  });
  it('lists each gargantuan out to 400,000, and parks outside it', () => {
    for (const k of ['hole', 'arc', 'hulk', 'giant', 'dyson']) expect(CATALOGUE_CARDS[k], k).toMatchObject({ type: PLACE.thing[k], about: PLACE.about[k], solid: true, far: 400000 });
    expect(CATALOGUE_CARDS.hole.chart.shape).toBe('hole');
    expect(CATALOGUE_CARDS.dyson.chart.shape).toBe('star');
  });
});

describe('every kind of thing in space', () => {
  // (spec B: every one has a name, a card and a parking spot, through lane 3's own resolver)
  const sectors = new Map();
  beforeAll(() => {
    for (let x = 0; x <= 2; x++) for (let y = -1; y <= 1; y++) for (let z = -1; z <= 1; z++) {
      const sec = fullSector(UNIVERSE, x, y, z);
      sectors.set(sec.id, sec);
    }
  }, 120000);
  const OTHERS = ['system', 'station', 'nebula'];
  const rowsOf = (kind) => {
    const out = [];
    for (const sec of sectors.values()) {
      const lattice = THING_KINDS.findIndex((k) => k.kind === kind);
      if (lattice >= 0) for (let i = 0; i < sec.things.count && out.length < 3; i++) if (sec.things.kind[i] === lattice) out.push(thingRow(sec, i));
      for (const rows of Object.values(sec.extras)) for (const r of rows) if (r.kind === kind && out.length < 3) out.push(r);
    }
    return out;
  };
  it('has a name, a card and a park clear of its solids, for each of lane 4a’s kinds and the block’s gargantuan', () => {
    const kinds = Object.keys(KINDS).filter((k) => !OTHERS.includes(k));
    let gargantuans = 0;
    for (const kind of kinds) {
      const rows = rowsOf(kind);
      if (GARGANTUAN_FORMS.includes(kind)) gargantuans += rows.length;
      else expect(rows.length, kind).toBeGreaterThan(0);
      for (const row of rows) {
        const dest = resolvePlace(row.id, { t: 0, sectors, build: false });
        expect(dest, row.id).not.toBeNull();
        expect(typeof dest.name === 'string' && dest.name.length > 0, row.id).toBe(true);
        expect(dest.type, row.id).toBe(kind === 'pulsar' ? PLACE.thing.pulsar : PLACE.thing[kind]);
        expect(dest.about.length, row.id).toBeGreaterThan(0);
        const sec = sectors.get(dest.key);
        const park = parkPlace(dest, [sec.origin[0] + 50000, sec.origin[2]], 0);
        expect(park, row.id).not.toBeNull();
        const solids = row.gargantuan ? gargantuanKeeps(row) : rowSolids(row, rowAt(row, 0));
        // (a lone rock or ice shard is met at the face it's drawn with, inside its ball, and parked PARK_GAP.near off that,
        // read a minute ahead along the park's line: places/park.js; anything else a unit or more off each solid)
        for (const so of solids) {
          const off = Math.hypot(park.x - so.at[0], park.y - so.at[1], park.z - so.at[2]);
          const dir = [(park.x - so.at[0]) / off, (park.y - so.at[1]) / off, (park.z - so.at[2]) / off];
          if (LONE_KINDS.has(row.kind)) expect(off - so.r * faceSoon(row.kind, so.at, 0, dir), row.id).toBeGreaterThanOrEqual(PARK_GAP.near - 1e-9);
          else expect(off - so.r, row.id).toBeGreaterThanOrEqual(1);
        }
      }
    }
    expect(gargantuans).toBeGreaterThan(0);
  });
});
