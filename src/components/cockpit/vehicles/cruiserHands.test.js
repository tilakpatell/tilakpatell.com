import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { gripHand, riderArms } from './cruiserHands';
import { roundedBox, tubeAlong } from '../kit';

const kit = { roundedBox, tubeAlong };
const cel = () => new THREE.MeshBasicMaterial();
const M = { coat: cel(), shirt: cel(), skin: cel() };

// how far each of a hand's points is from the axis of the bar it holds
const fromBar = (mesh, at = mesh.userData.grip, along = new THREE.Vector3(1, 0, 0)) => {
  const pos = mesh.geometry.attributes.position;
  const v = new THREE.Vector3();
  const out = [];
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i).applyMatrix4(mesh.matrix).sub(at);
    out.push(v.addScaledVector(along, -v.dot(along)).length());
  }
  return out;
};

describe('the cruiser’s hands', () => {
  it('closes round the bar it is made for, never into it', () => {
    for (const r of [0.0176, 0.022]) {
      for (const side of ['l', 'r']) {
        const hand = gripHand(cel(), kit, { r, side });
        const d = fromBar(hand);
        // nothing inside the bar, and the fingers on it (some points within a finger's thickness of its skin)
        expect(Math.min(...d), `${side} ${r}`).toBeGreaterThan(r - 1e-4);
        expect(d.filter((x) => x < r + 0.004).length, `${side} ${r}`).toBeGreaterThan(50);
      }
    }
  });

  it('puts a right hand’s thumb on +x and a left’s on −x', () => {
    // (the thumb is what reaches round the back of the bar, toward the wrist)
    const thumb = (side) => {
      const hand = gripHand(cel(), kit, { side });
      const pos = hand.geometry.attributes.position;
      const G = hand.userData.grip;
      let x = 0;
      for (let i = 0; i < pos.count; i++) if (pos.getZ(i) < G.z - 0.012 && pos.getY(i) < G.y) x += pos.getX(i);
      return x;
    };
    expect(thumb('r')).toBeGreaterThan(0);
    expect(thumb('l')).toBeLessThan(0);
  });

  it('grips a bar where it is, square to it, the arm bent to reach it', () => {
    const ship = new THREE.Group();
    const { arms, grip } = riderArms({ ship, M, kit, eye: [-0.36, 1.42, 0.38] });
    const P = new THREE.Vector3(-0.06, 1.05, -0.2);
    const A = new THREE.Vector3(1, 0, 0);
    grip(arms.r, P, A, new THREE.Vector3(0, 1, 0.3), 0.05);
    const h = arms.r.hand;
    h.updateMatrix();
    // the bar's point in the hand lands on P, the hand's own x along the bar
    expect(h.userData.grip.clone().applyMatrix4(h.matrix).distanceTo(P)).toBeLessThan(1e-6);
    expect(Math.abs(new THREE.Vector3(1, 0, 0).applyQuaternion(h.quaternion).dot(A))).toBeCloseTo(1, 6);
    // its back up, not under the bar
    expect(new THREE.Vector3(0, 1, 0).applyQuaternion(h.quaternion).y).toBeGreaterThan(0);
    // and no point of it inside the bar, wherever it's been turned to
    expect(Math.min(...fromBar(h, P, A))).toBeGreaterThan(0.022 - 1e-4);
    // the forearm ends at the wrist, the sleeve the right length
    expect(arms.r.fore.scale.y).toBeCloseTo(arms.r.e.distanceTo(h.position), 6);
    expect(arms.r.fore.scale.y).toBeLessThan(0.31);
  });
});
