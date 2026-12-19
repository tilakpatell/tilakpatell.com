import { describe, expect, it } from 'vitest';
import { HULLS } from '../../data/hulls';
import { BERTHS, FIGHTER_BOX, berthsOf, fitFighter, mountOf, solidAt } from './berths';

// a matrix's (column-major, three.js's order) image of a point
const apply = (m, [x, y, z]) => [0, 1, 2].map((i) => m[i] * x + m[4 + i] * y + m[8 + i] * z + m[12 + i]);
const corners = ({ min, max }) => [0, 1, 2, 3, 4, 5, 6, 7].map((i) => [i & 1 ? max[0] : min[0], i & 2 ? max[1] : min[1], i & 4 ? max[2] : min[2]]);

describe('the hangar’s berths', () => {
  it('keeps the eight berths where the racks hold them', () => {
    const berths = berthsOf();
    expect(berths).toHaveLength(8);
    expect(berths.map((b) => b.position[0]).sort((a, b) => a - b)).toEqual([-9.78, -9.78, -9.78, -9.78, 9.78, 9.78, 9.78, 9.78]);
    expect([...new Set(berths.map((b) => b.position[2]))].sort((a, b) => a - b)).toEqual([-22.2, -9.4, 3.4, 16.2]);
    for (const b of berths) {
      expect(b.position[1]).toBe(BERTHS.body);
      expect(Math.hypot(b.forward[0], b.forward[2])).toBeCloseTo(1, 9);
      // the boarding place 4.6 m ahead of the fighter's ball, as before
      expect(Math.hypot(b.boarding[0] - b.position[0], b.boarding[2] - b.position[2])).toBeCloseTo(4.6, 9);
      // each side's fighters turned towards the flight line
      expect(Math.sign(b.forward[0])).toBe(-Math.sign(b.position[0]));
    }
  });

  it('draws the TIE fighter at its true size, on the ruler’s row', () => {
    const fit = fitFighter(FIGHTER_BOX, HULLS.tie.metres);
    const drawn = FIGHTER_BOX.max.map((v, i) => (v - FIGHTER_BOX.min[i]) * fit.scale);
    // the longest of its length and span is the row, as the flight code fits a hull
    expect(Math.max(drawn[0], drawn[2])).toBeCloseTo(7.24, 6);
    expect(drawn[0]).toBeCloseTo(7.09, 2);
    expect(drawn[1]).toBeCloseTo(8.3, 2);
  });

  it('stands each fighter on the deck at its berth, turned with it', () => {
    const fit = fitFighter(FIGHTER_BOX, HULLS.tie.metres);
    for (const berth of berthsOf()) {
      const m = mountOf(berth, fit);
      const pts = corners(FIGHTER_BOX).map((p) => apply(m, p));
      const lo = Math.min(...pts.map((p) => p[1])), hi = Math.max(...pts.map((p) => p[1]));
      expect(lo).toBeCloseTo(0, 6);
      expect(hi).toBeCloseTo(8.3, 2);
      // the box's middle on the berth
      const mid = apply(m, FIGHTER_BOX.min.map((v, i) => (v + FIGHTER_BOX.max[i]) / 2));
      expect(mid[0]).toBeCloseTo(berth.position[0], 6);
      expect(mid[2]).toBeCloseTo(berth.position[2], 6);
      // its nose (+Z in the file) along the berth's forward
      const nose = apply(m, [0, 0, FIGHTER_BOX.max[2]]);
      const along = (nose[0] - mid[0]) * berth.forward[0] + (nose[2] - mid[2]) * berth.forward[2];
      expect(along).toBeCloseTo(7.24 / 2, 3);
    }
  });

  it('keeps a true-size fighter clear of its neighbours, the lanes and the walls', () => {
    const fit = fitFighter(FIGHTER_BOX, HULLS.tie.metres);
    const berths = berthsOf();
    const plan = berths.map((b) => corners(FIGHTER_BOX).map((p) => apply(mountOf(b, fit), p)));
    for (const pts of plan) {
      const xs = pts.map((p) => Math.abs(p[0]));
      expect(Math.max(...xs)).toBeLessThan(15); // the wall-side lane
      expect(Math.max(...xs)).toBeLessThan(18.4); // the room
    }
    // along a rack, the turned boxes do not meet
    const zs = (i) => plan[i].map((p) => p[2]);
    const side = berths.map((b, i) => [b, i]).filter(([b]) => b.position[0] > 0).sort(([a], [b]) => a.position[2] - b.position[2]);
    for (let k = 1; k < side.length; k++) expect(Math.min(...zs(side[k][1])) - Math.max(...zs(side[k - 1][1]))).toBeGreaterThan(2);
  });

  it('keeps a walker out of the true wings and the ball, and lets one past', () => {
    const fit = fitFighter(FIGHTER_BOX, HULLS.tie.metres);
    const [berth] = berthsOf().filter((b) => b.position[0] > 0 && b.position[2] === 3.4);
    const at = (lateral, along) => {
      // berth-local (lateral across the wings, along the nose) to the deck's x and z
      const [fx, , fz] = berth.forward;
      return [berth.position[0] + lateral * fz + along * fx, berth.position[2] - lateral * fx + along * fz];
    };
    expect(solidAt(...at(0, 0), fit)).toBe(true); // the ball
    expect(solidAt(...at(3.3, 0), fit)).toBe(true); // a wing
    expect(solidAt(...at(-3.3, 3.5), fit)).toBe(true); // the other wing's edge
    expect(solidAt(...at(2, 2.5), fit)).toBe(false); // between ball and wing, ahead of the ball
    expect(solidAt(...at(0, 4.6), fit)).toBe(false); // the boarding place
    expect(solidAt(...at(4.6, 0), fit)).toBe(false); // beside the wing
    expect(solidAt(0, 0, fit)).toBe(false); // the flight line
  });
});
