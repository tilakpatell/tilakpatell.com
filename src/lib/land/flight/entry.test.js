import { describe, expect, it } from 'vitest';
import { ENTRY, PHASES, canEnter, capitalOf, entryAt, entryProgress } from './entry';
import { HULLS, bayOf } from '../../../data/hulls';

const flyable = Object.keys(HULLS).filter((k) => HULLS[k].cruise > 0);

describe('entryAt: one continuous way in', () => {
  it('glows hottest in the plasma band and not in space or near the ground', () => {
    expect(entryAt(ENTRY.air + 1).plasma).toBe(0);
    expect(entryAt(ENTRY.hot).plasma).toBeGreaterThan(0.95);
    expect(entryAt(20000).plasma).toBe(0);
  });

  it('turns the sky from black to blue as it comes down, without a jump', () => {
    let last = -1;
    for (let h = ENTRY.air; h >= 0; h -= 500) {
      const s = entryAt(h).sky;
      expect(s).toBeGreaterThanOrEqual(last);
      expect(s - Math.max(0, last)).toBeLessThan(0.05);
      last = s;
    }
    expect(entryAt(ENTRY.air).sky).toBe(0);
    expect(entryAt(ENTRY.blue).sky).toBe(1);
  });

  it('passes through the cloud deck', () => {
    expect(entryAt(5000).inCloud).toBe(1);
    expect(entryAt(12000).inCloud).toBe(0);
    expect(entryAt(5000).phase).toBe('cloud');
  });

  it('bleeds its speed off from orbital to a hover at touchdown', () => {
    const top = entryAt(ENTRY.air - 1).speed;
    const low = entryAt(3000).speed;
    const down = entryAt(0.2).speed;
    expect(top).toBeGreaterThan(7000);
    expect(low).toBeLessThan(400);
    expect(down).toBeLessThan(10);
  });

  it('shakes, and shakes a big hull less', () => {
    expect(entryAt(ENTRY.hot).buffet).toBeGreaterThan(0.1);
    expect(entryAt(ENTRY.hot, { hull: 1600 }).buffet).toBeLessThan(entryAt(ENTRY.hot, { hull: 10 }).buffet / 5);
  });

  it('runs approach, flare and touchdown on the ground beneath', () => {
    const ground = 1200;
    expect(entryAt(ground + 1000, { ground }).phase).toBe('approach');
    expect(entryAt(ground + 20, { ground }).phase).toBe('flare');
    expect(entryAt(ground + 0.2, { ground }).phase).toBe('touchdown');
  });

  it('reads the same way up when leaving, faintly hot', () => {
    for (const h of [90000, 70000, 50000, 5000, 100]) {
      const down = entryAt(h);
      const up = entryAt(h, { leaving: true });
      expect(up.sky).toBe(down.sky);
      expect(up.inCloud).toBe(down.inCloud);
      expect(up.plasma).toBeCloseTo(down.plasma * 0.1, 6);
    }
  });

  it('scales its heights to a thinner air', () => {
    expect(entryAt(ENTRY.hot / 2, { air: ENTRY.air / 2 }).plasma).toBeGreaterThan(0.95);
  });
});

describe('canEnter: every flyable ship can enter and leave', () => {
  it('offers every flyable hull a way in', () => {
    expect(flyable.length).toBeGreaterThan(30);
    for (const k of flyable) expect(canEnter(k, HULLS, bayOf).length, k).toBeGreaterThan(0);
  });

  it('offers the Star Destroyer both of the owner’s ways', () => {
    expect(canEnter('destroyer', HULLS, bayOf)).toEqual(['hover', 'setdown']);
    expect(canEnter('xwing', HULLS, bayOf)).toEqual(['land']);
    expect(canEnter('tieadvanced', HULLS, bayOf)).toEqual(['land']);
  });

  it('flies every flyable hull from space to touchdown and back out', () => {
    for (const k of flyable) {
      const hull = HULLS[k].metres;
      const path = [];
      for (let h = ENTRY.air + 1000; h >= 0; h -= 250) path.push(entryAt(h, { hull }).phase);
      expect(path[0], k).toBe('space');
      expect(path.at(-1), k).toBe('touchdown');
      const out = [];
      for (let h = 0; h <= ENTRY.air + 1000; h += 250) out.push(entryAt(h, { hull, leaving: true }).phase);
      expect(out.at(-1), k).toBe('space');
    }
  });
});

describe('a capital ship on the incoming route', () => {
  it('only accepts the choice made on a smooth approach from the universe', () => {
    const state = { from: 'universe', arrival: 'smooth', capital: 'hover' };
    expect(capitalOf(state)).toBe('hover');
    expect(capitalOf({ ...state, capital: 'setdown' })).toBe('setdown');
    for (const patch of [{ capital: 'land' }, { capital: 'junk' }, { arrival: 'crash' }, { from: null }]) expect(capitalOf({ ...state, ...patch })).toBeNull();
    expect(capitalOf(null)).toBeNull();
  });
});

describe('entryProgress: the way in as the game shows it', () => {
  const air = 100000;
  it('names the phase, in PHASES, and how far through the whole way in it is', () => {
    const top = entryProgress(air + 10, { air });
    expect(top.phase).toBe('space');
    expect(top.through).toBe(0);
    expect(PHASES).toContain(entryProgress(60000, { air }).phase);
    expect(entryProgress(0, { air }).through).toBe(1);
  });

  it('only ever goes forward as the ship comes down', () => {
    let last = -1;
    for (let h = air; h >= 0; h -= 250) {
      const { through } = entryProgress(h, { air, ground: 0 });
      expect(through).toBeGreaterThanOrEqual(last);
      last = through;
    }
  });

  it('lets the rest be skipped only once the world below has loaded, and not before the way in has begun', () => {
    expect(entryProgress(50000, { air, ready: false }).skippable).toBe(false);
    expect(entryProgress(50000, { air, ready: true }).skippable).toBe(true);
    expect(entryProgress(air + 10, { air, ready: true }).skippable).toBe(false);
    expect(entryProgress(0, { air, ready: true }).skippable).toBe(false);
    expect(entryProgress(50000, { air, ready: true, leaving: true }).skippable).toBe(false);
  });
});
