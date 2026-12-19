import { describe, expect, it } from 'vitest';
import { createFighter, TUNING } from './sevenForms.js';
import { FORCE, forceCost, gainForce, spendForce, regenForce, pull, slow, hold, tickForce, timeScale } from './sevenFormsForce.js';

const at = (o = {}) => Object.assign(createFighter(), { force: FORCE.start, ...o });

describe('the Force meter (the design, section 2)', () => {
  it('starts at half, is earned by fighting well, and stays inside 0 and its greatest', () => {
    const f = at();
    expect(f.force).toBe(50);
    expect(FORCE.gain).toEqual({ hit: 5, parry: 10, perfectDodge: 8, guardBreak: 6 });
    for (let n = 0; n < 20; n++) gainForce(f, 'parry');
    expect(f.force).toBe(FORCE.max);
    regenForce(f, 1000);
    expect(f.force).toBe(FORCE.max);
    gainForce(f, 'nonsense');
    expect(f.force).toBe(FORCE.max);
  });

  it('comes back two a second whatever you do', () => {
    const f = at({ force: 10 });
    regenForce(f, 2);
    expect(f.force).toBeCloseTo(14);
  });

  it('spends only what it has: a move it cannot pay for is refused, and nothing is taken', () => {
    const f = at({ force: 30 });
    expect(spendForce(f, forceCost('hold', f.form))).toBe(false);
    expect(f.force).toBe(30);
    expect(spendForce(f, forceCost('pull', f.form))).toBe(true);
    expect(f.force).toBe(5);
  });

  it('prices the moves by strength: push, pull, slow, hold; Niman pushes cheaper', () => {
    const f = at();
    expect(['push', 'pull', 'slow', 'hold'].map((m) => forceCost(m, f.form))).toEqual([30, 25, 40, 55]);
    f.form = { ...f.form, push: 1.6 };
    expect(forceCost('push', f.form)).toBeCloseTo(18.75);
  });
});

describe('the Force moves', () => {
  it('pull draws an open foe to 1.6 m in front and staggers it', () => {
    const r = pull(at(), at(), 6, 1);
    expect(r).toMatchObject({ kind: 'drawn', to: 1.6, stagger: 0.6 });
  });

  it('pull on a raised guard wears it and draws it a metre, without a stagger', () => {
    const def = at({ state: 'block' });
    const r = pull(at(), def, 6, 1);
    expect(r).toMatchObject({ kind: 'guard', to: 5, stagger: 0 });
    expect(def.posture).toBe(TUNING.posture - 20);
  });

  it('pull hardly moves a tough foe', () => {
    const def = at({ tough: true });
    expect(pull(at(), def, 6, 1)).toMatchObject({ kind: 'braced', to: 6, stagger: 0 });
    expect(def.posture).toBe(TUNING.posture - 12);
  });

  it('misses outside its reach or its cone', () => {
    expect(pull(at(), at(), 8.5, 1).kind).toBe('miss');
    expect(pull(at(), at(), 4, 0.5).kind).toBe('miss');
    expect(slow(at(), at(), 11, 1).kind).toBe('miss');
    expect(hold(at(), at(), 3, 0.2).kind).toBe('miss');
    expect(hold(at(), at({ hp: 0 }), 3, 1).kind).toBe('miss');
  });

  it('slow halves a foe’s time for 4 s, a tough one 0.7 for 2.5 s, then lets it go', () => {
    const def = at();
    expect(slow(at(), def, 5, 1)).toMatchObject({ kind: 'slowed', k: 0.5, secs: 4 });
    expect(timeScale(def)).toBe(0.5);
    tickForce(def, 3.9);
    expect(timeScale(def)).toBe(0.5);
    tickForce(def, 0.2);
    expect(timeScale(def)).toBe(1);
    const big = at({ tough: true });
    expect(slow(at(), big, 5, 1)).toMatchObject({ k: 0.7, secs: 2.5 });
  });

  it('hold freezes a foe for 1.6 s, a tough one 0.6 s', () => {
    const def = at({ state: 'attack' });
    expect(hold(at(), def, 3, 1)).toMatchObject({ kind: 'held', secs: 1.6 });
    expect(def.state).toBe('held');
    expect(def.heldT).toBe(1.6);
    tickForce(def, 1.7);
    expect(def.heldT).toBe(0);
    expect(def.state).toBe('idle');
    expect(hold(at(), at({ tough: true }), 3, 1).secs).toBe(0.6);
  });
});
