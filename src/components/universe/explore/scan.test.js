import { describe, expect, it } from 'vitest';
import { SECTOR } from '../../../lib/space/address.js';
import { createRecord } from './record';
import { gradeOf } from '../market/yields';
import { LONE_NEAREST, ORE_SHOWN, oreName, sweep } from './scan';
import { THING_KINDS, UNIVERSE, fullSector, thingRow } from '../../expanse/shared/gen';
import { SURVEYED, worthOf } from './values';

// a sector at (2, 0, 1) with two systems, a station at the first, and two things
const o = [2 * SECTOR, 0, 1 * SECTOR];
const sector = {
  id: 'E:2,1',
  systems: [
    { i: 0, at: [o[0] + 100, 0, o[2]], planets: [{}, {}] },
    { i: 1, at: [o[0] + 40000, 0, o[2]], planets: [] },
  ],
  stations: [{ i: 0 }],
  extras: { remnants: [{ id: 'E:2,1:x1', kind: 'remnant', at: [o[0] + 200, 0, o[2]] }], giants: [{ id: 'E:2,1:g', kind: 'hole', at: [o[0] + 50000, 0, o[2]] }] },
};
const area = () => ({ richness: 0, d: 2 });

describe('a scan pulse', () => {
  it('scans what’s within its reach, once, paying into the bank', () => {
    const record = createRecord();
    const r = sweep({ sectors: [sector], at: o, reach: 10000, record, areaOf: area });
    expect(r).toMatchObject({ systems: 1, things: 1, surveyed: 0 });
    expect(r.paid).toBe(worthOf('system', 2) + 2 * worthOf('planet', 2) + worthOf('station', 2) + worthOf('remnant', 2));
    expect(record.data).toBe(r.paid);
    expect(sweep({ sectors: [sector], at: o, reach: 10000, record, areaOf: area }).paid).toBe(0);
  });

  it('lists the stations of the systems in reach, on every pulse, for the market to know as charted', () => {
    const record = createRecord();
    const charted = { ...sector, stations: [{ i: 0, id: 'E:2,1:w10000', name: 'Kerrow Station' }] };
    const r = sweep({ sectors: [charted], at: o, reach: 10000, record, areaOf: area });
    expect(r.stations).toEqual([{ id: 'E:2,1:w10000', label: 'Kerrow Station', sector: [2, 0, 1] }]);
    expect(sweep({ sectors: [charted], at: o, reach: 10000, record, areaOf: area }).stations).toEqual(r.stations); // (scanned again: listed again)
    expect(sweep({ sectors: [charted], at: [o[0] + 40000, 0, o[2]], reach: 1000, record, areaOf: area }).stations).toEqual([]); // (out of reach)
  });

  it('scans the whole sector at Mk III, a gargantuan among it, and surveys it', () => {
    const record = createRecord();
    const r = sweep({ sectors: [sector, { ...sector, id: 'E:9,9' }], at: o, reach: Infinity, record, areaOf: area });
    expect(r).toMatchObject({ systems: 2, things: 2, surveyed: 1 });
    expect(r.paid).toBeGreaterThan(worthOf('gargantuan', 2) + SURVEYED * worthOf('system', 2));
    expect(record.isScanned([9, 0, 9], 0)).toBe(false);
  });

  it('gives the next unscanned system in the local sector, then counts a finished survey once', () => {
    const systems = Array.from({ length: 65 }, (_, i) => ({ id: `E:2,1:${i}`, name: `Star ${i}`, i, at: [o[0] + i * 100, o[1], o[2]] }));
    const sectors = [{ ...sector, systems }];
    const record = createRecord();
    let updates = 0;
    record.on(() => updates++);
    const args = { sectors, at: o, reach: 3100, record, areaOf: area };
    expect(sweep(args).survey).toMatchObject({ scanned: 32, total: 65, next: { id: 'E:2,1:32', name: 'Star 32' } });
    expect(updates).toBe(1);
    const final = sweep({ ...args, reach: Infinity });
    expect(final.survey).toMatchObject({ scanned: 65, total: 65, next: null, bank: record.data });
    expect(final.surveyed).toBe(1);
    expect(sweep({ ...args, reach: Infinity }).paid).toBe(0);
    expect(updates).toBe(2);
  });

  it('can still pay into a record that only implements the original scan operations', () => {
    const record = { scanSystem: () => 1, scanThing: () => 2, survey: () => 0 };
    expect(sweep({ sectors: [sector], at: o, reach: 10000, record })).toMatchObject({ systems: 1, things: 1, paid: 3, survey: null });
  });

  it('does nothing with no record or no ship', () => {
    expect(sweep({ sectors: [sector], at: null, reach: 1, record: createRecord() })).toEqual({ systems: 0, things: 0, surveyed: 0, paid: 0 });
  });
});

describe('a scan pulse’s ore', () => {
  // fields in reach, some of each grade: the lean and rich ones read back, nearest first
  const ids = Array.from({ length: 40 }, (_, i) => `E:2,1:f${i}`);
  const fields = ids.map((id, i) => ({ id, name: `Belt ${i}`, kind: 'field', at: [o[0] + 100 + i * 10, 0, o[2]] }));

  it('names the fields in reach with ore left, each with its grade, the rich first, then the nearest', () => {
    const empty = new Set(fields.slice(0, 5).map((f) => f.id));
    const r = sweep({ sectors: [{ ...sector, extras: { field: fields } }], at: o, reach: 10000, record: createRecord(), areaOf: area, left: (id) => !empty.has(id) });
    const open = fields.filter((f) => !empty.has(f.id));
    const rich = open.filter((f) => gradeOf('field', f.id) === 'rich');
    const want = [...rich, ...open.filter((f) => !rich.includes(f))].slice(0, ORE_SHOWN);
    expect(r.ore).toEqual(want.map((f) => ({ id: f.id, name: f.name, grade: gradeOf('field', f.id), kind: 'field', at: f.at })));
    expect(r.ore.some((f) => empty.has(f.id))).toBe(false);
    expect(rich.length).toBeGreaterThan(0);
    // (an ice field: no grade, named all the same)
    const ice = { id: 'E:2,1:w9', name: 'Kava Ice', kind: 'icefield', at: [o[0] + 50, 0, o[2]] };
    expect(sweep({ sectors: [{ ...sector, extras: { field: [ice] } }], at: o, reach: 10000, record: createRecord(), areaOf: area }).ore).toEqual([{ id: ice.id, name: 'Kava Ice', grade: null, kind: 'icefield', at: ice.at }]);
  });

  it('reads none out of its reach, and reads them again on a second pulse (the grade isn’t paid for)', () => {
    const far = sweep({ sectors: [{ ...sector, extras: { field: fields } }], at: [o[0] - 20000, 0, o[2]], reach: 1000, record: createRecord(), areaOf: area });
    expect(far.ore).toEqual([]);
    const record = createRecord();
    const args = { sectors: [{ ...sector, extras: { field: fields } }], at: o, reach: 10000, record, areaOf: area };
    expect(sweep(args).ore).toEqual(sweep(args).ore);
  });
});

describe('a scan pulse’s lone rocks and ice shards', () => {
  // (a real sector's lattice: thousands of lone rocks and shards, a fifth of the rocks rich)
  const real = fullSector(UNIVERSE, 1, 0, 0);
  const lone = [];
  for (let i = 0; i < real.things.count; i++) {
    const kind = THING_KINDS[real.things.kind[i]].kind;
    if (kind !== 'rock' && kind !== 'ice') continue;
    const row = thingRow(real, i);
    lone.push({ id: row.id, name: row.name, kind, at: [real.origin[0] + real.things.at[i * 3], real.origin[1] + real.things.at[i * 3 + 1], real.origin[2] + real.things.at[i * 3 + 2]] });
  }
  const at = lone[0].at;
  const len = (a) => Math.hypot(a[0] - at[0], a[1] - at[1], a[2] - at[2]);
  const REACH = 25000;
  // (the nearest in the scan's reach, as it walks them)
  const nearest = lone.filter((f) => len(f.at) <= REACH).sort((a, b) => len(a.at) - len(b.at));
  const scan = (more = {}) => sweep({ sectors: [real], at, reach: REACH, record: createRecord(), areaOf: area, ...more });

  it('lists them among the ore, the rich first, then the nearest, ORE_SHOWN at most, an ice shard ungraded', () => {
    const r = scan();
    expect(r.ore.length).toBe(ORE_SHOWN);
    const pool = nearest.slice(0, LONE_NEAREST);
    const graded = pool.map((f) => ({ ...f, grade: f.kind === 'rock' ? gradeOf('field', f.id) : null }));
    const rich = graded.filter((f) => f.grade === 'rich');
    const want = [...rich, ...graded.filter((f) => f.grade !== 'rich')].slice(0, ORE_SHOWN);
    expect(r.ore.map((f) => [f.id, f.grade, f.kind])).toEqual(want.map((f) => [f.id, f.grade, f.kind]));
    for (const f of r.ore) {
      const l = lone.find((x) => x.id === f.id);
      expect(f, f.id).toMatchObject({ name: l.name, kind: l.kind, at: l.at, grade: l.kind === 'ice' ? null : gradeOf('field', f.id) });
    }
    expect(rich.length).toBeGreaterThan(0);
    expect(r.ore[0].grade).toBe('rich');
  });

  it('grades only the LONE_NEAREST nearest: at the whole sector’s reach (Mk III and up) a rich one further out isn’t listed', () => {
    // (the sector's lists left out: its rich fields would come first and take the four, as they should)
    const r = scan({ reach: Infinity, sectors: [{ ...real, extras: {} }] });
    const all = [...lone].sort((a, b) => len(a.at) - len(b.at));
    const inPool = new Set(all.slice(0, LONE_NEAREST).map((f) => f.id));
    expect(r.ore.length).toBe(ORE_SHOWN);
    for (const f of r.ore) expect(inPool.has(f.id), f.id).toBe(true);
    // (thousands in the sector, a fifth of the rocks rich: many rich ones past the 64, none of them listed)
    const past = all.slice(LONE_NEAREST).filter((f) => f.kind === 'rock' && gradeOf('field', f.id) === 'rich');
    expect(all.length).toBeGreaterThan(LONE_NEAREST * 50);
    expect(past.length).toBeGreaterThan(100);
    for (const f of past) expect(r.ore.some((o) => o.id === f.id)).toBe(false);
  });

  it('leaves out one mined out, and reads an ice shard as ice, never “· lean”', () => {
    const first = scan().ore[0];
    expect(scan({ left: (id) => id !== first.id }).ore.some((f) => f.id === first.id)).toBe(false);
    expect(oreName({ name: 'Civol', grade: 'rich', kind: 'rock' })).toBe('Civol · rich');
    expect(oreName({ name: 'Civol', grade: 'lean', kind: 'rock' })).toBe('Civol');
    expect(oreName({ name: 'Kava', grade: null, kind: 'ice' })).toBe('Kava · ice');
    expect(oreName({ name: 'Kava Ice', grade: null, kind: 'icefield' })).toBe('Kava Ice');
  });

  it('reads them from the scanner’s iterator as well as from a list (the lists’ walk and the lattice’s)', () => {
    const fromList = scan().ore;
    const fromIterator = sweep({ sectors: new Map([[real.id, real]]).values(), at, reach: REACH, record: createRecord(), areaOf: area }).ore;
    expect(fromIterator).toEqual(fromList);
    expect(fromIterator.some((f) => f.kind === 'rock')).toBe(true);
  });

  it('finds by the lattice’s cells exactly the nearest it would find walking them all, anywhere in the sector and at either reach', () => {
    for (const [k, f] of [[0, 0], [1, 0.4], [2, 0.97], [3, -0.99], [4, 0.5]]) {
      const p = lone[(k * 997) % lone.length].at.map((v, a) => v + (a === 0 ? f * 6000 : 0));
      const d = (q) => Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]);
      for (const reach of [10000, Infinity]) {
        const pool = lone.filter((q) => d(q.at) <= reach).sort((a, b) => d(a.at) - d(b.at)).slice(0, LONE_NEAREST);
        const graded = pool.map((q) => ({ ...q, grade: q.kind === 'rock' ? gradeOf('field', q.id) : null }));
        const want = [...graded.filter((q) => q.grade === 'rich'), ...graded.filter((q) => q.grade !== 'rich')].slice(0, ORE_SHOWN).map((q) => q.id);
        const got = sweep({ sectors: [real], at: p, reach, record: createRecord(), areaOf: area }).ore.filter((q) => q.kind === 'rock' || q.kind === 'ice').map((q) => q.id);
        expect(got.slice(0, want.length), `${k} ${reach}`).toEqual(want.slice(0, got.length));
      }
    }
  });

  it('puts a rich field before a nearer rich lone rock, and fills the places with lone rocks when no field is in reach', () => {
    // (a rich field 20,000 off, past every lone rock the four would list)
    const fid = Array.from({ length: 200 }, (_, i) => `E:1,0:w${20100 + i}`).find((id) => gradeOf('field', id) === 'rich');
    const field = { id: fid, name: 'Far Belt', kind: 'field', at: [at[0] + 20000, at[1], at[2]] };
    const withField = sweep({ sectors: [{ ...real, extras: { field: [field] } }], at, reach: REACH, record: createRecord(), areaOf: area }).ore;
    expect(withField[0]).toMatchObject({ id: fid, grade: 'rich', kind: 'field' });
    const nearestRich = withField.find((f) => f.kind === 'rock' && f.grade === 'rich');
    expect(nearestRich, 'a rich lone rock listed after it').toBeTruthy();
    expect(len(nearestRich.at)).toBeLessThan(len(field.at));
    // (no field: the lone rocks take all four, the rich first)
    const none = sweep({ sectors: [{ ...real, extras: {} }], at, reach: REACH, record: createRecord(), areaOf: area }).ore;
    expect(none).toHaveLength(ORE_SHOWN);
    expect(none.every((f) => f.kind === 'rock' || f.kind === 'ice')).toBe(true);
    expect(none[0].grade).toBe('rich');
  });

  it('finds none out of its reach', () => {
    expect(sweep({ sectors: [real], at: [at[0] + 10 * SECTOR, at[1], at[2]], reach: 1000, record: createRecord(), areaOf: area }).ore).toEqual([]);
  });
});

