import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { createTrail } from './trail';

// how far the drawn plume reaches back from the nozzle: the farthest point
// of its middle line on a stretch that is still alight (the light runs on
// down to a point that's out, as the GPU blends between them)
const reachOf = (trail, nozzle) => {
  const geo = trail.mesh.children[0].geometry;
  const pos = geo.attributes.position.array;
  const fade = geo.attributes.aFade.array;
  let far = 0;
  for (let i = 0; i < pos.length / 6; i++) {
    if (fade[i * 2] <= 0 && !(i > 0 && fade[(i - 1) * 2] > 0)) continue;
    const x = (pos[i * 6] + pos[i * 6 + 3]) / 2;
    const y = (pos[i * 6 + 1] + pos[i * 6 + 4]) / 2;
    const z = (pos[i * 6 + 2] + pos[i * 6 + 5]) / 2;
    far = Math.max(far, Math.hypot(x - nozzle.x, y - nozzle.y, z - nozzle.z));
  }
  return far;
};

// fly the nozzle along −z at `speed`, frame by frame; the plume's reach each frame
const fly = ({ speed, dts, length = 0.3, life = 0.4, stretch = 1 }) => {
  const trail = createTrail({ length, life });
  trail.setColors('#ff6a36', '#fff0dc');
  const nozzle = new THREE.Vector3();
  const camera = new THREE.Vector3(0, 0.6, 2.4);
  let t = 0;
  const reaches = [];
  for (const dt of dts) {
    t += dt;
    nozzle.z -= speed * dt;
    camera.z -= speed * dt;
    trail.update(dt, t, nozzle, 1, camera, stretch);
    reaches.push(reachOf(trail, nozzle));
  }
  trail.dispose();
  return reaches;
};

describe('an engine’s plume', () => {
  it('holds one flame’s length at the galaxy’s boost, whatever the frame rate does', () => {
    // 120 fps, then a few uneven frames: a sample every other frame or so,
    // each further back than the flame is long
    const dts = [...Array(60).fill(1 / 120), ...Array(30).fill(0).map((_, i) => (i % 3 ? 1 / 120 : 1 / 50))];
    const reaches = fly({ speed: 120, dts, length: 0.3, stretch: 2 }).slice(20);
    for (const r of reaches) expect(r).toBeGreaterThan(0.3 * 2 * 0.9);
    for (const r of reaches) expect(r).toBeLessThanOrEqual(0.3 * 2 + 1e-4);
  });

  it('is as long as it has flown when it’s only just set off', () => {
    const reaches = fly({ speed: 2, dts: Array(6).fill(1 / 60), length: 0.3 });
    const last = reaches.at(-1);
    expect(last).toBeGreaterThan(0.15);
    expect(last).toBeLessThanOrEqual(0.3 + 1e-4);
  });

  it('runs to its full length at cruise, and no further', () => {
    const reaches = fly({ speed: 5.5, dts: Array(90).fill(1 / 60), length: 0.3 }).slice(40);
    for (const r of reaches) {
      expect(r).toBeGreaterThan(0.3 * 0.9);
      expect(r).toBeLessThanOrEqual(0.3 + 1e-4);
    }
  });
});

// Flying ships supply the stern in the same space as the nozzle. The hot end
// follows the engine even when a manoeuvre carries the hull across its path.
const sectionAt = (mesh, i) => {
  const pos = mesh.geometry.attributes.position;
  return new THREE.Vector3().fromBufferAttribute(pos, 2 * i).add(new THREE.Vector3().fromBufferAttribute(pos, 2 * i + 1)).multiplyScalar(0.5).add(mesh.position);
};

describe('a plume with a stern direction', () => {
  it('extends from a stationary engine under thrust, even when looking along a vertical jet', () => {
    const trail = createTrail({ length: 0.3 });
    const [mesh] = trail.mesh.children;
    const nozzle = new THREE.Vector3(10, 20, 30);
    const aft = new THREE.Vector3(0, 1, 0);
    const eye = nozzle.clone().addScaledVector(aft, 3);
    for (let i = 0; i < 100; i++) trail.update(1 / 60, i / 60, nozzle, 1, eye, 1, aft);
    const tail = mesh.geometry.attributes.position.count / 2 - 1;
    expect(sectionAt(mesh, 0).distanceTo(nozzle)).toBeLessThan(1e-5);
    expect(sectionAt(mesh, tail).sub(nozzle).dot(aft)).toBeCloseTo(0.3, 3);
    const pos = mesh.geometry.attributes.position;
    expect(new THREE.Vector3().fromBufferAttribute(pos, 0).distanceTo(new THREE.Vector3().fromBufferAttribute(pos, 1))).toBeGreaterThan(0.01);
    trail.update(1 / 60, 2, nozzle, 1, nozzle, 1, aft);
    expect(pos.array.every(Number.isFinite)).toBe(true);
    expect(mesh.geometry.attributes.aFade.array.every(Number.isFinite)).toBe(true);
    trail.dispose();
  });

  it('sheds sparks only under boost and keeps them behind the engine at pulse speed', () => {
    const trail = createTrail({ sparks: 24, length: 0.1, cap: { length: 0.2, peak: 1 } });
    const [, sparks] = trail.mesh.children;
    const nozzle = new THREE.Vector3();
    const aft = new THREE.Vector3(1, 1, 0).normalize();
    const eye = new THREE.Vector3();
    const run = (stretch) => {
      for (let i = 0; i < 60; i++) {
        nozzle.z -= 100;
        eye.copy(nozzle).x += 2;
        trail.update(1 / 60, i / 60, nozzle, 1, eye, stretch, aft);
      }
    };
    run(1);
    expect(sparks.visible).toBe(false);
    run(2);
    expect(sparks.visible).toBe(true);
    const { position, aLife } = sparks.geometry.attributes;
    for (let i = 0; i < aLife.count; i++) {
      if (aLife.getX(i) <= 0) continue;
      const offset = sparks.localToWorld(new THREE.Vector3().fromBufferAttribute(position, i)).sub(nozzle);
      expect(offset.dot(aft)).toBeGreaterThan(0);
      expect(offset.length()).toBeLessThanOrEqual(0.2);
    }
    trail.dispose();
  });

  it('keeps the mouth aligned and bends only the tail in a sideways, reversing slide', () => {
    const trail = createTrail({ length: 0.3 });
    const [mesh] = trail.mesh.children;
    const nozzle = new THREE.Vector3(48000, 0, 51000);
    const aft = new THREE.Vector3(0, 0, 1);
    const eye = new THREE.Vector3();
    for (let i = 0; i < 100; i++) {
      nozzle.x += 0.06;
      nozzle.z += 0.06;
      eye.copy(nozzle).y += 2;
      trail.update(1 / 60, i / 60, nozzle, 1, eye, 1, aft);
    }
    const tail = mesh.geometry.attributes.position.count / 2 - 1;
    const root = sectionAt(mesh, 1).sub(nozzle);
    const tip = sectionAt(mesh, tail).sub(nozzle);
    expect(sectionAt(mesh, 0).distanceTo(nozzle)).toBeLessThan(1e-6);
    expect(root.z).toBeGreaterThan(0);
    expect(Math.abs(root.x)).toBeLessThan(root.z * 0.05);
    expect(tip.z).toBeGreaterThan(0.25);
    expect(tip.x).toBeLessThan(-0.01);
    expect(tip.length()).toBeLessThanOrEqual(0.3001);
    trail.dispose();
  });
});
