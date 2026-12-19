import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { TURRET, mountTurrets, turretAt } from '../../lib/three/destroyerTurrets';
import { hullAnglesFor, syncBattleTurrets } from './battleTurrets';

function fakeGun() {
  const scene = new THREE.Group();
  const top = new THREE.Group();
  top.name = 'Imperial_turbolaser';
  top.userData.pitchAt = [0, 0.34, -0.55];
  const house = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.7, 1.4), new THREE.MeshStandardMaterial());
  house.name = 'House';
  const barrels = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.2, 0.4), new THREE.MeshStandardMaterial());
  barrels.name = 'Barrels';
  barrels.position.set(0, 0.34, -0.75);
  top.add(house, barrels);
  scene.add(top);
  return scene;
}

function fittedDestroyer(size = 40) {
  const root = new THREE.Group();
  root.add(new THREE.Mesh(new THREE.BoxGeometry(900, 300, 1600), new THREE.MeshStandardMaterial()));
  mountTurrets(root, fakeGun());
  const turn = new THREE.Group();
  turn.rotation.y = Math.PI;
  turn.add(root);
  const holder = new THREE.Group();
  holder.add(turn);
  holder.scale.setScalar(size / 1600);
  return { holder, root };
}

describe('battleTurrets', () => {
  it('converts battle-frame directions into Destroyer hull yaw and pitch angles', () => {
    const cap = { fwd: { x: 0, y: 0, z: 1 }, up: { x: 0, y: 1, z: 0 }, right: { x: 1, y: 0, z: 0 } };
    expect(hullAnglesFor(cap, { x: 0, y: 0, z: 1 })).toEqual([0, 0]);
    expect(hullAnglesFor(cap, { x: 1, y: 0, z: 0 })[0]).toBeCloseTo(Math.PI / 2, 6);
    expect(hullAnglesFor(cap, { x: -1, y: 0, z: 0 })[0]).toBeCloseTo(-Math.PI / 2, 6);
    expect(hullAnglesFor(cap, { x: 0, y: 1, z: 1 })[1]).toBeCloseTo(Math.PI / 4, 6);
  });

  it('slews live octuple turrets, recoils & cycles barrels on shots, updates tu.at to the barrel mouth, and chars knocked-out houses', () => {
    const parent = new THREE.Group();
    const { holder, root } = fittedDestroyer(40);
    parent.add(holder);
    const cap = {
      kind: 'destroyer',
      fwd: { x: 0, y: 0, z: 1 },
      up: { x: 0, y: 1, z: 0 },
      right: { x: 1, y: 0, z: 0 },
      turrets: Array.from({ length: 8 }, (_, i) => ({
        slot: i,
        alive: true,
        fired: 0,
        dir: { x: i % 2 === 0 ? 1 : -1, y: 0.2, z: 0 },
        at: { x: 0, y: 0, z: 0 },
      })),
    };
    expect(syncBattleTurrets(cap, holder, parent, 0.016)).toBe(8);
    const port1 = turretAt(root, 'port-1');
    expect(port1.getObjectByName('Turret yaw').rotation.y).toBeCloseTo(Math.PI / 2, 6);
    expect(cap.turrets[0].at.x).toBeGreaterThan(5);
    const beforeMouth = { ...cap.turrets[0].at };
    // fire a shot: barrels kick back and cycle to barrel 1
    cap.turrets[0].fired = 1;
    syncBattleTurrets(cap, holder, parent, 0.016);
    expect(port1.getObjectByName('Turret pitch').children[0].position.z).toBeGreaterThan(-0.75);
    expect(cap.turrets[0].at.z).not.toBeCloseTo(beforeMouth.z, 5);
    // knock out port-1: gun house chars dark and barrels droop to minimum pitch
    cap.turrets[0].alive = false;
    syncBattleTurrets(cap, holder, parent, 0.016);
    expect(port1.getObjectByName('House').material.color.r).toBeCloseTo(0.18, 6);
    expect(port1.getObjectByName('Turret pitch').rotation.x).toBe(TURRET.pitch[0]);
  });
});
