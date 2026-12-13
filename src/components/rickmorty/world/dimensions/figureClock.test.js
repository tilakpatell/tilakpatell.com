import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { OUT, createFigureClock } from './figureClock';

// a camera at the origin, 1.6 m up, looking down -z
const eye = () => {
  const camera = new THREE.PerspectiveCamera(55, 16 / 9, 0.3, 1000);
  camera.position.set(0, 1.6, 0);
  camera.lookAt(0, 1.6, -10);
  camera.updateMatrixWorld();
  return camera;
};
const at = (x, z) => {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  g.updateMatrixWorld();
  return g;
};

describe('how often a place’s figures are posed (figureClock.js)', () => {
  it('near and on screen, every frame; further off, a half; far, a quarter', () => {
    const clock = createFigureClock();
    clock.frame(eye());
    expect(clock.rate(at(0, -5), 1.8, false, {})).toBe(1);
    expect(clock.rate(at(0, -25), 1.8, false, {})).toBe(0.5);
    expect(clock.rate(at(0, -60), 1.8, false, {})).toBe(0.25);
  });

  it('behind the camera, a quarter: the brain goes on, the bones are posed less often', () => {
    const clock = createFigureClock();
    clock.frame(eye());
    expect(OUT).toBe(0.25);
    expect(clock.rate(at(0, 5), 1.8, false, {})).toBe(OUT);
    expect(clock.rate(at(40, 30), 1.8, false, {})).toBe(OUT);
  });

  it('a hunter, a duellist and whoever Morty talks to stay at every frame, in view or not', () => {
    const clock = createFigureClock();
    clock.frame(eye());
    expect(clock.rate(at(0, 5), 1.8, true, {})).toBe(1);
    expect(clock.rate(at(0, -60), 1.8, true, {})).toBe(1);
  });

  it('a figure coming back into view is stepped on that frame, whatever its share', () => {
    const clock = createFigureClock();
    const camera = eye();
    const mem = {};
    const far = at(0, -60);
    clock.frame(camera);
    expect(clock.rate(far, 1.8, false, mem)).toBe(0.25);
    // (the camera turned away: it's out of view)
    camera.lookAt(0, 1.6, 10);
    camera.updateMatrixWorld();
    clock.frame(camera);
    expect(clock.rate(far, 1.8, false, mem)).toBe(OUT);
    // (and back: once at 1, then its share again)
    camera.lookAt(0, 1.6, -10);
    camera.updateMatrixWorld();
    clock.frame(camera);
    expect(clock.rate(far, 1.8, false, mem)).toBe(1);
    clock.frame(camera);
    expect(clock.rate(far, 1.8, false, mem)).toBe(0.25);
  });

  it('with no camera every figure is posed every frame, as before the clock', () => {
    const clock = createFigureClock();
    clock.frame(null);
    expect(clock.rate(at(0, 500), 1.8, false, {})).toBe(1);
  });

  it('a tall figure whose feet are just off screen is still in view', () => {
    const clock = createFigureClock();
    const camera = eye();
    camera.lookAt(0, 30, -10); // (looking up: the ground's below the picture)
    camera.updateMatrixWorld();
    clock.frame(camera);
    expect(clock.rate(at(0, -20), 1.8, false, {})).toBe(OUT);
    expect(clock.rate(at(0, -20), 30, false, {})).toBe(0.5);
  });

  it('counts the figures asked about and the steps due this frame, for the dev counter', () => {
    const clock = createFigureClock();
    const camera = eye();
    const behind = Array.from({ length: 8 }, (_, i) => ({ g: at(i - 4, 6), mem: {} }));
    const ahead = { g: at(0, -4), mem: {} };
    let steps = 0;
    for (let f = 0; f < 8; f++) {
      clock.frame(camera);
      for (const b of behind) clock.rate(b.g, 1.8, false, b.mem);
      clock.rate(ahead.g, 1.8, false, ahead.mem);
      expect(clock.stats.figures).toBe(9);
      steps += clock.stats.steps;
    }
    // (eight at a quarter and one at every frame, over eight frames)
    expect(steps).toBe(8 * 2 + 8);
  });
});
