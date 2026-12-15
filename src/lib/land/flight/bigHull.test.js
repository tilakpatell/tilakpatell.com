import { describe, expect, it } from 'vitest';
import { KEEL, footprintOf, holdHeight, settle, siteFor } from './bigHull';
import { HULLS } from '../../../data/hulls';

const SD = { length: HULLS.destroyer.metres, beam: 960 };

// rolling hills with a ridge, and a flat plain far to the east
const hills = (x, z) => (x > 6000 ? 140 : 300 + 220 * Math.sin(x / 900) * Math.cos(z / 1100) + (Math.abs(z) < 200 ? 400 : 0));

describe('the Star Destroyer holding in the air', () => {
  it('keeps its keel at least 300 m over the highest ground under the whole hull', () => {
    for (const heading of [0, 0.7, 1.6, 3]) {
      const pose = { x: 0, z: 0, heading };
      const keel = holdHeight(hills, pose, SD);
      // checked on a finer grid than it was found on
      for (const [x, z] of footprintOf(pose, SD, 20)) expect(keel - hills(x, z)).toBeGreaterThanOrEqual(KEEL - 1e-6);
    }
  });

  it('covers the true 1,600 m hull, not a model unit', () => {
    const pts = footprintOf({ x: 0, z: 0, heading: 0 }, SD, 100);
    const zs = pts.map((p) => p[1]);
    expect(Math.max(...zs) - Math.min(...zs)).toBeGreaterThanOrEqual(1600);
  });
});

describe('the Star Destroyer setting down', () => {
  it('finds a site flat across the whole hull', () => {
    const site = siteFor(hills, { x: 0, z: 0 }, SD, { reach: 20000 });
    expect(site).not.toBeNull();
    for (const [x, z] of footprintOf(site, SD, 50)) expect(Math.abs(hills(x, z) - site.ground)).toBeLessThanOrEqual(12);
  });

  it('finds none where the ground is never flat enough (it holds in the air instead)', () => {
    expect(siteFor((x, z) => 50 * Math.sin(x / 100) + 50 * Math.cos(z / 130), { x: 0, z: 0 }, SD, { reach: 4000 })).toBeNull();
  });

  it('settles slowly, raising dust and shaking, and stops on the ground', () => {
    let t = 0;
    let last = settle(0, 2000, 140);
    expect(last.keel).toBe(2000);
    let dusted = false;
    while (!last.done && t < 600) {
      t += 0.5;
      const s = settle(t, 2000, 140);
      expect(s.keel).toBeLessThanOrEqual(last.keel);
      expect(s.rate).toBeLessThanOrEqual(12 + 1e-9);
      if (s.dust > 0.5 && s.shake > 0) dusted = true;
      last = s;
    }
    expect(last.done).toBe(true);
    expect(last.keel).toBe(140);
    expect(dusted).toBe(true);
    expect(t).toBeGreaterThan(120); // (slow: two minutes and more from 1.9 km)
  });
});

it('rejects a missing sample and stops probing a site as soon as it is ruled out', () => {
  let asks = 0;
  const at = { x: 0, z: 0 };
  expect(siteFor((x, z) => (asks++, x + z), at, SD, { reach: 0 })).toBeNull();
  expect(asks).toBe(2);
  expect(siteFor((x) => x === 0 ? NaN : 1, at, SD, { reach: 0 })).toBeNull();
});
