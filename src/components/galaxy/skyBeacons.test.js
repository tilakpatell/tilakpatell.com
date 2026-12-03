import { describe, expect, it } from 'vitest';
import { BEACON_MOST, SKY_WILDS, beaconsOf, skyOthers, wildsSeen } from './skyBeacons';
import { SYSTEMS, courseTo, distance, liftOf, starAhead, systemById } from './systems';
import { allWilds, wildsNear } from './wilds';

const seen = (sys) => wildsSeen(sys, wildsNear);
const tatooine = systemById('tatooine');
// (an uncharted system out in the dark, and one near the crowded core)
const far = allWilds().find((w) => w.region === 'Unknown Regions');
const core = allWilds().find((w) => w.region === 'Core Worlds');

describe('the stars in a system’s sky', () => {
  it('are every other film and charted world, as the sky always had them, and the nearest uncharted after them', () => {
    const wilds = seen(tatooine);
    const list = beaconsOf(tatooine, wilds);
    const canon = list.filter((b) => !b.wild);
    expect(canon.map((b) => b.id)).toEqual(SYSTEMS.filter((s) => s !== tatooine).map((s) => s.id));
    for (const b of canon) {
      const o = systemById(b.id);
      const near = 1 / (1 + distance(tatooine, o) * 0.35);
      expect(b.dir).toEqual(courseTo(tatooine, o));
      expect(b.size).toBeCloseTo(9 + 16 * near + (o.suns.length > 1 ? 3 : 0), 9);
      expect(b.gain).toBeCloseTo(1.1 + 2.4 * near, 9);
      expect([b.color, b.white]).toEqual([o.suns[0].color, 0.25]);
    }
    expect(wilds.length).toBeGreaterThan(0);
    expect(wilds.length).toBeLessThanOrEqual(SKY_WILDS.most);
    expect(list.slice(canon.length).map((b) => b.id)).toEqual(wilds.map((w) => w.id));
    // (nearest first, and none past the reach)
    const d = wilds.map((w) => distance(tatooine, w));
    expect([...d].sort((a, b) => a - b)).toEqual(d);
    expect(d.at(-1)).toBeLessThanOrEqual(SKY_WILDS.within);
    expect(list.length).toBeLessThanOrEqual(BEACON_MOST);
  });

  it('from an uncharted system: every film and charted world, and its neighbours, never itself', () => {
    for (const here of [far, core]) {
      const wilds = seen(here);
      const list = beaconsOf(here, wilds);
      expect(list.filter((b) => !b.wild)).toHaveLength(SYSTEMS.length);
      expect(list.some((b) => b.id === here.id)).toBe(false);
      expect(new Set(list.map((b) => b.id)).size).toBe(list.length);
      expect(list.length).toBeLessThanOrEqual(BEACON_MOST);
      // (the names over them are the same systems, in the same order)
      expect(skyOthers(here, wilds).map((s) => s.id)).toEqual(list.map((b) => b.id));
      // (the way to each takes in its own height out of the plane)
      for (const b of list.filter((x) => x.wild)) {
        const o = systemById(b.id);
        expect(b.dir[1] * Math.hypot(o.pos[0] - here.pos[0], liftOf(o) - liftOf(here), o.pos[1] - here.pos[1])).toBeCloseTo(liftOf(o) - liftOf(here), 9);
      }
    }
    // (near the core, crowded: only the nearest few dozen)
    expect(wildsNear(core.pos, SKY_WILDS.within).length).toBeGreaterThan(SKY_WILDS.most);
    expect(seen(core)).toHaveLength(SKY_WILDS.most);
  });

  it('draws the uncharted smaller and dimmer than any film world, each in its own main star’s colour', () => {
    for (const sys of [tatooine, systemById('coruscant'), systemById('hoth'), far, core]) {
      const list = beaconsOf(sys, seen(sys));
      const canon = list.filter((b) => !b.wild);
      const wild = list.filter((b) => b.wild);
      expect(Math.max(...wild.map((b) => b.size)), sys.id).toBeLessThan(Math.min(...canon.map((b) => b.size)));
      expect(Math.max(...wild.map((b) => b.gain)), sys.id).toBeLessThan(Math.min(...canon.map((b) => b.gain)));
      for (const b of wild) expect(b.color).toBe(systemById(b.id).suns[0].color);
    }
  });

  it('lets the nose pick an uncharted star as it does a film world’s, along the sky’s own bearings', () => {
    for (const from of [tatooine, far]) {
      const dirs = beaconsOf(from, seen(from));
      for (const b of dirs) expect(starAhead(from, b.dir, { dirs })?.id, `${from.id} → ${b.id}`).toBe(b.id);
    }
  });

  it('shows the film worlds alone when it isn’t given the uncharted (a borrowed sky)', () => {
    expect(beaconsOf(tatooine).every((b) => !b.wild)).toBe(true);
    expect(beaconsOf({ ...tatooine, suns: [] }).map((b) => b.id)).toEqual(SYSTEMS.filter((s) => s !== tatooine).map((s) => s.id));
  });
});
