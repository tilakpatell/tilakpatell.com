import { describe, expect, it } from 'vitest';
import {
  CLASH_TUNING,
  arcOfMove,
  createBind,
  createOpenWorldSaberAdapter,
  evaluateBladeParry,
  evaluateBoltDeflect,
  guardMatchesArc,
  shouldTriggerBind,
  stepBind,
} from './saberClash';

describe('arcOfMove', () => {
  it('classifies Seven Forms move ids and clip names into cut planes', () => {
    expect(arcOfMove('TH').arc).toBe('thrust');
    expect(arcOfMove('OH').arc).toBe('overhead');
    expect(arcOfMove('HH').arc).toBe('overhead');
    expect(arcOfMove('UP').arc).toBe('low');
    expect(arcOfMove('LS1').arc).toBe('left');
    expect(arcOfMove('RS').arc).toBe('right');
    expect(arcOfMove('A_Luke_AttackLoop_Strike_Left').arc).toBe('left');
    expect(arcOfMove('Thrust_Slash').arc).toBe('thrust');
  });

  it('matches directional guards cleanly', () => {
    expect(guardMatchesArc('left', 'left')).toBe(true);
    expect(guardMatchesArc('right', 'left')).toBe(false);
    expect(guardMatchesArc('center', 'overhead')).toBe(true);
    expect(guardMatchesArc('center', 'thrust')).toBe(true);
    expect(guardMatchesArc('center', 'left')).toBe(false);
  });
});

describe('evaluateBladeParry', () => {
  it('awards perfect parry with chain escalation and posture shock', () => {
    const p1 = evaluateBladeParry({ raisedFor: 0.08, incomingArc: 'left', guardSide: 'left', chain: 0 });
    expect(p1.kind).toBe('parry');
    expect(p1.perfect).toBe(true);
    expect(p1.chain).toBe(1);
    expect(p1.postureShock).toBe(CLASH_TUNING.perfectPostureShock);

    const p2 = evaluateBladeParry({ raisedFor: 0.06, incomingArc: 'right', guardSide: 'right', chain: p1.chain });
    expect(p2.chain).toBe(2);
    expect(p2.postureShock).toBeGreaterThan(p1.postureShock);
    expect(p2.staminaGain).toBeGreaterThan(p1.staminaGain);
  });

  it('extends perfect window slightly on directional guard match', () => {
    const miss = evaluateBladeParry({ raisedFor: 0.155, incomingArc: 'left', guardSide: 'right' });
    const hit = evaluateBladeParry({ raisedFor: 0.155, incomingArc: 'left', guardSide: 'left' });
    expect(miss.kind).toBe('parry');
    expect(miss.perfect).toBe(false);
    expect(hit.kind).toBe('parry');
    expect(hit.perfect).toBe(true);
  });

  it('blocks instead of parrying when parryOpen is false (anti-mash rearm)', () => {
    const b = evaluateBladeParry({ raisedFor: 0.04, parryOpen: false, incomingArc: 'right', guardSide: 'right' });
    expect(b.kind).toBe('block');
    expect(b.glancing).toBe(true);
    expect(b.drainScale).toBeCloseTo(1 - CLASH_TUNING.dirBlockReduction);

    const wrong = evaluateBladeParry({ raisedFor: 0.04, parryOpen: false, incomingArc: 'left', guardSide: 'right' });
    expect(wrong.kind).toBe('block');
    expect(wrong.glancing).toBe(false);
    expect(wrong.drainScale).toBeCloseTo(1 + CLASH_TUNING.dirMismatchPenalty);
  });
});

describe('saber lock / blade bind', () => {
  it('triggers on heavy simultaneous clashes or counter-parried riposte chains, respecting cooldown', () => {
    expect(shouldTriggerBind({ bothAttacking: true, powerA: 1.4, powerB: 1.3 })).toBe(true);
    expect(shouldTriggerBind({ bothAttacking: true, powerA: 1.4, powerB: 1.0 })).toBe(false);
    expect(shouldTriggerBind({ bothAttacking: true, powerA: 0.9, powerB: 0.9 })).toBe(false);
    expect(shouldTriggerBind({ riposteParried: true, chain: 2 })).toBe(true);
    expect(shouldTriggerBind({ bothAttacking: true, powerA: 1.6, powerB: 1.6, cooldown: 2.0 })).toBe(false);
    expect(shouldTriggerBind({ bothAttacking: true, powerA: 1.6, powerB: 1.6, activeBind: true })).toBe(false);
  });

  it('resolves tug-of-war to winner when pressure reaches 1', () => {
    let bind = createBind({ a: 0, b: 1, at: [1, 2], duration: 2.5 });
    let res = null;
    for (let i = 0; i < 10; i++) {
      res = stepBind(bind, { pushA: 1, pushB: 0, mightA: 1.15, mightB: 1, dt: 1 / 60 });
      bind = res.bind;
      if (res.broken) break;
    }
    expect(res.broken).toBe(true);
    expect(res.winner).toBe(0);
    expect(res.loser).toBe(1);
    expect(res.draw).toBe(false);
  });

  it('draws cleanly on balanced timeout', () => {
    let bind = createBind({ a: 0, b: 1, duration: 0.6 });
    let res = null;
    for (let i = 0; i < 40; i++) {
      res = stepBind(bind, { pushA: 0, pushB: 0, mightA: 1, mightB: 1, dt: 1 / 60 });
      bind = res.bind;
      if (res.broken) break;
    }
    expect(res.broken).toBe(true);
    expect(res.draw).toBe(true);
    expect(res.winner).toBe(null);
  });
});

describe('evaluateBoltDeflect & open-world adapter', () => {
  it('rewards timed bolt deflection with zero drain and 1.5x speed', () => {
    expect(evaluateBoltDeflect(0.08)).toMatchObject({ perfect: true, speedMult: 1.5, costMult: 0 });
    expect(evaluateBoltDeflect(0.45)).toMatchObject({ perfect: false, speedMult: 1.0, costMult: 1 });
  });

  it('runs full guard -> perfect parry -> riposte -> anti-mash -> bind lifecycle', () => {
    const ad = createOpenWorldSaberAdapter();
    ad.setGuard(true, 1.0, 'left');
    const p = ad.resolveIncomingStrike(1.09, { incomingMove: 'LS1', guardSide: 'left' });
    expect(p.kind).toBe('parry');
    expect(p.perfect).toBe(true);
    expect(p.chain).toBe(1);
    expect(ad.riposteMultiplier(1.5)).toBe(1.35);

    // Quick re-raise inside parryRearm cannot parry
    ad.setGuard(false, 1.2);
    ad.setGuard(true, 1.35, 'right');
    const blk = ad.resolveIncomingStrike(1.38, { incomingMove: 'RS', guardSide: 'right' });
    expect(blk.kind).toBe('block');
    expect(blk.glancing).toBe(true);

    // Heavy clash enters bind and resolves on player taps
    const b0 = ad.resolveIncomingStrike(2.0, { incomingMove: 'OH', power: 1.6, bothAttacking: true, at: [2, 3] });
    expect(b0.kind).toBe('bindStart');
    let out = null;
    for (let i = 0; i < 8; i++) {
      out = ad.step(1 / 60, { pushPlayer: 1, pushFoe: 0 });
      if (out?.broken) break;
    }
    expect(out.broken).toBe(true);
    expect(out.winner).toBe('player');
    expect(ad.state().bind).toBe(null);
    expect(ad.state().bindCooldown).toBeGreaterThan(0);
  });
});
