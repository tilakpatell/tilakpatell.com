import { describe, expect, it } from 'vitest';
import { KICK_TAU, createKick } from './kick.js';
import { CAPS } from './events.js';

const size = (o) => Math.hypot(o.yaw, o.pitch);

describe('a kick', () => {
  it('starts at rest', () => {
    expect(createKick().step(0.016)).toEqual({ yaw: 0, pitch: 0 });
  });

  it('pushes the camera along its direction by its degrees, at once', () => {
    const k = createKick();
    k.add(1, 0, 0.4);
    const o = k.step(0);
    expect(o.yaw).toBeCloseTo(0.4);
    expect(o.pitch).toBeCloseTo(0);
    const j = createKick();
    j.add(3, 4, 0.5); // (a direction of any length: only its way counts)
    expect(j.step(0)).toEqual({ yaw: expect.closeTo(0.3), pitch: expect.closeTo(0.4) });
  });

  it('is drawn whole on the first step after it lands, whatever that step’s length, and falls from there', () => {
    const k = createKick();
    k.add(1, 0, 0.4);
    expect(k.step(0.05).yaw).toBeCloseTo(0.4); // (a late frame does not eat the kick before it is seen)
    expect(k.step(0.016).yaw).toBeCloseTo(0.4 * Math.exp(-0.016 / KICK_TAU));
  });

  it('is back to rest in about 0.18 s, never swinging past it', () => {
    const k = createKick();
    k.add(-1, 0.5, 0.8);
    let last = size(k.step(0));
    for (let t = 0; t < 0.18; t += 1 / 120) {
      const o = k.step(1 / 120);
      expect(Math.sign(o.yaw)).not.toBe(1); // (it set off leftward: never right of rest)
      expect(size(o)).toBeLessThanOrEqual(last);
      last = size(o);
    }
    expect(last).toBeLessThan(0.8 * 0.03);
    expect(KICK_TAU * 4).toBeCloseTo(0.18, 1);
  });

  it('never grows between two steps, whatever the step', () => {
    const k = createKick();
    k.add(0.3, -1, 0.6);
    let last = size(k.step(0));
    for (const dt of [0, 0.001, 0.5, 0.016, -1, NaN, 3]) {
      const s = size(k.step(dt));
      expect(s).toBeLessThanOrEqual(last + 1e-12);
      last = s;
    }
  });

  it('never passes its cap, however many kicks land', () => {
    const k = createKick();
    for (let i = 0; i < 20; i++) k.add(1, 0.2, 0.9);
    expect(size(k.step(0))).toBeLessThanOrEqual(CAPS.kick + 1e-12);
  });

  it('takes no kick with no direction, no size, or motion reduced', () => {
    const k = createKick();
    k.add(0, 0, 1);
    k.add(1, 0, 0);
    k.add(1, 0, NaN);
    expect(k.step(0)).toEqual({ yaw: 0, pitch: 0 });
    const c = createKick({ calm: true });
    c.add(1, 0, 1);
    expect(c.step(0)).toEqual({ yaw: 0, pitch: 0 });
  });

  it('fills one record in place, and forgets everything on reset', () => {
    const k = createKick();
    k.add(1, 0, 0.5);
    const a = k.step(0.01);
    k.reset();
    const b = k.step(0.01);
    expect(a).toBe(b);
    expect(b).toEqual({ yaw: 0, pitch: 0 });
  });
});
