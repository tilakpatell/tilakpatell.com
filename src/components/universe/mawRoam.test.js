import { afterEach, describe, expect, it } from 'vitest';
import { DEEP_SOLIDS, MAW_LAID, MAW_ROAM, PLACES, WONDERS, mawAt, mawSpeed, reachOf } from './deep';
import { MAW, captured, pullAt } from './maw';
import { setWorldsTime, worldNow, worldsLaid } from './worldsNow';
import { KEEP_OUTS, keepGap } from '../expanse/gen/keepOuts';
import { rampOf } from './waypoints';
import { HOLES } from './lighting';
import { HANDMADE } from './events/zones';

const T = 1_800_000_123;
const DAY = 86400;
const hole = WONDERS.find((w) => w.id === MAW_ROAM.id);
const far = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

afterEach(() => worldsLaid());

describe('the Maw roams (deep.js’s mawAt)', () => {
  it('is where it was laid at t 0', () => {
    expect(mawAt(0)).toEqual([...MAW_LAID]);
    expect(MAW.at).toEqual([...MAW_LAID]);
  });

  it('drifts round the home sun, a long way either side of where it was laid, in and out by little', () => {
    const laidOut = Math.hypot(MAW_LAID[0], MAW_LAID[2]);
    let most = 0;
    for (let t = 0; t < 4 * MAW_ROAM.period; t += 3001) {
      const at = mawAt(T + t);
      most = Math.max(most, far(at, MAW_LAID));
      expect(Math.abs(Math.hypot(at[0], at[2]) - laidOut)).toBeLessThanOrEqual(MAW_ROAM.out + 1e-6);
      expect(Math.abs(at[1] - MAW_LAID[1])).toBeLessThanOrEqual(MAW_ROAM.rise + 1e-6);
    }
    expect(most).toBeGreaterThan(15000);
    expect(most).toBeLessThan(2 * laidOut * Math.sin(MAW_ROAM.arc / 2) + MAW_ROAM.out + MAW_ROAM.rise);
  });

  it('goes out past the room the generated universe keeps clear round where it was laid, over generated space', () => {
    const keep = KEEP_OUTS.find((k) => k.id === MAW_ROAM.id);
    expect(keep.at).toEqual([...MAW_LAID]);
    let out = 0;
    for (let t = 0; t < 2 * MAW_ROAM.period; t += 1999) out = Math.max(out, keepGap(keep, mawAt(T + t)));
    expect(out).toBeGreaterThan(reachOf(hole) * 4);
  });

  it('with its disk, never comes over a hand-made place or the home sphere: each keeps its own room', () => {
    const others = KEEP_OUTS.filter((k) => k.id !== MAW_ROAM.id);
    expect(others.some((k) => k.id === 'home')).toBe(true);
    for (let t = 0; t < 2 * MAW_ROAM.period; t += 1999) {
      const at = mawAt(T + t);
      for (const k of others) expect(keepGap(k, at), k.id).toBeGreaterThan(reachOf(hole));
    }
  });

  it('goes very slowly: never as much as half a unit a second, far under its pull', () => {
    let most = 0;
    for (let t = 0; t < MAW_ROAM.period; t += 997) most = Math.max(most, mawSpeed(T + t));
    expect(most).toBeGreaterThan(0.1);
    expect(most).toBeLessThan(0.5);
    expect(most).toBeLessThan(MAW.pull / 8);
  });

  it('is somewhere else a day on, and back where it was a whole number of its turns later only by chance', () => {
    expect(far(mawAt(T), mawAt(T + DAY))).toBeGreaterThan(500);
  });
});

describe('the worlds’ clock moves it, and every holder of its place follows', () => {
  it('moves its own array: MAW, its solid, its place, its light, its zone', () => {
    const held = MAW.at;
    setWorldsTime(T);
    const now = mawAt(T);
    expect(far(now, MAW_LAID)).toBeGreaterThan(100);
    expect(MAW.at).toBe(held);
    expect(held).toEqual(now);
    expect(worldNow(MAW_ROAM.id)).toBe(held);
    expect(DEEP_SOLIDS.find((o) => o.id === MAW_ROAM.id).at).toEqual(now);
    expect(PLACES.find((p) => p.id === MAW_ROAM.id).at).toEqual(now);
    expect(HOLES.find((h) => h.id === `glow:${MAW_ROAM.id}`).at).toEqual(now);
    expect(HANDMADE.find((z) => z.id === MAW_ROAM.id).at).toEqual(now);
  });

  it('pulls from where it is now', () => {
    setWorldsTime(T);
    const [x, y, z] = MAW.at;
    expect(captured(x + MAW.capture * 0.9, y, z)).toBe(true);
    expect(pullAt(x + MAW.reach * 0.9, y, z)?.k).toBeGreaterThan(0);
  });

  it('takes its ramp with it', () => {
    const ramp = rampOf(MAW_ROAM.id);
    expect(ramp).toBeTruthy();
    const off = ramp.at.map((v, i) => v - MAW.at[i]);
    setWorldsTime(T);
    expect(ramp.at.map((v, i) => v - MAW.at[i])).toEqual(off.map((v) => expect.closeTo(v, 6)));
  });

  it('is put back where it was laid with the worlds', () => {
    setWorldsTime(T);
    worldsLaid();
    expect(MAW.at).toEqual([...MAW_LAID]);
  });
});
