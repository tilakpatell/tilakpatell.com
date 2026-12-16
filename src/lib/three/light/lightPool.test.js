import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { LARGE, SMALL, choose, createLightPool, onScreen, sizeFade } from './lightPool';

const eye = { x: 0, y: 0, z: 0 };
const at = (x, y = 0, z = 0) => ({ x, y, z });

describe('the light pool', () => {
  it('fades a light out by how big its reach is on screen', () => {
    expect(sizeFade(SMALL - 1)).toBe(0);
    expect(sizeFade(LARGE + 1)).toBe(1);
    expect(sizeFade((SMALL + LARGE) / 2)).toBeCloseTo(0.5);
    // (twice as far, half as many pixels)
    expect(onScreen(2, 100, 800)).toBeCloseTo(2 * onScreen(2, 200, 800));
  });

  it('gives the lights to what weighs most on screen, heaviest first', () => {
    const near = { at: at(10), colour: '#ff8800', strength: 2, reach: 3 };
    const bright = { at: at(0, 20), colour: '#ffffff', strength: 9, reach: 3 };
    const far = { at: at(0, 0, 5000), colour: '#ffffff', strength: 50, reach: 3 };
    const dark = { at: at(1), colour: '#ffffff', strength: 0, reach: 3 };
    const out = choose([near, far, bright, dark], 4, { eye, focal: 800 });
    expect(out.map((c) => c.candidate)).toEqual([bright, near]); // (the far one under a few pixels: none)
    expect(choose([near, bright], 1, { eye, focal: 800 }).map((c) => c.candidate)).toEqual([bright]);
  });

  it('lights at full from inside a light’s reach', () => {
    const round = { at: at(1), colour: '#ffffff', strength: 1, reach: 2 };
    expect(choose([round], 2, { eye, focal: 1 })[0].k).toBe(1);
  });

  it('keeps its count, at nought where there is nothing to show', () => {
    const parent = new THREE.Group();
    const pool = createLightPool(parent, 4);
    expect(parent.children).toHaveLength(4);
    const blast = { at: at(3, 4, 5), colour: [1, 0.48, 0.12], strength: 6, reach: 2 };
    pool.set([{ candidate: blast, k: 0.5 }]);
    const [a, ...rest] = pool.lights;
    expect(a.position.toArray()).toEqual([3, 4, 5]);
    expect(a.intensity).toBe(3);
    expect(a.distance).toBe(2);
    expect(a.color.g).toBeCloseTo(0.48);
    expect(rest.every((l) => l.intensity === 0)).toBe(true);
    pool.set([]);
    expect(pool.lights.every((l) => l.intensity === 0)).toBe(true);
    expect(parent.children).toHaveLength(4);
  });

  it('never hands a light a colour or a place that is not a number: it goes dark instead', () => {
    const pool = createLightPool(new THREE.Group(), 2);
    pool.set([{ candidate: { at: at(1), colour: [NaN, NaN, NaN], strength: 2, reach: 1 }, k: 1 }, { candidate: { at: { x: NaN, y: 0, z: 0 }, colour: '#ffffff', strength: 2, reach: 1 }, k: 1 }]);
    expect(pool.lights.every((l) => l.intensity === 0)).toBe(true);
    for (const l of pool.lights) expect(l.color.toArray().every(Number.isFinite)).toBe(true);
  });
});
