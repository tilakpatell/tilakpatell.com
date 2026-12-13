import { describe, expect, it } from 'vitest';
import { falconHands, falconYoke } from './hands';
import { plan } from './timeline';

const falcon = plan('falcon');

describe('the pilot’s hands through a launch', () => {
  it('sits still, hands on the yoke, until you go', () => {
    expect(falconHands(falcon, 0)).toEqual({ lean: 0, reach: 0, push: 0 });
    expect(falconHands(falcon, 800, { launching: false })).toEqual({ lean: 0, reach: 0, push: 0 });
    expect(falconHands(falcon, -10)).toEqual({ lean: 0, reach: 0, push: 0 });
  });

  it('in the Falcon, leans in and reaches the levers before they go, then pushes them home', () => {
    const at = (t) => falconHands(falcon, t);
    // (the hand on them first, the push after)
    expect(at(150).reach).toBeGreaterThan(at(150).push);
    expect(at(300).reach).toBeGreaterThan(0.95);
    expect(at(700).push).toBeGreaterThan(0.99);
    expect(at(400).lean).toBeGreaterThan(0.7);
    // and they stay pushed
    for (const t of [900, 1500, 2500, falcon.end]) expect(at(t).push).toBe(1);
  });

  it('goes back to the yoke once the ship’s away, and the jump presses you back into the seat', () => {
    const at = (t) => falconHands(falcon, t);
    expect(at(1700).reach).toBeLessThan(0.01);
    const go = at(Math.round((falcon.spool + falcon.peak) / 2) + 300);
    expect(go.lean).toBeLessThan(0);
    expect(go.lean).toBeGreaterThan(-0.31);
    // (and off again by the flash, so the white comes in on a still view)
    expect(Math.abs(at(falcon.peak).lean)).toBeLessThan(0.01);
  });

  it('never leans in further than it reaches, nor back further than the seat', () => {
    for (let t = 0; t <= falcon.end; t += 25) {
      const h = falconHands(falcon, t);
      expect(h.lean).toBeLessThanOrEqual(0.8);
      expect(h.lean).toBeGreaterThanOrEqual(-0.3);
      for (const k of ['reach', 'push']) {
        expect(h[k]).toBeGreaterThanOrEqual(0);
        expect(h[k]).toBeLessThanOrEqual(1);
      }
    }
  });
});

describe('the Falcon’s yoke in flight', () => {
  it('stands still with nothing flying it', () => {
    expect(falconYoke(null)).toEqual({ over: 0, pull: 0, squeeze: 0 });
    expect(falconYoke({ turn: 0, climb: 0, roll: 0, throttle: 0, boost: 0 })).toEqual({ over: 0, pull: 0, squeeze: 0 });
  });

  it('turns over anticlockwise for a left turn or roll, and back toward you as the nose comes up', () => {
    expect(falconYoke({ turn: 1 }).over).toBeLessThan(0);
    expect(falconYoke({ roll: -1 }).over).toBeGreaterThan(0);
    expect(falconYoke({ climb: 1 }).pull).toBeGreaterThan(0);
    expect(falconYoke({ climb: -1 }).pull).toBeLessThan(0);
  });

  it('never goes past its stops, however hard it’s flown', () => {
    for (const f of [{ turn: 5, roll: 5, climb: 9 }, { turn: -5, roll: -5, climb: -9 }]) {
      const y = falconYoke(f);
      expect(Math.abs(y.over)).toBeLessThanOrEqual(0.5);
      expect(Math.abs(y.pull)).toBeLessThanOrEqual(0.035);
    }
  });

  it('squeezes harder with the boost, and not at all with reduced motion', () => {
    expect(falconYoke({ boost: 1 }).squeeze).toBeGreaterThan(falconYoke({ boost: 0.4 }).squeeze);
    expect(falconYoke({ boost: 3 }).squeeze).toBe(1);
    expect(falconYoke({ boost: 1 }, { reduced: true }).squeeze).toBe(0);
  });
});
