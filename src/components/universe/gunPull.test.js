import { describe, expect, it } from 'vitest';
import { GUN, gunOpen, gunSpot } from './gunPortal';
import { DOORSTEP, HAND, PULL, SINK, gunCatch, gunPull, gunPullAt, pullHand, runAt, runIn, sinkAt } from './gunPull';
import { CHASE, FOV, chaseDepth } from './flight';
import { SHIP, noseOf } from './ship';
import { T } from '../hyperspace3d/timeline';
import { CROSS } from './gunPortal';

const ship = (over = {}) => ({ x: 100, y: 20, z: 300, heading: 0.4, pitch: 0.1, bank: 0.3, speed: SHIP.cruise, vy: 0, ...over });
const opened = GUN.bolt + GUN.open;
const along = (p, spot) => [p.x - spot.at[0], p.y - spot.at[1], p.z - spot.at[2]].reduce((s, v, i) => s + v * spot.normal[i], 0);

describe('the portal taking the ship in', () => {
  it('takes the ship that fired it as soon as it is open, at any speed', () => {
    for (const speed of [0, 1, SHIP.cruise, SHIP.boost, SHIP.pulse]) {
      const s = ship({ speed });
      const spot = gunSpot(s);
      expect(gunCatch(s, spot, GUN.bolt)).toBe(false); // (the bolt's still flying)
      expect(gunCatch(s, spot, opened)).toBe(true);
    }
  });

  it('lets a ship that turned away, went by or got past it alone', () => {
    const s = ship();
    const spot = gunSpot(s);
    expect(gunCatch({ ...s, heading: s.heading + 1.4 }, spot, opened)).toBe(false);
    // off to one side, well past the funnel
    expect(gunCatch({ ...s, x: s.x + 20 }, spot, opened)).toBe(false);
    // the far side of it
    const far = { ...s, x: spot.at[0] + spot.normal[0] * 2, y: spot.at[1] + spot.normal[1] * 2, z: spot.at[2] + spot.normal[2] * 2 };
    expect(gunCatch(far, spot, opened)).toBe(false);
    // too far out at the speed it's going
    const back = { ...s, x: s.x - spot.normal[0] * 40, y: s.y - spot.normal[1] * 40, z: s.z - spot.normal[2] * 40 };
    expect(gunCatch(back, spot, opened)).toBe(false);
    // shutting
    expect(gunCatch(s, spot, GUN.life - GUN.close / 2)).toBe(false);
    expect(gunOpen(GUN.life - GUN.close / 2)).toBeLessThan(1);
  });

  for (const speed of [0, SHIP.cruise, SHIP.boost, SHIP.pulse]) {
    it(`draws a ship at ${speed} in from where it is, square through the middle, gathering speed`, () => {
      const s = ship({ speed });
      // a little off the line and turned a little: it still ends square on the mouth
      const spot = gunSpot(s);
      const off = { ...s, x: s.x + 0.8, heading: s.heading + 0.25 };
      const path = gunPull(off, spot);
      expect(path.time).toBeGreaterThanOrEqual(PULL.min);
      expect(path.time).toBeLessThanOrEqual(PULL.max);
      const start = gunPullAt(path, 0);
      expect([start.x, start.y, start.z].map((v) => +v.toFixed(9))).toEqual([off.x, off.y, off.z].map((v) => +v.toFixed(9)));
      const mouth = gunPullAt(path, path.time);
      for (let i = 0; i < 3; i++) expect([mouth.x, mouth.y, mouth.z][i]).toBeCloseTo(spot.at[i], 6);
      // nose along the portal's line at the mouth
      const n = noseOf(mouth);
      for (let i = 0; i < 3; i++) expect(n[i]).toBeCloseTo(spot.normal[i], 4);
      expect(mouth.bank).toBe(0);
      // always closing on it (a fast ship slows to the doorstep, then gathers speed: below)
      let last = -Infinity;
      for (let t = 0; t <= path.time; t += path.time / 40) {
        const p = gunPullAt(path, t);
        const a = along(p, spot);
        expect(a).toBeGreaterThanOrEqual(last - 1e-9);
        last = a;
        expect(p.speed).toBeGreaterThanOrEqual(0);
      }
    });
  }

  it('sinks into the goo past the mouth and stops there, short of the camera', () => {
    const s = ship({ speed: SHIP.boost });
    const path = gunPull(s, gunSpot(s));
    const spot = { at: path.to, normal: path.normal };
    const a = along(gunPullAt(path, path.time + 0.05), spot);
    const b = along(gunPullAt(path, path.time + 0.3), spot);
    const c = along(gunPullAt(path, path.time + 30), spot);
    expect(a).toBeGreaterThan(0);
    expect(b).toBeGreaterThan(a);
    expect(b).toBeGreaterThan(0.13); // (the ship's half length: its back's in too)
    expect(c).toBeCloseTo(SINK, 5);
    expect(SINK).toBeLessThan(1.1); // (flight.js's CHASE.dist: the camera never crosses)
    expect(sinkAt(0, 10)).toBe(0);
  });

  it('starts the page’s jump as the goo fills the view, so its flash comes at the mouth', () => {
    expect(HAND * 1000).toBeCloseTo(T.jump - CROSS.from, 6);
    const s = ship();
    const path = gunPull(s, gunSpot(s));
    expect(pullHand(path) + HAND).toBeCloseTo(path.time, 9);
    expect(pullHand(path)).toBeGreaterThan(0);
  });
});

describe('the run in to a mouth, however far it is', () => {
  const left = (path, t, spot) => Math.hypot(...['x', 'y', 'z'].map((k, i) => gunPullAt(path, t)[k] - spot.at[i]));

  it('puts the doorstep where the portal is as tall as the view from the chase camera', () => {
    // (its radius over the camera's distance to it, against the half view's tangent)
    const fill = GUN.r / ((DOORSTEP + chaseDepth(CHASE.dist + CHASE.speed / 2)) * Math.tan((FOV * Math.PI) / 360));
    expect(fill).toBeCloseTo(1, 6);
    expect(DOORSTEP).toBeGreaterThan(SINK);
    expect(DOORSTEP).toBeLessThan(4);
  });

  for (const speed of [0, SHIP.cruise, SHIP.boost, 40, 100, SHIP.pulse, 600]) {
    it(`is at the doorstep as the page’s jump starts, at ${speed}`, () => {
      // fired from where it is, flown straight on until the open portal takes it
      let s = ship({ speed, pitch: 0 });
      const spot = gunSpot(s);
      let age = 0;
      while (!gunCatch(s, spot, age) && age < GUN.life) {
        age += 1 / 60;
        const n = noseOf(s);
        s = { ...s, x: s.x + n[0] * speed / 60, y: s.y + n[1] * speed / 60, z: s.z + n[2] * speed / 60 };
      }
      expect(age).toBeLessThan(GUN.life);
      const path = gunPull(s, spot);
      const at = left(path, pullHand(path), spot);
      // (a near portal is already closer than the doorstep: it is no further than it was)
      expect(at).toBeLessThanOrEqual(DOORSTEP + 0.05);
      expect(at).toBeGreaterThanOrEqual(Math.min(DOORSTEP, path.distance * (HAND / path.time)) - 0.05);
      // and from there it only closes, gathering speed, to the mouth
      let last = Infinity;
      let was = 0;
      for (let t = pullHand(path); t <= path.time + 1e-9; t += HAND / 20) {
        const d = left(path, t, spot);
        expect(d).toBeLessThanOrEqual(last + 1e-9);
        last = d;
        const v = gunPullAt(path, t).speed;
        expect(v).toBeGreaterThanOrEqual(was - 1e-9);
        was = v;
      }
      expect(last).toBeLessThan(1e-6);
    });
  }

  it('never turns back or stops short on its way to the doorstep', () => {
    for (const [distance, time, initial] of [[420, 1.05, 300], [320, 0.9, 600], [6, 1.15, 0], [3, 0.6, 12], [0.4, 1.15, 5], [0, 1.15, 0]]) {
      const r = runIn(distance, time, initial);
      let last = -1e-9;
      for (let i = 0; i <= 200; i++) {
        const { s, v } = runAt(r, (time * i) / 200);
        expect(s).toBeGreaterThanOrEqual(last - 1e-9);
        expect(v).toBeGreaterThanOrEqual(-1e-9);
        last = s;
      }
      expect(runAt(r, 0).s).toBe(0);
      expect(runAt(r, time).s).toBeCloseTo(distance, 9);
      expect(runAt(r, time + 5).s).toBeCloseTo(distance, 9);
      // smooth where the run meets the last stretch: no jolt in its speed
      const k = time - HAND;
      expect(runAt(r, k - 1e-9).v).toBeCloseTo(runAt(r, k + 1e-9).v, 4);
    }
  });
});
