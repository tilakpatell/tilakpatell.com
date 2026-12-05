import { describe, expect, it } from 'vitest';
import { GRID, blockKind, buildWorld, near } from './map';
import { furnitureIn, isTenement, tilesNear } from './streetPlan';
import { PARK, lifeIn, shopsOf } from './streetLife';
import { LANE } from './traffic';

const world = buildWorld();
// how far a point is from the nearest street's centre line, each way
const off = (v) => Math.abs((((v - GRID.cell / 2) % GRID.cell) + GRID.cell * 1.5) % GRID.cell - GRID.cell / 2);
const keys = tilesNear(60, -80, 1200);
const all = keys.map((k) => lifeIn(world, k));
const of = (kind) => all.flatMap((f) => f[kind]);
const PAVEMENT = ['benches', 'bins', 'hydrants', 'posts', 'papers', 'shelters'];
const inABox = (x, z) => near(world, x, z, 4).some((b) => x > b.x0 && x < b.x1 && z > b.z0 && z < b.z1 && (b.y0 ?? 0) < 3);

describe('the parked cars', () => {
  const parked = of('parked');

  it('fills the kerbs, more of them downtown than far out', () => {
    expect(parked.length).toBeGreaterThan(1500);
    const round = (x, z, r) => parked.filter((c) => Math.hypot(c.x - x, c.z - z) < r).length;
    expect(round(60, -80, 300)).toBeGreaterThan(round(900, 700, 300));
  });

  it('keeps every one at the kerb: out of the moving lane, inside the road, off the crossings', () => {
    for (const c of parked) {
      const across = Math.min(off(c.x), off(c.z));
      const along = Math.max(off(c.x), off(c.z));
      // (a van is 2 m wide: its inner side past the moving cars', its outer side short of the kerb at 7)
      expect(across - 1).toBeGreaterThan(LANE + 1);
      expect(across + 1).toBeLessThan(7.2);
      expect(Math.abs(across - PARK)).toBeLessThan(0.2);
      expect(along).toBeGreaterThan(20);
    }
  });

  it('points each the way its lane runs', () => {
    for (const c of parked) {
      const ns = off(c.x) < off(c.z); // (on a N–S street)
      const line = ns ? Math.round((c.x - 40) / 80) * 80 + 40 : Math.round((c.z - 40) / 80) * 80 + 40;
      const s = Math.sign((ns ? c.x : c.z) - line);
      // (./traffic.js: a N–S car heading +z keeps to x = line − LANE, an E–W car heading +x to z = line + LANE)
      const want = ns ? (s < 0 ? 0 : Math.PI) : s > 0 ? Math.PI / 2 : -Math.PI / 2;
      expect(Math.abs(c.yaw - want)).toBeLessThan(0.05);
      expect([0, 1, 2, 3]).toContain(c.kind);
    }
  });

  it('leaves no two in one place and none where a bus stops', () => {
    const seen = new Set();
    for (const c of parked) {
      const k = `${Math.round(c.x / 3)},${Math.round(c.z / 3)}`;
      expect(seen.has(k)).toBe(false);
      seen.add(k);
    }
    for (const s of of('shelters')) for (const c of parked) if (Math.abs(c.x - s.x) < 6 && Math.abs(c.z - s.z) < 6) expect(Math.hypot(c.x - s.x, c.z - s.z)).toBeGreaterThan(5);
  });
});

describe('the pavements', () => {
  it('stands everything on a pavement, off the crossings and out of every box', () => {
    for (const kind of PAVEMENT) {
      const list = of(kind);
      expect(list.length, kind).toBeGreaterThan(20);
      for (const p of list) {
        const across = Math.min(off(p.x), off(p.z));
        expect(across, kind).toBeGreaterThan(7.2);
        expect(across, kind).toBeLessThan(10);
        expect(Math.max(off(p.x), off(p.z)), kind).toBeGreaterThanOrEqual(15);
        expect(inABox(p.x, p.z), kind).toBe(false);
      }
    }
  });

  it('keeps clear of the lamps and the street trees', () => {
    const fixed = keys.map((k) => furnitureIn(world, k)).flatMap((f) => [...f.lamps, ...f.trees, ...f.lights, ...f.stops]);
    const grid = new Map();
    for (const p of fixed) {
      const k = `${Math.round(p.x / 4)},${Math.round(p.z / 4)}`;
      if (!grid.has(k)) grid.set(k, []);
      grid.get(k).push(p);
    }
    for (const kind of PAVEMENT)
      for (const p of of(kind)) {
        const gx = Math.round(p.x / 4);
        const gz = Math.round(p.z / 4);
        for (let i = gx - 1; i <= gx + 1; i++) for (let j = gz - 1; j <= gz + 1; j++) for (const q of grid.get(`${i},${j}`) ?? []) expect(Math.hypot(p.x - q.x, p.z - q.z), kind).toBeGreaterThan(0.9);
      }
  });

  it('gives a tile the same things every time, each in one tile only', () => {
    expect(lifeIn(world, keys[3])).toEqual(lifeIn(world, keys[3]));
    const seen = new Set();
    for (const kind of ['parked', ...PAVEMENT])
      for (const p of of(kind)) {
        const k = `${kind}:${p.x.toFixed(2)},${p.z.toFixed(2)}`;
        expect(seen.has(k), k).toBe(false);
        seen.add(k);
      }
  });
});

describe('the ground floors', () => {
  const shops = of('shops');
  const byId = new Map(world.buildings.map((b) => [b.id, b]));

  it('opens shops along the streets, none on a tenement, a warehouse or a landmark’s block', () => {
    expect(shops.length).toBeGreaterThan(1500);
    for (const s of shops) {
      const b = byId.get(s.id);
      expect(isTenement(b)).toBe(false);
      expect(blockKind(Math.round(b.x / 80), Math.round(b.z / 80))).toBe('built');
    }
  });

  it('sets each window on a wall of its own building, facing the street, clear of its corners', () => {
    for (const s of shops) {
      const b = byId.get(s.id);
      const out = [Math.sin(s.yaw), Math.cos(s.yaw)]; // (its +z turned by its yaw)
      const onX = Math.abs(out[0]) > 0.5;
      // on the wall: half the building from its middle along the way it faces
      expect(onX ? (s.x - b.x) * out[0] : (s.z - b.z) * out[1]).toBeCloseTo((onX ? b.w : b.d) / 2, 5);
      // within the wall's length
      expect(Math.abs(onX ? s.z - b.z : s.x - b.x) + s.w / 2).toBeLessThan((onX ? b.d : b.w) / 2 - 1);
      expect(s.w).toBeGreaterThan(4);
      // and a pavement is a few metres before it
      const front = [s.x + out[0] * 6, s.z + out[1] * 6];
      expect(Math.min(off(front[0]), off(front[1]))).toBeLessThan(10);
    }
  });

  it('puts the cafés’ tables on the forecourt: off the pavement, out of every box', () => {
    const cafes = of('cafes');
    expect(cafes.length).toBeGreaterThan(60);
    for (const c of cafes) {
      expect(Math.min(off(c.x), off(c.z))).toBeGreaterThan(10.9);
      expect(inABox(c.x, c.z)).toBe(false);
    }
  });

  it('gives a building the same shops every time', () => {
    const b = world.buildings.find((x) => shopsOf(x).shops.length > 2);
    expect(shopsOf(b)).toEqual(shopsOf(b));
  });
});
