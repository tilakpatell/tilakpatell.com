import { describe, expect, it } from 'vitest';
import { FOOT_CAMERA, LOOK_INVERT, LOOK_SENSE, PAD, clearDist, createFootCamera, firstPerson, keepLookPrefs, lookPrefs, padTurn, turnCamera, turned, zoomCamera } from './footCamera';

const store = (init = {}) => {
  const m = new Map(Object.entries(init));
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)) };
};

describe('the pointer on foot', () => {
  it('turns whoever you play to the right as it goes right, and tilts the view down as it goes down', () => {
    const cam = createFootCamera();
    expect(turnCamera(cam, 0.1, 0.05)).toBeCloseTo(0.1, 12);
    expect(cam.pitch).toBeCloseTo(FOOT_CAMERA.rest + 0.05, 12);
  });
  it('goes by the visitor’s own speed, and the other way up where they asked', () => {
    const cam = createFootCamera();
    expect(turnCamera(cam, 0.1, 0.05, { sense: 2, invert: true })).toBeCloseTo(0.2, 12);
    expect(cam.pitch).toBeCloseTo(FOOT_CAMERA.rest - 0.1, 12);
  });
  it('never tilts past its ends, however far the pointer goes', () => {
    const cam = createFootCamera();
    turnCamera(cam, 0, 99);
    expect(cam.pitch).toBe(FOOT_CAMERA.pitch[1]);
    turnCamera(cam, 0, -99);
    expect(cam.pitch).toBe(FOOT_CAMERA.pitch[0]);
  });
});

describe('the wheel on foot', () => {
  it('pulls the view out and in a step a notch, no further than far', () => {
    const cam = createFootCamera();
    zoomCamera(cam, 1);
    expect(cam.dist).toBeCloseTo(FOOT_CAMERA.home + FOOT_CAMERA.step, 12);
    zoomCamera(cam, 99);
    expect(cam.dist).toBe(FOOT_CAMERA.far);
  });
  it('goes all the way in to their eyes, never to rest inside their head, and steps back out behind them', () => {
    const cam = createFootCamera();
    const seen = [];
    for (let i = 0; i < 12; i++) seen.push(zoomCamera(cam, -1).dist);
    expect(cam.dist).toBe(0);
    expect(firstPerson(cam)).toBe(true);
    expect(seen.every((d) => d === 0 || d >= FOOT_CAMERA.first)).toBe(true);
    zoomCamera(cam, 1);
    expect(cam.dist).toBe(FOOT_CAMERA.first);
    expect(firstPerson(cam)).toBe(false);
  });
  it('does nothing for no notch', () => {
    const cam = createFootCamera();
    expect(zoomCamera(cam, 0).dist).toBe(FOOT_CAMERA.home);
  });
});

describe('what is behind them', () => {
  it('lets the view stand where it wants with nothing there', () => {
    expect(clearDist(3.4)).toBe(3.4);
    expect(clearDist(3.4, Infinity)).toBe(3.4);
    expect(clearDist(3.4, 9)).toBe(3.4);
  });
  it('stands short of a wall, by the margin, and never behind the eyes', () => {
    expect(clearDist(3.4, 2)).toBeCloseTo(2 - FOOT_CAMERA.margin, 12);
    expect(clearDist(3.4, 0.1)).toBe(0);
  });
});

describe('the visitor’s own look', () => {
  it('is plain until they say otherwise, and for a storage that will not answer', () => {
    expect(lookPrefs(null)).toEqual({ sense: 1, invert: false });
    expect(lookPrefs({ getItem: () => { throw new Error('no'); } })).toEqual({ sense: 1, invert: false });
    expect(lookPrefs(store({ [LOOK_SENSE]: 'fast' }))).toEqual({ sense: 1, invert: false });
  });
  it('is kept, and read back, within its ends', () => {
    const s = store();
    expect(keepLookPrefs(s, { sense: 1.5, invert: true })).toEqual({ sense: 1.5, invert: true });
    expect(lookPrefs(s)).toEqual({ sense: 1.5, invert: true });
    expect(keepLookPrefs(s, { sense: 99 }).sense).toBe(FOOT_CAMERA.sense[1]);
    expect(lookPrefs(store({ [LOOK_SENSE]: '0.01', [LOOK_INVERT]: '0' }))).toEqual({ sense: FOOT_CAMERA.sense[0], invert: false });
  });
});

describe('a facing turned', () => {
  const UP = [0, 1, 0];
  it('goes to the right for a turn to the right: from north (−z) toward east (+x)', () => {
    const f = turned([0, 0, -1], UP, Math.PI / 2);
    expect(f[0]).toBeCloseTo(1, 9);
    expect(f[2]).toBeCloseTo(0, 9);
  });
  it('stays on the ground and a unit long, and comes back the other way', () => {
    const n = [0.6, 0.8, 0];
    const f0 = [0, 0, 1];
    const f = turned(f0, n, 0.7);
    expect(Math.hypot(...f)).toBeCloseTo(1, 12);
    expect(f[0] * n[0] + f[1] * n[1] + f[2] * n[2]).toBeCloseTo(0, 12);
    const back = turned(f, n, -0.7);
    for (let i = 0; i < 3; i++) expect(back[i]).toBeCloseTo(f0[i], 12);
  });
});

describe('the look pad', () => {
  it('turns by the drag, a pixel at a time, as the mouse’s drag does', () => {
    expect(padTurn(100, -40)).toEqual([100 * PAD.yaw, -40 * PAD.pitch]);
    expect(padTurn(undefined, 0)).toEqual([0, 0]);
  });
});
