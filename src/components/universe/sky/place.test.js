import { describe, expect, it } from 'vitest';
import { BAND_DRIFT, BAND_OUT, DISC_THICK, HEART, HEART_OUT, HOME_BEARING, HOME_GALAXY, HOME_OVER, REACH, discOver, galaxyAt, spaceLightAt, vantageAt } from './place';
import { SECTOR } from '../../../lib/space/address';
import { galaxiesNear } from '../../../lib/space/galaxies';

const along = (k) => HOME_BEARING.map((v) => v * HEART_OUT * k);

describe('where the sky is seen from', () => {
  it('sees home as the sky always was: the bearing, and sky.js’s curves of the distance', () => {
    const v = vantageAt([0, 0, 0]);
    const n = 1 - HOME_OVER;
    expect(v.core[0]).toBeCloseTo(HOME_BEARING[0], 12);
    expect(v.core[1]).toBeCloseTo(0, 12);
    expect(v.core[2]).toBeCloseTo(HOME_BEARING[2], 12);
    expect(v.near).toBeCloseTo(n * n * 0.85 + n * 0.15, 12);
    expect(v.side).toBe(0);
    expect(v.inside).toBe(0);
    expect(v.drift).toEqual([0, 0, 0]);
    expect(HEART_OUT).toBe(4 * SECTOR);
    expect(Math.hypot(...HEART)).toBeCloseTo(HEART_OUT, 6);
    expect(REACH).toBeCloseTo(HEART_OUT / HOME_OVER, 6);
  });

  it('brings the heart on as you fly at it, and leaves it behind as you fly off', () => {
    let last = -1;
    for (let k = -1.5; k <= 1.0001; k += 0.125) {
      const v = vantageAt(along(k));
      expect(v.near).toBeGreaterThan(last);
      last = v.near;
    }
    expect(vantageAt(HEART).near).toBeCloseTo(1, 9);
    expect(vantageAt(along(-3)).side).toBeGreaterThan(0.5);
    // (past it, it is behind you)
    const past = vantageAt(along(1.5));
    expect(past.core[0]).toBeCloseTo(-HOME_BEARING[0], 9);
  });

  it('is finite everywhere: at the heart, far above the plane, and at no place at all', () => {
    for (const p of [HEART, [0, 500000, 0], [1e12, -1e12, 1e12], [NaN, undefined, Infinity], null]) {
      const v = vantageAt(p);
      for (const n of [...v.core, v.near, v.side, v.inside, ...v.drift]) expect(Number.isFinite(n)).toBe(true);
      expect(Math.hypot(...v.core)).toBeCloseTo(1, 9);
      const l = spaceLightAt(p);
      for (const n of [...l.colour, l.k]) expect(Number.isFinite(n)).toBe(true);
    }
    expect(vantageAt(HEART).inside).toBe(1);
    expect(vantageAt(along(0.85)).inside).toBe(0);
    expect(vantageAt(along(0.95)).inside).toBeGreaterThan(0);
  });

  it('reads the band’s noise at the place over BAND_DRIFT', () => {
    expect(vantageAt([BAND_DRIFT, 0, -BAND_DRIFT / 2]).drift).toEqual([1, 0, -0.5]);
  });

  it('lights nothing in the Core’s sector, the heart gold, a region in its own colour', () => {
    for (const p of [[0, 0, 0], [SECTOR * 0.49, 0, -SECTOR * 0.49], [-SECTOR * 0.45, 3000, SECTOR * 0.2]]) expect(spaceLightAt(p).k).toBe(0);
    const heart = spaceLightAt(HEART);
    expect(heart.k).toBe(1);
    expect(heart.colour[0]).toBeGreaterThan(heart.colour[2] * 2);
    // (well off the plane a region's light has thinned to nothing)
    const far = [40 * SECTOR, 0, 31 * SECTOR];
    expect(spaceLightAt([far[0], 6 * SECTOR, far[2]]).k).toBeLessThan(spaceLightAt(far).k + 1e-9);
    expect(spaceLightAt([far[0], 6 * SECTOR, far[2]]).k).toBeLessThan(1e-6);
    for (const p of [far, [-17 * SECTOR, 0, 5 * SECTOR]]) {
      const l = spaceLightAt(p);
      expect(l.k).toBeGreaterThanOrEqual(0);
      expect(l.k).toBeLessThanOrEqual(1);
    }
  });
});

describe('the galaxy the sky is seen from', () => {
  // the nearest galaxy to home whose heart is not home’s gold, and a place a little way from its middle
  const other = galaxiesNear([0, 0, 0], { home: HOME_GALAXY }).find((g) => g.id !== HOME_GALAXY.id && g.old.join() !== HOME_GALAXY.old.join());
  const inOther = [other.at[0] + SECTOR / 2, other.at[1], other.at[2]];
  const between = [0, 100 * SECTOR, 0];

  it('is home’s at home: one galaxy of many, made as the rest are', () => {
    expect(Object.isFrozen(HOME_GALAXY)).toBe(true);
    expect(HOME_GALAXY).toMatchObject({ id: 'G:home', at: HEART, reach: REACH, axis: [0, 1, 0] });
    expect(Object.keys(HOME_GALAXY).sort()).toEqual(Object.keys(other).filter((k) => !['dist', 'over', 'span'].includes(k)).sort());
    expect(galaxyAt([0, 0, 0])).toMatchObject({ ...HOME_GALAXY });
    expect(galaxyAt([0, 0, 0]).dist).toBeCloseTo(HEART_OUT, 6);
    expect(galaxyAt([0, 0, 0]).over).toBeCloseTo(HOME_OVER, 12);
    for (const p of [HEART, along(-1), [0, SECTOR, 0], null]) expect(galaxyAt(p).id).toBe('G:home');
    const v = vantageAt([0, 0, 0]);
    expect(v.band).toBe(1);
    expect(v.galaxy).toBe('G:home');
    expect([v.old, v.young, v.axis]).toEqual([HOME_GALAXY.old, HOME_GALAXY.young, HOME_GALAXY.axis]);
    // (its colours are the caller’s own to change: home’s are not)
    expect(v.old).not.toBe(HOME_GALAXY.old);
    expect(v.young).not.toBe(HOME_GALAXY.young);
  });

  it('is out of a disc at its edge along its level, and a quarter as far off it', () => {
    expect(BAND_OUT[0]).toBeGreaterThan(1);
    expect(BAND_OUT[1]).toBeGreaterThan(BAND_OUT[0]);
    expect(Object.isFrozen(BAND_OUT)).toBe(true);
    expect(DISC_THICK > 0 && DISC_THICK < 1).toBe(true);
    expect(discOver(HOME_GALAXY, HEART)).toBe(0);
    expect(discOver(HOME_GALAXY, [HEART[0] + REACH, HEART[1], HEART[2]])).toBeCloseTo(1, 9);
    expect(discOver(HOME_GALAXY, [HEART[0], HEART[1] - REACH * DISC_THICK, HEART[2]])).toBeCloseTo(1, 9);
    expect(discOver(HOME_GALAXY, [HEART[0] + 0.6 * REACH, HEART[1] + 0.8 * REACH * DISC_THICK, HEART[2]])).toBeCloseTo(1, 9);
    // (and a galaxy turned its own way: by its own axis)
    const up = other.axis;
    const flat = Math.abs(up[1]) < 0.9 ? [up[2], 0, -up[0]] : [0, up[2], -up[1]];
    const l = Math.hypot(...flat);
    expect(discOver(other, other.at.map((c, i) => c + (flat[i] / l) * 2 * other.reach))).toBeCloseTo(2, 6);
    expect(discOver(other, other.at.map((c, i) => c + up[i] * 2 * other.reach * DISC_THICK))).toBeCloseTo(2, 6);
    expect(discOver(other, null)).toBeGreaterThan(BAND_OUT[1]);
  });

  it('has a band only in a galaxy’s disc: none out between them, nor well over one', () => {
    expect(vantageAt(between)).toMatchObject({ band: 0, near: 0 });
    const out = (k, up = 0) => vantageAt([HEART[0] + k * REACH, up * REACH, HEART[2]]);
    for (const k of [0, 0.5, 1, BAND_OUT[0]]) expect(out(k)).toMatchObject({ band: 1, galaxy: 'G:home' });
    expect(out(BAND_OUT[1]).band).toBe(0);
    expect(out(0, 1)).toMatchObject({ band: 0, galaxy: 'G:home' });
    let was = 1;
    for (let i = 1; i < 20; i++) {
      const now = out(BAND_OUT[0] + ((BAND_OUT[1] - BAND_OUT[0]) * i) / 20).band;
      expect(now).toBeLessThan(was);
      was = now;
    }
    expect(was).toBeGreaterThan(0);
  });

  it('is another galaxy’s inside it: its heart the heart, its colours the band’s', () => {
    expect(galaxyAt(inOther)).toMatchObject({ id: other.id, name: other.name });
    expect(galaxyAt(inOther).dist).toBeCloseTo(SECTOR / 2, 3);
    const v = vantageAt(inOther);
    expect(v.galaxy).toBe(other.id);
    expect(v.band).toBe(1);
    expect(v.core[0]).toBeCloseTo(-1, 9);
    expect(Math.hypot(v.core[1], v.core[2])).toBeCloseTo(0, 9);
    expect([v.old, v.young, v.axis]).toEqual([[...other.old], [...other.young], [...other.axis]]);
    expect(v.old).not.toEqual([...HOME_GALAXY.old]);
    // (deep in it: its heart near, and none of its side)
    expect(v.near).toBeGreaterThan(0.85);
    expect(v.side).toBe(0);
    expect(vantageAt(other.at).inside).toBe(1);
    // (and from out between the two, the nearer one’s heart is the way)
    const out = vantageAt(other.at.map((c, i) => c + (i === 1 ? 2 * other.reach : 0)));
    expect(out.galaxy).toBe(other.id);
    expect(out.core[1]).toBeCloseTo(-1, 9);
  });

  it('lights the space round another galaxy’s heart in that galaxy’s own colour', () => {
    const heart = spaceLightAt(other.at);
    expect(heart.k).toBe(1);
    expect(heart.colour).toEqual([...other.old]);
    const near = spaceLightAt(inOther);
    expect(near.k).toBeGreaterThan(0.9);
    near.colour.forEach((c, i) => expect(c).toBeCloseTo(other.old[i], 1));
    // (its light falls away as home’s does, and is gone out between them)
    const off = (k) => spaceLightAt([other.at[0], other.at[1] + k * SECTOR, other.at[2]]).k;
    expect(off(1)).toBeLessThan(near.k);
    expect(off(2)).toBeLessThan(off(1));
    expect(spaceLightAt(between).k).toBeLessThan(1e-6);
  });
});
