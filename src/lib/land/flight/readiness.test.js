import { describe, expect, it } from 'vitest';
import { READY, STEPS, createProgress, groundShare, readyFor } from './readiness';

const ground = (o = {}) => ({ leaves: 12, under: true, holes: 0, stale: 0, ...o });

describe('readyFor: the surface handed over only when it is all there', () => {
  it('is ready with ground under the ship and no hole, the shaders made, the ship worn and the sky made', () => {
    expect(readyFor({ ground: ground(), shaders: true, ship: true, sky: true })).toEqual({ ready: true, missing: [] });
  });

  it('names what is missing', () => {
    expect(readyFor({ ground: ground({ holes: 3 }), shaders: true, ship: true, sky: true }).missing).toEqual(['ground']);
    expect(readyFor({ ground: ground({ under: false }), shaders: true, ship: true, sky: true }).missing).toEqual(['ground']);
    expect(readyFor({ ground: ground({ leaves: 0 }), shaders: false, ship: false, sky: false }).missing).toEqual(['ground', 'shaders', 'ship', 'sky']);
    expect(readyFor().ready).toBe(false);
  });

  it('names its steps in order', () => {
    expect(STEPS[0]).toBe('load');
    expect(STEPS.at(-1)).toBe('first draw');
  });
});

describe('groundShare: how far the ground has come', () => {
  it('rises from nothing to whole as leaves come and holes close, and is whole only when ready', () => {
    expect(groundShare(ground({ leaves: 0 }), 10)).toBe(0);
    const a = groundShare(ground({ holes: 10, under: false }), 10);
    const b = groundShare(ground({ holes: 5, under: false }), 10);
    const c = groundShare(ground({ holes: 1, under: true }), 10);
    expect(a).toBeGreaterThanOrEqual(0.5);
    expect(b).toBeGreaterThan(a);
    expect(c).toBeGreaterThan(b);
    expect(c).toBeLessThan(1);
    expect(groundShare(ground(), 10)).toBe(1);
  });
});

describe('createProgress: told often, never falling, stalled only when it stops rising', () => {
  it('takes a rise as news, keeps the most, is due again every READY.every, and stalls after READY.stall', () => {
    let t = 0;
    const p = createProgress({ now: () => t });
    expect(p.tell(0.2)).toBe(true);
    t += 100;
    expect(p.tell(0.1)).toBe(false);
    expect(p.value).toBe(0.2);
    t += READY.every;
    expect(p.tell(0.2)).toBe(true); // (due again: told at least every READY.every)
    t = READY.stall - 1; // (the last rise at 0)
    expect(p.stalled()).toBe(false);
    t = READY.stall;
    expect(p.stalled()).toBe(true);
    expect(p.tell(0.3)).toBe(true);
    expect(p.stalled()).toBe(false);
  });
});
