import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { createSpeedFeel } from '../flight/speedFeel';
import { createSpeedFx, rushFrom } from './speedFx';

const DRIVE = { cruise: 3.3, boost: 12, top: 900 };

describe('how fast feels, drawn', () => {
  it('shows nothing at rest, the streaks at the boost and the lines only at super speed', () => {
    const fx = createSpeedFx({ rand: () => 0.5 });
    const feel = createSpeedFeel();
    const at = (speed) => {
      feel.reset();
      for (let i = 0; i < 240; i++) fx.update(1 / 60, feel.step({ ...DRIVE, speed, pressing: true, dt: 1 / 60 }));
      return { streaks: fx.streaks.lines.visible, lines: fx.lines.busy };
    };
    expect(at(0)).toEqual({ streaks: false, lines: false });
    expect(at(12)).toEqual({ streaks: true, lines: false });
    expect(at(900)).toEqual({ streaks: true, lines: true });
    expect(fx.busy).toBe(true);
    fx.dispose();
  });
  it('goes as the look says it isn’t shown (the map view, a jump)', () => {
    const fx = createSpeedFx();
    const feel = createSpeedFeel();
    const look = feel.step({ ...DRIVE, speed: 900, pressing: true, dt: 0.1 });
    fx.update(0.1, look);
    expect(fx.busy).toBe(true);
    fx.update(0.1, look, { shown: false });
    expect(fx.busy).toBe(false);
  });
  it('uses the map and the banked camera to put travel in view space', () => {
    const fx = createSpeedFx();
    const map = new THREE.Group();
    map.rotation.y = Math.PI / 2;
    const camera = new THREE.PerspectiveCamera();
    camera.rotation.z = Math.PI / 2;
    const look = { streaks: { speed: 8, amount: 0.4 }, lines: { speed: 30, stretch: 0.2 } };
    fx.update(0.1, look, { velocity: [0, 0, -2], space: map, camera });
    for (const field of [fx.streaks.lines, fx.lines.group.children[0]]) {
      expect(field.material.uniforms.uFlight.value.distanceTo(new THREE.Vector3(0, 1, 0))).toBeLessThan(1e-6);
    }
    fx.update(0.1, look, { velocity: [0, 0, 3], space: new THREE.Group(), camera });
    expect(fx.streaks.lines.material.uniforms.uFlight.value.z).toBeCloseTo(1);
    fx.update(0.1, look);
    expect(fx.streaks.lines.material.uniforms.uFlight.value.z).toBe(-1);
    fx.dispose();
  });
  it('submits only the streaks bright enough to show, sharing one quad for the field', () => {
    const fx = createSpeedFx();
    fx.update(0.1, { streaks: { speed: 8, amount: 0.25 }, lines: { speed: 90, stretch: 0.28 } });
    const boost = fx.streaks.lines.geometry;
    const warp = fx.lines.group.children[0].geometry;
    expect(boost.getAttribute('position').count).toBe(4);
    expect(boost.index.count).toBe(6);
    expect(boost.instanceCount).toBe(70);
    expect(warp.instanceCount).toBe(272);
    expect(boost.getAttribute('aStreak').getW(boost.instanceCount)).toBeGreaterThanOrEqual(0.25 / 0.75);
    fx.dispose();
  });
  it('is one group for the camera, the streaks tinted by the ship', () => {
    const fx = createSpeedFx();
    const camera = new THREE.PerspectiveCamera();
    camera.add(fx.group);
    expect(fx.group.children).toHaveLength(2);
    fx.setTint('#8dff5a');
    const c = fx.streaks.lines.material.uniforms.uColor.value;
    expect(c.g).toBeGreaterThan(c.b);
    fx.dispose();
    expect(camera.children).toHaveLength(0);
  });
});

describe('the rush out from the ship', () => {
  const post = () => {
    const calls = [];
    return { calls, rush: (...a) => calls.push(a) };
  };
  it('goes out from the pilot’s seat at 0.8 of it, else from the ship where the camera draws it', () => {
    const p = post();
    rushFrom(p, 0.5, { seat: [0.4, 0.6] });
    expect(p.calls[0]).toEqual([0.4, 0.4, 0.6]);
    rushFrom(p, 0.5, { seat: true });
    expect(p.calls.pop()).toEqual([0.4, 0.5, 0.5]);
    const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 100);
    camera.updateMatrixWorld();
    const ship = new THREE.Object3D();
    ship.position.set(0, 0, -5);
    ship.updateMatrixWorld();
    rushFrom(p, 0.5, { ship, camera });
    expect(p.calls[1][0]).toBe(0.5);
    expect(p.calls[1][1]).toBeCloseTo(0.5, 6);
    expect(p.calls[1][2]).toBeCloseTo(0.5, 6);
  });
  it('is none at rest, or with nowhere to go out from', () => {
    const p = post();
    rushFrom(p, 0, { seat: [0.5, 0.5] });
    rushFrom(p, 0.5, {});
    expect(p.calls).toEqual([[0], [0]]);
  });
  it('is never under the scene’s own rush (the change of seat’s)', () => {
    const p = post();
    rushFrom(p, 0, { seat: true, least: 0.3 });
    rushFrom(p, 0.5, { seat: true, least: 0.3 });
    expect(p.calls).toEqual([[0.3, 0.5, 0.5], [0.4, 0.5, 0.5]]);
  });
});
