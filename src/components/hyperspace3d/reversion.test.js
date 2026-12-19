import { describe, expect, it } from 'vitest';
import { DROP_STOPS, REVERSION, REVERSION_END, dropOutAt, reversionAt } from './reversion';
import { FLASH_STOPS, T, exposureGain } from './timeline';

const KEYS = ['len', 'points', 'cover', 'flash', 'lurch', 'ship'];
const PEAK = REVERSION.flash[0] + REVERSION.flash[1];
const sweep = (fn) => {
  for (let ms = -50; ms <= REVERSION.end + 50; ms += 5) fn(ms, reversionAt(ms));
};

describe('the gate’s drop out of hyperspace', () => {
  it('keeps every part a share', () => {
    sweep((ms, r) => {
      for (const k of KEYS) {
        expect(r[k], `${k} at ${ms}`).toBeGreaterThanOrEqual(0);
        expect(r[k], `${k} at ${ms}`).toBeLessThanOrEqual(1);
      }
    });
  });

  it('starts as the tunnel left it: its streaks long, all over the page, the ship riding, no flash and no jolt', () => {
    expect(reversionAt(0)).toEqual({ len: 1, points: 1, cover: 1, flash: 0, lurch: 0, ship: 1 });
  });

  it('snaps the streaks back to points before the flash peaks, and only ever shorter', () => {
    let last = 1;
    sweep((ms, r) => {
      expect(r.len).toBeLessThanOrEqual(last + 1e-12);
      last = r.len;
    });
    expect(reversionAt(REVERSION.snap).len).toBe(0);
    expect(REVERSION.snap).toBeLessThan(PEAK);
    // (a snap: most of the way in the first half of it)
    expect(reversionAt(REVERSION.snap / 2).len).toBeCloseTo(0.5, 6);
    expect(REVERSION.snap).toBeLessThanOrEqual(200);
  });

  it('flashes once, quick and blue-white: up to all of it at its peak, gone by the end', () => {
    expect(reversionAt(PEAK).flash).toBeCloseTo(1, 9);
    let rising = true;
    let last = 0;
    sweep((ms, r) => {
      if (ms > PEAK) rising = false;
      if (rising) expect(r.flash).toBeGreaterThanOrEqual(last - 1e-12);
      else expect(r.flash).toBeLessThanOrEqual(last + 1e-12);
      last = r.flash;
    });
    expect(reversionAt(REVERSION.end).flash).toBe(0);
    // (no long white: under 600 ms all told)
    expect(REVERSION.end).toBeLessThan(600);
  });

  it('lifts the tunnel off the page only under the flash', () => {
    sweep((ms, r) => {
      if (r.cover > 0 && r.cover < 0.9) expect(r.flash, String(ms)).toBeGreaterThan(0.4); // (as it lifts, the white well up over the page)
    });
    const [from, over] = REVERSION.cover;
    expect(reversionAt(from + over).cover).toBe(0);
    expect(from + over).toBeLessThan(REVERSION.end);
  });

  it('hands the ship over under the flash after flash peaks, before cover finishes lifting, no ship doubled in the clear', () => {
    const [from, over] = REVERSION.ship;
    const [coverFrom, coverOver] = REVERSION.cover;
    expect(PEAK).toBeLessThanOrEqual(coverFrom); // flash peaks before cover lifts
    expect(from).toBeGreaterThanOrEqual(coverFrom);
    expect(from + over).toBeLessThan(coverFrom + coverOver);
    expect(reversionAt(from + over).ship).toBe(0);
    expect(REVERSION.lurch).toBeLessThan(coverFrom + coverOver);
    expect(reversionAt(from + over).lurch).toBe(0);
    // (while the ride ship fades the page’s own is under it, and the flash over the page)
    sweep((ms, r) => {
      if (r.ship > 0 && r.ship < 1) expect(r.flash, String(ms)).toBeGreaterThan(0.75);
    });
  });

  it('jolts once: none at either end, all of it half way', () => {
    expect(reversionAt(REVERSION.lurch / 2).lurch).toBeCloseTo(1, 9);
    expect(reversionAt(REVERSION.lurch).lurch).toBe(0);
    expect(reversionAt(REVERSION.end).lurch).toBe(0);
  });

  it('is over, and the overlay with it, once its flash has gone', () => {
    expect(REVERSION_END).toBe(T.tunnel + REVERSION.end);
    const r = reversionAt(REVERSION.end);
    expect([r.len, r.points, r.cover, r.flash, r.lurch, r.ship]).toEqual([0, 0, 0, 0, 0, 0]);
    expect(REVERSION.flash.reduce((a, b) => a + b, 0)).toBeLessThanOrEqual(REVERSION.end);
  });
});

describe('the map’s own jump drops out the same way', () => {
  it('is nothing before the way out, then the films’ drop: the streaks snapped back, a flash, the tunnel gone under it', () => {
    expect(dropOutAt(T.tunnel - 1)).toBeNull();
    const at = (ms) => dropOutAt(T.tunnel + ms);
    expect(at(0).cover).toBe(1);
    expect(at(REVERSION.snap).len).toBe(0);
    expect(at(PEAK).flash).toBeGreaterThan(0.99);
    expect(at(REVERSION.cover[0]).cover).toBe(1);
    expect(at(REVERSION.end).cover).toBe(0);
    expect(at(REVERSION.end).flash).toBe(0);
    expect(REVERSION_END).toBe(T.tunnel + REVERSION.end);
  });
});

describe('the drop out’s flash: a stop or two, the page already there under it', () => {
  it('is a short lift of the exposure, never the jump’s blow out', () => {
    expect(DROP_STOPS).toBeGreaterThanOrEqual(1);
    expect(DROP_STOPS).toBeLessThanOrEqual(2);
    expect(DROP_STOPS).toBeLessThan(FLASH_STOPS);
    // (scene.js lays it on the exposure as `flash * DROP_STOPS / FLASH_STOPS`)
    const peak = Math.max(...Array.from({ length: 600 }, (_, ms) => reversionAt(ms).flash));
    expect(exposureGain((peak * DROP_STOPS) / FLASH_STOPS) + 1).toBeCloseTo(2 ** DROP_STOPS, 2);
  });
});
