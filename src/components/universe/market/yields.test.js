import { describe, expect, it } from 'vitest';
import { GOODS } from './goods';
import { GRADES, MINED_OUT, gradeOf, yieldOf } from './yields';

describe('what working a thing gives', () => {
  it('gives ore from a field and salvage from a wreck, the same each time', () => {
    const f = yieldOf({ kind: 'field', id: 'E:3,1:f2', press: 0 });
    expect(['iron', 'titanium']).toContain(f[0].good);
    expect(yieldOf({ kind: 'field', id: 'E:3,1:f2', press: 0 })).toEqual(f);
    const w = yieldOf({ kind: 'derelict', id: 'E:3,1:d7' }).map((g) => g.good);
    expect(w).toEqual(expect.arrayContaining(['scrap', 'components']));
    expect(MINED_OUT).toBe(5);
  });

  it('gives nothing for a kind that isn’t worked', () => {
    expect(yieldOf({ kind: 'relay', id: 'x' })).toEqual([]);
  });

  it('gives a far graveyard’s relics now and then, and never near home', () => {
    const far = Array.from({ length: 200 }, (_, i) => yieldOf({ kind: 'derelict', id: `w${i}`, area: { id: 'grave' }, d: 12 })).flat();
    expect(far.some((g) => g.good === 'relics')).toBe(true);
    const near = Array.from({ length: 200 }, (_, i) => yieldOf({ kind: 'derelict', id: `w${i}`, area: { id: 'grave' }, d: 3 })).flat();
    expect(near.some((g) => GOODS[g.good].rare)).toBe(false);
  });
});

describe('a field’s ore grade', () => {
  const ids = Array.from({ length: 10000 }, (_, i) => `E:${i % 7},${i % 5}:f${i}`);

  it('is lean, common or rich, 40, 40 and 20 in a hundred, for mined kinds only', () => {
    const n = { lean: 0, common: 0, rich: 0 };
    for (const id of ids) n[gradeOf('field', id)]++;
    expect(Math.abs(n.lean / ids.length - 0.4)).toBeLessThan(0.01);
    expect(Math.abs(n.common / ids.length - 0.4)).toBeLessThan(0.01);
    expect(Math.abs(n.rich / ids.length - 0.2)).toBeLessThan(0.01);
    expect(gradeOf('derelict', 'x')).toBeNull();
    expect(GRADES.lean.at * GRADES.lean.fine + (GRADES.common.at - GRADES.lean.at) * GRADES.common.fine + (GRADES.rich.at - GRADES.common.at) * GRADES.rich.fine).toBeCloseTo(1, 10);
  });

  it('is the same every time for the same field', () => {
    for (const id of ids.slice(0, 200)) expect(gradeOf('field', id)).toBe(gradeOf('field', id));
  });

  it('keeps titanium at three in ten over every field, and the units each press gives', () => {
    let fine = 0;
    let units = 0;
    let presses = 0;
    for (const id of ids)
      for (let press = 0; press < MINED_OUT; press++) {
        const [g] = yieldOf({ kind: 'field', id, press });
        if (g.good === 'titanium') fine++;
        units += g.n;
        presses++;
      }
    expect(Math.abs(fine / presses - 0.3)).toBeLessThan(0.01);
    expect(Math.abs(units / presses - 1.5)).toBeLessThan(0.01);
  });

  it('gives a rich field more titanium than a lean one, and grades no ice field', () => {
    const share = (kind, grade, good, area) => {
      const of = ids.filter((id) => gradeOf(kind, id) === grade).slice(0, 1000);
      const got = of.flatMap((id) => [0, 1, 2, 3, 4].map((press) => yieldOf({ kind, id, press, area })[0].good));
      return got.filter((g) => g === good).length / got.length;
    };
    expect(share('field', 'rich', 'titanium')).toBeGreaterThan(0.55);
    expect(share('field', 'lean', 'titanium')).toBeLessThan(0.2);
    expect(gradeOf('icefield', 'E:1,0:i3')).toBeNull();
  });
});
