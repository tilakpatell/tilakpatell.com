import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { SECOND_SUN, sunsOf } from './rideLook';

const sun = (intensity) => ({ intensity });

describe('a page’s suns, for what the ride ship reflects', () => {
  it('takes the strongest light as the key, and the galaxy’s twin as a second sun', () => {
    const a = sun(2.2);
    const b = sun(1.1);
    expect(sunsOf([b, a])).toEqual({ key: a, second: b });
  });

  it('takes the map’s cool fill for a fill, not a sun', () => {
    const key = sun(2.35);
    expect(sunsOf([key, sun(0.36)])).toEqual({ key, second: null });
    expect(sunsOf([key, sun(SECOND_SUN * 2.35 - 0.01)]).second).toBe(null);
    expect(sunsOf([key, sun(SECOND_SUN * 2.35)]).second).not.toBe(null);
  });

  it('has no second with one light, a dark one, or none', () => {
    const key = sun(2.2);
    expect(sunsOf([key])).toEqual({ key, second: null });
    expect(sunsOf([key, sun(0)])).toEqual({ key, second: null });
    expect(sunsOf([])).toEqual({ key: null, second: null });
  });

  it('reads three’s lights as they are', () => {
    const a = new THREE.DirectionalLight('#fff4e0', 2.2);
    const b = new THREE.DirectionalLight('#ffd0a0', 1.1);
    const { key, second } = sunsOf([a, b, new THREE.DirectionalLight('#8497e6', 0.36)]);
    expect([key, second]).toEqual([a, b]);
  });
});
