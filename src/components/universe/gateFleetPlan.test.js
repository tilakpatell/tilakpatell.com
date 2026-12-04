import { describe, expect, it } from 'vitest';
import { LANES, STATIONS, THROUGH, arrivalAt, clearOf, headingOf } from './gateFleetPlan';
import { byId } from './universes';

describe('the fleet that keeps the hyperspace gate', () => {
  it('is taken through where the place says', () => {
    expect(THROUGH).toBe(byId('starwars').reach);
  });

  it('holds station clear of where a visitor is taken through', () => {
    expect(STATIONS.length).toBeGreaterThanOrEqual(4);
    for (const s of STATIONS) expect(clearOf(s)).toBeGreaterThan(THROUGH);
    // the flagship is the biggest, and over the mouth
    const [flag, ...rest] = STATIONS;
    for (const s of rest) expect(s.long).toBeLessThan(flag.long);
    expect(flag.at[2]).toBeGreaterThan(THROUGH);
  });

  it('points its station ships at home, each turned a little toward the middle', () => {
    for (const s of STATIONS) {
      const h = headingOf(s.yaw);
      expect(Math.hypot(...h)).toBeCloseTo(1);
      expect(h[1]).toBeGreaterThan(0.9);
      // (one off to the left is turned right, and the other way about)
      if (Math.abs(s.at[0]) > 0.5) expect(Math.sign(h[0])).toBe(-Math.sign(s.at[0]));
    }
  });

  it('sends its arrivals out of the mouth toward home, but not down the middle', () => {
    for (const lane of LANES) {
      const l = Math.hypot(...lane.dir);
      expect(lane.dir[1] / l).toBeGreaterThan(0.7);
      expect(lane.dir[1] / l).toBeLessThan(0.97);
    }
  });

  it('brings a ship out of the mouth long, short again in a breath, and the mouth flares for it', () => {
    const [lane] = LANES;
    const t0 = -lane.phase; // the start of a turn
    const first = arrivalAt(lane, t0);
    expect(Math.hypot(...first.at)).toBeLessThan(0.2);
    expect(first.stretch).toBeGreaterThan(8);
    expect(first.flash).toBeCloseTo(1);
    const soon = arrivalAt(lane, t0 + 2);
    expect(soon.stretch).toBe(1);
    expect(soon.flash).toBe(0);
    expect(Math.hypot(...soon.at)).toBeGreaterThan(THROUGH);
  });

  it('cruises out down its lane without a jolt, then jumps away and is gone till its next turn', () => {
    for (const lane of LANES) {
      const t0 = -lane.phase;
      let last = 0;
      let seen = 0;
      for (let k = 0; k < lane.every; k += 0.05) {
        const a = arrivalAt(lane, t0 + k);
        if (!a) continue;
        seen = k;
        const far = Math.hypot(...a.at);
        expect(far).toBeGreaterThanOrEqual(last - 1e-9); // (always outward)
        expect(far - last).toBeLessThan(1.2); // (no leap between one moment and the next)
        last = far;
        // down its own lane
        const l = Math.hypot(...lane.dir);
        expect(a.at[0] / far).toBeCloseTo(lane.dir[0] / l, 6);
      }
      expect(last).toBeGreaterThan(lane.far);
      expect(seen).toBeLessThan(lane.every * 0.7);
      expect(arrivalAt(lane, t0 + lane.every * 0.9)).toBeNull();
      // and round again
      expect(arrivalAt(lane, t0 + lane.every)).toEqual(arrivalAt(lane, t0));
    }
  });
});
