import { describe, expect, it } from 'vitest';
import { HOVER, footprintTop, hoverKeel } from '../../../lib/land/flight/hover';
import { planetField } from '../../../lib/land/flight/field';
import { flightRoute } from './planets';
import { HULLS } from '../../../data/hulls';

const SD = { length: HULLS.destroyer.metres, beam: 970 }; // (an Imperial I's beam, as its stand-in is built: shipModelsCore.js)

describe('a Star Destroyer hovering over a world', () => {
  it('keeps its keel the clearance over the highest ground anywhere under it, a peak under its stern too', () => {
    const peak = (x, z) => (Math.hypot(x - 0, z - 700) < 60 ? 900 : 10); // (a spire 700 m behind the middle: under the stern at yaw 0)
    expect(footprintTop(peak, [0, 0], 0, SD)).toBe(900);
    expect(hoverKeel(peak, [0, 0], 0, SD)).toBe(900 + HOVER.clear);
    // (turned a quarter, the spire is off its beam: only the plain under it)
    expect(hoverKeel(peak, [0, 0], Math.PI / 2, SD)).toBe(10 + HOVER.clear);
  });

  it.each(['e:1,0:256:2', 'e:2,0:w0', 'e:1,3:w1'])('clears every sampled point of %s’s own ground under it by at least 300 m', (id) => {
    const route = flightRoute(id, { search: '?at=17,-43,51' });
    if (!route?.spec || route.spec.soft) return; // (a gas world is its cloud deck: no ground to hover over)
    const field = planetField(route.spec);
    const heightAt = (x, z) => field.heightAt(x, z);
    for (const [x, z, yaw] of [
      [0, 0, 0],
      [2400, -1800, 0.7],
      [-5100, 3300, 2.2],
      [900, 7700, -1.4],
    ]) {
      const keel = hoverKeel(heightAt, [x, z], yaw, SD);
      // (checked again more finely than it samples, and at its corners)
      const fine = footprintTop(heightAt, [x, z], yaw, { ...SD, step: 20 });
      expect(keel - fine, `${id} ${x},${z}`).toBeGreaterThan(HOVER.clear - 40); // (the slope between two samples, 50 m apart, no steeper than it can rise in them)
      expect(keel).toBeGreaterThanOrEqual(heightAt(x, z) + HOVER.clear);
    }
  });
});
