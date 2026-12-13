import { describe, expect, it } from 'vitest';
import { GOODS } from './goods';
import { GRADES, MINED_OUT, YIELD_TIER, gradeOf, yieldOf, yieldTier } from './yields';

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

  it('keeps titanium at three in ten over every field', () => {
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
    expect(Math.abs(units / presses - 0.825)).toBeLessThan(0.01); // (the default tier, Mk I: 1.5 × 0.55)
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

describe('a mining press by the ship’s tier', () => {
  const ids = Array.from({ length: 10000 }, (_, i) => `E:${i % 7},${i % 5}:f${i}`);
  const mean = (kind, tier, area) => {
    let units = 0;
    let presses = 0;
    for (const id of ids)
      for (let press = 0; press < MINED_OUT; press++) {
        units += yieldOf({ kind, id, press, tier, area })[0].n;
        presses++;
      }
    return units / presses;
  };

  // (the 1.5 units a press of before tiers, restated by tier: each tier's own mean, pinned)
  it('breaks off 0.825, 1.425, 1.725, 2.025 and 2.325 units a press on the mean, Mk I to Mk V', () => {
    expect(YIELD_TIER).toEqual([0.55, 0.95, 1.15, 1.35, 1.55]);
    [0.825, 1.425, 1.725, 2.025, 2.325].forEach((want, i) => expect(Math.abs(mean('field', i + 1) - want)).toBeLessThan(0.01));
    expect(Math.abs(mean('icefield', 1, { id: 'ice' }) - 0.825)).toBeLessThan(0.01);
    expect(Math.abs(mean('icefield', 3) - 1.725)).toBeLessThan(0.01);
  });

  it('reads a fraction of a tier off the line, keeps a press’s good, and is the same for the same press', () => {
    expect(yieldTier(2.5)).toBeCloseTo(1.05, 10);
    expect(yieldTier(0)).toBe(0.55);
    expect(yieldTier(9)).toBe(1.55);
    expect(yieldTier(NaN)).toBe(0.55);
    for (const id of ids.slice(0, 300)) {
      expect(yieldOf({ kind: 'field', id, tier: 1 })[0].good).toBe(yieldOf({ kind: 'field', id, tier: 5 })[0].good);
      expect(yieldOf({ kind: 'field', id, tier: 3 })).toEqual(yieldOf({ kind: 'field', id, tier: 3 }));
    }
  });

  it('leaves salvage and the rare finds as they were', () => {
    for (const id of ids.slice(0, 300)) {
      expect(yieldOf({ kind: 'derelict', id, tier: 1 })).toEqual(yieldOf({ kind: 'derelict', id, tier: 5 }));
      const rare = (t) => yieldOf({ kind: 'field', id, tier: t, area: { id: 'grave' }, d: 12 }).slice(1);
      expect(rare(1)).toEqual(rare(5));
    }
  });
});
