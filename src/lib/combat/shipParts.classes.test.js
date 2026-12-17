import { describe, expect, it } from 'vitest';
import { CLASS_IDS, classOf } from './flight/classes';
import { CORE } from '../capital/systems';
import { KINDS } from '../capital/batteries';
import { CLASS_PARTS, partsOf, SHIP_PARTS } from './shipParts';

// each class's ships, as measured: the parts its job needs, and guns that point the way it fights
const kindsOf = (id) => Object.keys(SHIP_PARTS).filter((k) => classOf(k) === id);
const has = (kind, part) => partsOf(kind).parts.some((p) => p.kind === part);
const forward = (d) => d[2] > 0.9;

describe('shipParts, class by class', () => {
  it('names the parts of every class, and every measured kind has a class', () => {
    expect(Object.keys(CLASS_PARTS).sort()).toEqual([...CLASS_IDS].sort());
    for (const kind of Object.keys(SHIP_PARTS)) expect(classOf(kind), kind).not.toBe(null);
  });

  it('measures the TIEs, the A-wing and the Y-wing', () => {
    for (const kind of ['tie', 'interceptor', 'tieadvanced', 'tiedefender', 'tiestriker', 'tiebomber', 'awing', 'ywing']) expect(partsOf(kind), kind).not.toBe(null);
  });

  it('gives every measured ship the parts its class needs', () => {
    for (const id of CLASS_IDS) for (const kind of kindsOf(id)) for (const part of CLASS_PARTS[id]) expect(has(kind, part), `${id} ${kind} has a ${part}`).toBe(true);
  });

  it('interceptors: fixed guns forward at the tips, no turret, two engines', () => {
    const kinds = kindsOf('interceptor');
    expect(kinds.sort()).toEqual(['awing', 'interceptor', 'tieadvanced', 'tiedefender']);
    for (const kind of kinds) {
      const row = partsOf(kind);
      expect(row.turrets, kind).toEqual([]);
      expect(row.mounts.length, kind).toBeGreaterThanOrEqual(2);
      for (const m of row.mounts) expect(forward(m.dir), `${kind} ${m.id}`).toBe(true);
      expect(row.parts.filter((p) => p.kind === 'engine'), kind).toHaveLength(2);
    }
    // the interceptor's four and the Defender's six, out at the wingtips
    expect(partsOf('interceptor').mounts).toHaveLength(4);
    expect(partsOf('tiedefender').mounts).toHaveLength(6);
    for (const m of partsOf('interceptor').mounts) expect(Math.abs(m.at[0])).toBeGreaterThan(0.35);
    expect(partsOf('tiedefender').parts.filter((p) => p.kind === 'wing')).toHaveLength(3);
  });

  it('fighters: forward guns, and each TIE’s wings come off at its pylons', () => {
    for (const kind of kindsOf('fighter')) for (const m of partsOf(kind).mounts) expect(forward(m.dir), `${kind} ${m.id}`).toBe(true);
    const tie = partsOf('tie');
    expect(tie.mounts.map((m) => m.group)).toEqual(['pair', 'pair']);
    for (const side of ['port', 'starboard']) {
      const wing = tie.parts.find((p) => p.id === `wing-${side}`);
      expect(Math.sign(wing.break.seam[0])).toBe(side === 'port' ? 1 : -1);
    }
    // the striker's cannons are at its wingtips, ahead of its body
    for (const m of partsOf('tiestriker').mounts) expect(Math.abs(m.at[0])).toBeGreaterThan(0.5);
  });

  it('bombers: a bay or launcher that fires forward, guns ahead, and the Y-wing’s ion turret over the top', () => {
    expect(kindsOf('bomber').sort()).toEqual(['tiebomber', 'ywing']);
    for (const kind of kindsOf('bomber')) {
      const ord = partsOf(kind).mounts.filter((m) => m.group === 'ordnance');
      expect(ord.length, kind).toBeGreaterThanOrEqual(1);
      for (const m of ord) expect(partsOf(kind).parts.find((p) => p.id === m.part).kind).toBe('ordnance');
    }
    // the TIE bomber's cockpit is its starboard pod, its bay the port
    const sa = partsOf('tiebomber').parts;
    expect(sa.find((p) => p.id === 'cockpit').box[3]).toBeLessThan(0);
    expect(sa.find((p) => p.id === 'ordnance').box[0]).toBeGreaterThan(0);
    const ion = partsOf('ywing').turrets.find((t) => t.id === 'ion');
    expect(ion.pitchArc[0]).toBeGreaterThanOrEqual(0);
    expect(ion.barrels).toHaveLength(2);
  });

  it('the others measured so far keep their class’s parts: the Falcon its turrets, the Destroyer its systems', () => {
    expect(kindsOf('freighter')).toEqual(['falcon']);
    expect(kindsOf('gunship')).toEqual(['rv']);
  });

  it('capitals and corvettes: the eight in sections, every systems.js id placed, a battery a system of its own', () => {
    const EIGHT = ['venator', 'lucrehulk', 'acclamator', 'munificent', 'providence', 'hammerhead', 'interdictor', 'moncal'];
    // the Destroyer reads the same way: all nine in sections
    for (const kind of [...EIGHT, 'destroyer']) {
      const row = partsOf(kind);
      expect(row, kind).not.toBe(null);
      expect(['capital', 'corvette']).toContain(classOf(kind));
      const sections = row.parts.filter((p) => p.kind === 'section');
      expect(sections.length, kind).toBeGreaterThanOrEqual(3);
      // each section breaks away at its join, and together they span the ship's length
      for (const s of sections) expect(s.break.root, `${kind} ${s.id}`).toEqual(s.root);
      expect(Math.min(...sections.map((s) => s.box[2])), kind).toBeLessThanOrEqual(-0.49);
      expect(Math.max(...sections.map((s) => s.box[5])), kind).toBeGreaterThanOrEqual(0.49);
      for (const id of Object.keys(CORE)) expect(row.systems[id], `${kind} ${id}`).toBeTruthy();
      for (const t of row.turrets) {
        expect(Object.keys(KINDS), `${kind} ${t.id}`).toContain(t.kind);
        expect(row.systems[`battery:${t.id}`], `${kind} ${t.id}`).toBeTruthy();
      }
      expect(row.turrets.length, kind).toBeGreaterThanOrEqual(2);
      expect(row.systems.hangar.axis, kind).toBeTruthy();
    }
    // the Venator's eight turrets are its own mesh's, four a side; the Lucrehulk is a ring round a core
    expect(partsOf('venator').turrets.filter((t) => t.pivot[0] > 0)).toHaveLength(4);
    expect(partsOf('lucrehulk').parts.filter((p) => p.kind === 'section').map((p) => p.id).sort()).toEqual(['section-core', 'section-ring-port', 'section-ring-starboard']);
    expect(partsOf('destroyer').parts.filter((p) => p.kind === 'section').map((p) => p.id)).toEqual(['section-aft', 'section-mid', 'section-fore']);
    // the Interdictor's wells are sensors parts, both inside the sensors system's box
    const wells = partsOf('interdictor').parts.filter((p) => p.id.startsWith('well-'));
    expect(wells.map((p) => p.kind)).toEqual(['sensors', 'sensors']);
    const sb = partsOf('interdictor').systems.sensors.box;
    for (const w of wells) for (let k = 0; k < 3; k++) expect(w.box[k] >= sb[k] && w.box[k + 3] <= sb[k + 3]).toBe(true);
    // the corvettes: each in sections, its bridge, bells and batteries placed; no tractor, a hangar only where it carries craft
    for (const kind of ['nebulon', 'lightcruiser', 'gozanti', 'transport', 'gauntlet', 'corvette']) {
      const row = partsOf(kind);
      expect(classOf(kind), kind).toBe('corvette');
      expect(row.parts.filter((p) => p.kind === 'section'), kind).toHaveLength(3);
      for (const id of ['bridge', 'engines', 'sensors']) expect(row.systems[id], `${kind} ${id}`).toBeTruthy();
      expect(row.systems.tractor, kind).toBeUndefined();
      for (const t of row.turrets) expect(row.systems[`battery:${t.id}`], `${kind} ${t.id}`).toBeTruthy();
    }
    expect(partsOf('corvette').parts.filter((p) => p.kind === 'engine')).toHaveLength(11);
    expect(partsOf('gozanti').systems.hangar.axis).toEqual([0, -1, 0]);
    expect(kindsOf('capital').sort()).toEqual(['destroyer', 'interdictor', 'lucrehulk', 'moncal', 'munificent', 'providence', 'venator']);
  });
});
