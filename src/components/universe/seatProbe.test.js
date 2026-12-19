import { describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { SEAT_PROBE, createSeatProbe, createSeatSky, retake, seatProbeLevel } from './seatProbe';

const turned = (a) => [Math.sin(a), 0, Math.cos(a)];

describe('the seat’s live reflections (./seatProbe.js)', () => {
  it('takes a cube again only when the light’s moved past minGap, the environment’s new or the time’s up', () => {
    const env = {};
    const held = { key: [0, 0, 1], env, at: 10 };
    expect(SEAT_PROBE.turn).toBe(0.32);
    expect(SEAT_PROBE.every).toBe(6);
    expect(SEAT_PROBE.minGap).toBe(1.5);
    expect(retake({ key: [0, 0, 1], env, at: 10 }, null)).toBe(true);
    // (flying straight on: none)
    expect(retake({ key: [0, 0, 1], env, at: 11 }, held)).toBe(false);
    // (turned past it inside minGap: held)
    expect(retake({ key: turned(SEAT_PROBE.turn * 1.1), env, at: 11 }, held)).toBe(false);
    // (turned under threshold after minGap: none)
    expect(retake({ key: turned(SEAT_PROBE.turn * 0.9), env, at: 10 + SEAT_PROBE.minGap }, held)).toBe(false);
    // (turned past it after minGap, a new star’s immediately, or long enough)
    expect(retake({ key: turned(SEAT_PROBE.turn * 1.1), env, at: 10 + SEAT_PROBE.minGap }, held)).toBe(true);
    expect(retake({ key: [0, 0, 1], env: {}, at: 10.1 }, held)).toBe(true);
    expect(retake({ key: [0, 0, 1], env, at: 10 + SEAT_PROBE.every }, held)).toBe(true);
  });

  it('is there from mid up on the classic renderer, its pictures as sharp as the chip allows', () => {
    const gl = { capabilities: { getMaxAnisotropy: () => 8 } };
    expect(seatProbeLevel('low', gl)).toBeNull();
    expect(seatProbeLevel('mid', gl)).toEqual({ size: 64, aniso: 8 });
    expect(seatProbeLevel('high', gl)).toEqual({ size: 128, aniso: 8 });
    expect(seatProbeLevel('high', { isWebGPURenderer: true, capabilities: gl.capabilities })).toBeNull();
    expect(seatProbeLevel('high', null)).toBeNull();
  });

  it('reads the map’s environment along the ship’s own way: a way in the cabin is the ship’s turn of it', () => {
    const sky = createSeatSky();
    const env = new THREE.Texture();
    const ship = { heading: 0.7, pitch: -0.3, bank: 0.4 };
    const scene = sky.set({ env, ship, intensity: 0.5 });
    expect(scene.background).toBe(env);
    expect(scene.backgroundIntensity).toBe(0.5);
    // three reads a background along the transpose of backgroundRotation’s matrix
    const read = new THREE.Matrix3().setFromMatrix4(new THREE.Matrix4().makeRotationFromEuler(scene.backgroundRotation)).transpose();
    const shipQ = new THREE.Quaternion().setFromEuler(new THREE.Euler(ship.pitch, ship.heading, -ship.bank, 'YXZ'));
    for (const d of [[0, 0, -1], [1, 0, 0], [0, 1, 0], [0.3, -0.5, 0.8]]) {
      const inCabin = new THREE.Vector3(...d).normalize();
      const got = inCabin.clone().applyMatrix3(read);
      const want = inCabin.clone().applyQuaternion(shipQ);
      expect(got.distanceTo(want)).toBeLessThan(1e-6);
    }
  });

  it('takes a cube’s six faces from the sky as it was at its first, then waits for the light to move', () => {
    let face = 0;
    const live = {
      get turning() {
        return face % 6 !== 0;
      },
      face: vi.fn(() => (++face % 6 === 0 ? 'cube' : null)),
    };
    const sky = { scene: {}, set: vi.fn() };
    const probe = createSeatProbe(live);
    const at = (t, key = [0, 0, 1]) => probe.step({ sky, cabin: {}, eye: {}, key, at: t, env: 'env', ship: {} });
    const got = [];
    for (let i = 0; i < 6; i++) got.push(at(i * 0.01));
    expect(got).toEqual([null, null, null, null, null, 'cube']);
    expect(sky.set).toHaveBeenCalledTimes(1);
    // (straight on, or turned inside minGap: nothing taken)
    expect(at(0.5)).toBeNull();
    expect(at(0.6, turned(0.5))).toBeNull();
    expect(live.face).toHaveBeenCalledTimes(6);
    // (the light moved past minGap: a new one)
    at(SEAT_PROBE.minGap, turned(0.5));
    expect(live.face).toHaveBeenCalledTimes(7);
    expect(sky.set).toHaveBeenCalledTimes(2);
  });

  it('never draws a face from a freed environment: one made mid-cube is read by the faces left, with no cube again for it', () => {
    let face = 0;
    const live = {
      get turning() {
        return face % 6 !== 0;
      },
      face: vi.fn(() => (++face % 6 === 0 ? 'cube' : null)),
    };
    const sky = { scene: {}, set: vi.fn(), swap: vi.fn() };
    const probe = createSeatProbe(live);
    const at = (t, env) => probe.step({ sky, cabin: {}, eye: {}, key: [0, 0, 1], at: t, env, ship: {} });
    at(0, 'old');
    at(0.01, 'old');
    // (the map's next capture; the old one's freed with it)
    at(0.02, 'new');
    expect(sky.swap).toHaveBeenCalledWith('new');
    for (let i = 3; i < 6; i++) at(i * 0.01, 'new');
    expect(sky.swap).toHaveBeenCalledTimes(1);
    expect(sky.set).toHaveBeenCalledTimes(1);
    // (and the cube done, nothing to take again for it)
    expect(at(0.5, 'new')).toBeNull();
    expect(live.face).toHaveBeenCalledTimes(6);
  });

  it('draws a face with the shadows held as the frame cast them, once there are some, and lets them go again after', () => {
    const shadows = { autoUpdate: true };
    const seen = [];
    let turning = false;
    const live = { get turning() { return turning; }, face: vi.fn(() => (seen.push(shadows.autoUpdate), (turning = true), null)) };
    const probe = createSeatProbe(live, { shadows });
    const cabin = new THREE.Scene();
    const key = new THREE.DirectionalLight();
    key.castShadow = true;
    cabin.add(key);
    const step = () => probe.step({ sky: { scene: {}, set: vi.fn() }, cabin, eye: {}, key: [0, 0, 1], at: 0, env: 'env', ship: {} });
    // (before the seat's first frame has cast them: the face casts its own, a sampler with no map being an error)
    step();
    expect(seen).toEqual([true]);
    key.shadow.map = {};
    step();
    expect(seen).toEqual([true, false]);
    expect(shadows.autoUpdate).toBe(true);
  });

  it('reads the key’s way whatever its length: a light’s place turned as far is the same turn', () => {
    const live = { turning: false, face: vi.fn(() => null) };
    const sky = { scene: {}, set: vi.fn() };
    const probe = createSeatProbe(live);
    const at = (t, key) => probe.step({ sky, cabin: {}, eye: {}, key, at: t, env: 'env', ship: {} });
    at(0, [0, 0, 500]);
    // (the same way, five hundred times as far: nothing to take)
    at(0.1, [0, 0, 1]);
    at(SEAT_PROBE.minGap, [0, 1, 400].map((v) => v * 2));
    expect(sky.set).toHaveBeenCalledTimes(1);
    // (turned past it after minGap, however far off it is)
    at(SEAT_PROBE.minGap + 0.1, turned(SEAT_PROBE.turn * 1.5).map((v) => v * 900));
    expect(sky.set).toHaveBeenCalledTimes(2);
  });

  it('swaps the background alone, keeping the ship’s turn', () => {
    const sky = createSeatSky();
    sky.set({ env: new THREE.Texture(), ship: { heading: 1 } });
    const turn = sky.scene.backgroundRotation.clone();
    const next = new THREE.Texture();
    sky.swap(next);
    expect(sky.scene.background).toBe(next);
    expect(sky.scene.backgroundRotation.equals(turn)).toBe(true);
  });
});
