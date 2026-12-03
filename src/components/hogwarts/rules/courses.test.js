import { describe, expect, it } from 'vitest';
import { COURSES, HATS, LOST, better, clock, found, newRun, stepRun } from './courses';
import { castleSolids, clearOf } from './airspace';
import { PLAN } from '../world/castle/plan';
import { CASTLE_FLOOR } from './places';
import { heightAt, isWater } from '../world/terrain';

const solids = castleSolids(PLAN, { floor: CASTLE_FLOOR, ground: heightAt });
// a step straight through a ring’s middle, along its way
const across = (g) => {
  const n = [Math.sin(g.yaw), 0, Math.cos(g.yaw)];
  return [
    [g.p[0] - n[0], g.p[1], g.p[2] - n[2]],
    [g.p[0] + n[0], g.p[1], g.p[2] + n[2]],
  ];
};

describe('the courses', () => {
  it('the lake run is over water all the way, and clear of the ground', () => {
    const lake = COURSES.find((c) => c.id === 'lake');
    for (const g of lake.rings) {
      expect(isWater(g.p[0], g.p[2])).toBe(true);
      expect(g.p[1] - g.r).toBeGreaterThan(0);
    }
  });
  it('every ring hangs in clear air, a broom’s width round it free of the castle and the ground', () => {
    for (const c of COURSES)
      for (const g of c.rings) {
        expect(clearOf(solids, g.p, g.r + 0.6)).toBe(true);
        expect(g.p[1] - g.r).toBeGreaterThan(heightAt(g.p[0], g.p[2]));
      }
  });
  it('starts at the first ring, counts the rest in order, and keeps the time', () => {
    const c = COURSES[0];
    let run = newRun();
    let out = stepRun(run, ...across(c.rings[0]), 0.1);
    expect(out.what).toBe('start');
    run = out.run;
    // (the third before the second doesn’t count)
    out = stepRun(run, ...across(c.rings[2]), 1);
    expect(out.what).toBe(null);
    run = out.run;
    for (let i = 1; i < c.rings.length; i++) {
      out = stepRun(run, ...across(c.rings[i]), 5);
      run = out.run;
    }
    expect(out.what).toBe('done');
    expect(out.id).toBe(c.id);
    expect(out.time).toBeCloseTo(1 + 5 * (c.rings.length - 1));
    expect(run.id).toBe(null);
  });
  it('is given up when left alone too long', () => {
    const c = COURSES[1];
    let { run } = stepRun(newRun(), ...across(c.rings[0]), 0);
    let what = null;
    for (let t = 0; t < LOST + 2 && what !== 'lost'; t += 1) ({ run, what } = stepRun(run, [0, 0, 0], [0, 0, 0.1], 1));
    expect(what).toBe('lost');
  });
  it('the best time, and the clock as it reads', () => {
    expect(better(null, 60)).toBe(true);
    expect(better(50, 60)).toBe(false);
    expect(better(70, 60)).toBe(true);
    expect(clock(67.42)).toBe('1:07.4');
    expect(clock(59.97)).toBe('1:00.0');
  });
});

describe('the hats', () => {
  it('three, each somewhere only a broom gets you', () => {
    expect(HATS).toHaveLength(3);
    // (the end rock is an island: water all round it)
    const rock = HATS.find((h) => h.id === 'rock');
    for (const a of [0, 1, 2, 3]) expect(isWater(rock.at[0] + Math.sin(a * 1.57) * 30, rock.at[1] + Math.cos(a * 1.57) * 30)).toBe(true);
    // (the others high on the castle, well over its floor)
    for (const h of HATS.filter((k) => k.y != null)) expect(h.y).toBeGreaterThan(CASTLE_FLOOR + 10);
  });
  it('is picked up from near it', () => {
    expect(found([0, 0, 0], [1, 1, 1])).toBe(true);
    expect(found([0, 0, 0], [5, 0, 0])).toBe(false);
  });
});
