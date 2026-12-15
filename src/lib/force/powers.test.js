import { describe, expect, it } from 'vitest';
import { METER, POWERS, aimOf, bladeAt, bladeHits, createMeter, falloff, gripAt, holdOn, impulseOf, massShare, ready, refill, senseLight, targetsOf, spend } from './powers';

const fresh = () => ({ meter: createMeter(), rests: {} });
const caster = { at: [0, 1, 0], facing: [0, -1] }; // facing −z

describe('the meter', () => {
  it('starts full, and a use spends its cost', () => {
    const { ok, state } = spend(fresh(), 'push', 10);
    expect(ok).toBe(true);
    expect(state.meter.value).toBe(METER.max - POWERS.push.cost);
  });
  it('waits its pause, then fills at its rate, never past full', () => {
    const { state } = spend(fresh(), 'slam', 10);
    const spent = state.meter.value;
    expect(refill(state.meter, 10 + METER.pause * 0.9).value).toBe(spent);
    expect(refill(state.meter, 10 + METER.pause + 1).value).toBeCloseTo(spent + METER.regen);
    expect(refill(state.meter, 10 + 60).value).toBe(METER.max);
  });
  it('refills the same however often it is read', () => {
    const { state } = spend(fresh(), 'slam', 0);
    let m = state.meter;
    for (let t = 0; t <= 3; t += 0.25) m = refill(m, t);
    expect(m.value).toBeCloseTo(refill(state.meter, 3).value);
  });
  it('refuses a power the meter cannot pay for', () => {
    let s = fresh();
    s = spend(s, 'slam', 0).state; // 55 left
    s = spend(s, 'grip', 0).state; // 35
    s = spend(s, 'throw', 0, { blade: true }).state; // 10
    expect(ready(s, 'push', 0.5)).toBe('meter');
  });
  it('drains while a grip holds, and lets go when empty', () => {
    let s = spend(fresh(), 'grip', 0).state;
    let held = true;
    let t = 0;
    while (held && t < 60) {
      t += 0.1;
      ({ held, state: s } = holdOn(s, 0.1, t));
    }
    expect(held).toBe(false);
    expect(t).toBeCloseTo((METER.max - POWERS.grip.cost) / POWERS.grip.drain, 0);
  });
});

describe('each power’s rest', () => {
  for (const [name, p] of Object.entries(POWERS)) {
    it(`${name} rests ${p.rest} s`, () => {
      const opts = { blade: true };
      const { state } = spend(fresh(), name, 0, opts);
      expect(ready(state, name, p.rest - 0.01, opts)).toBe('rest');
      expect(ready(state, name, p.rest + 0.01, opts)).toBe(true);
    });
  }
  it('the slam rests longest', () => {
    const rests = Object.values(POWERS).map((p) => p.rest);
    expect(POWERS.slam.rest).toBe(Math.max(...rests));
  });
  it('throw only for a body with a blade', () => {
    expect(ready(fresh(), 'throw', 0)).toBe('blade');
    expect(ready(fresh(), 'throw', 0, { blade: true })).toBe(true);
  });
  it('knows no other power', () => {
    expect(ready(fresh(), 'fly', 0)).toBe('unknown');
  });
});

describe('what each reaches', () => {
  const crate = { id: 'crate', at: [0, 1, -5], mass: 40 };
  const droid = { id: 'droid', at: [1, 1, -8], mass: 160 };
  const behind = { id: 'behind', at: [0, 1, 4], mass: 80, hostile: true };
  const far = { id: 'far', at: [0, 1, -20], mass: 40 };
  const hidden = { id: 'hidden', at: [6, 1, 6], mass: 80, hidden: true };
  const crew = { id: 'crew', at: [3, 1, 3], mass: 80 };
  const all = [crate, droid, behind, far, hidden, crew];

  it('push: all in its cone and range', () => {
    expect(targetsOf('push', caster, all).map((b) => b.id)).toEqual(['crate', 'droid']);
  });
  it('pull and grip: the one best aimed at', () => {
    expect(targetsOf('pull', caster, all).map((b) => b.id)).toEqual(['crate']);
    expect(targetsOf('grip', caster, [droid, crate]).map((b) => b.id)).toEqual(['crate']);
  });
  it('slam: all round, within its range', () => {
    expect(targetsOf('slam', caster, all).map((b) => b.id).sort()).toEqual(['behind', 'crate', 'crew']);
  });
  it('sense: only the hostile and the hidden, all round', () => {
    expect(targetsOf('sense', caster, all).map((b) => b.id).sort()).toEqual(['behind', 'hidden']);
  });
  it('aims by the angle off the facing', () => {
    expect(aimOf(caster, [0, 1, -5]).angle).toBeCloseTo(0);
    expect(aimOf(caster, [5, 1, 0]).angle).toBeCloseTo(Math.PI / 2);
  });
});

describe('how hard', () => {
  const crate = { at: [0, 1, -5], mass: 40 };
  it('push shoves away, pull draws in, both with a little lift', () => {
    const push = impulseOf('push', caster, crate);
    const pull = impulseOf('pull', caster, crate);
    expect(push[2]).toBeLessThan(0);
    expect(pull[2]).toBeGreaterThan(0);
    expect(push[1]).toBeGreaterThan(0);
    expect(pull[1]).toBeGreaterThan(0);
  });
  it('falls off with distance, to two fifths at the range', () => {
    expect(falloff(0, 9)).toBe(1);
    expect(falloff(9, 9)).toBeCloseTo(0.4);
    expect(falloff(20, 9)).toBeCloseTo(0.4);
  });
  it('moves a heavy body less, a light one no more than whole', () => {
    expect(massShare(10)).toBe(1);
    expect(massShare(160)).toBeCloseTo(0.5);
    const light = impulseOf('push', caster, { at: [0, 1, -5], mass: 40 });
    const heavy = impulseOf('push', caster, { at: [0, 1, -5], mass: 160 });
    // velocity change = impulse / mass
    expect(Math.abs(heavy[2] / 160)).toBeLessThan(Math.abs(light[2] / 40));
  });
  it('slam lifts more than push', () => {
    const body = { at: [0, 1, -3], mass: 80 };
    const push = impulseOf('push', caster, body);
    const slam = impulseOf('slam', caster, body);
    expect(slam[1] / Math.hypot(slam[0], slam[2])).toBeGreaterThan(push[1] / Math.hypot(push[0], push[2]));
  });
  it('grip and sense push nothing', () => {
    expect(impulseOf('grip', caster, crate)).toEqual([0, 0, 0]);
    expect(impulseOf('sense', caster, crate)).toEqual([0, 0, 0]);
  });
});

describe('the grip, the blade and the sense', () => {
  it('lifts a gripped body to its rise over a second, eased', () => {
    expect(gripAt(0)).toBe(0);
    expect(gripAt(0.5)).toBeCloseTo(POWERS.grip.rise / 2);
    expect(gripAt(1)).toBeCloseTo(POWERS.grip.rise);
    expect(gripAt(3)).toBeCloseTo(POWERS.grip.rise);
  });
  it('throws the blade out to its range and back to the hand', () => {
    const o = { from: [0, 1, 0], facing: [0, -1] };
    const outFor = POWERS.throw.range / POWERS.throw.speed;
    expect(bladeAt(outFor, o).at[2]).toBeCloseTo(-POWERS.throw.range);
    expect(bladeAt(outFor, o).out).toBe(true);
    expect(bladeAt(outFor * 1.5, o).out).toBe(false);
    expect(bladeAt(outFor * 2, o).home).toBe(true);
    expect(bladeAt(outFor * 2, o).at[2]).toBeCloseTo(0);
  });
  it('hits what it passes close to', () => {
    const near = { at: [0.3, 1, -4] };
    const wide = { at: [2, 1, -4] };
    expect(bladeHits([0, 1, 0], [0, 1, -8], [near, wide])).toEqual([near]);
  });
  it('lights what it senses up, holds, then lets it fade', () => {
    expect(senseLight(0)).toBe(0);
    expect(senseLight(0.33)).toBeCloseTo(1);
    expect(senseLight(2)).toBe(1);
    expect(senseLight(POWERS.sense.duration - 0.5)).toBeCloseTo(0.5);
    expect(senseLight(POWERS.sense.duration)).toBe(0);
  });
});
