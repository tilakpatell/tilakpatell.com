import { describe, expect, it } from 'vitest';
import { HULLS } from '../../data/hulls';
import { HEAVY_BATTERIES } from '../capital/destroyerHardpoints';
import { KINDS } from '../capital/batteries';
import { CORE } from '../capital/systems';
import { BREAKS, EXPOSED, FIT_FLOOR, gaps, MATERIALS, materialAt, PART_KINDS, partAt, partsOf, rowOf, SHIP_PARTS, TRIS } from './shipParts';

const PLAYER = ['xwing', 'falcon', 'cruiser', 'rv', 'destroyer'];
const inUnit = (p) => p.every((v) => Number.isFinite(v) && Math.abs(v) <= 0.75);
const unit = (d) => Math.abs(Math.hypot(...d) - 1) < 1e-3;

describe('shipParts', () => {
  it('has a row for every kind in data/hulls.js, done or counted as a gap', () => {
    for (const kind of Object.keys(HULLS)) expect(rowOf(kind).done === true || rowOf(kind).why === 'sphere only, not yet done').toBe(true);
    // the gap, counted: it only goes down as kinds are measured
    expect(gaps(Object.keys(HULLS)).length).toBeLessThanOrEqual(Object.keys(HULLS).length - PLAYER.length);
  });

  it('measures the five ships you fly', () => {
    expect(gaps(PLAYER)).toEqual([]);
  });

  it('keeps every row in the unit frame, each part of a known kind and material, with its source', () => {
    for (const [kind, row] of Object.entries(SHIP_PARTS)) {
      expect(row.file, kind).toMatch(/\.glb$/);
      expect(row.parts.filter((p) => p.kind === 'body')).toHaveLength(1);
      const ids = new Set();
      for (const p of row.parts) {
        expect(ids.has(p.id), `${kind} ${p.id}`).toBe(false);
        ids.add(p.id);
        expect(PART_KINDS, `${kind} ${p.id}`).toContain(p.kind);
        expect(MATERIALS, `${kind} ${p.id}`).toContain(p.material);
        expect(p.from, `${kind} ${p.id}`).toBeTruthy();
        expect(p.box).toHaveLength(6);
        for (let k = 0; k < 3; k++) expect(p.box[k] <= p.box[k + 3], `${kind} ${p.id}`).toBe(true);
        expect(inUnit(p.box), `${kind} ${p.id}`).toBe(true);
        if (p.kind === 'engine') expect(inUnit(p.at) && unit(p.axis), `${kind} ${p.id}`).toBe(true);
        if (['wing', 'foil'].includes(p.kind)) expect(inUnit(p.root), `${kind} ${p.id}`).toBe(true);
      }
      for (const m of row.mounts) {
        expect(inUnit(m.at) && unit(m.dir), `${kind} ${m.id}`).toBe(true);
        expect(m.group).toBeTruthy();
        if (m.part) expect(ids.has(m.part), `${kind} ${m.id}`).toBe(true);
      }
      for (const t of row.turrets) {
        expect(inUnit(t.pivot) && unit(t.axis), `${kind} ${t.id}`).toBe(true);
        expect(t.yawArc[0] <= t.yawArc[1] && t.pitchArc[0] <= t.pitchArc[1]).toBe(true);
        expect(t.slew).toBeGreaterThan(0);
        for (const b of t.barrels) expect(inUnit(b.at) && unit(b.dir)).toBe(true);
        for (const id of t.blockedBy) expect(ids.has(id), `${kind} ${t.id} blockedBy ${id}`).toBe(true);
      }
      expect(row.hull.tris, kind).toBeGreaterThanOrEqual(TRIS.fighter);
      expect(row.hull.fit, `${kind}: its hit hull fits the drawn model under 97%`).toBeGreaterThanOrEqual(FIT_FLOOR);
      expect(row.hull.fit).toBeLessThanOrEqual(1);
    }
  });

  it('gives each engine its own nozzle, none forward of the middle but the RV’s jets, hung at it', () => {
    expect(partsOf('xwing').parts.filter((p) => p.kind === 'engine')).toHaveLength(4);
    expect(partsOf('destroyer').parts.filter((p) => p.kind === 'engine')).toHaveLength(7);
    for (const kind of PLAYER) for (const e of partsOf(kind).parts.filter((p) => p.kind === 'engine')) expect(e.at[2], `${kind} ${e.id}`).toBeLessThan(0.02);
  });

  it('puts the X-wing’s four mouths at its foils’ fronts, a diagonal pair to a group', () => {
    const m = partsOf('xwing').mounts;
    expect(m).toHaveLength(4);
    expect(new Set(m.map((x) => x.group))).toEqual(new Set(['a', 'b']));
    for (const x of m) expect(x.at[2]).toBeGreaterThan(0.1);
  });

  it('reads the Destroyer’s eight heavy turrets from its one table, and every core system', () => {
    const d = partsOf('destroyer');
    expect(d.turrets.map((t) => t.id)).toEqual(HEAVY_BATTERIES.map((b) => b.id));
    for (const t of d.turrets) expect(Object.keys(KINDS)).toContain(t.kind);
    for (const id of Object.keys(CORE)) expect(d.systems[id], id).toBeTruthy();
    for (const b of HEAVY_BATTERIES) expect(d.systems[`battery:${b.id}`]).toBeTruthy();
    // port is +x: the port stacks are on that side
    expect(d.turrets.find((t) => t.id === 'port-1').pivot[0]).toBeGreaterThan(0);
    expect(d.systems.hangar.axis).toEqual([0, -1, 0]);
  });

  it('finds the part a point is in, the smallest box first, the body where none holds it', () => {
    expect(partAt('xwing', [0, 0.04, 0]).id).toBe('cockpit');
    expect(partAt('xwing', [0.42, 0.039, 0.1]).id).toBe('gun-upper-port');
    expect(partAt('xwing', [0, -0.07, 0.4]).id).toBe('body');
    expect(materialAt('xwing', [0, 0.04, 0])).toBe('glass');
    expect(partAt('executor', [0, 0, 0])).toBe(null);
    expect(materialAt('executor', [0, 0, 0])).toBe(null);
  });

  it('gives every breakable part a root, a seam, a mass share and a collider, and lists what a break exposes', () => {
    for (const [kind, row] of Object.entries(SHIP_PARTS)) {
      const breakable = row.parts.filter((p) => BREAKS.includes(p.kind));
      for (const p of breakable) {
        const b = p.break;
        expect(b, `${kind} ${p.id}`).toBeTruthy();
        expect(inUnit(b.root) && unit(b.seam), `${kind} ${p.id}`).toBe(true);
        expect(b.mass > 0 && b.mass <= 0.5, `${kind} ${p.id}`).toBe(true);
        expect(b.collider.shape).toBe('cuboid');
        expect(b.collider.size.every((v) => v >= 0)).toBe(true);
      }
      for (const p of row.parts.filter((x) => !BREAKS.includes(x.kind))) expect(p.break).toBeUndefined();
      expect(EXPOSED[kind].map((e) => e.part)).toEqual(breakable.map((p) => p.id));
      for (const e of EXPOSED[kind]) expect(e.shape).toBeTruthy();
    }
    // a foil comes off outward from its root at the fuselage
    expect(partsOf('xwing').parts.find((p) => p.id === 'foil-upper-port').break.seam[0]).toBeGreaterThan(0.5);
  });
});
