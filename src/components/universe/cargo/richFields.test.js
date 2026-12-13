import { describe, expect, it } from 'vitest';
import { SECTOR } from '../../../lib/space/address.js';
import { createRecord } from '../explore/record';
import { gradeOf } from '../market/yields';
import { HELD_MOST, RICH_SHOWN, createHeldOre, richFields } from './richFields';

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

describe('the rich lone rocks the scan listed, held for the visit', () => {
  const ore = (id, grade, kind = 'rock', x = 100) => ({ id, name: `Rock ${id}`, grade, kind, at: [o[0] + x, 0, o[2]] });

  it('holds the rich lone rocks a pulse lists, never a lean one, an ice shard or a field', () => {
    const held = createHeldOre();
    held.take([ore('r1', 'rich'), ore('r2', 'lean'), ore('i1', null, 'ice'), ore('f1', 'rich', 'field')]);
    expect(held.list()).toEqual([{ id: 'r1', name: 'Rock r1', at: [o[0] + 100, 0, o[2]] }]);
    held.clear();
    expect(held.list()).toEqual([]);
  });

  it('keeps HELD_MOST at most, the oldest let go, and a rock listed again as the newest', () => {
    const held = createHeldOre();
    for (let i = 0; i < HELD_MOST + 3; i++) held.take([ore(`r${i}`, 'rich')]);
    expect(held.list()).toHaveLength(HELD_MOST);
    expect(held.list()[0].id).toBe('r3');
    held.take([ore('r3', 'rich')]);
    expect(held.list().at(-1).id).toBe('r3');
  });

  it('marks them on the map as rich asteroids, “· rich”, with the fields, mined-out ones left out, no record needed', () => {
    const held = createHeldOre();
    held.take([ore('E:2,1:w70', 'rich', 'rock', 50), ore('E:2,1:w71', 'rich', 'rock', 80)]);
    const out = richFields(sectorOf([row(rich, 500)]), { record: scanned(rich), ship, held: held.list(), left: (id) => id !== 'E:2,1:w71' });
    expect(out).toEqual([
      { id: 'E:2,1:w70', name: 'Rock E:2,1:w70 · rich', type: 'Rich asteroid', at: [o[0] + 50, 0, o[2]] },
      { id: rich, name: `Field ${rich.slice(-3)} · rich`, type: 'Rich asteroid field', at: [o[0] + 500, 0, o[2]] },
    ]);
    expect(richFields([], { ship, held: held.list() }).map((f) => f.id)).toEqual(['E:2,1:w70', 'E:2,1:w71']);
  });
});

