import { describe, expect, it } from 'vitest';
import { GRID, SUBURB, blockKind, groundAt, subBlock } from './map';
import { tilesNear } from './streetPlan';
import { SQUARE, WALK, pavingIn } from './paving';
import { LANE, WALK as WALKERS, segmentOk } from './traffic';
import { PARK } from './streetLife';

// how far a value is from the nearest street's centre line
const off = (v) => Math.abs(((((v - GRID.cell / 2) % GRID.cell) + GRID.cell * 1.5) % GRID.cell) - GRID.cell / 2);
const keys = tilesNear(60, -80, 900);
const all = keys.map((k) => pavingIn(k));
const of = (kind) => all.flatMap((f) => f[kind]);

describe('the streets laid from the kit', () => {
  it('puts asphalt under every lane and every kerbside car of a street in town', () => {
    const laid = new Set(of('asphalt').map((p) => `${Math.floor(p.x / SQUARE)},${Math.floor(p.z / SQUARE)}`));
    const under = (x, z) => laid.has(`${Math.floor(x / SQUARE)},${Math.floor(z / SQUARE)}`);
    for (let line = -360; line <= 360; line += GRID.cell)
      for (let a = -400; a <= 400; a += 7) {
        for (const across of [-PARK - 1, -LANE, 0.01, LANE, PARK + 1]) {
          if (segmentOk('x', line, a)) expect(under(a, line + across), `x ${a},${line}`).toBe(true);
          if (segmentOk('z', line, a)) expect(under(line + across, a), `z ${line},${a}`).toBe(true);
        }
      }
  });

  it('lays no square twice and none inside a lot', () => {
    const seen = new Set();
    for (const p of of('asphalt')) {
      const k = `${p.x},${p.z}`;
      expect(seen.has(k), k).toBe(false);
      seen.add(k);
      expect(Math.min(off(p.x), off(p.z))).toBeLessThan(GRID.street / 2);
    }
  });

  it('keeps the pavements to the walkers’ strip, kerb to the street, before a block', () => {
    const walks = of('walks');
    expect(walks.length).toBeGreaterThan(5000);
    for (const p of walks) {
      const across = Math.min(off(p.x), off(p.z));
      expect(across - WALK / 2).toBeCloseTo(7, 5);
      expect(across + WALK / 2).toBeCloseTo(GRID.street / 2, 5);
      expect(Math.abs(across - WALKERS)).toBeLessThan(WALK / 2);
      expect(Math.max(off(p.x), off(p.z))).toBeGreaterThan(GRID.street / 2);
      // its kerb (its +z, turned by its yaw) faces the street's centre line, and a block is behind it
      const out = [Math.sin(p.yaw), Math.cos(p.yaw)];
      expect(Math.min(off(p.x + out[0]), off(p.z + out[1]))).toBeCloseTo(across - 1, 5);
      expect(blockKind(Math.round((p.x - out[0] * 20) / GRID.cell), Math.round((p.z - out[1] * 20) / GRID.cell))).toBeTruthy();
    }
  });

  it('rounds each block’s corner at a crossing, and stripes each way in', () => {
    for (const p of of('corners')) {
      expect(off(p.x)).toBeCloseTo(8.5, 5);
      expect(off(p.z)).toBeCloseTo(8.5, 5);
      // its kerbs are its −x and its +z: both face a street
      const c = Math.cos(p.yaw);
      const s = Math.sin(p.yaw);
      for (const [dx, dz] of [
        [-c, s],
        [s, c],
      ])
        expect(Math.min(off(p.x + dx), off(p.z + dz))).toBeCloseTo(7.5, 5);
    }
    const zebras = of('zebras');
    expect(zebras.length).toBeGreaterThan(400);
    for (const p of zebras) {
      expect(Math.min(off(p.x), off(p.z))).toBeCloseTo(0, 5);
      expect(Math.max(off(p.x), off(p.z))).toBeGreaterThan(7);
      expect(Math.max(off(p.x), off(p.z))).toBeLessThan(12);
    }
  });

  it('runs the double yellow down the middle, clear of the crossings', () => {
    for (const p of of('lines')) {
      const ns = off(p.x) < off(p.z);
      expect(Math.min(off(p.x), off(p.z))).toBeCloseTo(0, 5);
      expect(Math.max(off(p.x), off(p.z))).toBeGreaterThan(12.9);
      expect(Math.abs(Math.sin(p.yaw))).toBeCloseTo(ns ? 1 : 0, 5);
    }
  });

  it('gives a tile the same streets every time, each piece in one tile only', () => {
    expect(pavingIn(keys[2])).toEqual(pavingIn(keys[2]));
    for (const kind of ['asphalt', 'walks', 'corners', 'lines', 'dashes', 'zebras']) {
      const list = of(kind);
      expect(new Set(list.map((p) => `${p.x},${p.z}`)).size, kind).toBe(list.length);
    }
  });

  it('lays nothing where there is no city', () => {
    const f = pavingIn('40,40');
    for (const list of Object.values(f)) expect(list).toEqual([]);
  });
});

describe('the suburb’s streets', () => {
  const sub = tilesNear(-2400, 100, 500).map((k) => pavingIn(k));
  // (the tiles at its eastern edge hold the city's first streets too)
  const of = (kind) => sub.flatMap((f) => f[kind]).filter((p) => p.x < SUBURB.x1 + 8);
  // how far a point is from the suburb's nearest N–S street, and its nearest E–W one
  const dx = (x) => Math.abs(((((SUBURB.x1 - x) % SUBURB.cx) + SUBURB.cx * 1.5) % SUBURB.cx) - SUBURB.cx / 2);
  const dz = (z) => Math.abs(((((z - SUBURB.cz / 2) % SUBURB.cz) + SUBURB.cz * 1.5) % SUBURB.cz) - SUBURB.cz / 2);

  it('lays its roads down the middle of every street, on flat ground', () => {
    const asphalt = of('asphalt');
    expect(asphalt.length).toBeGreaterThan(500);
    const seen = new Set();
    for (const p of asphalt) {
      expect(Math.min(dx(p.x), dz(p.z))).toBeCloseTo(0, 5);
      expect(p.size).toBeGreaterThanOrEqual(6);
      expect(groundAt(p.x, p.z)).toBe(0);
      const k = `${p.x.toFixed(2)},${p.z.toFixed(2)}`;
      expect(seen.has(k), k).toBe(false);
      seen.add(k);
    }
  });

  it('keeps its pavements between the road and the lots, a whole run from corner to corner', () => {
    const walks = of('walks');
    expect(walks.length).toBeGreaterThan(2000);
    for (const p of walks) {
      const across = Math.min(dx(p.x), dz(p.z));
      const half = (WALK * p.scale) / 2;
      expect(Math.abs(p.scale - 1)).toBeLessThan(0.03);
      expect(across - half).toBeGreaterThan(2.9);
      expect(across + half).toBeLessThan(SUBURB.street / 2 + 0.05);
      expect(Math.max(dx(p.x), dz(p.z))).toBeGreaterThan(SUBURB.street / 2);
    }
    // no slab on a lot: the Graysons' block's own ground is clear of them
    const B = subBlock(2, 4);
    for (const p of [...walks, ...of('corners')]) expect(Math.abs(p.x - B.cx) < B.w / 2 - 0.1 && Math.abs(p.z - B.cz) < B.d / 2 - 0.1).toBe(false);
  });

  it('rounds every corner and dashes the middle clear of the crossings', () => {
    for (const p of of('corners')) {
      expect(dx(p.x)).toBeCloseTo(4.5, 5);
      expect(dz(p.z)).toBeCloseTo(4.5, 5);
    }
    expect(of('dashes').length).toBeGreaterThan(100);
    for (const p of of('dashes')) {
      expect(Math.min(dx(p.x), dz(p.z))).toBeCloseTo(0, 5);
      expect(Math.max(dx(p.x), dz(p.z))).toBeGreaterThan(9);
    }
  });
});
