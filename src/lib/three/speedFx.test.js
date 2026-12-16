import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { createSpeedFeel } from '../flight/speedFeel';
import { createSpeedFx, hazeFrom, rushFrom, shipDisc, vanishAt } from './speedFx';

const DRIVE = { cruise: 3.3, boost: 12, top: 900 };

describe('how fast feels, drawn', () => {
  it('draws no streaks at the boost: only super speed’s lines, and only there', () => {
    const fx = createSpeedFx();
    const feel = createSpeedFeel();
    const at = (speed) => {
      feel.reset();
      for (let i = 0; i < 240; i++) fx.update(1 / 60, feel.step({ ...DRIVE, speed, pressing: true, dt: 1 / 60 }));
      return fx.lines.busy;
    };
    expect(at(0)).toBe(false);
    expect(at(12)).toBe(false);
    expect(at(900)).toBe(true);
    expect(fx.busy).toBe(true);
    expect(fx.group.children).toEqual([fx.lines.group]);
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
  it('uses the map and the banked camera to put travel in view space, for the lines and the rush', () => {
    const fx = createSpeedFx();
    const map = new THREE.Group();
    map.rotation.y = Math.PI / 2;
    const camera = new THREE.PerspectiveCamera();
    camera.rotation.z = Math.PI / 2;
    const look = { rush: 0.4, lines: { speed: 30, stretch: 0.2 } };
    fx.update(0.1, look, { velocity: [0, 0, -2], space: map, camera });
    expect(fx.lines.group.children[0].material.uniforms.uFlight.value.distanceTo(new THREE.Vector3(0, 1, 0))).toBeLessThan(1e-6);
    expect(fx.heading.distanceTo(new THREE.Vector3(0, 1, 0))).toBeLessThan(1e-6);
    // (the boost alone, no lines: the rush still wants the way it's going)
    fx.update(0.1, { rush: 0.4, lines: { speed: 0, stretch: 0 } }, { velocity: [0, 0, 3], space: new THREE.Group(), camera });
    expect(fx.heading.z).toBeCloseTo(1);
    fx.update(0.1, look);
    expect(fx.heading.z).toBe(-1);
    fx.dispose();
  });
  it('is one group for the camera', () => {
    const fx = createSpeedFx();
    const camera = new THREE.PerspectiveCamera();
    camera.add(fx.group);
    fx.dispose();
    expect(camera.children).toHaveLength(0);
  });
});

describe('the point the flight heads for, on the canvas', () => {
  const camera = new THREE.PerspectiveCamera(60, 2, 0.1, 100);
  camera.updateProjectionMatrix();
  it('is the middle straight ahead, and where the camera draws a point far down the heading', () => {
    expect(vanishAt([0, 0, -1], camera)).toEqual([0.5, 0.5]);
    const dir = new THREE.Vector3(0.1, 0.2, -1).normalize();
    const far = dir.clone().multiplyScalar(50).project(camera);
    const [u, v] = vanishAt(dir.toArray(), camera);
    expect(u).toBeCloseTo((far.x + 1) / 2, 6);
    expect(v).toBeCloseTo((far.y + 1) / 2, 6);
  });
  it('stays within a quarter past the edges turned hard, and is the middle going backwards', () => {
    const [u, v] = vanishAt([1, -0.001, -0.01], camera);
    expect(u).toBe(1.25);
    expect(v).toBeGreaterThan(-0.25);
    expect(vanishAt([0, 0, 1], camera)).toEqual([0.5, 0.5]);
    expect(vanishAt([1, 0, 0], camera)).toEqual([0.5, 0.5]);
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
    expect(p.calls[0]).toEqual([0.4, 0.4, 0.6, 0.4, 0.6, 0]);
    rushFrom(p, 0.5, { seat: true });
    expect(p.calls.pop()).toEqual([0.4, 0.5, 0.5, 0.5, 0.5, 0]);
    const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 100);
    camera.updateMatrixWorld();
    const ship = new THREE.Object3D();
    ship.position.set(0, 0, -5);
    ship.updateMatrixWorld();
    rushFrom(p, 0.5, { ship, camera });
    expect(p.calls[1][0]).toBe(0.5);
    expect(p.calls[1][1]).toBeCloseTo(0.5, 6);
    expect(p.calls[1][2]).toBeCloseTo(0.5, 6);
    expect(p.calls[1].slice(3, 5)).toEqual(p.calls[1].slice(1, 3));
  });
  it('pours back toward where the flight heads, given its heading in the camera’s space', () => {
    const p = post();
    const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 100);
    camera.updateMatrixWorld();
    const heading = new THREE.Vector3(0, 0.2, -1).normalize();
    rushFrom(p, 0.5, { seat: true, camera, heading });
    expect(p.calls[0].slice(0, 3)).toEqual([0.4, 0.5, 0.5]);
    expect(p.calls[0].slice(3, 5)).toEqual(vanishAt(heading.toArray(), camera));
    expect(p.calls[0][4]).toBeGreaterThan(0.5);
  });
  it('holds the ship’s own disc still: its bounding sphere’s radius on the canvas, none from the seat', () => {
    const p = post();
    const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 100);
    camera.updateMatrixWorld();
    const ship = new THREE.Group();
    ship.add(new THREE.Mesh(new THREE.BoxGeometry(2, 1, 4)));
    ship.position.set(0, 0, -10);
    ship.updateMatrixWorld(true);
    rushFrom(p, 0.5, { ship, camera });
    // (half the box's diagonal, 2.29, at 10 off, through a 50° lens: as a share of the height)
    const want = (Math.hypot(2, 1, 4) / 2) / (10 * 2 * Math.tan((25 * Math.PI) / 180));
    expect(p.calls[0][5]).toBeCloseTo(want, 6);
    expect(shipDisc(ship, camera)).toBeCloseTo(want, 6);
    // twice as far, half as big; and none behind the camera
    ship.position.z = -20;
    ship.updateMatrixWorld(true);
    expect(shipDisc(ship, camera)).toBeCloseTo(want / 2, 6);
    ship.position.z = 5;
    ship.updateMatrixWorld(true);
    expect(shipDisc(ship, camera)).toBe(0);
    rushFrom(p, 0.5, { seat: true, ship, camera });
    expect(p.calls.pop()[5]).toBe(0);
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
    expect(p.calls).toEqual([[0.3, 0.5, 0.5, 0.5, 0.5, 0], [0.4, 0.5, 0.5, 0.5, 0.5, 0]]);
  });
});

describe('the heat haze behind boosting engines, on the canvas', () => {
  const post = () => {
    const calls = [];
    return { calls, haze: (...a) => calls.push(a) };
  };
  const camera = new THREE.PerspectiveCamera(60, 1, 0.1, 100);
  camera.position.set(0, 0, 2);
  camera.updateMatrixWorld();
  const space = new THREE.Group();
  space.updateMatrixWorld();
  const plume = (k, to = [0, -0.5, 0.5]) => ({ from: new THREE.Vector3(0, 0, 0), to: new THREE.Vector3(...to), radius: 0.05, k });
  it('lays the band from the stern down the flame as the camera draws them, as wide as the nozzles there', () => {
    const p = post();
    hazeFrom(p, plume(0.8), { camera, space, t: 3 });
    const [k, a, b, width, t] = p.calls[0];
    expect(k).toBe(0.8);
    expect(a[0]).toBeCloseTo(0.5, 6);
    expect(a[1]).toBeCloseTo(0.5, 6);
    expect(b[1]).toBeLessThan(0.5);
    // (0.05 at 2 away under a 60° lens: a share of the canvas's height)
    expect(width).toBeCloseTo(0.05 / (2 * 2 * Math.tan(Math.PI / 6)), 6);
    expect(t).toBe(3);
  });
  it('cuts a flame that runs past the camera short of it', () => {
    const p = post();
    hazeFrom(p, plume(1, [0, -0.2, 5]), { camera, space });
    const [, , b] = p.calls[0];
    expect(Number.isFinite(b[0]) && Number.isFinite(b[1])).toBe(true);
    expect(b[1]).toBeLessThan(0.5);
  });
  it('is none unboosted, hidden, from the seat (the stern behind the eye), or with no flame', () => {
    const p = post();
    hazeFrom(p, plume(0), { camera, space });
    hazeFrom(p, plume(1), { camera, space, shown: false });
    hazeFrom(p, { ...plume(1), from: new THREE.Vector3(0, 0, 3) }, { camera, space });
    hazeFrom(p, null, { camera, space });
    expect(p.calls).toEqual([[0], [0], [0], [0]]);
  });
});
