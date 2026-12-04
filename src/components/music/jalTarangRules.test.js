import { describe, expect, it } from 'vitest';
import { RAGAS } from './ragas';
import { SWARA } from './tuning';
import { JAL_RANGE, bowlForKey, bowlPartials, bowls, fillFor, jalSaFor, run, strokeOf } from './jalTarangRules';

describe('the bowls of a raga', () => {
  it('are the raga’s own notes, lowest first, from mandra Pa to taar Pa', () => {
    const set = bowls('yaman');
    expect(set.map((b) => `${b.s}${b.oct}`)).toEqual(['P-1', 'D-1', 'N-1', 'S0', 'R0', 'G0', 'M0', 'P0', 'D0', 'N0', 'S1', 'R1', 'G1', 'M1', 'P1']);
    for (let k = 1; k < set.length; k++) expect(set[k].ratio).toBeGreaterThan(set[k - 1].ratio);
    expect(set[0].ratio).toBeCloseTo(0.75, 9);
    expect(set.at(-1).ratio).toBeCloseTo(3, 9);
  });

  it('are fewer for a raga of five notes, and leave out what the raga leaves out', () => {
    expect(bowls('bhupali')).toHaveLength(11);
    // Malkauns has no Pa: its set begins on mandra komal Dha
    const mal = bowls('malkauns');
    expect(mal.some((b) => b.s === 'P')).toBe(false);
    expect(mal[0].s).toBe('d');
  });

  it('keeps every raga in the database to a set a player could lay out', () => {
    for (const id of Object.keys(RAGAS)) {
      const set = bowls(id);
      expect(set.length, id).toBeGreaterThanOrEqual(9);
      expect(set.length, id).toBeLessThanOrEqual(19);
      for (const b of set) {
        expect(RAGAS[id].notes.includes(b.s), id).toBe(true);
        expect(b.ratio).toBeGreaterThanOrEqual(JAL_RANGE.lo);
        expect(b.ratio).toBeLessThanOrEqual(JAL_RANGE.hi);
        expect(b.key, id).not.toBe('');
      }
    }
  });

  it('sits where the raga tunes its notes', () => {
    // Darbari's ati komal Ga is under the just komal Ga
    const ga = bowls('darbari').find((b) => b.s === 'g' && b.oct === 0);
    expect(ga.ratio).toBeCloseTo(32 / 27, 9);
    expect(ga.ratio).toBeLessThan(SWARA.g);
  });

  it('goes from the biggest bowl to the smallest', () => {
    const set = bowls('bhairav');
    expect(set[0].size).toBeCloseTo(1, 1);
    expect(set.at(-1).size).toBeCloseTo(0, 1);
    for (let k = 1; k < set.length; k++) expect(set[k].size).toBeLessThan(set[k - 1].size);
  });

  it('has a key for each, the sitar’s row of them', () => {
    expect(bowls('yaman')[0].key).toBe('1');
    expect(bowlForKey('1')).toBe(0);
    expect(bowlForKey('Q')).toBe(12);
    expect(bowlForKey('z')).toBe(-1);
  });

  it('rings an octave over the tanpura’s Sa', () => {
    expect(jalSaFor(146.83)).toBeCloseTo(293.66, 2);
  });
});

describe('water', () => {
  it('is never to the brim and never dry', () => {
    for (let r = JAL_RANGE.lo; r <= JAL_RANGE.hi; r *= 1.01) {
      expect(fillFor(r)).toBeGreaterThanOrEqual(0.12);
      expect(fillFor(r)).toBeLessThanOrEqual(0.88);
    }
  });

  it('lowers the note: of two notes on one size of bowl, the lower has more of it', () => {
    // Sa and Re (1 and 9/8) share a size
    expect(fillFor(1)).toBeGreaterThan(fillFor(9 / 8));
    expect(fillFor(1.5)).toBeGreaterThan(fillFor(5 / 3));
  });

  it('starts again with each smaller size of bowl', () => {
    // the highest note of one size is nearly dry; the next note up, on a smaller bowl, is fuller
    const set = bowls('yaman');
    const jumps = set.slice(1).filter((b, k) => b.fill > set[k].fill + 0.2);
    expect(jumps.length).toBeGreaterThanOrEqual(3);
    expect(jumps.length).toBeLessThanOrEqual(5);
  });
});

describe('a struck bowl', () => {
  it('rings with the overtones of a bending rim, none of them a harmonic', () => {
    const p = bowlPartials();
    expect(p[0]).toBe(1);
    expect(p[1]).toBeCloseTo(2.828, 2);
    expect(p[2]).toBeCloseTo(5.42, 2);
    expect(p[3]).toBeCloseTo(8.77, 2);
    for (const r of p.slice(1)) expect(Math.abs(r - Math.round(r))).toBeGreaterThan(0.15);
  });

  it('is brighter struck harder, and its overtones die first', () => {
    const soft = strokeOf(1, 0.4);
    const hard = strokeOf(1, 1);
    expect(hard[2].level / hard[0].level).toBeGreaterThan(soft[2].level / soft[0].level);
    for (let k = 1; k < hard.length; k++) {
      expect(hard[k].t60).toBeLessThan(hard[k - 1].t60);
      expect(hard[k].level).toBeLessThan(hard[k - 1].level);
    }
  });

  it('rings longer on a big bowl than a small one, within what china does', () => {
    expect(strokeOf(0.75)[0].t60).toBeGreaterThan(strokeOf(3)[0].t60);
    expect(strokeOf(0.75)[0].t60).toBeLessThanOrEqual(2.6);
    expect(strokeOf(3)[0].t60).toBeGreaterThanOrEqual(1);
  });
});

describe('the stick run along the arc', () => {
  it('strikes every bowl between, in order, evenly', () => {
    expect(run(2, 5, 0.1).map(([i]) => i)).toEqual([2, 3, 4, 5]);
    expect(run(5, 2, 0.1).map(([i]) => i)).toEqual([5, 4, 3, 2]);
    expect(run(2, 5, 0.1).map(([, t]) => Number(t.toFixed(2)))).toEqual([0, 0.1, 0.2, 0.3]);
    expect(run(3, 3)).toEqual([[3, 0]]);
  });
});
