import { describe, expect, it } from 'vitest';
import { CHART, chartOf, clockOf, pickNext, plan } from './chart';
import { CURVE_EDGE, PLACES } from './places';

describe('the Curve’s chart', () => {
  it('puts the Citadel at the middle and the wall on the rim, -z up', () => {
    expect(plan([0, 0, 0], CURVE_EDGE)).toEqual([0, 0]);
    expect(plan([CURVE_EDGE, 0, 0], CURVE_EDGE)).toEqual([CHART.r, 0]);
    const up = plan([0, 0, -CURVE_EDGE / 2], CURVE_EDGE);
    expect(up[0]).toBeCloseTo(0, 9);
    expect(up[1]).toBeCloseTo(-CHART.r / 2, 9);
  });

  it('keeps everything on the dial, past the wall held on its rim', () => {
    for (const p of PLACES) expect(Math.hypot(...plan(p.at, CURVE_EDGE))).toBeLessThanOrEqual(CHART.r);
    const out = plan([CURVE_EDGE * 3, 999, CURVE_EDGE * 4], CURVE_EDGE);
    expect(Math.hypot(...out)).toBeCloseTo(CHART.r, 9);
    expect(out[1] / out[0]).toBeCloseTo(4 / 3, 9);
  });

  it('says which way a place is as a pilot does, twelve dead ahead', () => {
    const nose = [0, 0, -1];
    expect(clockOf([0, 0, 0], nose, [0, 0, -100])).toBe(12);
    expect(clockOf([0, 0, 0], nose, [100, 0, 0])).toBe(3);
    expect(clockOf([0, 0, 0], nose, [0, 0, 100])).toBe(6);
    expect(clockOf([0, 0, 0], nose, [-100, 0, 0])).toBe(9);
    expect(clockOf([0, 0, 0], [1, 0, 0], [0, 0, 100])).toBe(3); // (turned right, what was behind is on the right)
    for (let a = 0; a < 7; a += 0.1) {
      const h = clockOf([5, 0, 5], [Math.sin(a), 0, -Math.cos(a)], [40, 3, -70]);
      expect(h).toBeGreaterThanOrEqual(1);
      expect(h).toBeLessThanOrEqual(12);
    }
  });

  it('charts every place, you and the hunters, the Citadel’s dot the biggest', () => {
    const where = { x: 300, y: 0, z: -600, nose: [1, 0, 0], hunt: [[310, 0, -600]] };
    const c = chartOf(PLACES, where, CURVE_EDGE);
    expect(c.places).toHaveLength(PLACES.length);
    expect(c.you.turn).toBeCloseTo(90, 9);
    expect(c.hunters).toHaveLength(1);
    const cit = c.places.find((p) => p.id === 'citadel');
    expect(cit.dist).toBe(Math.round(Math.hypot(300, 600)));
    expect(cit.colour).toBe('#e8f3ef');
    for (const p of c.places) expect(p.colour).toMatch(/^#[0-9a-f]{6}$/i);
    for (const p of c.places) {
      expect(p.dot).toBeGreaterThanOrEqual(CHART.dot[0]);
      expect(p.dot).toBeLessThanOrEqual(cit.dot);
    }
    expect(c.places.find((p) => p.id === 'gazorpazorp').big).toBe(true);
  });

  it('charts the places with nobody aboard yet', () => {
    const c = chartOf(PLACES, null, CURVE_EDGE);
    expect(c.you).toBeNull();
    expect(c.places.every((p) => p.dist === null && p.clock === null)).toBe(true);
    expect(c.hunters).toEqual([]);
  });

  it('moves its pick round the list with the arrows', () => {
    const ids = ['a', 'b', 'c'];
    expect(pickNext(ids, 'a', 'ArrowDown')).toBe('b');
    expect(pickNext(ids, 'c', 'ArrowDown')).toBe('a');
    expect(pickNext(ids, 'a', 'ArrowUp')).toBe('c');
    expect(pickNext(ids, 'b', 'ArrowRight')).toBe('c');
    expect(pickNext(ids, 'b', 'ArrowLeft')).toBe('a');
    expect(pickNext(ids, null, 'ArrowDown')).toBe('a');
    expect(pickNext(ids, 'b', 'Home')).toBe('a');
    expect(pickNext(ids, 'b', 'End')).toBe('c');
    expect(pickNext(ids, 'b', 'x')).toBe('b');
    expect(pickNext([], 'b', 'ArrowDown')).toBeNull();
  });
});
