import { describe, expect, it } from 'vitest';
import { createFighter } from './sevenForms.js';
import { FINISH, earned, beginFinish, stepFinish, interruptFinish } from './sevenFormsFinish.js';

const body = (o = {}) => Object.assign(createFighter(), { hpMax: 100, ...o });
const REACH = 2.4;

describe('finishers are earned (the design, section 2)', () => {
  it('on a broken guard, in reach and in front', () => {
    expect(earned(body(), body({ state: 'stagger', broken: true }), 2, 1, REACH)).toBe(true);
    expect(earned(body(), body({ state: 'stagger', broken: true }), REACH + 0.5, 1, REACH)).toBe(false);
    expect(earned(body(), body({ state: 'stagger', broken: true }), 2, 0.3, REACH)).toBe(false);
  });

  it('on a foe at a fifth of its health or less in any stagger, not above it', () => {
    expect(earned(body(), body({ state: 'stagger', hp: 20 }), 2, 1, REACH)).toBe(true);
    expect(earned(body(), body({ state: 'stagger', hp: 21 }), 2, 1, REACH)).toBe(false);
    expect(earned(body(), body({ state: 'idle', hp: 5 }), 2, 1, REACH)).toBe(false);
  });

  it('on a foe held by the Force at 35% or less', () => {
    expect(earned(body(), body({ state: 'held', hp: 35 }), 2, 1, REACH)).toBe(true);
    expect(earned(body(), body({ state: 'held', hp: 36 }), 2, 1, REACH)).toBe(false);
  });

  it('never by a giver who is busy, nor on the dead', () => {
    expect(earned(body({ state: 'attack' }), body({ state: 'stagger', broken: true }), 2, 1, REACH)).toBe(false);
    expect(earned(body(), body({ state: 'stagger', broken: true, hp: 0 }), 2, 1, REACH)).toBe(false);
  });
});

describe('a finisher', () => {
  it('takes its foe for 0.6 s, then kills one not tough', () => {
    const g = body();
    const t = body({ state: 'stagger', broken: true, hp: 70 });
    beginFinish(g, 0, t, 1);
    expect(g.state).toBe('finisher');
    expect(t.state).toBe('taken');
    expect(g.finisher).toEqual({ as: 'giver', with: 1, t: 0, dur: FINISH.dur });
    expect(t.finisher).toMatchObject({ as: 'taker', with: 0 });
    expect(stepFinish(g, t, 0.5)).toBe(null);
    const r = stepFinish(g, t, 0.15);
    expect(r).toEqual({ dmg: 70, dead: true });
    expect(t.hp).toBe(0);
    expect(t.finisher).toBe(null);
    // the giver's recovery: a second more in the finisher, then free
    expect(g.state).toBe('finisher');
    expect(stepFinish(g, t, FINISH.after - 0.2)).toBe(null);
    expect(g.state).toBe('finisher');
    expect(stepFinish(g, t, 0.25)).toBe(null);
    expect(g.state).toBe('idle');
    expect(g.finisher).toBe(null);
  });

  it('takes 40 from a tough foe over 60 and staggers it', () => {
    const g = body();
    const t = body({ state: 'stagger', broken: true, hp: 150, hpMax: 200, tough: true });
    beginFinish(g, 0, t, 1);
    expect(stepFinish(g, t, 1)).toEqual({ dmg: 40, dead: false, stagger: 1.2 });
    expect(t.hp).toBe(110);
    expect(t.state).toBe('stagger');
    expect(t.broken).toBe(false);
  });

  it('kills a tough foe at 60 or less', () => {
    const g = body();
    const t = body({ state: 'stagger', broken: true, hp: 60, tough: true });
    beginFinish(g, 0, t, 1);
    expect(stepFinish(g, t, 1)).toEqual({ dmg: 60, dead: true });
  });

  it('broken off leaves the giver reeling and lets the foe go with its guard at half', () => {
    const g = body();
    const t = body({ state: 'stagger', broken: true, posture: 0 });
    beginFinish(g, 0, t, 1);
    stepFinish(g, t, 0.3);
    expect(interruptFinish(g, t)).toBe(FINISH.interruptStagger);
    expect(g.state).toBe('stagger');
    expect(t.state).toBe('idle');
    expect(t.posture).toBe(50);
    expect(g.finisher).toBe(null);
    expect(t.finisher).toBe(null);
    expect(t.hp).toBe(100);
  });
});
