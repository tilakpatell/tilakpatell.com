import { describe, expect, it } from 'vitest';
import { BALCONY, COURT, LEVEL, WALK, WALLS, blocked, groundAt, lotOf, rampAt, wallPieces } from './granbyplan';

// a walker going from point to point in small strides, standing on what’s
// under them each time; fails at the first stride something’s in the way
function walk(points, from = null) {
  let [x, z] = points[0];
  let y = from ?? groundAt(x, z, 0);
  for (const [tx, tz] of points.slice(1)) {
    const n = Math.ceil(Math.hypot(tx - x, tz - z) / 0.1);
    const [sx, sz] = [(tx - x) / n, (tz - z) / n];
    for (let i = 0; i < n; i++) {
      x += sx;
      z += sz;
      if (blocked(x, z, y))
        return {
          stuck: [Number(x.toFixed(2)), Number(z.toFixed(2)), Number(y.toFixed(2))],
        };
      y = groundAt(x, z, y);
    }
  }
  return { x, z, y };
}

describe('the walk round Granby Ct', () => {
  it('starts in the clear, inside the gate, facing the house', () => {
    const { x, z, yaw } = WALK.start;
    expect(blocked(x, z, groundAt(x, z, 0))).toBe(false);
    expect(yaw).toBe(0);
  });

  it('goes up the steps and in at the front door', () => {
    const got = walk([
      [0, 40],
      [0, -24],
      [0, -34.5],
      [1.4, -35.5], // (round the urli)
    ]);
    expect(got.stuck).toBeUndefined();
    expect(got.y).toBeCloseTo(LEVEL.ground);
  });

  it('is kept out of the walls and the plinth', () => {
    expect(blocked(3, -32.15, LEVEL.ground)).toBe(true); // the front wall, beside the door
    expect(blocked(0, -32.15, LEVEL.ground)).toBe(false); // the doorway
    expect(blocked(0, -47.85, LEVEL.ground)).toBe(true); // the back wall
    expect(blocked(-7, -42, LEVEL.ground)).toBe(true); // the foyer’s side, past its arch
    expect(blocked(-7, -36, LEVEL.ground)).toBe(false); // its arch
    expect(blocked(15, -30, 0)).toBe(true); // the plinth, from the lawn
    expect(
      walk([
        [15, -20],
        [15, -30],
      ]).stuck,
    ).toBeDefined();
  });

  it('climbs the stairs to the gallery and out onto the balcony', () => {
    const got = walk(
      [
        [0, -34.5],
        [1.4, -35.5],
        [1.4, -38],
        [0, -40],
        [0, -44],
        [-6, -44],
        [-6, -37],
        [-6, -33.4],
        [0, -33.4],
        [0, -30],
      ],
      LEVEL.ground,
    );
    expect(got.stuck).toBeUndefined();
    expect(got.y).toBeCloseTo(BALCONY.y);
    expect(blocked(0, -27.7, BALCONY.y)).toBe(true); // the balcony’s rail
  });

  it('keeps whoever’s downstairs downstairs', () => {
    expect(groundAt(-6, -36, LEVEL.ground)).toBeCloseTo(LEVEL.ground); // under the gallery
    expect(groundAt(-6, -36, LEVEL.first)).toBeCloseTo(LEVEL.first); // on it
    expect(blocked(0, -45, LEVEL.ground)).toBe(true); // under the landing
    expect(
      walk(
        [
          [-6, -34],
          [-6, -40],
        ],
        LEVEL.ground,
      ).stuck,
    ).toBeDefined(); // under the side flight
  });

  it('goes through the arches to the living hall and the dining room, and to the kitchen', () => {
    expect(
      walk(
        [
          [0, -35],
          [-6, -35.5],
          [-12, -40],
        ],
        LEVEL.ground,
      ).stuck,
    ).toBeUndefined();
    expect(
      walk(
        [
          [0, -35],
          [6, -35.5],
          [9.5, -35.5],
          [9.5, -39.6],
          [14, -39.6],
          [14, -42.5],
        ],
        LEVEL.ground,
      ).stuck,
    ).toBeUndefined();
    expect(
      walk(
        [
          [6, -35.5],
          [14, -35.5],
          [14, -37.5],
        ],
        LEVEL.ground,
      ).stuck,
    ).toBeDefined(); // the dining table
    expect(
      walk(
        [
          [18, -40],
          [18, -42],
        ],
        LEVEL.ground,
      ).stuck,
    ).toBeDefined(); // the kitchen wall
  });

  it('goes out of the gate to the court, round its island and the neighbours’ walls', () => {
    expect(
      walk([
        [0, 43],
        [0, 64],
        [-8, 76],
        [-8, 88],
        [0, 100],
        [0, 120],
      ]).stuck,
    ).toBeUndefined();
    expect(blocked(COURT.circle.x, COURT.circle.z, 0)).toBe(true); // the island
    expect(blocked(COURT.baraat[0], COURT.baraat[1], 0)).toBe(true); // the baraat’s car
    for (const h of COURT.houses) {
      const lot = lotOf(h);
      const [x0, x1, z0, z1] = lot.house;
      expect(blocked((x0 + x1) / 2, (z0 + z1) / 2, 0)).toBe(true);
      // in at its gate and up to its front steps
      const gz = (lot.gate[0] + lot.gate[1]) / 2;
      expect(
        walk([
          [lot.front + lot.s * 3, gz],
          [lot.front - lot.s * 1, gz],
          [lot.front - lot.s * 1, lot.door[1]],
          [lot.door[0] + lot.s * 1.3, lot.door[1]],
        ]).stuck,
      ).toBeUndefined();
      expect(blocked(lot.door[0] + lot.s * 0.4, lot.door[1], 0)).toBe(true); // (the steps themselves)
    }
    expect(
      walk([
        [20, 40],
        [70, 40],
      ]).stuck,
    ).toBeDefined(); // the hedge
  });

  it('stops at the edge of the world', () => {
    expect(blocked(80, 0, 0)).toBe(true);
    expect(blocked(0, 260, 0)).toBe(true);
    // (the street runs on to the mela before it stops: ./melaplan.js)
    expect(blocked(0, 200, 0)).toBe(false);
  });

  it('cuts a wall round its openings', () => {
    const front = wallPieces(WALLS[0]);
    // the doors’ opening and the balcony’s door are open; the rest is wall, end to end
    const at = (x, y) => front.some((p) => x > p.box[0] && x < p.box[1] && y > p.y0 && y < p.y1);
    expect(at(0, 2)).toBe(false);
    expect(at(0, 6)).toBe(false);
    expect(at(0, 5)).toBe(true);
    expect(at(-5, 2)).toBe(true);
    expect(at(0, 12)).toBe(true);
    expect(rampAt({ box: [0, 1, 0, 2], axis: 'z', from: 1, to: 3 }, 0.5, 1)).toBe(2);
  });
});
