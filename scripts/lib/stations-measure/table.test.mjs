import { describe, expect, it } from 'vitest';
import { PROPOSED, measured, worstFirst, keyOf, against, fits, toMd } from './table.mjs';

const at = { station: 'home', where: 'x.js:1', how: 'read' };

describe('measured', () => {
  it('judges a stated size by the scale gate’s own class', () => {
    const r = measured({ ...at, thing: 'a door', is: 'door', size: [1.2, 2.2, 0.1] });
    expect(r.status).toBe('ok');
    expect(r.metres).toBeCloseTo(2.2);
    expect(r.want).toEqual([1.9, 3.5]);
    expect(r.verdict).toBe('ok');
  });
  it('says how many times out a size is, and which way', () => {
    const big = measured({ ...at, thing: 'a lamp', is: 'prop', metres: 12 });
    expect(big.status).toBe('out');
    expect(big.off).toBeCloseTo(3);
    expect(big.verdict).toBe('out, 3.00× too big');
    const small = measured({ ...at, thing: 'a door', is: 'door', metres: 0.95 });
    expect(small.verdict).toBe('out, 2.00× too small');
  });
  it('puts a single figure on the axis its class is held to', () => {
    expect(measured({ ...at, thing: 'a person', is: 'person', metres: 1.8 }).status).toBe('ok');
    expect(measured({ ...at, thing: 'a station', is: 'station', metres: 1369 }).status).toBe('ok');
  });
  it('holds a thing no class covers to a proposed range, marked as proposed', () => {
    const r = measured({ ...at, thing: 'a stair riser', proposed: 'riser', metres: 0.4 });
    expect(r.status).toBe('out');
    expect(r.cls).toBe('riser (proposed)');
    expect(r.want).toEqual(PROPOSED.riser.range);
  });
  it('has classes of their own for an arch, a cargo door, a hangar’s mouth and a lift’s plate', () => {
    for (const k of ['arch', 'archWidth', 'cargoDoor', 'mouth', 'hangar']) expect(PROPOSED[k], k).toBeTruthy();
  });
  it('every proposed range has a real-world source', () => {
    for (const [k, p] of Object.entries(PROPOSED)) {
      expect(p.range[0], k).toBeLessThan(p.range[1]);
      expect(p.source.length, k).toBeGreaterThan(10);
    }
  });
  it('writes a size no file states as unstated, with what would state it', () => {
    const r = measured({ ...at, thing: 'the pad', is: 'prop', metres: null, unstated: 'the pad’s radius in plan.js' });
    expect(r.status).toBe('unstated');
    expect(r.verdict).toBe('not stated anywhere: the pad’s radius in plan.js');
  });
  it('refuses a class the gate does not have', () => {
    expect(() => measured({ ...at, thing: 'x', is: 'spaceship', metres: 3 })).toThrow(/class/);
  });
});

describe('worstFirst', () => {
  it('ranks out by how far, then unstated, then ok', () => {
    const rows = [
      measured({ ...at, thing: 'ok door', is: 'door', metres: 2.2 }),
      measured({ ...at, thing: 'gone', is: 'door', metres: null, unstated: 'n' }),
      measured({ ...at, thing: 'little out', is: 'door', metres: 4 }),
      measured({ ...at, thing: 'far out', is: 'door', metres: 40 }),
    ];
    expect(worstFirst(rows).map((r) => r.thing)).toEqual(['far out', 'little out', 'gone', 'ok door']);
  });
});

describe('against a known-failures list', () => {
  const out = measured({ ...at, thing: 'far out', is: 'door', metres: 40 });
  const ok = measured({ ...at, thing: 'fine', is: 'door', metres: 2 });
  it('names a failure not on the list as new', () => {
    expect(against([out, ok], []).fresh).toEqual([keyOf(out)]);
  });
  it('names a listed failure that now passes, so the list shrinks', () => {
    const r = against([ok], [keyOf(ok), keyOf(out)]);
    expect(r.fresh).toEqual([]);
    expect(r.healed).toEqual([keyOf(ok), keyOf(out)]);
  });
  it('is quiet when the failures are the listed ones', () => {
    expect(against([out, ok], [keyOf(out)])).toEqual({ fresh: [], healed: [] });
  });
});

describe('fits', () => {
  it('gives the metres to spare a side and over the top, and refuses what does not go through', () => {
    const f = fits({ width: 20, height: 8, length: 35 }, { width: 50, height: 16 });
    expect(f.side).toBe(15);
    expect(f.over).toBe(8);
    expect(f.goes).toBe(true);
    expect(fits({ width: 60, height: 8, length: 35 }, { width: 50, height: 16 }).goes).toBe(false);
  });
  it('holds a pad to the ship’s length', () => {
    expect(fits({ width: 20, height: 8, length: 35 }, { diameter: 42 }).goes).toBe(true);
    expect(fits({ width: 20, height: 8, length: 35 }, { diameter: 30 }).goes).toBe(false);
  });
});

describe('toMd', () => {
  it('writes one row a thing, worst first, with where it was read', () => {
    const md = toMd([measured({ ...at, thing: 'ok door', is: 'door', metres: 2.2 }), measured({ ...at, thing: 'far out', is: 'door', metres: 40 })]);
    const lines = md.split('\n');
    expect(lines[0]).toMatch(/^\| # \| station \| thing/);
    expect(lines[2]).toMatch(/far out/);
    expect(lines[2]).toMatch(/x\.js:1/);
    expect(lines[3]).toMatch(/ok door/);
  });
});
