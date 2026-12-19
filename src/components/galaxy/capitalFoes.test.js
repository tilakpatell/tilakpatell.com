import { describe, expect, it } from 'vitest';
import { KIT_MOUNTS } from './capitalKitMounts';
import { HULLS } from '../../data/hulls';
import { fireOf, foeSide, metresOf } from './capitalFoes';
import { gunsOf, HARDPOINTS } from './capitalHardpoints';
import { MODELS } from './models';

describe('who a flown capital ship fights', () => {
  it('is a side of the galaxy’s own battle, each ship at its true length and with a model', () => {
    const side = foeSide('tatooine');
    expect(side.name).toBe('The Battle of Tatooine');
    expect(side.ships[0]).toEqual({ kind: 'moncal', metres: 1200, name: null, guns: KIT_MOUNTS.moncal.map((m) => m.at), fire: 'rebel' });
    expect(side.ships.map((s) => s.name)).toContain('Tantive IV');
    for (const s of [...side.ships, ...side.fighters]) {
      expect(MODELS[s.kind].url).toMatch(/\.glb$/);
      expect(s.metres).toBe(metresOf(s.kind));
    }
    expect(side.fighters.map((f) => f.kind)).toContain('xwing');
  });

  it('falls back to the war’s usual line for a system with no battle of its own', () => {
    expect(foeSide('no-such-system').ships.length).toBeGreaterThan(0);
  });

  it('gives the other side when asked', () => {
    expect(foeSide('tatooine', { side: 'dark' }).ships[0].kind).toBe('destroyer');
  });

  it('fields the Clone Wars’ ships at their own lengths, each firing from its own guns, in its own side’s colour', () => {
    expect(metresOf('moncal')).toBe(HULLS.moncal.metres);
    expect(metresOf('venator')).toBe(HULLS.venator.metres);
    const republic = foeSide('geonosis', { war: 'clone', side: 'light' });
    expect(republic.ships[0]).toMatchObject({ kind: 'venator', metres: 1137, fire: 'republic' });
    expect(republic.ships[0].guns).toBe(HARDPOINTS.venator);
    const droids = foeSide('geonosis', { war: 'clone', side: 'dark' });
    expect(droids.ships[0]).toMatchObject({ kind: 'lucrehulk', metres: 3170, fire: 'separatist' });
    expect(droids.ships[0].guns).toHaveLength(18);
    expect(fireOf('corvette')).toBe('rebel');
  });
});

describe('a capital ship’s own guns', () => {
  it('the Venator has its eight turrets, four a side, on its upper hull aft of the middle', () => {
    const g = gunsOf('venator');
    expect(g).toHaveLength(8);
    expect(g.filter((p) => p[0] > 0)).toHaveLength(4);
    expect(g.filter((p) => p[0] < 0)).toHaveLength(4);
    // (bow −z in a unit-long frame: aft is +z, the hull half a unit either way)
    for (const p of g) {
      expect(p[2]).toBeGreaterThan(0);
      expect(p[2]).toBeLessThan(0.5);
      expect(Math.abs(p[0])).toBeLessThan(0.25);
    }
    // each has its twin across the centreline
    for (const p of g) expect(g.some((q) => Math.abs(q[0] + p[0]) < 0.002 && Math.abs(q[2] - p[2]) < 0.002)).toBe(true);
  });

  it('the Lucrehulk has its eighteen cannon round the ring’s rim, nine a side, upper and lower', () => {
    const g = gunsOf('lucrehulk');
    expect(g).toHaveLength(18);
    expect(g.filter((p) => p[0] > 0)).toHaveLength(9);
    expect(new Set(g.map((p) => Math.round(p[1] * 100))).size).toBe(2);
    for (const p of g) expect(Math.hypot(p[0], p[2])).toBeGreaterThan(0.38);
  });

  it('the Imperial II has its eight heavy barbettes, four a side, mirrored aft of the bow', () => {
    const g = gunsOf('destroyer');
    expect(g).toHaveLength(8);
    expect(g.filter((p) => p[0] > 0)).toHaveLength(4);
    expect(g.filter((p) => p[0] < 0)).toHaveLength(4);
    for (const p of g) {
      expect(p[2]).toBeGreaterThan(0);
      expect(p[2]).toBeLessThan(0.3);
      expect(g.some((q) => Math.abs(q[0] + p[0]) < 1e-4 && Math.abs(q[2] - p[2]) < 1e-4)).toBe(true);
    }
  });

  it('a ship whose model names no gun fires from the site’s gun kit stood on it', () => {
    expect(gunsOf('moncal')).toEqual(KIT_MOUNTS.moncal.map((m) => m.at));
    expect(gunsOf('corvette')).toEqual(KIT_MOUNTS.corvette.map((m) => m.at));
    expect(gunsOf('no-such-ship')).toBeNull();
  });
});
