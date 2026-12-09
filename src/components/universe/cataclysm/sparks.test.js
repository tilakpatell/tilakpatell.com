import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { createSparks, sparkHeat } from './sparks';

const run = (sparks, seconds, dt = 1 / 30) => {
  for (let t = 0; t < seconds; t += dt) sparks.update(dt);
};
const pos = (sparks, i) => {
  const a = sparks.points.geometry.attributes.position.array;
  return [a[i * 3], a[i * 3 + 1], a[i * 3 + 2]];
};

describe('the sparks', () => {
  it('cool from white-hot to nothing over their life', () => {
    expect(sparkHeat(0, 2)).toBe(1);
    expect(sparkHeat(1, 2)).toBeLessThan(sparkHeat(0.5, 2));
    expect(sparkHeat(2, 2)).toBe(0);
    expect(sparkHeat(1, 0)).toBe(0);
    expect(sparkHeat(-1, 2)).toBe(0);
  });

  it('fly out on the way they were given, never back into what they came off, and are gone at their end', () => {
    const sparks = createSparks(new THREE.Group(), { most: 64 });
    sparks.emit({ at: [10, 0, 0], dir: [1, 0, 0], spread: 1, speed: 20, n: 40, size: 1, life: 1 });
    expect(sparks.points.visible).toBe(true);
    run(sparks, 0.3);
    expect(sparks.live()).toBe(40);
    for (let i = 0; i < 40; i++) expect(pos(sparks, i)[0]).toBeGreaterThan(10);
    run(sparks, 1.5);
    expect(sparks.live()).toBe(0);
    expect(sparks.points.visible).toBe(false);
  });

  it('pulls sparks back toward a middle, as a world takes back its spray', () => {
    const sparks = createSparks(new THREE.Group(), { most: 16 });
    sparks.emit({ at: [10, 0, 0], dir: [1, 0, 0], spread: 0, speed: 10, n: 8, life: 20, pull: 40, centre: [0, 0, 0] });
    run(sparks, 0.2);
    const out = Math.max(...Array.from({ length: 8 }, (_, i) => pos(sparks, i)[0]));
    run(sparks, 1.5);
    const back = Math.max(...Array.from({ length: 8 }, (_, i) => pos(sparks, i)[0]));
    expect(back).toBeLessThan(out);
  });

  it('reuses the oldest when the pool is full', () => {
    const sparks = createSparks(new THREE.Group(), { most: 10 });
    sparks.emit({ at: [0, 0, 0], n: 25, life: 5 });
    run(sparks, 0.1);
    expect(sparks.live()).toBe(10);
    sparks.clear();
    expect(sparks.live()).toBe(0);
    expect(sparks.points.visible).toBe(false);
  });
});
