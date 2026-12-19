import { afterEach, describe, expect, it } from 'vitest';
import { release } from '../../../lib/capital/flown';
import { createBattle } from './battle';
import { POSE, WINGS, fleet, wing, shipState } from './fixtures/rts';
import { createRtsState, issueOrder, rtsHudSnapshot, selectUnit, stepRts } from './rtsRules';

afterEach(() => release('destroyer'));

describe('what the HUD reads', () => {
  it('is the plot’s state in plain values, and nothing no rule applies', () => {
    const rts = createRtsState({ wings: WINGS });
    const battle = fleet();
    wing(battle, 'bombers', 3);
    issueOrder(rts, { type: 'focus', foeId: 'moncal-1', subsystem: 'turrets' }, { battle });
    issueOrder(rts, { type: 'wing-attack', wingId: 'bombers', targetId: 'corvette-2' }, { battle });
    issueOrder(rts, { type: 'power', mode: 'weapons' });
    issueOrder(rts, { type: 'ability', id: 'tractor' });
    selectUnit(rts, { type: 'wing', id: 'bombers' });
    stepRts(rts, { battle, shipPose: POSE, dt: 0.05 });
    const snap = rtsHudSnapshot(rts, battle, { ship: () => shipState(), pose: POSE });
    expect(snap).toMatchObject({
      wave: 1, status: 'active', elapsed: 0, score: 0, kills: { fighters: 0, capitals: 0 }, hostiles: { capitals: 2, fighters: 1 },
      maneuver: 'hold', selected: { type: 'wing', id: 'bombers' },
      focus: { id: 'moncal-1', kind: 'moncal', name: null, subsystem: 'turrets', subsystems: ['hull', 'turrets'], hull: { now: 600, max: 600 }, shields: { now: 360, max: 360 }, guns: { now: 2, max: 2 }, range: 5000, bearing: 90 },
      wings: [{ id: 'fighters', craft: 0, order: null, target: null }, { id: 'interceptors', craft: 0, order: null, target: null }, { id: 'bombers', craft: 3, order: 'attack', target: 'corvette-2' }],
      abilities: { queued: ['tractor'], last: null },
      last: { type: 'ability', ok: true, why: null },
    });
    // (the reactor’s routing is the plot’s setting, and no rule reads it yet: the HUD is not told an effect)
    expect('power' in snap).toBe(false);
    expect(Object.isFrozen(snap)).toBe(true);
  });

  it('is the same object until something it shows has changed', () => {
    const rts = createRtsState();
    const battle = fleet();
    issueOrder(rts, { type: 'focus', foeId: 'moncal-1' }, { battle });
    const watch = { ship: () => shipState({ target: 'moncal-1' }), pose: POSE };
    const snap = rtsHudSnapshot(rts, battle, watch);
    stepRts(rts, { battle, ship: watch, dt: 0.05 });
    expect(rtsHudSnapshot(rts, battle, watch)).toBe(snap);
    battle.foes[0].hull -= 100;
    const next = rtsHudSnapshot(rts, battle, watch);
    expect(next).not.toBe(snap);
    expect(next.focus.hull).toEqual({ now: 500, max: 600 });
    expect(next.key).not.toBe(snap.key);
    // (with no pose given, where she lies is not said)
    expect(rtsHudSnapshot(rts, battle, shipState()).focus).toMatchObject({ range: null, bearing: null });
    expect(rtsHudSnapshot(createRtsState(), createBattle(), null)).toMatchObject({ focus: null, selected: null, hostiles: { capitals: 0, fighters: 0 } });
  });
});
