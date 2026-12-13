import { describe, expect, it } from 'vitest';
import { SECTOR } from './address';
import { GALAXY_CELL, GALAXY_KINDS, galaxiesNear, galaxyById, galaxyCell, galaxyIn, galaxyShown, nearestGalaxy } from './galaxies';

const CELL = GALAXY_CELL * SECTOR;
const HALF = 8;
// every cell of a block round the middle, and the galaxies in it
const cells = [];
for (let z = -HALF; z <= HALF; z++) for (let y = -HALF; y <= HALF; y++) for (let x = -HALF; x <= HALF; x++) cells.push([x, y, z]);
const make = () => cells.map((c) => galaxyIn(...c)).filter(Boolean);
let kept = null;
const block = () => (kept ??= make());
const apart = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
// a hand-made galaxy, as the map hands its own in
const homeAt = (at, reach) => ({ id: 'G:home', cell: null, name: 'The Home Galaxy', at, reach, kind: 'spiral', axis: [0, 1, 0], arms: 2, wind: 3.4, old: [1, 0.64, 0.37], young: [0.46, 0.63, 1], seed: 0.37 });

describe('the universe’s galaxies', () => {
  it('are in about two cells in five, the same galaxy for every pilot, for ever', () => {
    const cell = cells.find((c) => galaxyIn(...c));
    const none = cells.find((c) => !galaxyIn(...c));
    const first = galaxyIn(...cell);
    expect(galaxyIn(...cell)).toBe(first);
    const all = make();
    expect(all.length / cells.length).toBeGreaterThan(0.37);
    expect(all.length / cells.length).toBeLessThan(0.43);
    // (the block is more than is kept, so this one is made again: from its cell’s numbers alone, the same)
    expect(galaxyIn(...cell)).toEqual(first);
    expect(galaxyIn(...none)).toBeNull();
  });

  it('are frozen, named for their kind, and say which cell is theirs', () => {
    const noun = { spiral: 'Spiral', barred: 'Bar', elliptical: 'Cloud', ring: 'Ring' };
    for (const g of block()) {
      for (const part of [g, g.cell, g.at, g.axis, g.old, g.young]) expect(Object.isFrozen(part)).toBe(true);
      expect(g.id).toBe(`G:${g.cell.join(',')}`);
      expect(galaxyIn(...g.cell)).toEqual(g);
      expect(typeof g.name).toBe('string');
      expect(g.name).toMatch(/^The [A-Z][a-z]+ (Spiral|Bar|Cloud|Ring)$/);
      expect(g.name.endsWith(noun[g.kind])).toBe(true);
    }
  });

  it('lie in their own cell with their whole reach, each of its own size, kind, lean and colours', () => {
    const kinds = new Set();
    const ways = new Set();
    for (const g of block()) {
      expect(g.reach).toBeGreaterThanOrEqual(7 * SECTOR);
      expect(g.reach).toBeLessThanOrEqual(15 * SECTOR);
      for (let i = 0; i < 3; i++) expect(Math.abs(g.at[i] - g.cell[i] * CELL) + g.reach).toBeLessThanOrEqual(CELL / 2 + 1e-6);
      expect(galaxyCell(g.at)).toEqual([...g.cell]);
      expect(Math.hypot(...g.axis)).toBeCloseTo(1, 12);
      ways.add(g.axis.map((v) => v.toFixed(2)).join());
      expect(GALAXY_KINDS).toContain(g.kind);
      kinds.add(g.kind);
      expect([2, 3, 4]).toContain(g.arms);
      if (g.kind === 'barred') expect(g.arms).toBe(2);
      expect(g.wind).toBeGreaterThanOrEqual(2.2);
      expect(g.wind).toBeLessThan(4.8);
      expect(g.seed >= 0 && g.seed < 1).toBe(true);
      for (const colour of [g.old, g.young]) {
        expect(colour).toHaveLength(3);
        for (const c of colour) expect(c >= 0 && c <= 1).toBe(true);
      }
      // (a heart is warm and its arms are cool)
      expect(g.old[0]).toBeGreaterThan(g.old[2]);
      expect(g.young[2]).toBeGreaterThan(g.young[0]);
    }
    expect([...kinds].sort()).toEqual([...new Set(GALAXY_KINDS)].sort());
    // (each turned its own way: no two hundred of them alike)
    expect(ways.size).toBeGreaterThan(200);
  });

  it('finds the cell a place is in, and the middle one for no place at all', () => {
    expect(galaxyCell([0, 0, 0])).toEqual([0, 0, 0]);
    expect(galaxyCell([CELL * 0.49, -CELL * 0.49, CELL * 0.51])).toEqual([0, 0, 1]);
    expect(galaxyCell([-3 * CELL, 7.4 * CELL, -0.6 * CELL])).toEqual([-3, 7, -1]);
    expect(galaxyCell([NaN, undefined, Infinity])).toEqual([0, 0, 0]);
    expect(galaxyCell(null)).toEqual([0, 0, 0]);
    // (and never a nought with a sign)
    for (const c of galaxyCell([-1, -1, -1])) expect(Object.is(c, 0)).toBe(true);
  });
});

describe('the galaxies round a place', () => {
  const point = [0.3 * CELL, -0.2 * CELL, 0.1 * CELL];

  it('are the biggest on its sky first, each with how far it is and how big it is there', () => {
    const rows = galaxiesNear(point);
    expect(rows.length).toBeGreaterThan(10);
    expect(rows.length).toBeLessThanOrEqual(48);
    for (let i = 1; i < rows.length; i++) expect(rows[i - 1].span).toBeGreaterThanOrEqual(rows[i].span);
    for (const g of rows) {
      expect(g).toMatchObject(galaxyIn(...g.cell));
      expect(g.dist).toBeCloseTo(apart(g.at, point), 3);
      expect(g.over).toBeCloseTo(g.dist / g.reach, 9);
      expect(g.span).toBeCloseTo(Math.atan2(g.reach, g.dist), 12);
    }
    expect(galaxiesNear(point, { most: 5 })).toEqual(rows.slice(0, 5));
    expect(galaxiesNear(point, { most: 0 })).toEqual([]);
    // (a wider look finds no fewer, and every one of the nearer cells is among them)
    const one = galaxiesNear(point, { rings: 1, most: Infinity });
    const two = galaxiesNear(point, { rings: 2, most: Infinity }).map((g) => g.id);
    expect(two.length).toBeGreaterThan(one.length);
    for (const g of one) expect(two).toContain(g.id);
    expect(galaxiesNear(null, { most: 3 })).toEqual(galaxiesNear([0, 0, 0], { most: 3 }));
  });

  it('has the home galaxy among them, and none where home is', () => {
    const g = galaxiesNear(point, { most: 1 })[0];
    // (home put in a galaxy’s own cell: that galaxy is not there)
    const inCell = homeAt(g.cell.map((c) => c * CELL), SECTOR);
    const rows = galaxiesNear(point, { home: inCell, most: Infinity });
    expect(rows.find((r) => r.id === 'G:home')).toMatchObject({ name: 'The Home Galaxy', dist: apart(inCell.at, point) });
    expect(rows.map((r) => r.id)).not.toContain(g.id);
    expect(galaxiesNear(point, { most: Infinity }).map((r) => r.id)).toContain(g.id);
    // (and in the next cell: a small home leaves it be, one near enough to touch it does not)
    const beside = [g.at[0] + CELL, g.at[1], g.at[2]];
    expect(galaxyCell(beside)).not.toEqual([...g.cell]);
    expect(galaxiesNear(point, { home: homeAt(beside, SECTOR), most: Infinity }).map((r) => r.id)).toContain(g.id);
    const wide = homeAt(beside, CELL / 2);
    const clear = galaxiesNear(point, { home: wide, most: Infinity });
    expect(clear.map((r) => r.id)).not.toContain(g.id);
    for (const r of clear) if (r.id !== 'G:home') expect(apart(r.at, wide.at)).toBeGreaterThan(2 * (r.reach + wide.reach));
    // (home is sorted with the rest: from inside it, it is the biggest thing on the sky)
    expect(galaxiesNear(beside, { home: wide })[0].id).toBe('G:home');
  });

  it('names the one a place is deepest in', () => {
    const all = block();
    for (const p of [point, [0, 0, 0], [-2.4 * CELL, 1.1 * CELL, 3.3 * CELL], all[7].at]) {
      const c = galaxyCell(p);
      let least = null;
      for (const g of all) {
        if (g.cell.some((v, i) => Math.abs(v - c[i]) > 1)) continue;
        const over = apart(g.at, p) / g.reach;
        if (!least || over < least.over) least = { id: g.id, over };
      }
      const got = nearestGalaxy(p);
      expect(got.id).toBe(least.id);
      expect(got.over).toBeCloseTo(least.over, 9);
      expect(got.dist).toBeCloseTo(got.over * got.reach, 3);
    }
    expect(nearestGalaxy(all[7].at).over).toBe(0);
    // (home counts: inside it, it is the one)
    const home = homeAt([40 * SECTOR, 0, 0], 12 * SECTOR);
    expect(nearestGalaxy([38 * SECTOR, 0, 0], { home }).id).toBe('G:home');
    expect(nearestGalaxy(all[7].at, { home }).id).toBe(all[7].id);
  });

  it('says what a cell shows: its galaxy, but none in home’s cell or near enough to touch home', () => {
    for (const g of block()) expect(galaxyShown(...g.cell)).toBe(galaxyIn(...g.cell));
    const empty = cells.find((c) => !galaxyIn(...c));
    expect(galaxyShown(...empty)).toBeNull();
    const g = block()[0];
    expect(galaxyShown(...g.cell, { home: homeAt(g.cell.map((c) => c * CELL), SECTOR) })).toBeNull();
    expect(galaxyShown(...g.cell, { home: homeAt([g.at[0] + CELL, g.at[1], g.at[2]], SECTOR) })).toBe(g);
    expect(galaxyShown(...g.cell, { home: homeAt([g.at[0] + CELL, g.at[1], g.at[2]], CELL / 2) })).toBeNull();
    // (and galaxiesNear walks it: every row but home’s is a cell’s shown galaxy)
    const home = homeAt([g.at[0] + CELL, g.at[1], g.at[2]], CELL / 2);
    for (const r of galaxiesNear(point, { home, most: Infinity })) if (r.id !== 'G:home') expect(galaxyShown(...r.cell, { home })).toBe(galaxyIn(...r.cell));
  });

  it('finds a galaxy by its id, home by home’s, and nothing by anything else', () => {
    for (const g of block()) {
      const found = galaxyById(g.id);
      expect(found).toBe(galaxyIn(...g.cell));
      expect(found).toEqual(g);
    }
    const empty = cells.find((c) => !galaxyIn(...c));
    expect(galaxyById(`G:${empty.join(',')}`)).toBeNull();
    for (const junk of ['', 'G:', 'G:1,2', 'G:1,2,x', 'G:1.5,2,3', 'E:0,0:1', 'G:home', ' G:0,0,1', null, undefined, 42, {}]) expect(galaxyById(junk)).toBeNull();
    const g = block()[0];
    const home = homeAt(g.cell.map((c) => c * CELL), SECTOR);
    expect(galaxyById('G:home', { home })).toBe(home);
    // (the galaxy home took the place of is no place)
    expect(galaxyById(g.id, { home })).toBeNull();
    expect(galaxyById(g.id, { home: homeAt([g.at[0] + CELL, g.at[1], g.at[2]], CELL / 2) })).toBeNull();
    const other = block().find((o) => apart(o.at, home.at) > 3 * CELL);
    expect(galaxyById(other.id, { home })).toEqual(other);
  });
});
