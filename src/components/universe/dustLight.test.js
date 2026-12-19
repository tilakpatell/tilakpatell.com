import { describe, expect, it } from 'vitest';
import { DUST, beltDust, cloudDust, createDustLight, gainOf, mediumAt } from './dustLight';
import { HOME_BAND, SUN } from './layout';
import { WONDERS } from './deep';

const belt = { inner: 100, outer: 200, height: 10 };

describe('the dust of a belt', () => {
  it('is whole inside it and none well out of it, across and above', () => {
    expect(beltDust([150, 0, 0], belt)).toBe(1);
    expect(beltDust([0, 0, 150], belt)).toBe(1);
    expect(beltDust([20, 0, 0], belt)).toBe(0);
    expect(beltDust([400, 0, 0], belt)).toBe(0);
    expect(beltDust([150, 25, 0], belt)).toBe(0);
  });
  it('comes up across its edges with no step', () => {
    let last = 0;
    for (let x = 40; x <= 100; x += 2) {
      const d = beltDust([x, 0, 0], belt);
      expect(d).toBeGreaterThanOrEqual(last);
      expect(d - last).toBeLessThan(0.12);
      last = d;
    }
    expect(last).toBe(1);
  });
  it('goes round the sun it is given', () => {
    expect(beltDust([1150, 5, -30], belt, [1000, 5, -30])).toBe(1);
  });
});

describe('the gas of a nebula', () => {
  const cloud = { at: [10, 0, 0], r: 100 };
  it('is whole in its heart, none at its edge', () => {
    expect(cloudDust([10, 0, 0], cloud)).toBe(1);
    expect(cloudDust([60, 0, 0], cloud)).toBe(1);
    expect(cloudDust([110, 0, 0], cloud)).toBe(0);
    expect(cloudDust([500, 0, 0], cloud)).toBe(0);
  });
});

describe('the dust round the eye', () => {
  it('is open space’s trace with nothing near, never less, never over one', () => {
    expect(mediumAt([5000, 900, 5000])).toBe(DUST.clear);
    expect(mediumAt([5000, 900, 5000], { belt })).toBe(DUST.clear);
    expect(mediumAt([150, 0, 0], { belt })).toBe(1);
    expect(mediumAt([0, 0, 0], { clouds: [{ at: [0, 0, 0], r: 50 }] })).toBe(1);
  });
  it('is whole in the home belt and in the heart of each nebula on the map', () => {
    const mid = (HOME_BAND.inner + HOME_BAND.outer) / 2;
    expect(mediumAt([SUN.at[0] + mid, SUN.at[1], SUN.at[2]], { belt: HOME_BAND, sun: SUN.at })).toBe(1);
    const clouds = WONDERS.filter((w) => w.kind === 'nebula').map((w) => ({ at: w.at, r: w.cloud ?? w.r }));
    expect(clouds.length).toBeGreaterThan(0);
    for (const c of clouds) expect(mediumAt(c.at, { clouds })).toBe(1);
  });
});

describe('the shafts’ strength', () => {
  it('is a product of shares, none over the chart or on foot', () => {
    expect(gainOf({ medium: 1, fade: 1, share: 1 })).toBe(1);
    expect(gainOf({ medium: 1, fade: 1, share: 1, flying: false })).toBe(0);
    expect(gainOf({ medium: 0.3, fade: 0.5, share: 0.5 })).toBeCloseTo(0.075, 9);
    expect(gainOf({ medium: 4, fade: 3, share: 2 })).toBe(1);
    expect(gainOf({ medium: 1, fade: -1, share: 1 })).toBe(0);
  });
});

describe('the gain eased', () => {
  it('is where it is wanted at once the first time, then moves no faster than its rate', () => {
    const d = createDustLight();
    expect(d.update({ want: 0.4, dt: 0.016 })).toBe(0.4);
    const next = d.update({ want: 1, dt: 0.1 });
    expect(next).toBeCloseTo(0.4 + DUST.rate * 0.1, 9);
    for (let i = 0; i < 100; i++) d.update({ want: 1, dt: 0.1 });
    expect(d.now).toBe(1);
    expect(d.update({ want: 0, dt: 0.1 })).toBeCloseTo(1 - DUST.rate * 0.1, 9);
  });
  it('is at once under reduced motion', () => {
    const d = createDustLight();
    d.update({ want: 0 });
    expect(d.update({ want: 0.8, dt: 0.016, reduced: true })).toBe(0.8);
  });
});
