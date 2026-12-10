import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { buildDriver } from './rvDriver';
import { GRIP, handGeometry } from './rvHands';

// the RV’s wheel as rv.js makes it: its hub, its tilt, its rim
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

// how far a point (in the wheel’s turning space) is from the rim’s core
const offRim = (p) => Math.hypot(Math.hypot(p.x, p.y) - R, p.z);

// the vertices of a skinned mesh (every `step`th) where they’re drawn, in
// its parent’s space (the arms’: the cab’s; the hands’: the wheel’s turning space)
function skinned(mesh, step = 3) {
  mesh.updateMatrixWorld(true);
  mesh.skeleton.update();
  const out = [];
  const p = mesh.geometry.attributes.position;
  for (let i = 0; i < p.count; i += step) out.push(mesh.getVertexPosition(i, new THREE.Vector3()).applyMatrix4(mesh.matrix));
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
    // (both hands one mesh, one draw: the left on bone 0, the right on bone 1)
    const hands = spin.children.filter((o) => o.isMesh);
    expect(hands).toHaveLength(1);
    expect(hands[0].isSkinnedMesh).toBe(true);
    expect(hands[0].morphTargetInfluences).toHaveLength(3);
    for (const turn of [-0.7, 0, 0.7]) {
      spin.rotation.z = turn;
      driver.update(1 / 60, 1, { grip: 1 });
      spin.updateMatrixWorld(true);
      const pts = skinned(hands[0], 1);
      expect(pts.every((p) => Number.isFinite(p.x + p.y + p.z))).toBe(true);
      // (the palm rests on it: a millimetre or two into its soft side at most)
      expect(Math.min(...pts.map(offRim))).toBeGreaterThan(GRIP.r - 0.003);
      // and each hand is at the rim, not off in the air
      for (const [k, bone] of hands[0].skeleton.bones.entries()) {
        const grip = GRIP.at.clone();
        if (k === 0) grip.x = -grip.x;
        expect(offRim(grip.applyMatrix4(bone.matrix))).toBeLessThan(0.002);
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
      // each forearm’s bone reaches its hand’s wrist
      for (const [k, h] of spin.children.find((o) => o.isSkinnedMesh).skeleton.bones.entries()) {
        const wrist = new THREE.Vector3().applyMatrix4(h.matrixWorld);
        const fore = arms.skeleton.bones[k * 3 + 1];
        const end = new THREE.Vector3(0, driver.len.b, 0).applyMatrix4(fore.matrixWorld);
        expect(end.distanceTo(wrist)).toBeLessThan(0.002);
      }
    }
  });
});
