import { describe, expect, it } from 'vitest';
import { CREWS } from '../crews';
import { HULL_REACH, SHIP_SHAPES, planeAngle, shipShape } from './shipShapes';

// every number pair in a path's text (its arcs' radii and flags among them: good enough for bounds)
const numbers = (d) => d.match(/-?\d+(\.\d+)?/g).map(Number);
const points = (d) => [...d.matchAll(/[ML]\s*(-?[\d.]+)\s+(-?[\d.]+)/g)].map((m) => [Number(m[1]), Number(m[2])]);

describe('the ship on the nav map', () => {
  it('has a shape for every crew’s ship, and a plain one for any other', () => {
    for (const crew of CREWS) expect(SHIP_SHAPES[crew.id], crew.id).toBeDefined();
    expect(shipShape('falcon')).toBe(SHIP_SHAPES.falcon);
    for (const other of [null, undefined, 'toString', 'constructor', 'tie']) expect(shipShape(other)).toBe(SHIP_SHAPES.plain);
  });
  it('draws each nose to +x, about its middle, small enough for the chart', () => {
    for (const [kind, shape] of Object.entries(SHIP_SHAPES)) {
      const hull = points(shape.hull);
      const xs = hull.map((p) => p[0]);
      const ys = hull.map((p) => p[1]);
      expect(Math.max(...xs), kind).toBeGreaterThanOrEqual(18); // (a nose out ahead)
      expect(Math.max(...xs), kind).toBeLessThanOrEqual(26);
      expect(Math.min(...xs), kind).toBeGreaterThanOrEqual(-24);
      expect(Math.max(...ys.map(Math.abs)), kind).toBeLessThanOrEqual(21);
      expect(numbers(shape.hull).every(Number.isFinite), kind).toBe(true);
      // every part is closed, so it fills
      expect(shape.hull.split('M').length - 1, kind).toBe(shape.hull.split('Z').length - 1);
      expect(shape.trim.split('M').length - 1, kind).toBe(shape.trim.split('Z').length - 1);
      // its engines are at its tail
      expect(shape.engines.length, kind).toBeGreaterThan(0);
      for (const [x] of shape.engines) expect(x, kind).toBeLessThan(-12);
    }
  });
  it('is the same either side of its keel, but for the Falcon’s cockpit', () => {
    for (const kind of ['xwing', 'cruiser', 'rv', 'plain']) {
      const ys = points(SHIP_SHAPES[kind].hull).map((p) => p[1]);
      expect(Math.max(...ys), kind).toBeCloseTo(-Math.min(...ys), 9);
    }
    const falcon = points(SHIP_SHAPES.falcon.hull).map((p) => p[1]);
    expect(Math.max(...falcon)).toBeGreaterThan(-Math.min(...falcon)); // (out to starboard)
  });
  // (the chart keeps names and the plane's writing clear of a box that wide each way, however the ship is turned:
  // NavChart.jsx's shipReach. Its corners, its saucers' arcs' ends and its engines' glow, 3.2 round each; the
  // saucers' arcs lie within their ends' reach, the Falcon's 15 from its middle and the cruiser's 18)
  it('reaches no further than HULL_REACH from its middle, turned any way, its engines’ glow and all', () => {
    const ends = (d) => [...d.matchAll(/A\s*[-\d.]+\s+[-\d.]+\s+[-\d.]+\s+[01]\s+[01]\s+(-?[\d.]+)\s+(-?[\d.]+)/g)].map((m) => [Number(m[1]), Number(m[2])]);
    for (const [kind, shape] of Object.entries(SHIP_SHAPES)) {
      for (const [x, y] of [...points(shape.hull), ...ends(shape.hull)]) expect(Math.hypot(x, y), kind).toBeLessThanOrEqual(HULL_REACH);
      for (const [x, y] of shape.engines) expect(Math.hypot(x, y) + 3.2, kind).toBeLessThanOrEqual(HULL_REACH);
    }
    expect(HULL_REACH).toBeLessThanOrEqual(28); // (and no more than a little over: the box is the ship's, not room round it)
  });
  it('points the nose the way the ship is heading, turned with the chart', () => {
    expect(planeAngle(0)).toBeCloseTo(-90, 9); // (heading 0 is −z: up the page)
    expect(planeAngle(-Math.PI / 2)).toBeCloseTo(0, 9); // (+x: to the right)
    expect(planeAngle(Math.PI)).toBeCloseTo(90, 9);
    expect(planeAngle(0, Math.PI / 2)).toBeCloseTo(0, 9); // (the chart turned a quarter, the nose with it)
    expect(planeAngle(NaN)).toBeCloseTo(-90, 9);
  });
});
