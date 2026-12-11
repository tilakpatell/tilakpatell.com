import { describe, it, expect } from 'vitest';
import { cameraAt, shipAt, shipInCamera, shipFade, burnAt } from './shot.js';

const near = (a, b) => a.forEach((v, i) => expect(v).toBeCloseTo(b[i], 8));

const clip = {
  id: 'test',
  seconds: 4,
  camera: [
    { t: 0, at: [0, 0, 0], look: [0, 0, -1], fov: 40 },
    { t: 4, at: [8, 0, 0], look: [8, 0, -1], fov: 60, ease: 'gently' },
  ],
  ship: [
    { t: 0, at: [0, 0, -10], heading: 0, bank: 0, pitch: 0, throttle: 0 },
    { t: 4, at: [0, 0, -30], heading: 1, bank: 0.5, pitch: 0.2, throttle: 1, ease: 'gently' },
  ],
};

describe('cutscene shots', () => {
  it('is at a key at its time', () => {
    expect(cameraAt(clip, 0)).toEqual({ at: [0, 0, 0], look: [0, 0, -1], fov: 40 });
    expect(cameraAt(clip, 4).at).toEqual([8, 0, 0]);
    expect(shipAt(clip, 4)).toEqual({ at: [0, 0, -30], heading: 1, bank: 0.5, pitch: 0.2, throttle: 1 });
  });

  it('eases between keys gently', () => {
    expect(cameraAt(clip, 2).at[0]).toBeCloseTo(4, 12);
    expect(cameraAt(clip, 1).at[0]).toBeCloseTo(8 * 0.15625, 12);
    expect(cameraAt(clip, 1).fov).toBeCloseTo(40 + 20 * 0.15625, 12);
  });

  it('applies the ease named on the later key, and linear, in and out', () => {
    const c = (ease) => ({
      seconds: 4,
      camera: [
        { t: 0, at: [0, 0, 0], look: [0, 0, -1], fov: 40 },
        { t: 4, at: [8, 0, 0], look: [8, 0, -1], fov: 40, ease },
      ],
      ship: [],
    });
    expect(cameraAt(c('linear'), 1).at[0]).toBeCloseTo(2, 12);
    expect(cameraAt(c('in'), 2).at[0]).toBeCloseTo(2, 12);
    expect(cameraAt(c('out'), 2).at[0]).toBeCloseTo(6, 12);
  });

  it('holds the first and last keys outside the clip', () => {
    expect(cameraAt(clip, -3).at).toEqual([0, 0, 0]);
    expect(cameraAt(clip, 99).at).toEqual([8, 0, 0]);
    expect(shipAt(clip, 99).heading).toBe(1);
  });

  it('puts the ship in the camera’s frame', () => {
    const s = shipInCamera(clip, 0, 16 / 9);
    near(s.position, [0, 0, -10]);
    near(s.quaternion, [0, 0, 0, 1]);
  });

  it('keeps the ship’s place when the camera turns', () => {
    const turned = {
      seconds: 1,
      camera: [{ t: 0, at: [0, 0, 0], look: [-1, 0, 0], fov: 50 }], // looks down −x
      ship: [{ t: 0, at: [-10, 0, 0], heading: Math.PI / 2, bank: 0, pitch: 0, throttle: 0 }],
    };
    const s = shipInCamera(turned, 0, 1);
    near(s.position, [0, 0, -10]);
    // heading a quarter turn left matches a camera looking a quarter turn left: nose dead ahead
    near(s.quaternion, [0, 0, 0, 1]);
  });

  it('survives a camera looking straight down', () => {
    const down = {
      seconds: 1,
      camera: [{ t: 0, at: [0, 5, 0], look: [0, 0, 0], fov: 50 }],
      ship: [{ t: 0, at: [0, 0, 0], heading: 0, bank: 0, pitch: 0, throttle: 0 }],
    };
    const s = shipInCamera(down, 0, 1);
    near(s.position, [0, 0, -5]);
    expect(s.quaternion.every(Number.isFinite)).toBe(true);
  });

  it('fades and burns by their keys, 1 and 0 with none', () => {
    expect(shipFade(clip, 2)).toBe(1);
    expect(burnAt(clip, 2)).toBe(0);
    const k = { ...clip, fade: [[0, 0], [2, 1]], burn: [[1, 0], [3, 1]] };
    expect(shipFade(k, 0)).toBe(0);
    expect(shipFade(k, 1)).toBeCloseTo(0.5, 12);
    expect(shipFade(k, 4)).toBe(1);
    expect(burnAt(k, 0)).toBe(0);
    expect(burnAt(k, 2)).toBeCloseTo(0.5, 12);
    expect(burnAt(k, 4)).toBe(1);
  });

  it('holds the camera at the earlier key before a cut, and is at the cut key from its time on', () => {
    const cut = {
      seconds: 4,
      camera: [
        { t: 0, at: [0, 0, 0], look: [0, 0, -1], fov: 40 },
        { t: 2, at: [10, 0, 0], look: [10, 0, -1], fov: 40, ease: 'linear' },
        { t: 3, at: [500, 5, 9], look: [501, 5, 9], fov: 30, cut: true },
        { t: 4, at: [500, 5, 9], look: [501, 5, 9], fov: 30 },
      ],
      ship: [{ t: 0, at: [0, 0, 0], heading: 0, bank: 0, pitch: 0, throttle: 0 }],
    };
    near(cameraAt(cut, 1).at, [5, 0, 0]);
    // (the move before the cut is untouched; between the keys either side of it the camera stays put)
    near(cameraAt(cut, 2).at, [10, 0, 0]);
    near(cameraAt(cut, 2.99).at, [10, 0, 0]);
    expect(cameraAt(cut, 2.99).fov).toBe(40);
    near(cameraAt(cut, 3).at, [500, 5, 9]);
    near(cameraAt(cut, 3.5).at, [500, 5, 9]);
    expect(cameraAt(cut, 4).fov).toBe(30);
  });
});
