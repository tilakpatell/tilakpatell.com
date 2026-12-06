import { describe, expect, it } from 'vitest';
import { COURT, WALK, lotOf } from './granbyplan';
import { LANES, beyond, planHorizon } from './granbyhorizonplan';
import { TIFFIN } from './tiffin/plan';

const B = WALK.bounds;
const DETAILS = ['low', 'mid', 'high', 'ultra'];
const overlap = ([a0, a1, b0, b1], [c0, c1, d0, d1], pad = 0) => a0 - pad < c1 && a1 + pad > c0 && b0 - pad < d1 && b1 + pad > d0;
const onLane = (box) => LANES.some((l) => overlap(l, box));
// the court's street, where it runs on past the bounds (its asphalt and pavements)
const ROAD = [-COURT.road[1] - 3, COURT.road[1] + 3, B.z1, 400];

describe('the horizon round Granby Ct', () => {
  it('knows the walkable world from what lies past it', () => {
    expect(beyond(0, 0)).toBe(false);
    expect(beyond(B.x1 - 1, 20)).toBe(false);
    expect(beyond(B.x1 + 1, 20)).toBe(true);
    expect(beyond(0, B.z0 - 1)).toBe(true);
    expect(beyond(0, B.z1 + 1)).toBe(true);
    // (with a margin: a box is past it only when the whole of it, and the margin, is)
    expect(beyond(B.x1 + 1, 20, 2)).toBe(false);
  });

  for (const detail of DETAILS)
    it(`puts nothing where anyone walks (${detail})`, () => {
      const h = planHorizon(detail);
      for (const house of h.houses) {
        const [x0, x1, z0, z1] = house.lot;
        for (const [x, z] of [
          [x0, z0],
          [x0, z1],
          [x1, z0],
          [x1, z1],
        ])
          expect(beyond(x, z, 1), `the house at ${house.x}, ${house.z}`).toBe(true);
      }
      for (const t of [...h.yard, ...h.line]) expect(beyond(t.x, t.z, 2), `a tree at ${t.x.toFixed(1)}, ${t.z.toFixed(1)}`).toBe(true);
      for (const [x, z] of h.lamps) expect(beyond(x, z, 0.5), `a lamp at ${x}, ${z}`).toBe(true);
      for (const lane of LANES) {
        // (a lane may run up to the wall, never over it)
        const [x0, x1, z0, z1] = lane;
        expect(x1 <= B.x0 || x0 >= B.x1 || z1 <= B.z0 || z0 >= B.z1).toBe(true);
      }
    });

  it('walls the bounds, leaving the street open', () => {
    const h = planHorizon('high');
    const at = (x, z) => h.wall.some(([x0, x1, z0, z1]) => x >= x0 && x <= x1 && z >= z0 && z <= z1);
    expect(at(B.x1 + 0.4, 0)).toBe(true);
    expect(at(B.x0 - 0.4, 100)).toBe(true);
    expect(at(30, B.z0 - 0.4)).toBe(true);
    expect(at(40, B.z1 + 0.4)).toBe(true);
    expect(at(0, B.z1 + 0.4)).toBe(false); // the court's street goes on out
    for (const [x0, x1, z0, z1] of h.wall) {
      // (each length just outside the bounds, never in them)
      const inside = x0 >= B.x0 && x1 <= B.x1 && z0 >= B.z0 && z1 <= B.z1;
      expect(inside).toBe(false);
    }
  });

  for (const detail of DETAILS)
    it(`lays every house on a lot of its own, off the lanes and the street (${detail})`, () => {
      const { houses } = planHorizon(detail);
      const court = [...COURT.houses.map((c) => lotOf(c).wall), TIFFIN.lot];
      houses.forEach((a, i) => {
        expect(onLane(a.lot), `the house at ${a.x}, ${a.z} is on a lane`).toBe(false);
        expect(overlap(a.lot, ROAD), `the house at ${a.x}, ${a.z} is on the street`).toBe(false);
        for (const c of court) expect(overlap(a.lot, c)).toBe(false);
        for (const b of houses.slice(i + 1)) expect(overlap(a.lot, b.lot), `${a.x}, ${a.z} and ${b.x}, ${b.z}`).toBe(false);
        // (the house on its lot)
        const [x0, x1, z0, z1] = a.lot;
        expect(a.x - a.w / 2).toBeGreaterThanOrEqual(x0);
        expect(a.x + a.w / 2).toBeLessThanOrEqual(x1);
        expect(a.z - a.d / 2).toBeGreaterThanOrEqual(z0);
        expect(a.z + a.d / 2).toBeLessThanOrEqual(z1);
      });
    });

  it('plants no tree in a house or on a lane', () => {
    const h = planHorizon('ultra');
    const trees = [...h.yard, ...h.line];
    for (const t of trees) {
      const spot = [t.x - 1, t.x + 1, t.z - 1, t.z + 1];
      expect(onLane(spot), `a tree on a lane at ${t.x.toFixed(1)}, ${t.z.toFixed(1)}`).toBe(false);
      expect(overlap(spot, ROAD)).toBe(false);
      for (const house of h.houses) expect(overlap(spot, house.box)).toBe(false);
    }
  });

  it('is the same neighbourhood every visit', () => {
    expect(planHorizon('mid')).toEqual(planHorizon('mid'));
  });

  it('draws less the less there is to draw with', () => {
    const size = (d) => {
      const h = planHorizon(d);
      return { houses: h.houses.length, trees: h.yard.length + h.line.length };
    };
    const [low, mid, high] = ['low', 'mid', 'high'].map(size);
    expect(low.houses).toBeLessThan(mid.houses);
    expect(mid.houses).toBeLessThanOrEqual(high.houses);
    expect(low.trees).toBeLessThan(mid.trees);
    expect(mid.trees).toBeLessThan(high.trees);
    // (the low tier's far trees are cards; its neighbours' trees too)
    expect(planHorizon('low').yard.every((t) => t.far)).toBe(true);
    // (each kind of tree and each wall’s colour is a draw: fewer of both on low)
    const lowPlan = planHorizon('low');
    expect(new Set([...lowPlan.yard, ...lowPlan.line].map((t) => t.name)).size).toBeLessThanOrEqual(2);
    expect(new Set(lowPlan.houses.map((h) => h.tint)).size).toBeLessThanOrEqual(3);
  });
});
