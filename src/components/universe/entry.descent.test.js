import { describe, expect, it } from 'vitest';
import { DIVE, HOLD, descentFx, descentWhole, diveFx, diveHeldFx } from './entry';
import { FULL } from '../../lib/space/descentAir';

const AIRLESS = { airless: true, burn: 0, deck: 0, gust: 0 };
const THIN = { airless: false, burn: 0.45, deck: 0.1, gust: 0.2 };
const times = (from, to, n = 200) => Array.from({ length: n + 1 }, (_, i) => from + ((to - from) * i) / n);

describe('the way down flown in one shot', () => {
  it('is the dive’s own show till the hand-off, in full air', () => {
    for (const t of times(0, DIVE.hand, 60)) {
      const a = descentFx(t, { air: { ...FULL, gust: 0.5 } });
      const b = diveFx(t);
      expect(a.burn).toBeCloseTo(b.burn, 10);
      expect(a.cloud).toBeCloseTo(b.cloud, 10);
      expect(a.white).toBeCloseTo(b.white, 10);
    }
  });

  it('never held, is the dive’s show to the end: whole from the hand-off, as it always was', () => {
    for (const t of times(0, DIVE.T + 3, 300)) expect(descentFx(t, { release: DIVE.hand })).toEqual(diveHeldFx(t));
  });

  it('holds in the cloud for as long as the ground takes: thick, never whole, never clear', () => {
    for (const t of times(DIVE.hand + HOLD.settle, DIVE.hand + 60, 800)) {
      const f = descentFx(t, { air: FULL });
      expect(f.white).toBeGreaterThanOrEqual(HOLD.white - HOLD.breathe - 1e-9);
      expect(f.white).toBeLessThanOrEqual(HOLD.white + HOLD.breathe + 1e-9);
      expect(f.cloud).toBeCloseTo(1, 6);
      expect(f.murk).toBeCloseTo(HOLD.murk, 6); // (what is past the ship has gone: no stars through the cloud)
      expect(f.burn).toBe(0);
      expect(f.shake).toBeGreaterThan(0);
    }
  });

  it('never jumps: a frame on, nothing has moved far, through the hand-off and the release', () => {
    const release = DIVE.hand + 3.3;
    const dt = 1 / 60;
    for (const air of [FULL, THIN, AIRLESS]) {
      let was = descentFx(0, { air, release });
      for (let t = dt; t < release + 1; t += dt) {
        const f = descentFx(t, { air, release });
        for (const k of ['burn', 'cloud', 'white', 'shake', 'murk']) expect(Math.abs(f[k] - was[k])).toBeLessThan(0.12);
        was = f;
      }
    }
  });

  it('goes whole over DIVE.thicken once let go, and stays whole', () => {
    const release = DIVE.hand + 2;
    for (const air of [FULL, THIN, AIRLESS]) {
      expect(descentWhole(release, release)).toBe(false);
      expect(descentWhole(release + 10, null)).toBe(false);
      const done = descentFx(release + DIVE.thicken, { air, release });
      expect(done.white).toBeCloseTo(1, 9);
      expect(descentWhole(release + DIVE.thicken, release)).toBe(true);
      expect(descentFx(release + 30, { air, release }).white).toBeCloseTo(1, 9);
    }
  });

  it('has no fire and no cloud where there is no air, till the engines’ glare as it is let go', () => {
    for (const t of times(0, DIVE.hand + 20, 400)) {
      const f = descentFx(t, { air: AIRLESS });
      expect(f.burn).toBe(0);
      expect(f.cloud).toBe(0);
      expect(f.white).toBe(0);
      expect(f.murk).toBe(0);
    }
    expect(descentFx(DIVE.hand + 5, { air: AIRLESS }).shake).toBeLessThan(descentFx(DIVE.hand + 5, { air: FULL }).shake + 1e-9);
  });

  it('burns less and veils less in thin air than in thick', () => {
    const t = 0.3;
    expect(descentFx(t, { air: THIN }).burn).toBeLessThan(descentFx(t, { air: FULL }).burn);
    const held = DIVE.hand + HOLD.settle + 1;
    expect(descentFx(held, { air: THIN }).white).toBeLessThan(descentFx(held, { air: FULL }).white);
    expect(descentFx(held, { air: THIN }).white).toBeGreaterThan(0.1);
    // (but thin air is still air: deep in it, space has gone all the same)
    expect(descentFx(held, { air: THIN }).murk).toBeCloseTo(HOLD.murk, 6);
  });
});
