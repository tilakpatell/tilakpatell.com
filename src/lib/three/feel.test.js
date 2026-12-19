import { afterEach, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { createFeel, feelGroups } from './feel';

const camera = () => new THREE.PerspectiveCamera(60, 1, 0.1, 100);
// the camera put back where the game puts it, then the feel on top, a frame
const frame = (feel, cam, dt) => {
  cam.position.set(0, 0, 0);
  cam.rotation.set(0, 0, 0);
  feel.update(dt, cam);
  return Math.hypot(cam.position.x, cam.position.y);
};

describe('createFeel', () => {
  it('shakes on trauma, and has settled three seconds on', () => {
    const feel = createFeel({ seed: 3 });
    const cam = camera();
    feel.trauma(1);
    let most = 0;
    for (let i = 0; i < 12; i++) most = Math.max(most, frame(feel, cam, 1 / 60));
    expect(most).toBeGreaterThan(0.01);
    for (let t = 0; t < 3; t += 1 / 60) frame(feel, cam, 1 / 60);
    expect(frame(feel, cam, 1 / 60)).toBeLessThan(0.01);
    expect(feel.state().trauma).toBe(0);
  });

  it('never moves the camera when calm', () => {
    const feel = createFeel({ calm: true });
    const cam = camera();
    feel.trauma(1);
    feel.punch(10);
    for (let i = 0; i < 30; i++) expect(frame(feel, cam, 1 / 60)).toBe(0);
    expect(cam.rotation.z).toBe(0);
    expect(cam.fov).toBe(60);
  });

  it('slows the game in a hitstop, not the camera', () => {
    const feel = createFeel();
    const cam = camera();
    feel.trauma(0.5);
    feel.hitstop(100);
    expect(feel.scale(1 / 60)).toBeLessThan(0.1);
    // (the camera’s shake still runs at the frame’s own time)
    const before = feel.state().trauma;
    feel.update(1 / 60, cam);
    expect(feel.state().trauma).toBeCloseTo(before - 1.5 / 60, 9);
    for (let i = 0; i < 10; i++) feel.scale(1 / 60);
    expect(feel.scale(1 / 60)).toBe(1);
  });

  it('runs the game at a slow’s scale for its real time, then whole, and a hitstop inside it is slower still', () => {
    const feel = createFeel();
    feel.slow(0.5, 600);
    expect(feel.step(0.1)).toBeCloseTo(0.05, 9);
    feel.hitstop(100);
    expect(feel.scale(0.05)).toBeLessThan(0.1); // (the stop over the slow)
    expect(feel.scale(0.06)).toBe(0.5); // (the stop over, the slow still on)
    let real = 0.21;
    while (real < 0.59) real += 0.05, feel.scale(0.05);
    expect(feel.step(0.1)).toBeCloseTo(0.1, 9); // (600 ms of real time gone: whole again)
    expect(feel.state().slow).toBe(0);
  });

  it('takes no slow that would not slow, and a second slow does not shorten the first', () => {
    const feel = createFeel();
    for (const [s, ms] of [[1, 600], [0, 600], [1.5, 600], [0.5, 0], [0.5, -5], [NaN, 600], [0.5, NaN]]) feel.slow(s, ms);
    expect(feel.scale(0.016)).toBe(1);
    feel.slow(0.5, 600);
    feel.slow(0.5, 100);
    for (let i = 0; i < 5; i++) feel.scale(0.1);
    expect(feel.scale(0.05)).toBe(0.5);
  });
});

describe('the feel’s defaults, its groups and the loop rule', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('is calm when the visitor asks for reduced motion, without being told', () => {
    vi.stubGlobal('window', { matchMedia: (q) => ({ matches: q.includes('reduced-motion') }) });
    const feel = createFeel();
    const cam = camera();
    feel.trauma(1);
    for (let i = 0; i < 10; i++) expect(frame(feel, cam, 1 / 60)).toBe(0);
  });

  it('moves the camera when not calm', () => {
    const feel = createFeel({ calm: false });
    const cam = camera();
    feel.trauma(1);
    let most = 0;
    for (let i = 0; i < 10; i++) most = Math.max(most, frame(feel, cam, 1 / 60));
    expect(most).toBeGreaterThan(0.01);
  });

  it('runs hitstop when calm, though the camera holds still', () => {
    const feel = createFeel({ calm: true });
    const cam = camera();
    feel.trauma(1);
    feel.hitstop(100);
    expect(feel.step(1 / 60)).toBeLessThan(1 / 60);
    expect(frame(feel, cam, 1 / 60)).toBe(0);
  });

  it('steps a frame whole without a hitstop, and timeScale is scale', () => {
    const feel = createFeel({ calm: false });
    expect(feel.step(1 / 60)).toBe(1 / 60);
    feel.hitstop(50);
    expect(feel.timeScale(1 / 60)).toBeLessThan(0.1);
  });

  it('makes hitstop real in a loop that steps by it: fewer fixed steps run', () => {
    // the HQ games’ loop: a fixed 1/120 s step fed by the frame’s scaled dt
    const run = (hit) => {
      const feel = createFeel({ calm: true });
      if (hit) feel.hitstop(160);
      let acc = 0;
      let steps = 0;
      for (let f = 0; f < 12; f++) {
        acc += feel.step(1 / 60);
        while (acc >= 1 / 120) {
          acc -= 1 / 120;
          steps++;
        }
      }
      return steps;
    };
    expect(run(false)).toBe(24);
    expect(run(true)).toBeLessThan(10);
  });

  it('puts its numbers on the panel, read and written live', () => {
    const feel = createFeel({ calm: false });
    const [group, ...rest] = feelGroups(feel);
    expect(rest).toHaveLength(0);
    expect(group.name).toBe('feel');
    expect(group.items.map((it) => [it.key, it.min, it.max])).toEqual([
      ['decay', 0, 4],
      ['offset', 0, 1],
      ['offsetY', 0, 1],
      ['roll', 0, 0.2],
      ['punchTau', 0.05, 0.6],
      ['stopScale', 0, 0.5],
    ]);
    const decay = group.items[0];
    expect(decay.get()).toBe(1.5);
    decay.set(3);
    expect(feel.values().decay).toBe(3);
    feel.trauma(1);
    feel.update(0.1, camera());
    expect(feel.state().trauma).toBeCloseTo(0.7, 9);
    // a game’s own offset is the panel’s starting value
    expect(feelGroups(createFeel({ calm: true, offset: 0.4 }))[0].items[1].get()).toBe(0.4);
  });

  it('shakes across and up and down by one offset, or by one each', () => {
    // (the camera's furthest off-centre over a second of full trauma, each way)
    const reach = (opts) => {
      const feel = createFeel({ calm: false, seed: 3, ...opts });
      let x = 0;
      let y = 0;
      for (let i = 0; i < 120; i++) {
        feel.trauma(1);
        const c = camera();
        feel.update(1 / 120, c);
        x = Math.max(x, Math.abs(c.position.x));
        y = Math.max(y, Math.abs(c.position.y));
      }
      return { x, y };
    };
    const one = reach({ offset: 0.3 });
    const each = reach({ offset: 0.3, offsetY: 0.1 });
    expect(each.x).toBeCloseTo(one.x, 9);
    expect(each.y).toBeCloseTo(one.y / 3, 9);
    // tied, y follows the offset as it's set; once set, it keeps its own
    const feel = createFeel({ calm: true, offset: 0.2 });
    expect(feel.values()).toMatchObject({ offset: 0.2, offsetY: 0.2 });
    feel.set({ offset: 0.5 });
    expect(feel.values().offsetY).toBe(0.5);
    feel.set({ offsetY: 0.1 });
    feel.set({ offset: 0.7 });
    expect(feel.values()).toMatchObject({ offset: 0.7, offsetY: 0.1 });
    expect(createFeel({ calm: true, offset: 0.28, offsetY: 0.22 }).values().offsetY).toBe(0.22);
  });

  it('translates along camera-local right/up, rolls via quaternion at steep pitch and scales by hull size', () => {
    const yawed = () => {
      const c = new THREE.PerspectiveCamera(60, 1, 0.1, 100);
      c.rotation.order = 'YXZ';
      c.rotation.set(0, Math.PI / 2, 0); // looking down -x: local right is -z, local up is +y
      return c;
    };
    const f1 = createFeel({ calm: false, seed: 5, offset: 0.1 });
    f1.trauma(1);
    const c1 = yawed();
    f1.update(1 / 60, c1);
    expect(Math.abs(c1.position.x)).toBeLessThan(1e-9);
    expect(Math.abs(c1.position.z)).toBeGreaterThan(0.01);

    // Hull scale multiplies translation strictly by scale while leaving roll angular
    const f2 = createFeel({ calm: false, seed: 5, offset: 0.1 });
    f2.set({ roll: 0.04 });
    f2.trauma(1);
    const c2 = yawed();
    f2.update(1 / 60, c2, 3.6);
    expect(c2.position.z).toBeCloseTo(c1.position.z * 3.6, 8);
    expect(c2.position.y).toBeCloseTo(c1.position.y * 3.6, 8);

    // At straight-up pitch (+90°), local Z roll rotates around camera forward (+y), never world Z
    const pitched = new THREE.PerspectiveCamera(60, 1, 0.1, 100);
    pitched.rotation.order = 'YXZ';
    pitched.rotation.set(Math.PI / 2, 0, 0);
    const before = pitched.quaternion.clone();
    const f3 = createFeel({ calm: false, seed: 7, offset: 0 });
    f3.set({ roll: 0.05 });
    f3.trauma(1);
    f3.update(1 / 60, pitched, 166);
    expect(pitched.position.length()).toBe(0);
    expect(Math.abs(pitched.quaternion.length() - 1)).toBeLessThan(1e-9);
    const delta = before.clone().invert().multiply(pitched.quaternion);
    // Pure local Z roll quaternion has x == 0 and y == 0 in camera frame
    expect(Math.abs(delta.x)).toBeLessThan(1e-7);
    expect(Math.abs(delta.y)).toBeLessThan(1e-7);
    expect(Math.abs(delta.z)).toBeGreaterThan(1e-4);
  });
});
