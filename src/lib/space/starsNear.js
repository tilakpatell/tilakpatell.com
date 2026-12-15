// What is near a point, by Astra: the universe map's generated space read from Astra alone (the owner, 2026-12-15:
// "replace tilakpatells logic for astra for world generation completely"; docs/superpowers/plans/
// 2026-12-15-the-expanse-is-astras.md, step B2.1). Positions are parsecs in Astra's Sun-centred frame (its catalogue's:
// Astra keeps kilometres, PC of them a parsec). A star is named by its Astra address, which `lookup` and `worldOf`
// (./world.js) open: the star on the map is the system a pilot lands in.
//
// - the galaxy a point is in: the catalogue's (the smallest whose radius holds it), else one the lattice makes
//   (./galaxyLattice.js), put into Astra's own `all` the first time it is asked for, as Astra puts its x1 to x3, so
//   Astra's `system`, `lookup` and field stars work in it unchanged: its numbered systems are `u1:<its id>:<n>`;
// - the stars round it: the catalogue's (HYG and the archive's hosts, by a cell index of CELL_PC parsecs, made once)
//   and Astra's field stars of the 40-parsec cells in reach of the galaxy it is in (`s1:<galaxy>:x:y:z:i`).
//
// Needs Astra's catalogue loaded (src/astra/catalog.js's `catalogs`). Pure otherwise: no page, no three.js scene.
//
// FIELD_PC (40, Astra's cell), MOST_PC (the most a listing reaches)
// galaxyAt(pc) → Astra's galaxy a point is in, or null between them
// madeGalaxy(id) → a lattice galaxy by its id, put into Astra's `all`, or null
// starsNear(pc, radius) → [{ address, pos: [x, y, z] pc, dist, kind: 'catalogue' | 'field', name, star }], nearest first
// cellAt(pc) → the map's sector there: { key: 's1:<galaxy>:x:y:z', galaxy, cell: [x, y, z], lo, hi } (the 40-parsec
//   cell an `s1:` address names, its corners in parsecs), or null between galaxies
// cellStars(key) → every star in that cell, catalogue and field, by address (what the map's sector holds)

import { Vector3 } from 'three';
import { PC, all, clean, hash } from '../../astra/catalog.js';
import { resident } from '../../astra/fieldstars.js';
import { galaxiesNear, galaxyById, indexCatalogue } from './galaxyLattice.js';

export const FIELD_PC = 40;
export const MOST_PC = 400;
const PER_FIELD = 384; // Astra's field stars a cell (fieldstars.js)
const CELL_PC = 40;

const pcOf = (v) => [v.x / PC, v.y / PC, v.z / PC];
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

// the catalogue's galaxies, for the lattice's shortfall and for galaxyAt (made once: the catalogue is fixed)
let catalogueGalaxies = null;
function galaxiesKnown() {
  if (!catalogueGalaxies) {
    const list = [...all.values()].filter((o) => o.gal && !o.made && o.pos);
    catalogueGalaxies = { list, index: indexCatalogue(list.map((o) => ({ id: o.id, pos: pcOf(o.pos), r: o.r / PC }))) };
  }
  return catalogueGalaxies;
}

// a lattice galaxy as Astra's own: its Hubble type (what generatedCenter shapes its arms by), size, seed
const HUB = { 'Spiral galaxy': 'Sbc', 'Barred spiral galaxy': 'SBb', 'Elliptical galaxy': 'E3', 'Lenticular galaxy': 'S0', 'Irregular galaxy': 'Irr', 'Dwarf galaxy': 'dIrr' };
export function madeGalaxy(id) {
  if (all.has(id)) return all.get(id);
  const g = galaxyById(id, galaxiesKnown().index);
  if (!g) return null;
  const seed = hash(id);
  const name = `${g.kind} ${id.slice(3)}`;
  const o = { id, name, label: name, made: true, gal: true, kind: g.kind, category: 'Generated galaxies', hub: HUB[g.kind] ?? 'Sbc', seed, ratio: 0.3 + 0.7 * ((seed % 997) / 997), pos: new Vector3(...g.pos).multiplyScalar(PC), r: g.r * PC, dist: Math.hypot(...g.pos) * 3.261563777 };
  o.key = clean(o.name);
  all.set(id, o);
  return o;
}

export function galaxyAt(pc) {
  const { list } = galaxiesKnown();
  let best = null;
  for (const g of list) {
    const d = dist(pcOf(g.pos), pc);
    if (d <= g.r / PC && (!best || g.r < best.r)) best = g;
  }
  if (best) return best;
  // (a made galaxy's radius is 30 kpc at most: one whose middle is that near)
  for (const g of galaxiesNear(pc, 30000, galaxiesKnown().index)) if (g.generated && dist(g.pos, pc) <= g.r) return madeGalaxy(g.id);
  return null;
}

// the catalogue's stars by cell (HYG's and the archive's hosts, Astra's k 7 with a place)
let starCells = null;
function catalogueStars() {
  if (!starCells) {
    starCells = new Map();
    for (const o of all.values()) {
      if (o.k !== 7 || !o.pos || !/^[ht]/.test(o.id)) continue;
      const pos = pcOf(o.pos);
      const k = pos.map((v) => Math.floor(v / CELL_PC)).join(',');
      if (!starCells.has(k)) starCells.set(k, []);
      starCells.get(k).push({ address: o.id, pos, kind: 'catalogue', name: o.name, star: o });
    }
  }
  return starCells;
}

const fieldCache = new Map();
function fieldCell(g, x, y, z) {
  const k = `${g.id}:${x}:${y}:${z}`;
  if (fieldCache.has(k)) return fieldCache.get(k);
  const list = [];
  for (let i = 0; i < PER_FIELD; i++) {
    const address = `s1:${g.id}:${x}:${y}:${z}:${i}`;
    const star = resident(address);
    if (!star) break; // (out of the galaxy's reach: none in the cell)
    list.push({ address, pos: pcOf(star.pos), kind: 'field', name: star.name, star });
  }
  fieldCache.set(k, list);
  if (fieldCache.size > 256) fieldCache.delete(fieldCache.keys().next().value);
  return list;
}

export function starsNear(pc, radius) {
  if (!(radius > 0) || radius > MOST_PC) throw new Error(`starsNear: a radius from 0 to ${MOST_PC} pc, not ${radius}`);
  const out = [];
  const cells = catalogueStars();
  const lo = pc.map((v) => Math.floor((v - radius) / CELL_PC));
  const hi = pc.map((v) => Math.floor((v + radius) / CELL_PC));
  for (let x = lo[0]; x <= hi[0]; x++)
    for (let y = lo[1]; y <= hi[1]; y++)
      for (let z = lo[2]; z <= hi[2]; z++) for (const s of cells.get(`${x},${y},${z}`) ?? []) if (dist(s.pos, pc) <= radius) out.push({ ...s, dist: dist(s.pos, pc) });
  const g = galaxyAt(pc);
  if (g) {
    const at = pcOf(g.pos);
    const flo = pc.map((v, i) => Math.floor((v - at[i] - radius) / FIELD_PC));
    const fhi = pc.map((v, i) => Math.floor((v - at[i] + radius) / FIELD_PC));
    for (let x = flo[0]; x <= fhi[0]; x++)
      for (let y = flo[1]; y <= fhi[1]; y++)
        for (let z = flo[2]; z <= fhi[2]; z++) for (const s of fieldCell(g, x, y, z)) if (dist(s.pos, pc) <= radius) out.push({ ...s, dist: dist(s.pos, pc) });
  }
  return out.sort((a, b) => a.dist - b.dist);
}

const CELL_KEY = /^s1:([^:]+):(-?\d+):(-?\d+):(-?\d+)$/;

export function cellAt(pc) {
  const g = galaxyAt(pc);
  if (!g) return null;
  const at = pcOf(g.pos);
  const cell = pc.map((v, i) => Math.floor((v - at[i]) / FIELD_PC) + 0);
  const lo = cell.map((c, i) => at[i] + c * FIELD_PC);
  return { key: `s1:${g.id}:${cell.join(':')}`, galaxy: g, cell, lo, hi: lo.map((v) => v + FIELD_PC) };
}

export function cellStars(key) {
  const m = typeof key === 'string' && CELL_KEY.exec(key);
  if (!m) return [];
  const g = all.get(m[1]) ?? (m[1].startsWith('g1.') ? madeGalaxy(m[1]) : null);
  if (!g?.gal) return [];
  const cell = [Number(m[2]), Number(m[3]), Number(m[4])];
  const at = pcOf(g.pos);
  const lo = cell.map((c, i) => at[i] + c * FIELD_PC);
  const inside = (pos) => pos.every((v, i) => v >= lo[i] && v < lo[i] + FIELD_PC);
  const out = fieldCell(g, ...cell).map((s) => ({ ...s }));
  if (g.id === 'mw') {
    // (the catalogue's stars are in the Milky Way, laid by the Sun's own cells: those that fall in this one)
    const cells = catalogueStars();
    const clo = lo.map((v) => Math.floor(v / CELL_PC));
    const chi = lo.map((v) => Math.floor((v + FIELD_PC) / CELL_PC));
    for (let x = clo[0]; x <= chi[0]; x++)
      for (let y = clo[1]; y <= chi[1]; y++)
        for (let z = clo[2]; z <= chi[2]; z++) for (const s of cells.get(`${x},${y},${z}`) ?? []) if (inside(s.pos)) out.push({ ...s });
  }
  return out.sort((a, b) => (a.address < b.address ? -1 : a.address > b.address ? 1 : 0));
}
