import { describe, expect, it } from 'vitest';
import { LANES, SPAT, STATIONS, THROUGH, arrivalAfter, arrivalAt, clearOf, headingOf, spatShipAt } from './gateFleetPlan';
import { SHOWS, sinceSurge, surgeAt } from './portalShow';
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

  it('spits a ship of its own out as each surge ends, down a lane clear of the rest, gone before the next', () => {
    const show = SHOWS.gate;
    // nothing before the first surge has ended
    expect(spatShipAt(show, 0)).toBeNull();
    expect(spatShipAt(show, show.phase)).toBeNull();
    // find the first surge's end, by the show's own clock
    let end = null;
    for (let t = 0; t < 120 && end === null; t += 0.01) if (Number.isFinite(sinceSurge(show, t))) end = t;
    expect(end).not.toBeNull();
    const out = spatShipAt(show, end + 0.005);
    expect(Math.hypot(...out.at)).toBeLessThan(0.2);
    expect(out.flash).toBeGreaterThan(0.98);
    expect(surgeAt(show, end + 0.005)).toBe(0);
    // gone before any next surge can end
    const gone = SPAT.every * 0.7;
    expect(gone).toBeLessThan(show.every - show.jitter);
    expect(arrivalAfter(SPAT, gone)).toBeNull();
    // over many surges: out after each, never two at once (null between, out again)
    let comings = 0;
    let was = null;
    for (let t = 0; t < 600; t += 0.05) {
      const a = spatShipAt(show, t);
      if (a && (!was || Math.hypot(...a.at) < Math.hypot(...was.at) - 0.5)) comings += 1;
      if (a && was) expect(Math.hypot(...a.at)).toBeGreaterThanOrEqual(Math.hypot(...was.at) - 1e-9);
      was = a;
    }
    expect(comings).toBeGreaterThan(15);
  });

  it('sends the surge\'s ship toward home, not down the middle, and wide of the lanes and the stations', () => {
    const l = Math.hypot(...SPAT.dir);
    const u = SPAT.dir.map((c) => c / l);
    expect(u[1]).toBeGreaterThan(0.7);
    expect(u[1]).toBeLessThan(0.97);
    for (const lane of LANES) {
      const ll = Math.hypot(...lane.dir);
      const cos = (u[0] * lane.dir[0] + u[1] * lane.dir[1] + u[2] * lane.dir[2]) / ll;
      expect(cos).toBeLessThan(0.92);
    }
    // all the way out its lane, no station is nearer than its own half length and the ship's
    for (let k = 0; k < SPAT.every * 0.62; k += 0.1) {
      const a = arrivalAfter(SPAT, k);
      for (const s of STATIONS) expect(Math.hypot(a.at[0] - s.at[0], a.at[1] - s.at[1], a.at[2] - s.at[2])).toBeGreaterThan((s.long + SPAT.long) / 2);
    }
  });
});
