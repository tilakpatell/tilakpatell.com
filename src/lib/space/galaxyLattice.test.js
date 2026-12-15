import { describe, expect, it } from 'vitest';
import { CELL, GAP, MEAN, cellGalaxies, cellOf, galaxiesNear, galaxyById, indexCatalogue } from './galaxyLattice';

const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const MPC = 1e6;
// a stand-in for Astra's catalogue near home (Astra's own positions: the Milky Way's heart 8 kpc off, M31's group at
// 0.77 to 0.84 Mpc, a galaxy at the catalogue's median, 76.5 Mpc): the real one is read in the Expanse's own test
const CATALOGUE = [
  { id: 'mw', pos: [-8000, 0, 0] },
  { id: 'gM31', pos: [0.37 * MPC, 0.5 * MPC, -0.45 * MPC] },
  { id: 'gM33', pos: [0.45 * MPC, 0.55 * MPC, -0.4 * MPC] },
  { id: 'gFar', pos: [60 * MPC, 20 * MPC, -42 * MPC] },
];
const index = indexCatalogue(CATALOGUE);

describe('the galaxies past and between the catalogue', () => {
  it('makes the same galaxies in a cell every time, each with an id that opens it again', () => {
    const c = [7, -2, 3];
    const a = cellGalaxies(c, index);
    expect(cellGalaxies(c, index)).toBe(a);
    expect(a.length).toBeGreaterThan(0);
    a.forEach((g, i) => {
      expect(g.id).toBe(`g1.7.-2.3.${i}`);
      expect(galaxyById(g.id, index)).toEqual(g);
      expect(cellOf(g.pos)).toEqual(c);
    });
    expect(galaxyById('g1.7.-2.3.99999', index)).toBeUndefined();
    for (const id of ['g1.1.2', 'G:1,2,3', 'g1.a.0.0.0', 'g1:7:-2:3:0', null]) expect(galaxyById(id, index)).toBeUndefined();
  });

  it('is as dense as the real universe on the mean, with walls and voids about it', () => {
    let n = 0;
    const counts = [];
    for (let x = 40; x < 70; x++) for (let z = 0; z < 30; z++) {
      const k = cellGalaxies([x, 0, z], index).length;
      counts.push(k);
      n += k;
    }
    const perMpc3 = n / (counts.length * (CELL / MPC) ** 3);
    // (900 cells, 100 of the field's grain: the mean within a third)
    expect(perMpc3).toBeGreaterThan(MEAN * 0.67);
    expect(perMpc3).toBeLessThan(MEAN * 1.33);
    // (a lognormal field: some cells near empty, some several times the mean)
    expect(Math.min(...counts)).toBeLessThan(MEAN * 1000 * 0.4);
    expect(Math.max(...counts)).toBeGreaterThan(MEAN * 1000 * 2);
  });

  it('keeps every two galaxies a gap apart, in a cell and across its faces, and clear of the catalogue’s', () => {
    const all = galaxiesNear([0.4 * MPC, 0.5 * MPC, -0.4 * MPC], 25 * MPC, index);
    for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) expect(dist(all[i].pos, all[j].pos)).toBeGreaterThanOrEqual(GAP);
  });

  it('fills the catalogue’s gaps: between M31 and a galaxy at 76 Mpc there are made ones, and no cell holds more than its share', () => {
    const a = CATALOGUE[1].pos;
    const b = CATALOGUE[3].pos;
    const mid = a.map((v, i) => (v + b[i]) / 2);
    const between = galaxiesNear(mid, dist(a, b) / 2, index).filter((g) => g.generated);
    expect(between.length).toBeGreaterThan(50);
    // the catalogue's own are found among them, not doubled
    const near = galaxiesNear(a, 0.2 * MPC, index);
    expect(near.map((g) => g.id)).toEqual(expect.arrayContaining(['gM31', 'gM33']));
    expect(near.filter((g) => g.generated).every((g) => dist(g.pos, a) >= GAP && dist(g.pos, CATALOGUE[2].pos) >= GAP)).toBe(true);
  });

  it('goes on without end: far past the catalogue, any way, a galaxy within a cell or two, and no wrap or mirror', () => {
    for (const far of [1e11, 1e12, -1e12, 2 ** 40 * CELL]) {
      for (const at of [[far, 0, 0], [0, far, 0], [far * 0.6, -far * 0.8, far * 0.3]]) {
        const near = galaxiesNear(at, 1.5 * CELL, index);
        expect(near.length, String(at)).toBeGreaterThan(0);
        expect(dist(near[0].pos, at), String(at)).toBeLessThan(1.5 * CELL);
      }
    }
    const sig = (c) => JSON.stringify(cellGalaxies(c, index).map((g) => g.pos.map((v, i) => Math.round(v - c[i] * CELL))));
    const seen = new Map();
    for (const c of [[5, 6, 7], [5 + 2 ** 32, 6, 7], [5, 6 + 2 ** 31, 7], [-5, -6, -7], [7, 6, 5], [6, 5, 7]]) {
      const s = sig(c);
      expect(seen.has(s), `${c} repeats ${seen.get(s)}`).toBe(false);
      seen.set(s, String(c));
    }
  });
});
