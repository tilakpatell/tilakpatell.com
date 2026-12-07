import { describe, expect, it } from 'vitest';
import { STATION_KINDS } from './stations';
import { binsAt, boardAt, frameOf, handsAt, handsTarget, plateAt, targets, toolAt } from './spots';

const flat = (x, z) => Math.hypot(x, z);

describe('where things are on a station’s worktop', () => {
  it('sets the work in the middle, the bins to the cook’s left and the tools to their right', () => {
    for (const kind of STATION_KINDS) {
      const f = frameOf(kind);
      expect(Math.hypot(...f.u)).toBeCloseTo(1);
      expect(f.u[0] * f.l[0] + f.u[1] * f.l[1]).toBeCloseTo(0);
      expect(targets(kind, 'work')[0]).toMatchObject({ x: 0, z: 0 });
      expect(binsAt(kind).l).toBeLessThan(0);
      const [tx, tz] = toolAt(kind, 0);
      expect(tx * f.l[0] + tz * f.l[1]).toBeGreaterThan(0.5);
    }
  });

  it('keeps the tools apart, row by row', () => {
    const at = [0, 1, 2, 3, 4, 5].map((i) => toolAt('tawa', i));
    for (let i = 0; i < at.length; i++) for (let j = i + 1; j < at.length; j++) expect(flat(at[i][0] - at[j][0], at[i][1] - at[j][1])).toBeGreaterThan(0.15);
  });

  it('puts the stove’s board toward the cook, and your tray in front to the right', () => {
    const b = boardAt();
    const { u, l } = frameOf('stove');
    expect(b.x * u[0] + b.z * u[1]).toBeGreaterThan(0);
    expect(targets('stove', 'board')[0]).toMatchObject({ x: b.x, z: b.z });
    for (const kind of STATION_KINDS) {
      const [x, , z] = handsAt(kind);
      const f = frameOf(kind);
      expect(x * f.l[0] + z * f.l[1]).toBeGreaterThan(0);
      expect(handsTarget(kind)).toMatchObject({ x, z });
    }
    expect(l).toHaveLength(2);
  });

  it('gives the idli tray its four moulds and the serving tray a target per plate laid', () => {
    expect(targets('steamer', 'mould')).toHaveLength(4);
    expect(targets('plating', 'plate', { plates: [] })).toEqual([]);
    const two = targets('plating', 'plate', { plates: [{ base: 'plate' }, { base: 'leaf' }] }, { top: () => 0.01 });
    expect(two).toHaveLength(2);
    expect(two[0]).toMatchObject({ x: plateAt(0)[0], z: plateAt(0)[2] });
    expect(targets('plating', 'tray', { plates: [] })).toHaveLength(1);
    expect(targets('tawa', 'tray')).toEqual([]);
  });
});
