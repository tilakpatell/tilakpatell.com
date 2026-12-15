import { describe, expect, it } from 'vitest';
import * as T from 'three';
import { bridgeRadiance, deckLight } from './deckLight';

function sample(map, u, v) {
  const { data, width, height } = map.image;
  const i = (Math.floor(v * height) * width + Math.floor(u * width)) * 4;
  return Array.from(data.subarray(i, i + 4), T.DataUtils.fromHalfFloat);
}

describe('Star Destroyer room lighting', () => {
  it('reflects the bow windows and overhead strips in the bridge metal, in linear colour', () => {
    const env = bridgeRadiance();
    expect(env.mapping).toBe(T.EquirectangularReflectionMapping);
    expect(env.colorSpace).toBe(T.LinearSRGBColorSpace);
    const window = sample(env, 0.25, 0.5);
    expect(window[2]).toBeGreaterThan(1);
    expect(window[2]).toBeGreaterThan(window[0]);
    expect(sample(env, 0.75, 0.5)[2]).toBeLessThan(0.1);
    const elevation = Math.atan2(3.825 - 1.6, 2.69);
    expect(sample(env, 0.5, 0.5 + elevation / Math.PI)[1]).toBeGreaterThan(3);
    env.dispose();
  });

  it('bakes the deck in metres, with each point light’s colour, height and range', () => {
    const scene = new T.Scene();
    const lamp = new T.PointLight(0x0080ff, 20, 4);
    lamp.position.set(1, 1, 2);
    scene.add(lamp);
    const map = deckLight(scene, { width: 6, depth: 10, centreZ: 1, level: 'ultra' });
    const near = sample(map, 4 / 6, 6 / 10);
    const far = sample(map, 4 / 6, 8 / 10);
    expect(map.colorSpace).toBe(T.LinearSRGBColorSpace);
    expect(near[0]).toBe(0);
    expect(near[1] / near[2]).toBeCloseTo(lamp.color.g, 3);
    expect(near[2]).toBeGreaterThan(far[2]);
    expect(far[2]).toBeGreaterThan(0);
    expect(sample(map, 4 / 6, 0.05)).toEqual([0, 0, 0, 1]);
    map.dispose();
  });

  it('turns each fighter’s wing shadows with its berth and leaves the empty bay lit', () => {
    const scene = new T.Scene();
    const berths = [{ position: [9.78, 4.13, 3.4], forward: [1, 0, 0] }];
    const map = deckLight(scene, { width: 48, depth: 66, berths });
    const at = (x, z) => sample(map, 0.5 + x / 48, 0.5 + z / 66)[3];
    expect(at(9.78, 3.4)).toBeLessThan(0.6);
    expect(at(9.78, 3.4 + 2.88)).toBeLessThan(0.5);
    expect(at(9.78 + 2.88, 3.4)).toBeGreaterThan(0.9);
    expect(at(9.78, 3.4 + 12.8)).toBe(1);
    expect(at(-9.78, 3.4)).toBe(1);
    map.dispose();
  });
});
