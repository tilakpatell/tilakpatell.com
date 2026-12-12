import { describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { SEAT_PROBE, createSeatProbe, createSeatSky, retake, seatProbeLevel } from './seatProbe';

const turned = (a) => [Math.sin(a), 0, Math.cos(a)];

describe('the seat’s live reflections (./seatProbe.js)', () => {
  it('takes a cube again only when the light’s moved, the environment’s new or the time’s up', () => {
    const env = {};
    const held = { key: [0, 0, 1], env, at: 10 };
    expect(retake({ key: [0, 0, 1], env, at: 10 }, null)).toBe(true);
    // (flying straight on: none)
    expect(retake({ key: [0, 0, 1], env, at: 11 }, held)).toBe(false);
    expect(retake({ key: turned(SEAT_PROBE.turn * 0.9), env, at: 11 }, held)).toBe(false);
    // (turned past it, a new star’s, or long enough)
    expect(retake({ key: turned(SEAT_PROBE.turn * 1.1), env, at: 11 }, held)).toBe(true);
    expect(retake({ key: [0, 0, 1], env: {}, at: 11 }, held)).toBe(true);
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
    // (straight on: nothing taken)
    expect(at(0.5)).toBeNull();
    expect(live.face).toHaveBeenCalledTimes(6);
    // (the light moved: a new one)
    at(0.6, turned(0.5));
    expect(live.face).toHaveBeenCalledTimes(7);
    expect(sky.set).toHaveBeenCalledTimes(2);
  });
});
