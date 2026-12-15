import { describe, expect, it } from 'vitest';
import { BACK_AT, CORE, ENGINE_FLOOR, createSystems, effectsOf, hit, repair, scarsOf } from './systems';

const fresh = () => createSystems({ batteries: [{ id: 'heavy-s1' }, { id: 'ion-p1' }] });

describe('a capital ship’s systems', () => {
  it('start whole, each with its own health, a battery a system of its own', () => {
    const s = fresh();
    for (const id of Object.keys(CORE)) expect(s[id]).toEqual({ health: CORE[id].max, max: CORE[id].max, out: false });
    expect(s['battery:heavy-s1'].out).toBe(false);
    expect(effectsOf(s)).toEqual({ shields: true, bridge: true, turn: 1, thrust: 1, launches: true, sensors: 1, tractor: true, batteries: ['heavy-s1', 'ion-p1'] });
  });

  it('lose their ability when knocked out: no shields, a slower turn, no launches, blind sensors', () => {
    let s = fresh();
    s = hit(s, 'shields', 500);
    expect(effectsOf(s).shields).toBe(false);
    s = hit(s, 'engines', 60);
    expect(effectsOf(s).turn).toBeCloseTo(ENGINE_FLOOR + (1 - ENGINE_FLOOR) * 0.4, 9);
    expect(effectsOf(hit(s, 'engines', 40)).turn).toBe(0);
    s = hit(s, 'hangar', 100);
    expect(effectsOf(s).launches).toBe(false);
    s = hit(s, 'sensors', 100);
    expect(effectsOf(s).sensors).toBe(0);
    s = hit(s, 'battery:heavy-s1', 999);
    expect(effectsOf(s).batteries).toEqual(['ion-p1']);
  });

  it('lose the tractor with the bridge, and take no harm from nothing or from a system they lack', () => {
    const s = hit(fresh(), 'bridge', 100);
    expect(effectsOf(s).bridge).toBe(false);
    expect(effectsOf(s).tractor).toBe(false);
    expect(hit(s, 'galley', 50)).toBe(s);
    expect(hit(s, 'shields', 0)).toBe(s);
  });

  it('are repaired by the crew over time, the weightiest first, and work again only past the line', () => {
    let s = hit(hit(fresh(), 'hangar', 100), 'bridge', 100);
    s = repair(s, 1, { crews: 1 });
    expect(s.bridge.health).toBeGreaterThan(0); // (the bridge before the hangar)
    expect(s.hangar.health).toBe(0);
    const toBack = (BACK_AT * 100) / 2.5;
    s = repair(s, toBack - 2, { crews: 1 });
    expect(s.bridge.out).toBe(true);
    s = repair(s, 2, { crews: 1 });
    expect(s.bridge.out).toBe(false);
    expect(effectsOf(s).bridge).toBe(true);
    // never past whole
    s = repair(s, 10000, { crews: 6 });
    expect(s.bridge.health).toBe(100);
    expect(s.hangar.health).toBe(100);
  });

  it('show their damage on the hull: scorch, then a hole, then fire', () => {
    const mounts = { shields: { at: [0, 50, 0], size: 40 }, engines: { at: [0, 0, 700], size: 80 } };
    expect(scarsOf(fresh(), mounts)).toEqual([]);
    expect(scarsOf(hit(fresh(), 'shields', 30), mounts).map((x) => x.kind)).toEqual(['scorch']);
    expect(scarsOf(hit(fresh(), 'shields', 60), mounts).map((x) => x.kind)).toEqual(['hole', 'scorch']);
    const burning = scarsOf(hit(fresh(), 'engines', 100), mounts);
    expect(burning.map((x) => x.kind)).toEqual(['fire', 'hole', 'scorch']);
    expect(burning[0].at).toEqual([0, 0, 700]);
  });
});
