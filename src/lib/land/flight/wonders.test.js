import { describe, expect, it } from 'vitest';
import { CELL, SEAT, WONDER_KINDS, hasWonders, seatOf, solidsOf, wondersIn, wondersOf } from './wonders';
import { planetField } from './field';
import { planetSpecOf } from './planetSpec';
import { lookupOf, randomSystems } from './fixtures/generated';
import { EXPANSE, planetSpecOf as rosterSpecOf } from './fixtures/expanse.js';

const rows = randomSystems(40, 3).flat();
const lookup = lookupOf(rows);
const specs = rows.slice(0, 60).map((r) => planetSpecOf(r.id, { expanse: lookup }));
const landable = specs.filter((s) => !s.soft);
const giants = specs.filter((s) => s.soft);

describe('a generated planet’s wonders', () => {
  it('belong to generated planets, including the thirteen buildable ones', () => {
    expect(hasWonders(rosterSpecOf('hoth'))).toBe(false);
    expect(wondersOf(rosterSpecOf('tatooine'))).toBeNull();
    for (const { id } of EXPANSE) {
      const spec = rosterSpecOf(id);
      expect(hasWonders(spec), id).toBe(true);
      if (!spec.soft) expect(wondersOf(spec).kinds.length, id).toBeGreaterThanOrEqual(3);
    }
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

  it('leaves natural space between large landmarks on the Astra surface', () => {
    const planet = planetSpecOf('u1:mw:0:2');
    const plan = wondersOf(planet);
    expect(plan.kinds.reduce((sum, k) => sum + k.perCell, 0)).toBeLessThan(0.4);
    expect(plan.kinds.every(k => k.perCell > 0)).toBe(true);
  });

  it('gives a giant only what floats', () => {
    for (const s of giants) for (const k of wondersOf(s)?.kinds ?? []) expect(WONDER_KINDS[k.kind].float).toBe(true);
  });

  it('always has what a world’s exotic touch asks for', () => {
    const crystal = landable.find((s) => s.type === 'ice') ?? landable[0];
    expect(wondersOf({ ...crystal, exotic: 'crystal' }).kinds.map((k) => k.kind)).toContain('crystal');
    // (on a world with ground nothing floats: its floating touch stands as an arch, its glow as a crystal grove)
    expect(wondersOf({ ...crystal, exotic: 'floating' }).kinds.map((k) => k.kind)).toContain('arch');
    expect(wondersOf({ ...crystal, exotic: 'glowing' }).kinds.map((k) => k.kind)).toContain('crystal');
  });

  it('floats nothing over a world with ground: what floats is a gas giant’s deck’s alone', () => {
    for (const s of landable) for (const k of wondersOf(s)?.kinds ?? []) expect(WONDER_KINDS[k.kind].float).toBe(false);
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

describe('where a wonder stands', () => {
  const stone = { kind: 'arch', x: 1000, z: 2000, size: 100 };
  const ring = (w) => Array.from({ length: SEAT.ring }, (_, k) => {
    const a = (k / SEAT.ring) * Math.PI * 2;
    const r = WONDER_KINDS[w.kind].foot * w.size;
    return [w.x + Math.cos(a) * r, w.z + Math.sin(a) * r];
  });

  it('gives every standing kind a footprint, and none to what floats', () => {
    for (const [k, t] of Object.entries(WONDER_KINDS)) {
      if (t.float) expect(t.foot, k).toBeUndefined();
      else expect(t.foot, k).toBeGreaterThan(0);
    }
  });

  it('sinks a little into flat ground', () => {
    expect(seatOf(stone, () => 50)).toBeCloseTo(50 - SEAT.sink * 100, 9);
  });

  it('stands on its footprint’s lowest ground on a slope, so no edge hangs', () => {
    const slope = (x) => 0.15 * (x - 1000);
    const base = seatOf(stone, slope);
    // (on the lowest ground under it, sunk; and a hair deeper for what a slope hides between the rim's points: lib/land/flight/seat.js)
    expect(base).toBeLessThanOrEqual(slope(1000 - 55) - SEAT.sink * 100);
    expect(base).toBeGreaterThan(slope(1000 - 55) - SEAT.sink * 100 - 0.1);
    for (const [x, z] of ring(stone)) expect(slope(x, z)).toBeGreaterThanOrEqual(base);
  });

  it('is not placed where its footprint falls too far, or where any of it is in the sea', () => {
    expect(seatOf(stone, (x) => 0.3 * (x - 1000))).toBeNull();
    expect(seatOf(stone, (x) => (x < 960 ? 3 : 20), 5)).toBeNull();
    expect(seatOf(stone, () => 20, 5)).toBeCloseTo(20 - SEAT.sink * 100, 9);
    expect(seatOf(stone, (x) => (x < 960 ? NaN : 20))).toBeNull();
  });

  it('floats over the ground or the sea, whichever is higher', () => {
    const isle = { kind: 'isle', x: 0, z: 0, size: 100 };
    expect(seatOf(isle, () => 30, 40)).toBe(40);
    expect(seatOf(isle, () => 30)).toBe(30);
  });

  it('leaves no edge in the air on a generated planet’s own ground', () => {
    const s = landable.find((x) => x.water) ?? landable[0];
    const { heightAt } = planetField(s);
    const sea = s.water ? s.water.level : -Infinity;
    const plan = wondersOf(s);
    let stood = 0;
    // Survey a wider region on a sparsely populated Astra surface.
    for (let i = -9; i <= 9; i++)
      for (let j = -9; j <= 9; j++)
        for (const w of wondersIn(plan, i, j)) {
          if (WONDER_KINDS[w.kind].float) continue;
          const base = seatOf(w, heightAt, sea);
          if (base == null) continue;
          stood++;
          expect(base + SEAT.sink * w.size).toBeGreaterThanOrEqual(sea + 1);
          for (const [x, z] of ring(w)) expect(heightAt(x, z), w.kind).toBeGreaterThanOrEqual(base);
        }
    expect(stood).toBeGreaterThan(3);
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

  it('gives everything that stands on the ground something to hit: nothing is walked or flown through', () => {
    for (const kind of Object.keys(WONDER_KINDS).filter((k) => !WONDER_KINDS[k].float)) expect(solidsOf(w(kind)).length).toBeGreaterThan(0);
  });
});
