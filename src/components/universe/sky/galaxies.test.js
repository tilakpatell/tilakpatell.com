import { describe, expect, it, vi } from 'vitest';
import { SECTOR, parseSpaceId, sectorAt } from '../../../lib/space/address';
import { galaxyById } from '../../../lib/space/galaxies';
import { UNIVERSE, leadSystem } from '../../expanse/shared/gen';
import { GALAXY_SKY, galaxyDrawn, galaxyFade, galaxyLight, galaxyMost, galaxyPort, galaxySky, galaxyTargets } from './galaxies';
import { SKY_STAR } from '../../../lib/space/starSky';
import { STAR_SPRITE } from '../../../lib/three/starLook';
import { FOV } from '../flight';
import { BAND_OUT, HEART, HOME_GALAXY, REACH, vantageAt } from './place';

// well outside the home galaxy, and over its disc
const FAR = [60 * SECTOR, 20 * SECTOR, 10 * SECTOR];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const homeIn = (rows) => rows.find((r) => r.id === HOME_GALAXY.id);

describe('how big a galaxy is drawn, and how bright', () => {
  // (the map's view: FOV degrees high on a 720-pixel screen; the biggest star's light across: its wide lobe to 1/e, lib/three/starLook.js's profile)
  const PX = 360 / Math.tan(((FOV / 2) * Math.PI) / 180);
  const STAR_MOST = (SKY_STAR.size[2] * STAR_SPRITE * 2) / Math.sqrt(22);

  it('is drawn as big as it is from near on, and bigger than it is further off, the farther the more', () => {
    for (const span of [GALAXY_SKY.near, 0.3, 1]) expect(galaxyDrawn(span)).toBe(span);
    let was = 0;
    let grew = 1;
    for (let span = GALAXY_SKY.near * 0.99; span > GALAXY_SKY.least; span *= 0.8) {
      const d = galaxyDrawn(span);
      expect(d).toBeGreaterThan(span);
      expect(d / span).toBeGreaterThan(grew - 1e-12);
      grew = d / span;
      if (was) expect(d).toBeLessThan(was); // (still smaller the farther: how far off it is reads)
      was = d;
    }
  });

  it('is many times a star’s size until it is very far off', () => {
    // (at the least it is drawn at, a galaxy is still wider across than three of the biggest stars)
    expect(2 * galaxyDrawn(GALAXY_SKY.least * 2) * PX).toBeGreaterThan(3 * STAR_MOST);
    expect(2 * galaxyDrawn(GALAXY_SKY.least) * PX).toBeGreaterThan(2 * STAR_MOST);
    // (and only one far past the drawn ones comes down to a star’s size)
    expect(2 * galaxyDrawn(GALAXY_SKY.least / 30) * PX).toBeLessThan(STAR_MOST);
  });

  it('is fainter the farther off, never less than half as bright', () => {
    expect(galaxyLight(GALAXY_SKY.near)).toBe(1);
    expect(galaxyLight(1)).toBe(1);
    expect(galaxyLight(GALAXY_SKY.least)).toBeCloseTo(0.45, 9);
    expect(galaxyLight(GALAXY_SKY.least / 10)).toBeCloseTo(0.45, 9);
    expect(galaxyLight(0.02)).toBeGreaterThan(galaxyLight(0.01));
  });

  it('hands each row its drawn size and light, its span still its true size', () => {
    for (const r of galaxySky(FAR, { most: 48 })) {
      expect(r.drawn).toBe(galaxyDrawn(r.span));
      expect(r.light).toBe(galaxyLight(r.span));
    }
  });
});

describe('how much of a galaxy’s picture shows', () => {
  it('is none of it from inside, all of it from outside, and more the further out between', () => {
    for (const over of [0, 0.5, 1, BAND_OUT[0]]) expect(galaxyFade(over)).toBe(0);
    for (const over of [BAND_OUT[1], BAND_OUT[1] + 1, 50]) expect(galaxyFade(over)).toBe(1);
    let was = 0;
    for (let i = 1; i < 20; i++) {
      const now = galaxyFade(BAND_OUT[0] + ((BAND_OUT[1] - BAND_OUT[0]) * i) / 20);
      expect(now).toBeGreaterThan(was);
      expect(now).toBeLessThan(1);
      was = now;
    }
    expect(galaxyFade((BAND_OUT[0] + BAND_OUT[1]) / 2)).toBeCloseTo(0.5, 9);
  });

  it('is what the band has given up: flying out of a galaxy, the band hands over to the picture', () => {
    // (home’s, and one turned its own way: along its level, straight off it, and between)
    const tilted = galaxyById(galaxySky([0, 0, 0])[0].id);
    const across = galaxySky(FAR, { most: 48 }).find((r) => r.id === tilted.id).u;
    const walks = [
      [HOME_GALAXY, [1, 0, 0], [0, 1, 0]],
      [tilted, across, tilted.axis],
    ];
    for (const [g, level, up] of walks) {
      const left = [level, up, level.map((c, i) => 0.6 * c + 0.8 * up[i])].map((way) => {
        let out = null;
        for (let k = 0; k <= 4; k += 0.125) {
          const p = g.at.map((c, i) => c + way[i] * k * g.reach);
          const v = vantageAt(p);
          const fade = galaxySky(p).find((r) => r.id === g.id)?.fade ?? 0;
          expect(v.galaxy).toBe(g.id);
          expect(v.band + fade).toBeCloseTo(1, 9);
          if (out === null && fade >= 1) out = k;
        }
        return out;
      });
      // (a disc is wide and thin: it is left sooner over its middle than along its level)
      expect(left[0]).toBeCloseTo(BAND_OUT[1], 9);
      expect(left[1]).toBeLessThan(left[2]);
      expect(left[2]).toBeLessThan(left[0]);
      expect(vantageAt(g.at.map((c, i) => c + level[i] * 0.2 * g.reach)).band).toBe(1);
    }
  });

  it('draws more the better the machine, and a phone’s the fewest', () => {
    const [low, mid, high, ultra] = ['low', 'mid', 'high', 'ultra'].map((level) => galaxyMost({ level }));
    expect(low).toBeGreaterThan(0);
    expect(low).toBeLessThan(mid);
    expect(mid).toBeLessThanOrEqual(high);
    expect(high).toBeLessThanOrEqual(ultra);
    expect(galaxyMost({ small: true, level: 'ultra' })).toBe(low);
    expect(galaxyMost()).toBe(mid);
    expect(galaxyMost({ level: 'unheard of' })).toBe(mid);
    expect(Object.isFrozen(GALAXY_SKY)).toBe(true);
    expect(GALAXY_SKY.least).toBeGreaterThan(0);
    expect(GALAXY_SKY.aim > 0 && GALAXY_SKY.aim < 1).toBe(true);
  });
});

describe('the far galaxies, from a place', () => {
  it('has no picture of the galaxy you are in, and has it from far outside, where its heart is', () => {
    const near = galaxySky([0, 0, 0]);
    expect(near.length).toBeGreaterThan(5);
    expect(homeIn(near)).toBeUndefined();
    expect(galaxySky(null)).toEqual(near);
    expect(galaxySky([NaN, undefined, Infinity])).toEqual(near);
    const far = galaxySky(FAR);
    const home = homeIn(far);
    expect(home).toMatchObject({ name: HOME_GALAXY.name, at: HOME_GALAXY.at, fade: 1, kind: HOME_GALAXY.kind });
    const d = Math.hypot(HEART[0] - FAR[0], HEART[1] - FAR[1], HEART[2] - FAR[2]);
    expect(home.dist).toBeCloseTo(d, 3);
    expect(home.over).toBeCloseTo(d / REACH, 9);
    expect(home.span).toBeCloseTo(Math.atan2(REACH, d), 9);
    HEART.forEach((h, j) => expect(home.dir[j]).toBeCloseTo((h - FAR[j]) / d, 12));
    // (and from there the others are still where they were: far lights, each its own way)
    const other = near[0];
    const again = far.find((r) => r.id === other.id);
    expect(again.at).toBe(other.at);
    expect(dot(again.dir, other.dir)).toBeGreaterThan(0.9);
    expect(dot(again.dir, other.dir)).toBeLessThan(1);
  });

  it('lists the biggest on the sky first, each with the way to it and how it is turned to you', () => {
    const rows = galaxySky(FAR, { most: 48 });
    expect(rows.length).toBeGreaterThan(20);
    expect(rows.length).toBeLessThanOrEqual(48);
    expect(new Set(rows.map((r) => r.id)).size).toBe(rows.length);
    for (let i = 1; i < rows.length; i++) expect(rows[i - 1].span).toBeGreaterThanOrEqual(rows[i].span);
    for (const r of rows) {
      const g = galaxyById(r.id, { home: HOME_GALAXY });
      expect(r).toMatchObject({ name: g.name, at: g.at, kind: g.kind, arms: g.arms, wind: g.wind, seed: g.seed, old: g.old, young: g.young });
      expect(Math.hypot(...r.dir)).toBeCloseTo(1, 12);
      expect(dot(r.dir, [g.at[0] - FAR[0], g.at[1] - FAR[1], g.at[2] - FAR[2]])).toBeCloseTo(r.dist, 3);
      expect(r.over).toBeCloseTo(r.dist / g.reach, 9);
      expect(r.span).toBeCloseTo(Math.atan2(g.reach, r.dist), 12);
      // (too small a smudge is not there at all, and what is there shows)
      expect(r.span).toBeGreaterThan(GALAXY_SKY.least);
      expect(r.fade > 0 && r.fade <= 1).toBe(true);
      if (r.span >= GALAXY_SKY.least * 2 && r.over > 20) expect(r.fade).toBe(1);
      // (its disc’s own two ways: across each other and across its axis)
      expect(Math.hypot(...r.u)).toBeCloseTo(1, 12);
      expect(Math.hypot(...r.v)).toBeCloseTo(1, 12);
      expect(dot(r.u, r.v)).toBeCloseTo(0, 12);
      expect(dot(r.u, g.axis)).toBeCloseTo(0, 12);
      expect(dot(r.v, g.axis)).toBeCloseTo(0, 12);
      expect(r.face).toBeCloseTo(Math.abs(dot(r.dir, g.axis)), 12);
      expect(r.face >= 0 && r.face <= 1 + 1e-12).toBe(true);
    }
    // (some face on and some edge on: they are turned every way)
    expect(Math.min(...rows.map((r) => r.face))).toBeLessThan(0.3);
    expect(Math.max(...rows.map((r) => r.face))).toBeGreaterThan(0.7);
    expect(galaxySky(FAR, { most: 5 })).toEqual(rows.slice(0, 5));
    // (a galaxy’s two ways are its own, wherever it is seen from)
    const moved = galaxySky([FAR[0] + 9 * SECTOR, FAR[1], FAR[2] - 4 * SECTOR], { most: 48 }).find((r) => r.id === rows[1].id);
    expect([moved.u, moved.v]).toEqual([rows[1].u, rows[1].v]);
  });
});

describe('the way into a galaxy', () => {
  const rows = galaxySky(FAR, { most: 12 });

  it('is a system that is there, in its heart’s sector or one beside it', () => {
    for (const g of [HOME_GALAXY, ...rows]) {
      const id = galaxyPort(g);
      const system = leadSystem(UNIVERSE, id);
      expect(system).not.toBeNull();
      expect(system.id).toBe(id);
      const p = parseSpaceId(id);
      const heart = sectorAt(...g.at);
      expect(Math.abs(p.sx - heart[0]) + Math.abs(p.sy - heart[1]) + Math.abs(p.sz - heart[2])).toBeLessThanOrEqual(1);
      expect(Math.hypot(...system.at.map((v, j) => v - g.at[j]))).toBeLessThan(2 * SECTOR);
      // (the same one every time, and deep inside the galaxy it is the way into)
      expect(galaxyPort(g)).toBe(id);
      expect(vantageAt(system.at).galaxy).toBe(g.id);
    }
    expect(new Set(rows.map((g) => galaxyPort(g))).size).toBe(rows.length);
  });

  it('is aimed at only where there is enough of the galaxy to put the nose on', () => {
    // (and one with no way in is no target, however much of it there is)
    const port = vi.fn((row) => (row.id === rows[4].id ? null : `way into ${row.id}`));
    const { aim } = GALAXY_SKY;
    const dim = rows.map((r, i) => ({ ...r, fade: [aim, 1, aim - 0.01, 0.05][i % 4] }));
    const targets = galaxyTargets(dim, port);
    const want = dim.filter((r, i) => i % 4 < 2 && i !== 4);
    expect(want.length).toBeGreaterThan(3);
    expect(targets.map((t) => t.galaxy)).toEqual(want.map((r) => r.id));
    expect(port).toHaveBeenCalledTimes(dim.filter((r) => r.fade >= aim).length);
    targets.forEach((t, k) => {
      expect(Object.keys(t).sort()).toEqual(['at', 'galaxy', 'gen', 'id', 'name', 'seen', 'sky']);
      expect(t).toMatchObject({ id: `way into ${want[k].id}`, name: want[k].name, gen: true, sky: true });
      expect(t.at).toBe(want[k].at);
      expect(t.seen).toBeGreaterThan(0);
    });
    // (a bigger one draws the aim more, a fainter one less)
    const seen = (r) => galaxyTargets([r], port)[0].seen;
    expect(seen({ ...rows[0], fade: 1, span: 0.06 })).toBeGreaterThan(seen({ ...rows[0], fade: 1, span: 0.02 }));
    expect(seen({ ...rows[0], fade: 1, span: 0.02 })).toBeGreaterThan(seen({ ...rows[0], fade: 0.5, span: 0.02 }));
    expect(galaxyTargets([], port)).toEqual([]);
  });

  it('is by the Expanse’s own systems unless told otherwise', () => {
    const targets = galaxyTargets(rows);
    expect(targets).toHaveLength(rows.filter((r) => r.fade >= GALAXY_SKY.aim).length);
    for (const t of targets) {
      expect(t.id).toBe(galaxyPort(galaxyById(t.galaxy, { home: HOME_GALAXY })));
      expect(leadSystem(UNIVERSE, t.id)).not.toBeNull();
    }
    expect(targets.find((t) => t.galaxy === HOME_GALAXY.id)).toMatchObject({ name: 'The Home Galaxy', at: HEART });
  });
});
