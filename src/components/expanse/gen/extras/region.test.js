import { describe, expect, it } from 'vitest';
import { SHAPE, regionFor, shapeCount, shapeOf, shapeShare } from './region';
import { fullSector } from '../space';
import { UNIVERSE } from '../seed';
import { REGION_KINDS } from '../../../../lib/space/regions';
import { EXTRA_LISTS } from './index';

// sectors of a region kind, on the middle layer, a little way out
function sectorsOf(kind, n = 6) {
  const out = [];
  for (let x = -12; x <= 12 && out.length < n; x++)
    for (let z = -12; z <= 12 && out.length < n; z++) if (regionFor(x, 0, z)?.kind === kind && Math.max(Math.abs(x), Math.abs(z)) > 1) out.push(fullSector(UNIVERSE, x, 0, z, { lattice: false }));
  return out;
}
const mean = (sectors, list) => sectors.reduce((t, s) => t + s.extras[list].length, 0) / sectors.length;

describe('what a region makes of its sectors', () => {
  it('shapes only lists the generator has, for every region kind', () => {
    const lists = new Set([...EXTRA_LISTS, 'ice']); // (ice: an asteroid field's share that's ice)
    for (const [kind, t] of Object.entries(SHAPE)) for (const l of Object.keys(t)) if (l !== '_all') expect(lists.has(l), `${kind} ${l}`).toBe(true);
    for (const k of REGION_KINDS) expect(SHAPE[k.id], k.id).toBeTruthy();
  });

  it('leaves the core and a ctx with no region as they were', () => {
    expect(regionFor(0, 0, 0)).toBeNull();
    expect(shapeOf({}, 'debris')).toBe(1);
    expect(shapeCount({}, 'debris', 4, 6)).toBe(4);
    expect(shapeShare(null, 'comet', 0.25)).toBe(0.25);
  });

  it('never makes more of a list than its ids have room for', () => {
    for (const kind of Object.keys(SHAPE)) expect(shapeCount({ region: { kind } }, 'debris', 6, 6)).toBeLessThanOrEqual(6);
    expect(shapeShare({ region: { kind: 'ice' } }, 'ice', 0.6)).toBeLessThanOrEqual(1);
  });

  it('fills a graveyard with wreckage, a reef with nebula pockets, and leaves the Quiet quiet', () => {
    const grave = sectorsOf('grave');
    const reef = sectorsOf('reef');
    const deep = sectorsOf('deep');
    expect(mean(grave, 'debris')).toBeGreaterThan(mean(deep, 'debris') * 2);
    expect(mean(reef, 'pocket')).toBeGreaterThan(mean(deep, 'pocket') * 2);
    const total = (s) => Object.values(s.extras).reduce((t, r) => t + r.length, 0);
    expect(deep.reduce((t, s) => t + total(s), 0) / deep.length).toBeLessThan(reef.reduce((t, s) => t + total(s), 0) / reef.length);
  });

  it('puts the comets and the ice in the Rime', () => {
    const ice = sectorsOf('ice');
    const deep = sectorsOf('deep');
    expect(mean(ice, 'comet')).toBeGreaterThan(mean(deep, 'comet') * 1.5);
    const iceShare = (ss) => {
      const f = ss.flatMap((s) => s.extras.field);
      return f.filter((r) => r.kind === 'icefield').length / Math.max(1, f.length);
    };
    expect(iceShare(ice)).toBeGreaterThan(iceShare(sectorsOf('reef')));
  });
});
