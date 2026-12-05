import { describe, expect, it } from 'vitest';
import { CELL, WONDER_KINDS, hasWonders, solidsOf, wondersIn, wondersOf } from './wonders';
import { planetSpecOf } from './planetSpec';
import { lookupOf, randomSystems } from './fixtures/generated';
import { planetSpecOf as rosterSpecOf } from './fixtures/expanse.js';

const rows = randomSystems(40, 3).flat();
const lookup = lookupOf(rows);
const specs = rows.slice(0, 60).map((r) => planetSpecOf(r.id, { expanse: lookup }));
const landable = specs.filter((s) => !s.soft);
const giants = specs.filter((s) => s.soft);

describe('a generated planet’s wonders', () => {
  it('belong to generated planets only: the fifty keep their own look', () => {
    expect(hasWonders(rosterSpecOf('hoth'))).toBe(false);
    expect(wondersOf(rosterSpecOf('tatooine'))).toBeNull();
    expect(landable.length).toBeGreaterThan(5);
    for (const s of landable) expect(hasWonders(s), s.id).toBe(true);
  });

  it('picks three or four kinds on a world with ground, the same every time', () => {
    for (const s of landable) {
      const a = wondersOf(s);
      expect(a.kinds.length).toBeGreaterThanOrEqual(3);
      expect(a.kinds.length).toBeLessThanOrEqual(4);
      expect(new Set(a.kinds.map((k) => k.kind)).size).toBe(a.kinds.length);
      expect(wondersOf(s)).toEqual(a);
      for (const k of a.kinds) expect(k.colour).toMatch(/^#[0-9a-f]{6}$/);
    }
  });

  it('gives a giant only what floats', () => {
    for (const s of giants) for (const k of wondersOf(s)?.kinds ?? []) expect(WONDER_KINDS[k.kind].float).toBe(true);
  });

  it('always has what a world’s exotic touch asks for', () => {
    const crystal = landable.find((s) => s.type === 'ice') ?? landable[0];
    expect(wondersOf({ ...crystal, exotic: 'crystal' }).kinds.map((k) => k.kind)).toContain('crystal');
    expect(wondersOf({ ...crystal, exotic: 'floating' }).kinds.map((k) => k.kind)).toContain('isle');
  });

  it('makes siblings unlike each other: many different sets across the planets', () => {
    const sets = new Set(landable.map((s) => wondersOf(s).kinds.map((k) => k.kind).sort().join(',')));
    expect(sets.size).toBeGreaterThan(landable.length / 3);
  });
});

describe('the wonders in a cell', () => {
  const plan = wondersOf(landable[0]);

  it('are the same on every visit, and lie in their cell', () => {
    for (const [i, j] of [[0, 0], [-3, 7], [12, -5]]) {
      const a = wondersIn(plan, i, j);
      expect(wondersIn(plan, i, j)).toEqual(a);
      for (const w of a) {
        expect(w.x).toBeGreaterThanOrEqual(i * CELL);
        expect(w.x).toBeLessThan((i + 1) * CELL);
        expect(w.z).toBeGreaterThanOrEqual(j * CELL);
        expect(w.z).toBeLessThan((j + 1) * CELL);
        expect(plan.kinds.map((k) => k.kind)).toContain(w.kind);
        expect(w.size).toBeGreaterThan(0);
      }
    }
  });

  it('are about as many as the plan asks, across many cells', () => {
    let n = 0;
    for (let i = 0; i < 20; i++) for (let j = 0; j < 20; j++) n += wondersIn(plan, i, j).length;
    const want = plan.kinds.reduce((s, k) => s + k.perCell, 0) * 400;
    expect(n).toBeGreaterThan(want * 0.8);
    expect(n).toBeLessThan(want * 1.2);
  });

  it('float what floats, and stand the rest on the ground', () => {
    const all = [];
    for (let i = 0; i < 10; i++) for (let j = 0; j < 10; j++) all.push(...wondersIn(plan, i, j));
    for (const w of all) expect(w.lift > 0).toBe(WONDER_KINDS[w.kind].float);
  });

  it('is none with no plan', () => {
    expect(wondersIn(null, 0, 0)).toEqual([]);
  });
});

describe('what can be flown into', () => {
  const w = (kind, o = {}) => ({ kind, x: 100, z: 200, yaw: 0, size: 100, lift: 0, tilt: 0, seed: 1, ...o });

  it('leaves an arch’s gap open: its legs and crown are solid, the middle under it is not', () => {
    const solids = solidsOf(w('arch'));
    expect(solids).toHaveLength(3);
    const inside = (x, y, z) => solids.some((c) => Math.hypot(x - c.x, z - c.z) < c.r && y >= c.y0 && y <= c.y1);
    expect(inside(100, 20, 200)).toBe(false);
    expect(inside(150, 20, 200)).toBe(true);
    expect(inside(100, 48, 200)).toBe(true);
  });

  it('lifts a floater’s solid with it, and turns a wonder’s with its yaw', () => {
    const [isle] = solidsOf(w('isle', { lift: 300 }));
    expect(isle.y0).toBeGreaterThan(200);
    const [leg] = solidsOf(w('arch', { yaw: Math.PI / 2 }));
    expect(leg.x).toBeCloseTo(100, 6);
    expect(Math.abs(leg.z - 200)).toBeCloseTo(50, 6);
  });

  it('is nothing for what lies low and open', () => {
    expect(solidsOf(w('bones'))).toEqual([]);
    expect(solidsOf(w('henge'))).toEqual([]);
  });
});
