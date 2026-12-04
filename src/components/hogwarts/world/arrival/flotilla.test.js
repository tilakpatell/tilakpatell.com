import { describe, expect, it } from 'vitest';
import { hullGeometry } from './flotilla';
import { boatPosition } from './formation';
import { boatsAt, routeOf, shotFor } from './shots';
import { ANCHORS_C } from '../../module';
import { heightAt } from '../terrain';

describe('the boats’ hulls', () => {
  it('are whole: no point of either skin is NaN, the bow pointed, the keel at the bottom', () => {
    for (const inset of [0, 0.035]) {
      const g = hullGeometry({ inset });
      const p = g.attributes.position.array;
      for (let i = 0; i < p.length; i++) expect(Number.isFinite(p[i]), `${inset} ${i}`).toBe(true);
      g.computeBoundingBox();
      expect(g.boundingBox.min.y).toBeGreaterThanOrEqual(-1e-6);
      expect(g.boundingBox.max.z - g.boundingBox.min.z).toBeCloseTo(4.3, 1);
      expect(g.boundingBox.max.x).toBeLessThan(0.8);
    }
  });
});

describe('the Black Lake crossing', () => {
  const route = routeOf(ANCHORS_C.route);

  it('floats every hull clear of the real lakebed and neighbouring boats from the bank to the cave', () => {
    for (const beat of ['path', 'pushoff', 'glide', 'castle', 'squid', 'cliff']) {
      for (let step = 0; step <= 10; step++) {
        const lead = boatsAt(beat, step / 10, route);
        const boats = Array.from({ length: 7 }, (_, i) => boatPosition(route, lead, i));
        for (const [i, { x, z, yaw }] of boats.entries()) {
          for (const end of [-2.5, 0, 2.5]) {
            expect(heightAt(x + Math.sin(yaw) * end, z + Math.cos(yaw) * end)).toBeLessThan(ANCHORS_C.water - 0.27);
          }
          for (const other of boats.slice(i + 1)) expect(Math.hypot(x - other.x, z - other.z)).toBeGreaterThan(2.1);
        }
      }
    }
  });
});

it('keeps the glide camera on the forward thwart of the third boat as the formation changes', () => {
  const route = routeOf(ANCHORS_C.route);
  for (const reduced of [false, true]) {
    for (const k of [0, 0.2, 0.5, 0.8, 1]) {
      const lead = boatsAt('glide', reduced ? 0.5 : k, route);
      const boat = boatPosition(route, lead, 2);
      const { at } = shotFor('glide', k, { anchors: ANCHORS_C, route, reduced });
      const dx = at[0] - boat.x;
      const dz = at[2] - boat.z;
      const lateral = Math.cos(boat.yaw) * dx - Math.sin(boat.yaw) * dz;
      const foreAft = Math.sin(boat.yaw) * dx + Math.cos(boat.yaw) * dz;
      expect(Math.abs(lateral)).toBeLessThan(0.5);
      expect(foreAft).toBeCloseTo(-0.95, 5);
      expect(at[1] - ANCHORS_C.water).toBeCloseTo(1.05);
    }
  }
});
