import { describe, expect, it } from 'vitest';
import { arrivalOf } from './plan.js';
import { SPRAY, sprayAt, sprayCap } from './spray.js';
import { PUFFS } from '../../../../lib/three/landing.js';

const sea = () => -40;
const WATER = { level: 0 };
const LANDING = { start: [0, 0], yaw: 0 };
const SPEC = { id: 'gen:test-1', seed: 1234, palette: { low: '#887766' } };
const skim = arrivalOf({ outcome: 'crash', landing: LANDING, spec: SPEC, groundAt: sea, water: WATER });
// the skim's bottom, read off its beats
const bottom = (() => {
  for (let t = 0; t < skim.T; t += 0.05) if (skim.at(t).beat === 'skim') return t + 1;
  return null;
})();

describe('a skim’s spray', () => {
  it('is thrown off the water under the ship at the skim’s bottom, in the puffs’ dust kind', () => {
    expect(skim.kind).toBe('skim');
    expect(bottom).not.toBeNull();
    const list = sprayAt(skim, bottom, { water: WATER });
    expect(list.length).toBeGreaterThan(10);
    const ship = skim.at(bottom).ship;
    for (const p of list) {
      expect(p.kind).toBe('dust');
      expect(p.at[1]).toBeGreaterThanOrEqual(WATER.level);
      expect(p.size).toBeGreaterThan(0);
      expect(p.opacity).toBeGreaterThan(0);
      expect(p.opacity).toBeLessThanOrEqual(1);
      // (round where the ship has just been: within a second and a half's flight)
      expect(Math.hypot(p.at[0] - ship.x, p.at[2] - ship.z)).toBeLessThan(ship.speed * SPRAY.life + 40);
    }
  });

  it('throws none out of the skim, high, with no water, or for another kind', () => {
    expect(sprayAt(skim, 0.2, { water: WATER })).toEqual([]);
    expect(sprayAt(skim, bottom, { water: null })).toEqual([]);
    expect(sprayAt(skim, bottom, { water: { level: -200 } })).toEqual([]);
    expect(sprayAt({ ...skim, kind: 'smooth' }, bottom, { water: WATER })).toEqual([]);
    expect(sprayAt(null, bottom, { water: WATER })).toEqual([]);
  });

  it('never throws more than the tier draws, nor more than SPRAY.max', () => {
    for (const [tier, count] of Object.entries(PUFFS)) {
      const cap = sprayCap(count);
      expect(cap).toBe(Math.min(60, count));
      for (let t = 0; t <= skim.T; t += 0.25) expect(sprayAt(skim, t, { water: WATER, cap }).length, `${tier} at ${t}`).toBeLessThanOrEqual(Math.min(60, count));
    }
    expect(sprayAt(skim, bottom, { water: WATER, cap: 7 })).toHaveLength(7);
    expect(sprayAt(skim, bottom, { water: WATER, cap: 0 })).toEqual([]);
  });

  it('is the same at the same moment, and after the hand-over its last puffs play out and go', () => {
    expect(sprayAt(skim, bottom, { water: WATER })).toEqual(sprayAt(skim, bottom, { water: WATER }));
    const at = sprayAt(skim, bottom, { water: WATER });
    const later = sprayAt(skim, bottom + 0.75, { water: WATER, until: bottom });
    expect(later.length).toBeGreaterThan(0);
    expect(later.length).toBeLessThan(at.length);
    const op = (l) => l.reduce((s, p) => s + p.opacity, 0);
    expect(op(later)).toBeLessThan(op(at));
    expect(sprayAt(skim, bottom + SPRAY.life + 0.01, { water: WATER, until: bottom })).toEqual([]);
  });
});
