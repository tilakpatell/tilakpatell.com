import { describe, expect, it } from 'vitest';
import { ATTACKS, BROADSIDE_MIN, available, createAttacks, ready } from './attacks';

const ALL = { shields: true, bridge: true, turn: 1, thrust: 1, launches: true, sensors: 1, tractor: true, batteries: ['heavy-s1', 'heavy-s2', 'ion-p1'] };
const FACTS = { target: 'cruiser-1', side: 'starboard', inArc: { starboard: 3, port: 0 }, holding: true, ground: 'site-1' };
const ctx = (effects = {}, facts = {}) => ({ effects: { ...ALL, ...effects }, facts: { ...FACTS, ...facts } });

describe('the capital attacks', () => {
  it('are each ready at the start and wait out a long cooldown once used', () => {
    let a = createAttacks();
    for (const id of Object.keys(ATTACKS)) {
      expect(ATTACKS[id].cooldown).toBeGreaterThanOrEqual(30);
      const r = ready(a, id, 100, ctx());
      expect(r.ok).toBe(true);
      expect(r.ends).toBe(100 + ATTACKS[id].lasts);
      a = r.attacks;
      expect(available(a, id, 100 + ATTACKS[id].cooldown - 0.01, ctx())).toEqual({ ok: false, why: 'cooldown' });
      expect(available(a, id, 100 + ATTACKS[id].cooldown, ctx()).ok).toBe(true);
    }
  });

  it('need the bridge and enough heavy guns bearing for a broadside', () => {
    const a = createAttacks();
    expect(available(a, 'broadside', 0, ctx({ bridge: false }))).toEqual({ ok: false, why: 'bridge' });
    expect(available(a, 'broadside', 0, ctx({}, { inArc: { starboard: BROADSIDE_MIN - 1, port: 3 } }))).toEqual({ ok: false, why: 'heavy' });
    expect(available(a, 'broadside', 0, ctx({}, { side: 'port', inArc: { starboard: 0, port: BROADSIDE_MIN } })).ok).toBe(true);
    expect(available(a, 'broadside', 0, ctx({}, { target: null }))).toEqual({ ok: false, why: 'target' });
  });

  it('need the sensors and a working ion gun for the ion barrage', () => {
    const a = createAttacks();
    expect(available(a, 'ionBarrage', 0, ctx({ sensors: 0 }))).toEqual({ ok: false, why: 'sensors' });
    expect(available(a, 'ionBarrage', 0, ctx({ batteries: ['heavy-s1'] }))).toEqual({ ok: false, why: 'ion' });
  });

  it('need the tractor and the bridge for the tractor hold', () => {
    const a = createAttacks();
    expect(available(a, 'tractor', 0, ctx({ tractor: false }))).toEqual({ ok: false, why: 'tractor' });
    expect(available(a, 'tractor', 0, ctx({ bridge: false }))).toEqual({ ok: false, why: 'bridge' });
  });

  it('need the hangar to launch squadrons', () => {
    expect(available(createAttacks(), 'squadrons', 0, ctx({ launches: false }))).toEqual({ ok: false, why: 'hangar' });
    expect(available(createAttacks(), 'squadrons', 0, ctx({}, { target: null })).ok).toBe(true);
  });

  it('strike a ground target only while holding over its world', () => {
    const a = createAttacks();
    expect(available(a, 'orbitalStrike', 0, ctx({}, { holding: false }))).toEqual({ ok: false, why: 'hover' });
    expect(available(a, 'orbitalStrike', 0, ctx({}, { ground: null }))).toEqual({ ok: false, why: 'target' });
    expect(available(a, 'orbitalStrike', 0, ctx({ sensors: 0 }))).toEqual({ ok: false, why: 'sensors' });
  });

  it('leave a refused attack ready, and know no attack it does not have', () => {
    const a = createAttacks();
    const r = ready(a, 'broadside', 0, ctx({ bridge: false }));
    expect(r).toMatchObject({ ok: false, why: 'bridge', ends: null });
    expect(r.attacks).toBe(a);
    expect(available(a, 'ram', 0, ctx())).toEqual({ ok: false, why: 'unknown' });
  });
});
