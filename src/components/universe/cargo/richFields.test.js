import { describe, expect, it } from 'vitest';
import { SECTOR } from '../../../lib/space/address.js';
import { createRecord } from '../explore/record';
import { gradeOf } from '../market/yields';
import { RICH_SHOWN, richFields } from './richFields';
import { THING_KINDS, UNIVERSE, fullSector, thingRow } from '../../expanse/shared/gen';
import { createSaves } from '../../../runtime/saves';
import { LONE_NEAREST, sweep } from '../explore/scan';

const o = [2 * SECTOR, 0, 1 * SECTOR];
const ship = { x: o[0], y: 0, z: o[2] };
const cube = [2, 0, 1];
// field ids of each grade, found by the grade's own hash
const ids = (grade, n) => {
  const out = [];
  for (let i = 0; out.length < n; i++) if (gradeOf('field', `E:2,1:f${i}`) === grade) out.push(`E:2,1:f${i}`);
  return out;
};
const [rich, rich2] = ids('rich', 2);
const [lean] = ids('lean', 1);
const [common] = ids('common', 1);
const row = (id, x, kind = 'field') => ({ id, kind, name: `Field ${id.slice(-3)}`, at: [o[0] + x, 0, o[2]] });
const sectorOf = (rows) => [{ id: 'E:2,1', extras: { field: rows } }];
const scanned = (...list) => {
  const record = createRecord();
  for (const id of list) record.scanThing(cube, id, 1);
  return record;
};

describe('the rich fields the nav map marks', () => {
  it('are the known, scanned, rich fields with ore left, named “· rich”', () => {
    const sectors = sectorOf([row(rich, 500), row(lean, 300), row(common, 400)]);
    const out = richFields(sectors, { record: scanned(rich, lean, common), ship });
    expect(out).toEqual([{ id: rich, name: `Field ${rich.slice(-3)} · rich`, type: 'Rich asteroid field', at: [o[0] + 500, 0, o[2]] }]);
  });

  it('leaves out a lean field, and never says “· lean”', () => {
    const out = richFields(sectorOf([row(lean, 300)]), { record: scanned(lean), ship });
    expect(out).toEqual([]);
  });

  it('leaves out a rich field not yet scanned', () => {
    expect(richFields(sectorOf([row(rich, 500)]), { record: scanned(), ship })).toEqual([]);
  });

  it('leaves out a rich field mined out', () => {
    expect(richFields(sectorOf([row(rich, 500)]), { record: scanned(rich), ship, left: (id) => id !== rich })).toEqual([]);
  });

  it('leaves out an ice field, which has no grade', () => {
    expect(richFields(sectorOf([row(rich, 500, 'icefield')]), { record: scanned(rich), ship })).toEqual([]);
  });

  it('is none with no record or no ship', () => {
    const sectors = sectorOf([row(rich, 500)]);
    expect(richFields(sectors, { ship })).toEqual([]);
    expect(richFields(sectors, { record: scanned(rich) })).toEqual([]);
  });

  it('puts the nearest first, RICH_SHOWN at most, where each is now', () => {
    const sectors = sectorOf([row(rich, 900), row(rich2, 200)]);
    const out = richFields(sectors, { record: scanned(rich, rich2), ship, t: 5, rowAt: (r, t) => [r.at[0] + t, r.at[1], r.at[2]] });
    expect(out.map((f) => f.id)).toEqual([rich2, rich]);
    expect(out[0].at[0]).toBe(o[0] + 205);
    const many = ids('rich', RICH_SHOWN + 3).map((id, i) => row(id, 100 * (i + 1)));
    const all = richFields(sectorOf(many), { record: scanned(...many.map((r) => r.id)), ship });
    expect(all).toHaveLength(RICH_SHOWN);
  });
});

describe('the rich lone rocks a scan graded, kept in the record', () => {
  // (a real sector's lattice, scanned from one of its lone rocks at Mk II's reach)
  const real = fullSector(UNIVERSE, 1, 0, 0);
  const lone = [];
  for (let i = 0; i < real.things.count; i++) {
    const kind = THING_KINDS[real.things.kind[i]].kind;
    if (kind === 'rock' || kind === 'ice') lone.push({ ...thingRow(real, i), kind });
  }
  const at = lone[0].at;
  const here = { x: at[0], y: at[1], z: at[2] };
  const len = (p) => Math.hypot(p[0] - at[0], p[1] - at[1], p[2] - at[2]);
  const REACH = 25000;
  const area = () => ({ richness: 0, d: 2 });
  // (the rich ones among the LONE_NEAREST nearest, as the pulse grades them)
  const graded = lone.filter((f) => len(f.at) <= REACH).sort((a, b) => len(a.at) - len(b.at)).slice(0, LONE_NEAREST);
  const richRocks = graded.filter((f) => f.kind === 'rock' && gradeOf('field', f.id) === 'rich');
  const memory = () => {
    const m = new Map();
    return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) };
  };
  const open = (local) => createRecord({ saves: createSaves({ local, session: memory() }), now: () => 1000, later: (fn) => (fn(), 1), cancel: () => {} });
  const rocksOn = (record, left) => richFields([real], { record, ship: here, left }).filter((f) => f.type === 'Rich asteroid');

  it('marks the rich ones a pulse graded on the map, “· rich”, the nearest first, never a lean one or a shard', () => {
    expect(richRocks.length).toBeGreaterThan(1); // (three here, of the 64 nearest rocks and shards)
    const record = createRecord();
    expect(rocksOn(record)).toEqual([]); // (before a pulse: none)
    sweep({ sectors: [real], at, reach: REACH, record, areaOf: area });
    const out = rocksOn(record);
    expect(out.length).toBeGreaterThan(0);
    expect(out.map((f) => f.id)).toEqual(richRocks.slice(0, out.length).map((f) => f.id));
    expect(out[0]).toEqual({ id: richRocks[0].id, name: `${richRocks[0].name} · rich`, type: 'Rich asteroid', at: richRocks[0].at });
    for (const f of out) expect(gradeOf('field', f.id)).toBe('rich');
  });

  it('keeps them across a reload, and leaves out a mined-out one', () => {
    const local = memory();
    sweep({ sectors: [real], at, reach: REACH, record: open(local), areaOf: area });
    const back = open(local);
    const out = rocksOn(back);
    expect(out.map((f) => f.id)).toEqual(richRocks.slice(0, out.length).map((f) => f.id));
    const gone = richRocks[0].id;
    expect(rocksOn(back, (id) => id !== gone).map((f) => f.id)).not.toContain(gone);
  });

  it('pays no data for them: a pulse pays what the lists pay, and the same pulse again nothing', () => {
    const record = createRecord();
    const first = sweep({ sectors: [real], at, reach: REACH, record, areaOf: area });
    const bare = createRecord();
    sweep({ sectors: [{ ...real, things: { ...real.things, count: 0 } }], at, reach: REACH, record: bare, areaOf: area }); // (no lattice: the lists alone)
    expect(record.data).toBe(bare.data);
    expect(record.data).toBe(first.paid);
    const again = sweep({ sectors: [real], at, reach: REACH, record, areaOf: area });
    expect(again.paid).toBe(0);
    expect(record.data).toBe(bare.data);
  });
});
