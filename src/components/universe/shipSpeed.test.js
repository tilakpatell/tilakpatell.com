import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { MAP_METRE } from '../../data/hulls';
import { createSpeedFeel } from '../../lib/flight/speedFeel';
import { CREWS } from './crews';
import { CHASE } from './flight';
import { capitalFlight, chaseViewOf, feelSpeed, poseShip, swapFlight } from './flightRig';
import { statsOf } from './outfit';
import { chaseFitOf, sizeOf } from './scale';
import { SHIP, boostOf, cruiseOf, hullFlight } from './ship';
import { coreStats } from './ships/profiles';
import { dustToward, readSpeed } from './speedLook';

const q = new THREE.Quaternion();
const level = { x: 0, y: 0, z: 0, heading: 0 };
const fly = (kind, tiers, surge = 1) => {
  const hull = hullFlight(kind);
  const tune = statsOf(kind, undefined, coreStats(kind, tiers));
  const cruise = cruiseOf(tune, hull);
  const boost = boostOf(tune, hull) * surge;
  const size = sizeOf(kind);
  const fit = chaseFitOf(kind);
  const feel = createSpeedFeel();
  const at = (speed, held = false) => {
    const ship = { ...level, speed };
    const input = { throttle: 1, boost: held, tune, hull, surge };
    for (let i = 0; i < 180; i++) feelSpeed(feel, ship, input, { dt: 1 / 60 });
    const look = { ...feel.look };
    const view = chaseViewOf(ship, q, { size, ...fit, pace: look.pace, boost: look.boost });
    const hud = readSpeed({}, ship, { held, tune, hull, mods: surge });
    return { view, look, hud };
  };
  return { at, cruise, boost, size, fit };
};

describe('how speed reads for each crew’s own hull', () => {
  it.each(CREWS.map((c) => c.id))('tracks the %s at stock and with upgraded engines', (kind) => {
    for (const tiers of [undefined, { engines: 5 }]) {
      const { at, cruise, boost, size, fit } = fly(kind, tiers);
      const rest = at(0);
      const normal = at(cruise);
      const full = at(boost, true);
      const warp = at(300);
      const stop = at(0);
      expect(normal.look.rush).toBe(0);
      expect(normal.look.cruise).toBeCloseTo(cruise);
      expect(dustToward(0, cruise, true, 1, normal.look.cruise)).toBeCloseTo(1);
      expect(normal.hud.boosting).toBe(false);
      expect(full.look.boosting).toBe(true);
      expect(full.look.rush).toBeCloseTo(1);
      expect(full.look.warp).toBe(0);
      expect(full.hud.top).toBeCloseTo(boost);
      expect(full.hud.boosting).toBe(true);
      expect(warp.look.warp).toBeGreaterThan(0);
      expect(rest.view.dist).toBeCloseTo(CHASE.dist * size * fit.reach);
      expect(full.view.dist).toBeGreaterThan(normal.view.dist);
      expect(full.view.dist - rest.view.dist).toBeLessThanOrEqual(CHASE.speed + 1e-8);
      expect(warp.view.dist).toBeCloseTo(full.view.dist, 6);
      expect(stop.view.dist).toBeCloseTo(rest.view.dist, 6);
      expect(stop.look.rush).toBe(0);
      const m = { update() {}, group: new THREE.Group(), pivot: new THREE.Group(), size };
      poseShip(m, level, {}, { t: 0.7, dt: 1 / 60 });
      expect(m.group.position.y).toBe(0);
    }
  });

  it('holds the 1,600 m Destroyer at its own stand-off without a hull-sized pull-back', () => {
    const { at, boost, fit, size } = fly('destroyer');
    const rest = at(0).view;
    const full = at(boost, true).view;
    expect(fit).toEqual({ reach: 0.62, rise: 0 });
    expect(rest.target.y).toBe(0);
    expect((full.dist - rest.dist) / MAP_METRE).toBeLessThan(1);
    const turning = chaseViewOf({ ...level, lean: 0.42 }, q, { size, ...fit });
    expect(Math.abs(turning.target.x)).toBeLessThan(size * 0.02);
    expect(at(-SHIP.reverse).look.rush).toBe(0);
  });

  it('does not transfer fighter momentum to a capital ship or back on a ship swap', () => {
    expect(capitalFlight('xwing')).toBeNull();
    expect(capitalFlight('destroyer')).toBe(hullFlight('destroyer'));
    for (const [kind, next] of [['xwing', 'destroyer'], ['destroyer', 'rv']]) {
      const feel = createSpeedFeel();
      feel.step({ speed: 26, dt: 0.05, pressing: true });
      const ship = { ...level, heading: 0.4, pitch: 0.2, speed: 26, rate: 1, tipRate: 1, lean: 0.2, side: 3, slip: [3, 0, 0] };
      const state = { kind, ship, streak: 1, boosting: true };
      swapFlight(state, next, feel);
      expect(state.ship).toMatchObject({ heading: 0.4, pitch: 0.2, speed: 0, rate: 0, tipRate: 0, lean: 0, side: 0, slip: [0, 0, 0] });
      expect(state.streak).toBe(0);
      expect(state.boosting).toBe(false);
      expect(feel.look.pace).toBe(0);
    }
  });

  it('uses an active pickup for the boost threshold and the readout together', () => {
    const { at, boost } = fly('falcon', undefined, 1.35);
    const burn = at(boost, true);
    expect(burn.hud.top).toBeCloseTo(boost);
    expect(burn.look.boost).toBeCloseTo(boost);
    expect(burn.look.warp).toBe(0);
  });
});
