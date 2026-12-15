import { describe, expect, it } from 'vitest';
import { LAND, LEAVE, LIFT, TOUCH, TOUCH_SLOPE, canLand, climbOn, flatSpot, flatUnder, landPath, leaving, liftPath, risePath, touchPath } from './touchdown';
import { planetField } from './field';
import { roundSpec } from './fixtures/generated';

const flat = (h) => ({ heightAt: () => h });
const ship = (o = {}) => ({ x: 0, y: 300, z: 0, pitch: 0, yaw: 0, roll: 0, speed: 100, ...o });
// the slope rule, read as the landing reads it: the steeper of the two central differences
const slopeAt = (field, x, z) =>
  Math.max(Math.abs(field.heightAt(x + LAND.foot, z) - field.heightAt(x - LAND.foot, z)), Math.abs(field.heightAt(x, z + LAND.foot) - field.heightAt(x, z - LAND.foot))) / (2 * LAND.foot);

describe('setting a ship down and lifting it off', () => {
  it('lands only low and slow over ground that’s in', () => {
    const ground = () => 40;
    expect(canLand(ship({ y: 340, speed: 100 }), ground)).toBe(true);
    expect(canLand(ship({ y: 640, speed: 100 }), ground)).toBe(false);
    expect(canLand(ship({ y: 340, speed: 200 }), ground)).toBe(false);
    expect(canLand(ship({ y: 340, speed: 100 }), () => NaN)).toBe(false);
  });

  it('finds the nearest flat dry ground, or none', () => {
    // flat: the start itself
    expect(flatSpot(flat(40), [120, -35])).toEqual({ x: 120, z: -35, h: 40 });

    // a slope that levels off at x 60: the nearest flat point on the grid is 75 m east
    const ramp = { heightAt: (x) => Math.min(x, 60) };
    expect(flatSpot(ramp, [0, 0])).toEqual({ x: 75, z: 0, h: 60 });
    // a slope along z that levels off at ±60: flat as near 75 m either way, and the first from +x round toward +z wins
    const step = { heightAt: (x, z) => Math.max(-60, Math.min(z, 60)) };
    expect(flatSpot(step, [0, 0])).toEqual({ x: 0, z: 75, h: 60 });

    // ridges, dry and by a sea: every spot found keeps the slope rule and stands out of the water
    for (const [spec, level] of [[roundSpec({ kind: 'ridges' }), -Infinity], [roundSpec({ type: 'ocean', kind: 'ridges' }), 0]]) {
      const field = planetField(spec);
      let found = 0;
      for (const at of [[0, 0], [1500, -400], [-2200, 900], [600, 2600]]) {
        const s = flatSpot(field, at, { water: spec.water });
        if (!s) continue;
        found++;
        expect(Math.hypot(s.x - at[0], s.z - at[1])).toBeLessThanOrEqual(LAND.reach);
        expect(slopeAt(field, s.x, s.z)).toBeLessThanOrEqual(LAND.slope);
        expect(s.h).toBe(field.heightAt(s.x, s.z));
        expect(s.h).toBeGreaterThanOrEqual(level + LAND.dry);
      }
      expect(found, spec.id).toBeGreaterThan(0);
    }

    // all slope, or all under the sea: none
    expect(flatSpot({ heightAt: (x) => x }, [0, 0])).toBeNull();
    expect(flatSpot(flat(40), [0, 0], { water: { kind: 'sea', level: 50 } })).toBeNull();
    // nor on ground that isn't in
    expect(flatSpot(flat(NaN), [0, 0])).toBeNull();
  });

  it('glides over a ridge, never into it, and settles on the spot', () => {
    // a 200 m ridge across the way, halfway between the ship and the spot 600 m east
    const groundAt = (x) => 200 * Math.exp(-(((x - 300) / 40) ** 2));
    const from = ship({ y: 120, pitch: -0.16, roll: 0.3, speed: 150 });
    const path = landPath(from, { x: 600, z: 0, h: 0 }, groundAt);
    expect(path.T).toBe(LAND.glide + LAND.settle);
    for (let i = 0; i <= 200; i++) {
      const s = path.at((i / 200) * path.T);
      expect(s.y, `step ${i}`).toBeGreaterThanOrEqual(groundAt(s.x, s.z) + LAND.rest - 1e-6);
    }
    const end = path.at(path.T);
    expect(end.x).toBeCloseTo(600, 9);
    expect(end.z).toBeCloseTo(0, 9);
    expect(end.y).toBeCloseTo(LAND.rest, 9);
    expect(end.speed).toBe(0);
    expect(end.pitch).toBeCloseTo(0, 12);
    expect(end.roll).toBeCloseTo(0, 12);
    // its nose to the spot, east: the flight's nose is (−sin yaw, −cos yaw)
    expect(end.yaw).toBeCloseTo(-Math.PI / 2, 9);
    // the settle is straight down over the spot
    for (const t of [LAND.glide, LAND.glide + LAND.settle / 2]) {
      const s = path.at(t);
      expect(s.x).toBeCloseTo(600, 9);
      expect(s.z).toBeCloseTo(0, 9);
    }
    expect(path.at(LAND.glide).y).toBeCloseTo(LAND.hover, 9);
    // and past its end it holds
    expect(path.at(path.T + 5)).toEqual(end);
  });

  it('starts from where the ship is, however low', () => {
    const groundAt = () => 40;
    for (const y of [340, 50]) {
      const from = ship({ y, yaw: 0.4, pitch: -0.1, roll: -0.2, speed: 90 });
      const start = landPath(from, { x: 200, z: -150, h: 40 }, groundAt).at(0);
      for (const k of ['x', 'y', 'z', 'yaw', 'pitch', 'roll', 'speed']) expect(start[k], `${y} m: ${k}`).toBeCloseTo(from[k], 9);
    }
  });

  it('settles on the ground that’s drawn under the spot, once it’s in', () => {
    // the drawn ground a metre over the field's point: the ship rests over the drawn one
    const end = landPath(ship(), { x: 0, z: 0, h: 40 }, () => 41).at(LAND.glide + LAND.settle);
    expect(end.y).toBeCloseTo(41 + LAND.rest, 9);
    // not in yet: the field's
    const blind = landPath(ship(), { x: 0, z: 0, h: 40 }, () => NaN);
    expect(blind.at(blind.T).y).toBeCloseTo(40 + LAND.rest, 9);
    for (let i = 0; i <= 50; i++) expect(Number.isFinite(blind.at((i / 50) * blind.T).y)).toBe(true);
    // and once it comes in, on the way down, the ship rests over it
    let inYet = false;
    const late = landPath(ship(), { x: 0, z: 0, h: 40 }, () => (inYet ? 41 : NaN));
    inYet = true;
    expect(late.at(late.T).y).toBeCloseTo(41 + LAND.rest, 9);
  });

  it('lifts straight up, then climbs away', () => {
    const y0 = 40 + LAND.rest;
    const from = ship({ x: 10, y: y0, z: -20, yaw: 0.7, speed: 0 });
    const path = liftPath(from, () => 40, 40);
    expect(path.T).toBe(LIFT.rise + LIFT.climb);
    expect(path.at(0)).toMatchObject({ x: 10, y: y0, z: -20, yaw: 0.7, pitch: 0, roll: 0, speed: 0 });
    const up = path.at(LIFT.rise);
    expect(up.y - y0).toBeCloseTo(LIFT.up, 9);
    expect([up.x, up.z, up.pitch]).toEqual([10, -20, 0]);
    const end = path.at(path.T);
    expect(end.pitch).toBeGreaterThan(0.8);
    expect(end.speed).toBeCloseTo(40 * 3, 9);
    expect(end.yaw).toBe(0.7);
    // away the way the nose points, and up
    const ahead = (end.x - 10) * -Math.sin(0.7) + (end.z + 20) * -Math.cos(0.7);
    expect(ahead).toBeGreaterThan(100);
    expect(end.y).toBeGreaterThan(up.y + 50);
    expect(path.at(path.T + 3)).toEqual(end);
  });

  it('climbs over a hill ahead, never into it', () => {
    // the ground rising 2 in 1 from 40 m ahead of a ship facing −z, steeper than the climb (about 4 in 5)
    const groundAt = (x, z) => Math.max(0, 2 * (-z - 40));
    const path = liftPath(ship({ y: LAND.rest, speed: 0 }), groundAt, 40);
    for (let i = 0; i <= 200; i++) {
      const s = path.at((i / 200) * path.T);
      expect(s.y, `step ${i}`).toBeGreaterThanOrEqual(groundAt(s.x, s.z) + LAND.rest - 1e-6);
    }
  });

  it('says when the ship is out of the air', () => {
    const groundAt = () => 120;
    expect(leaving(ship({ y: 120 + LEAVE.alt }), groundAt)).toBe(true);
    expect(leaving(ship({ y: 120 + LEAVE.alt - 1 }), groundAt)).toBe(false);
    expect(leaving(ship({ y: 1e6 }), () => NaN)).toBe(false);
  });
});

describe('letting a ship down by hand, and rising off the ground into a hover', () => {
  const ground = (h) => () => h;
  it('lets down only on dry ground as flat as a landing wants', () => {
    expect(flatUnder(ground(40), [0, 0])).toBe(true);
    expect(flatUnder((x) => x * 0.5, [0, 0])).toBe(false);
    expect(flatUnder(ground(NaN), [0, 0])).toBe(false);
    expect(flatUnder(ground(1), [0, 0], { water: { level: 0 } })).toBe(false);
    expect(flatUnder(ground(5), [0, 0], { water: { level: 0 } })).toBe(true);
    expect(flatUnder((x) => x * 0.15, [0, 0])).toBe(false);
    expect(flatUnder((x) => x * 0.15, [0, 0], { slope: TOUCH_SLOPE })).toBe(true);
  });

  it('settles onto the ground under it, level and stopped', () => {
    const p = touchPath(ship({ y: 46, pitch: -0.2, roll: 0.2, speed: 20 }), ground(40));
    expect(p.T).toBe(TOUCH);
    const end = p.at(p.T);
    expect(end.y).toBeCloseTo(40 + LAND.rest, 9);
    expect(end.pitch).toBeCloseTo(0, 9);
    expect(end.roll).toBeCloseTo(0, 9);
    expect(end.speed).toBe(0);
    expect(p.at(0).y).toBeCloseTo(46, 9);
  });

  it('rises straight up off the ground and holds there, stopped', () => {
    const rest = ship({ y: 40 + LAND.rest, speed: 0 });
    const p = risePath(rest, ground(40));
    expect(p.T).toBe(LIFT.rise);
    const end = p.at(p.T + 5);
    expect(end.y).toBeCloseTo(rest.y + LIFT.up, 9);
    expect(end.x).toBe(rest.x);
    expect(end.z).toBe(rest.z);
    expect(end.speed).toBe(0);
  });
});

describe('a ship that has left goes on climbing', () => {
  const left = (over = {}) => ({ x: 10, y: 400, z: -20, pitch: 0, yaw: 0, roll: 0.4, speed: 0, ...over });

  it('takes up where the lift ended: the same place, nose and speed with no time passed', () => {
    const end = liftPath(left({ y: LAND.rest }), () => 0, 40).at(LIFT.rise + LIFT.climb);
    expect(climbOn(end, 0, 40)).toEqual({ ...end, vy: 0 });
  });

  it('climbs every step, along its nose, for as long as it is asked', () => {
    let s = liftPath(left({ y: LAND.rest, yaw: Math.PI / 2 }), () => 0, 40).at(LIFT.rise + LIFT.climb);
    const from = { ...s };
    for (let i = 0; i < 600; i++) {
      const next = climbOn(s, 1 / 30, 40);
      expect(next.y).toBeGreaterThan(s.y);
      s = next;
    }
    // (twenty seconds on: kilometres up, and gone the way its nose points, −x at this yaw)
    expect(s.y - from.y).toBeGreaterThan(1500);
    expect(s.x).toBeLessThan(from.x);
    expect(s.z).toBeCloseTo(from.z, 6);
  });

  it('brings a level ship that left by T up to the climb, never past it, and levels its wings', () => {
    let s = left({ speed: 90 });
    const pitches = [];
    for (let i = 0; i < 300; i++) {
      s = climbOn(s, 1 / 60, 40);
      pitches.push(s.pitch);
    }
    expect(pitches.every((p, i) => i === 0 || p >= pitches[i - 1])).toBe(true);
    expect(s.pitch).toBeCloseTo(0.9, 6);
    expect(s.speed).toBeCloseTo(120, 6);
    expect(Math.abs(s.roll)).toBeLessThan(0.01);
  });

  it('keeps a faster ship its speed, and a steeper one its nose', () => {
    const s = climbOn(left({ speed: 300, pitch: 1.2 }), 0.5, 40);
    expect(s.speed).toBe(300);
    expect(s.pitch).toBe(1.2);
  });

  it('stays put on a step of no time, or of none that reads', () => {
    const s = left({ speed: 100, pitch: 0.9 });
    for (const dt of [0, -1, NaN]) expect(climbOn(s, dt, 40)).toMatchObject({ x: s.x, y: s.y, z: s.z });
  });
});
