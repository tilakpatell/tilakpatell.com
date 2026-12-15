import { afterEach, describe, expect, it } from 'vitest';
import { STANDING, normal, outsideNow, setOutside } from './outsideState';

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
