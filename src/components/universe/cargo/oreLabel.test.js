import { describe, expect, it } from 'vitest';
import { createRecord } from '../explore/record';
import { gradeOf } from '../market/yields';
import { createOreLabel } from './oreLabel';

const ids = Array.from({ length: 200 }, (_, i) => `E:1,0:w${20000 + i}`);
const of = (grade) => ids.find((id) => gradeOf('field', id) === grade);
const row = (id, kind = 'field') => ({ id, kind, name: 'Aleba Belt' });

describe('a rich field’s name in flight', () => {
  it('says rich once the field’s been scanned', () => {
    const record = createRecord();
    const ore = createOreLabel({ record });
    const rich = of('rich');
    expect(ore.label(row(rich))).toBe('Aleba Belt');
    record.scanThing([1, 0, 0], rich, 5);
    ore.clear();
    expect(ore.label(row(rich))).toBe('Aleba Belt · rich');
    // (a tag's row, as places/around.js makes it: shown as a wonder, the field under src)
    expect(ore.label({ id: rich, kind: 'wonder', name: 'Aleba Belt', src: { row: { kind: 'field' } } })).toBe('Aleba Belt · rich');
    expect(ore.label({ id: rich, kind: 'wonder', name: 'Aleba Belt', src: { row: { kind: 'icefield' } } })).toBe('Aleba Belt');
  });

  it('reads a lean or common field, an unscanned rich one, and every other place exactly as before', () => {
    const record = createRecord();
    for (const id of ids) record.scanThing([1, 0, 0], id, 1);
    const ore = createOreLabel({ record });
    expect(ore.label(row(of('lean')))).toBe('Aleba Belt');
    expect(ore.label(row(of('common')))).toBe('Aleba Belt');
    expect(ore.label(row(of('rich'), 'icefield'))).toBe('Aleba Belt');
    expect(ore.label({ id: 'E:1,0:3', kind: 'system', name: 'Runcaes' })).toBe('Runcaes');
    expect(createOreLabel({ record: createRecord() }).label(row(of('rich')))).toBe('Aleba Belt');
    expect(createOreLabel().label(row(of('rich')))).toBe('Aleba Belt');
  });

  it('makes a label once and hands back the same string each frame', () => {
    const record = createRecord();
    const rich = of('rich');
    record.scanThing([1, 0, 0], rich, 5);
    let asked = 0;
    const counted = { isThingScanned: (...a) => (asked++, record.isThingScanned(...a)) };
    const ore = createOreLabel({ record: counted });
    const a = ore.label(row(rich));
    for (let i = 0; i < 100; i++) expect(ore.label(row(rich))).toBe(a);
    expect(asked).toBe(1);
  });

  it('makes its labels again when the page’s record is a new one (Start over, or a load)', () => {
    const rich = of('rich');
    const old = createRecord();
    old.scanThing([1, 0, 0], rich, 5);
    let record = old;
    const ore = createOreLabel({ record: () => record });
    expect(ore.label(row(rich))).toBe('Aleba Belt · rich');
    record = createRecord();
    expect(ore.label(row(rich))).toBe('Aleba Belt');
    record = old;
    expect(ore.label(row(rich))).toBe('Aleba Belt · rich');
  });
});
