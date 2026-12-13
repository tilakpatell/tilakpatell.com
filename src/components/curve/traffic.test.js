import { describe, expect, it } from 'vitest';
import { KINDS, RING, TRIP, clearCourse, courseFor, createCurveTraffic, crewAt, frameOf, mixAt, ringAt, tripAt } from './traffic';
import { BUILT_KINDS } from '../universe/shared/flying';
import { CURVE_EDGE, PLACES, placeById } from './places';

const seeded = (s = 7) => () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
const len = (v) => Math.hypot(...v);
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const open = { x: 400, y: 600, z: -1800 }; // (out in the open, away from every place)
const NOSE = [0, 0, -1];

describe('the Curve’s traffic', () => {
  it('is built in code but for the Gazorpians’ ship, a model', () => {
    for (const k of Object.keys(KINDS)) expect(k === 'gazorp-ship' || BUILT_KINDS.includes(k), k).toBe(true);
  });

  it('flies the open mix out in the open, the Council by the Citadel and the Gazorpians by Gazorpazorp', () => {
    const kinds = (ship) => mixAt(ship, PLACES).map(([k]) => k);
    expect(kinds(open)).not.toContain('councilship');
    expect(kinds(open)).not.toContain('gazorp-ship');
    expect(kinds({ x: 0, y: 0, z: 200 })).toContain('councilship');
    const gz = placeById('gazorpazorp');
    expect(kinds({ x: gz.at[0] + 60, y: gz.at[1], z: gz.at[2] })).toContain('gazorp-ship');
  });

  it('crosses ahead of the ship, from one side to the other, on a course clear of every place', () => {
    const rand = seeded(3);
    for (let i = 0; i < 200; i++) {
      const c = courseFor(open, NOSE, rand);
      expect(len(c.dir)).toBeCloseTo(1, 6);
      const mid = c.from.map((v, j) => v + c.dir[j] * c.long * 0.5);
      const ahead = dot([mid[0] - open.x, mid[1] - open.y, mid[2] - open.z], NOSE);
      expect(ahead).toBeGreaterThan(TRIP.ahead[0] - 30);
      expect(Math.abs(dot(c.dir, frameOf(NOSE)[0]))).toBeGreaterThan(0.6); // (mostly across)
    }
    const at = placeById('squanch').at;
    expect(clearCourse([at[0] - 50, at[1], at[2]], [at[0] + 50, at[1], at[2]], 1, PLACES, CURVE_EDGE)).toBe(false);
    expect(clearCourse([CURVE_EDGE, 0, 0], [CURVE_EDGE - 10, 0, 0], 1, PLACES, CURVE_EDGE)).toBe(false);
  });

  it('keeps no more than TRIP.most trips going, starting them every few seconds', () => {
    const tr = createCurveTraffic({ rand: seeded(11) });
    let most = 0;
    let started = new Set();
    for (let t = 0; t < 120; t += 0.1) {
      tr.update(0.1, t, open, NOSE, PLACES, CURVE_EDGE);
      most = Math.max(most, tr.live.length);
      for (const s of tr.live) started.add(s.id);
    }
    expect(most).toBeLessThanOrEqual(TRIP.most);
    expect(started.size).toBeGreaterThan(120 / TRIP.every[1]);
  });

  it('a trip comes out of one portal and goes into the other, never jumping', () => {
    const trip = { kind: 'saucer', size: 1.6, crew: 1, from: [0, 0, 0], dir: [1, 0, 0], long: 50, speed: 4, born: 10 };
    let last = tripAt(trip, 10);
    expect(last.shown).toBe(0);
    expect(last.inK).toBe(0);
    expect(last.outK).toBe(0);
    let sawWhole = false;
    let sawBoth = false;
    for (let t = 10; !last.done; t += 1 / 60) {
      const s = tripAt(trip, t);
      expect(len(s.at.map((v, i) => v - last.at[i]))).toBeLessThanOrEqual(trip.speed / 60 + 1e-9);
      for (const k of ['inK', 'outK', 'shown']) {
        expect(s[k]).toBeGreaterThanOrEqual(0);
        expect(s[k]).toBeLessThanOrEqual(1);
        expect(Math.abs(s[k] - last[k])).toBeLessThan(0.1);
      }
      // it shows only while a portal's open at the end it's at
      if (s.shown > 0 && s.at[0] < 1) expect(s.inK).toBeGreaterThan(0.5);
      if (s.shown > 0 && s.at[0] > trip.long - 1) expect(s.outK).toBeGreaterThan(0.5);
      if (s.shown === 1) sawWhole = true;
      if (s.inK > 0 && s.outK > 0) sawBoth = true;
      last = s;
      expect(t).toBeLessThan(40);
    }
    expect(sawWhole).toBe(true);
    expect(sawBoth).toBe(false); // (a course this long: the first has shut before the second opens)
    expect(last.shown).toBe(0);
    expect(last.outK).toBe(0);
  });

  it('a wing of three flies abreast, the lead in the middle, through a portal wide enough for all of it', () => {
    const wide = tripAt({ kind: 'patrol', size: 1.1, crew: 3, from: [0, 0, 0], dir: [0, 0, 1], long: 40, speed: 4, born: 0 }, 1);
    const one = tripAt({ kind: 'patrol', size: 1.1, crew: 1, from: [0, 0, 0], dir: [0, 0, 1], long: 40, speed: 4, born: 0 }, 1);
    expect(crewAt(null, 0)).toEqual([0, 0]);
    for (const i of [1, 2]) expect(Math.hypot(...crewAt(null, i)) * 1.1 + 1.1 * 0.5).toBeLessThan(wide.r);
    expect(wide.r).toBeGreaterThan(one.r);
  });

  it('the Council’s saucers circle the Citadel on two rings, noses along them, never near its hull', () => {
    for (let i = 0; i < RING.count; i++) {
      const a = ringAt(i, 3);
      const b = ringAt(i, 3.1);
      expect(len(a.at)).toBeGreaterThan(placeById('citadel').r * 1.4);
      expect(len(a.dir)).toBeCloseTo(1, 6);
      const moved = b.at.map((v, j) => v - a.at[j]);
      expect(dot(moved, a.dir)).toBeGreaterThan(0);
      expect(Math.abs(dot(a.at, a.dir))).toBeLessThan(1e-6 * len(a.at) + 1e-6);
    }
  });
});
