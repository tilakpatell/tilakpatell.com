import { afterEach, describe, expect, it } from 'vitest';
import { STANDING, normal, outsideNow, outsideOf, setOutside } from './outsideState';

afterEach(() => setOutside(null));

describe('what is outside the ship', () => {
  it('is the tour’s standing orbit until someone says where the ship is', () => {
    expect(outsideNow()).toBe(STANDING);
    expect(Math.hypot(...STANDING.sun)).toBeCloseTo(1);
    expect(Math.hypot(...STANDING.world.dir)).toBeCloseTo(1);
  });
  it('takes the real sun and world, as unit directions in the ship’s frame', () => {
    setOutside({ sun: [0, 10, 0], world: { dir: [0, 0, -5], radius: 0.2, sea: [0.5, 0.3, 0.1] } });
    const o = outsideNow();
    expect(o.sun).toEqual([0, 1, 0]);
    expect(o.world.dir).toEqual([0, 0, -1]);
    expect(o.world.radius).toBe(0.2);
    expect(o.world.sea).toEqual([0.5, 0.3, 0.1]);
    expect(o.world.cloud).toEqual(STANDING.world.cloud);
  });
  it('shows open space where there is no world, and goes back to the orbit on null', () => {
    setOutside({ sun: [1, 0, 0], world: null });
    expect(outsideNow().world).toBe(null);
    setOutside(null);
    expect(outsideNow()).toBe(STANDING);
  });
  it('never divides by a zero vector', () => {
    expect(normal([0, 0, 0])).toEqual([0, 0, 0]);
  });
});

describe('a system as the galaxy keeps it, seen from the ship', () => {
  const system = { body: { r: 40 }, sun: [1, 0, 0], swatch: '#d9b680', air: '#ffe0b8' };
  it('puts the world where it lies from the ship, at its true angular size', () => {
    const o = outsideOf({ ...system, ship: { at: [0, 0, 100], yaw: 0 } });
    // the ship is 100 off on +z, bow along −z: the world is dead ahead, 40 across 100
    expect(o.world.dir[2]).toBeCloseTo(-1);
    expect(o.world.radius).toBeCloseTo(0.4);
    expect(o.sun[0]).toBeCloseTo(1);
  });
  it('turns with the ship: a quarter turn puts the world on the beam', () => {
    const o = outsideOf({ ...system, ship: { at: [0, 0, 100], yaw: Math.PI / 2 } });
    expect(Math.abs(o.world.dir[0])).toBeCloseTo(1);
    expect(o.world.dir[2]).toBeCloseTo(0);
    expect(Math.hypot(...o.sun)).toBeCloseTo(1);
  });
  it('colours the world by its own swatch and air, not the tour’s blue', () => {
    const o = outsideOf({ ...system, ship: { at: [0, 30, 120], yaw: 0 } });
    expect(o.world.sea[0]).toBeGreaterThan(o.world.sea[2]);
    expect(o.world.air[0]).toBeGreaterThan(o.world.air[2]);
  });
  it('shows open space with no world, or with the ship inside one', () => {
    expect(outsideOf({ sun: [0, 1, 0], ship: { at: [0, 0, 50] } }).world).toBe(null);
    expect(outsideOf({ ...system, ship: { at: [0, 0, 10] } }).world).toBe(null);
    expect(outsideOf().sun).toEqual(STANDING.sun);
  });
});
