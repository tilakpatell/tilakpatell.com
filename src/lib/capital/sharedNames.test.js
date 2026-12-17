import { describe, expect, it } from 'vitest';
import { PARTS, createDamage, effectsOf as sharedEffects } from '../combat/flight/shipDamage';
import { createSystems, hit, repair } from './systems';
import { sharedNames } from './sharedNames';

const fresh = () => createSystems({ batteries: [{ id: 'port-1' }, { id: 'starboard-1' }] });

describe('a capital ship under the shared damage names', () => {
  it('reads whole as the shared contract’s whole ship, name for name', () => {
    const d = sharedNames(fresh());
    expect(Object.keys(d).sort()).toEqual([...PARTS].sort());
    for (const p of PARTS) expect(d[p]).toBe(createDamage()[p]);
  });

  it('gives each system as a share from 1 to 0', () => {
    let s = hit(fresh(), 'engines', 25);
    s = hit(s, 'shields', 50);
    const d = sharedNames(s);
    expect(d.engines).toBeCloseTo(0.75);
    expect(d.shields).toBeCloseTo(0.5);
    expect(d.guns).toBe(1);
  });

  it('reads the guns as the batteries together', () => {
    const d = sharedNames(hit(fresh(), 'battery:port-1', 30));
    expect(d.guns).toBeCloseTo(0.75);
  });

  it('turns on her engines: the wings are the engines', () => {
    const d = sharedNames(hit(fresh(), 'engines', 40));
    expect(d.wings).toBe(d.engines);
  });

  it('keeps the knock-out: a system out reads 0 until the crews have it back', () => {
    let s = hit(fresh(), 'engines', 100);
    expect(sharedNames(s).engines).toBe(0);
    s = repair(s, 4, { crews: 1 }); // 10 of 100: mended a little, still out
    expect(s.engines.health).toBeGreaterThan(0);
    expect(s.engines.out).toBe(true);
    expect(sharedNames(s).engines).toBe(0);
    s = repair(s, 8, { crews: 1 }); // 30 of 100: past the quarter
    expect(s.engines.out).toBe(false);
    expect(sharedNames(s).engines).toBeCloseTo(0.3);
  });

  it('counts a battery out as nothing of the guns', () => {
    let s = hit(fresh(), 'battery:port-1', 60);
    s = repair(s, 2, { crews: 1 }); // 5 of 60, still out
    expect(sharedNames(s).guns).toBeCloseTo(0.5);
  });

  it('a hull with no battery has whole guns, and nothing at all reads whole', () => {
    expect(sharedNames(createSystems()).guns).toBe(1);
    expect(sharedNames({})).toEqual({ engines: 1, wings: 1, guns: 1, shields: 1 });
  });

  it('is a ship the shared rules can read', () => {
    const e = sharedEffects({ ...sharedNames(hit(fresh(), 'engines', 50)), since: 0 });
    for (const v of [e.speed, e.accel, e.turn, e.roll, e.cadence, e.regen]) expect(Number.isFinite(v)).toBe(true);
    expect(e.speed).toBeLessThan(1);
  });
});
