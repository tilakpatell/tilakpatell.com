import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { buildDriver } from './rvDriver';
import { GRIP, handGeometry } from './rvHands';

// the RV's wheel as rv.js makes it: its hub, its tilt, its rim
const AT = [-0.6, 0.8, -0.36];
const TILT = 0.73;
const R = 0.225;
const rng = (seed) => {
  let s = seed;
  return () => ((s = (s * 16807) % 2147483647) / 2147483647);
};

function rig() {
  const inside = new THREE.Group();
  const wheel = new THREE.Group();
  wheel.position.set(...AT);
  wheel.rotation.x = -TILT;
  inside.add(wheel);
  const spin = new THREE.Group();
  wheel.add(spin);
  const shifter = new THREE.Group();
  shifter.position.set(0.055, 0.02, -0.125);
  wheel.add(shifter);
  const knob = new THREE.Mesh(new THREE.SphereGeometry(0.016));
  knob.position.set(0.215, 0.028, 0.054);
  shifter.add(knob);
  const driver = buildDriver({ inside, wheel, spin, wheelR: R, shifter, knob, std: (o) => new THREE.MeshStandardMaterial(o), painted: () => new THREE.Texture(), rng });
  return { inside, wheel, spin, shifter, driver };
}

// how far a point (in the wheel's turning space) is from the rim's core
const offRim = (p) => Math.hypot(Math.hypot(p.x, p.y) - R, p.z);

// every vertex of the skinned arms where it's drawn, in the cab's space
function skinned(mesh) {
  mesh.updateMatrixWorld(true);
  mesh.skeleton.update();
  const out = [];
  const p = mesh.geometry.attributes.position;
  for (let i = 0; i < p.count; i += 3) out.push(mesh.getVertexPosition(i, new THREE.Vector3()).applyMatrix4(mesh.matrixWorld));
  return out;
}

describe('the RV’s driver', () => {
  it('builds both hands the same way round, with a squeeze and a tap, and nothing not a number', () => {
    for (const left of [false, true]) {
      const g = handGeometry({ left });
      expect(g.morphAttributes.position).toHaveLength(2);
      expect(g.morphAttributes.position[0].count).toBe(g.attributes.position.count);
      expect([...g.attributes.position.array].every(Number.isFinite)).toBe(true);
      expect([...g.morphAttributes.position[0].array].every(Number.isFinite)).toBe(true);
    }
  });

  it('closes each hand round the rim, its fingers never in it, wherever the wheel turns', () => {
    const { spin, driver } = rig();
    const hands = spin.children.filter((o) => o.isMesh);
    expect(hands).toHaveLength(2);
    for (const turn of [-0.7, 0, 0.7]) {
      spin.rotation.z = turn;
      driver.update(1 / 60, 1, { grip: 1 });
      for (const h of hands) {
        const p = h.geometry.attributes.position;
        const v = new THREE.Vector3();
        let near = Infinity;
        for (let i = 0; i < p.count; i++) near = Math.min(near, offRim(v.fromBufferAttribute(p, i).applyMatrix4(h.matrix)));
        // (the palm rests on it: a millimetre or two into its soft side at most)
        expect(near).toBeGreaterThan(GRIP.r - 0.003);
        // and the hand is at the rim, not off in the air
        const grip = GRIP.at.clone();
        if (h === hands[0]) grip.x = -grip.x;
        expect(offRim(grip.applyMatrix4(h.matrix))).toBeLessThan(0.002);
      }
    }
  });

  it('ends each sleeve at its wrist, the arms clear of the rim, as the wheel turns', () => {
    const { inside, spin, driver } = rig();
    const arms = inside.children.find((o) => o.isSkinnedMesh);
    for (const turn of [-0.7, -0.3, 0, 0.3, 0.7]) {
      spin.rotation.z = turn;
      driver.update(1 / 60, 2, {});
      inside.updateMatrixWorld(true);
      const toSpin = spin.matrixWorld.clone().invert();
      const pts = skinned(arms);
      expect(pts.every((p) => Number.isFinite(p.x + p.y + p.z))).toBe(true);
      // (the sleeves well off the rim: none of the arm passes through the wheel)
      let near = Infinity;
      for (const p of pts) near = Math.min(near, offRim(p.clone().applyMatrix4(toSpin)));
      expect(near).toBeGreaterThan(GRIP.r + 0.004);
      // each forearm's bone reaches its hand's wrist
      for (const [k, h] of spin.children.filter((o) => o.isMesh).entries()) {
        const wrist = new THREE.Vector3().applyMatrix4(h.matrixWorld);
        const fore = arms.skeleton.bones[k * 3 + 1];
        const end = new THREE.Vector3(0, driver.len.b, 0).applyMatrix4(fore.matrixWorld);
        expect(end.distanceTo(wrist)).toBeLessThan(0.002);
      }
    }
  });
});
