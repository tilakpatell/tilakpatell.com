import { describe, expect, it } from 'vitest';
import { SECTOR } from '../../../lib/space/address.js';
import { createRecord } from './record';
import { gradeOf } from '../market/yields';
import { ORE_SHOWN, sweep } from './scan';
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
    expect(r.ore).toEqual(want.map((f) => ({ id: f.id, name: f.name, grade: gradeOf('field', f.id) })));
    expect(r.ore.some((f) => empty.has(f.id))).toBe(false);
    expect(rich.length).toBeGreaterThan(0);
    // (an ice field: no grade, named all the same)
    const ice = { id: 'E:2,1:w9', name: 'Kava Ice', kind: 'icefield', at: [o[0] + 50, 0, o[2]] };
    expect(sweep({ sectors: [{ ...sector, extras: { field: [ice] } }], at: o, reach: 10000, record: createRecord(), areaOf: area }).ore).toEqual([{ id: ice.id, name: 'Kava Ice', grade: null }]);
  });

  it('reads none out of its reach, and reads them again on a second pulse (the grade isn’t paid for)', () => {
    const far = sweep({ sectors: [{ ...sector, extras: { field: fields } }], at: [o[0] - 20000, 0, o[2]], reach: 1000, record: createRecord(), areaOf: area });
    expect(far.ore).toEqual([]);
    const record = createRecord();
    const args = { sectors: [{ ...sector, extras: { field: fields } }], at: o, reach: 10000, record, areaOf: area };
    expect(sweep(args).ore).toEqual(sweep(args).ore);
  });
});
