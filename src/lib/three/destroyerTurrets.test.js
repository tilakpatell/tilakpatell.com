import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { HARDPOINTS, HEAVY_BATTERIES, TURRET, aimTurret, muzzleOf, loadTurrets, mountTurrets, recoilTurret, turretAt, turretFile } from './destroyerTurrets';

// The gun house as its file has it: a house and its barrels along −Z, the barrels' pitch axis in the top node's extras.
function gun() {
  const scene = new THREE.Group();
  const top = new THREE.Group();
  top.name = 'Imperial_turbolaser';
  top.userData.pitchAt = [0, 0.34, -0.55];
  const house = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.7, 1.4), new THREE.MeshStandardMaterial());
  house.name = 'House';
  house.position.y = 0.35;
  const barrels = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.2, 0.4), new THREE.MeshStandardMaterial());
  barrels.name = 'Barrels';
  barrels.position.set(0, 0.34, -0.75);
  top.add(house, barrels);
  scene.add(top);
  return scene;
}
const hull = () => {
  const root = new THREE.Group();
  root.add(new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial({ name: 'Painted alloy' })));
  return root;
};

describe('the hull’s eight heavy turrets', () => {
  it('has a mount at the top of each of the owner’s stacks, port and starboard mirrored, bow to stern', () => {
    expect(Object.keys(HARDPOINTS)).toEqual(['port-1', 'starboard-1', 'port-2', 'starboard-2', 'port-3', 'starboard-3', 'port-4', 'starboard-4']);
    expect(HARDPOINTS['port-1']).toEqual([-207, 59.4, 162]);
    for (let i = 1; i <= 4; i++) {
      const [x, y, z] = HARDPOINTS[`port-${i}`];
      expect(HARDPOINTS[`starboard-${i}`]).toEqual([-x, y, z]);
    }
    const root = hull();
    const m = turretAt(root, 'starboard-3');
    expect(m.position.toArray()).toEqual([211, 65, 256]);
    expect(turretAt(root, 'starboard-3')).toBe(m);
    expect(turretAt(root, 'ion-1')).toBeNull();
    expect(turretAt(root, 'constructor')).toBeNull();
  });
  it('sets a gun house on every one, once, and touches nothing of the hull’s', () => {
    const root = hull();
    const before = root.children[0];
    expect(mountTurrets(root, gun())).toBe(8);
    expect(mountTurrets(root, gun())).toBe(0);
    expect(root.children[0]).toBe(before);
    expect(root.children).toHaveLength(9);
    const m = turretAt(root, 'port-2');
    const { yaw, pitch, barrels } = m.userData.gun;
    // 26 m across its flats, inside his 30 m top drum
    root.updateMatrixWorld(true);
    const house = yaw.children.find((o) => o.name === 'House');
    expect(new THREE.Box3().setFromObject(house).getSize(new THREE.Vector3()).x).toBeCloseTo(TURRET.span, 6);
    expect(TURRET.span).toBeLessThan(30);
    // the barrels hang on the pitch axis where the file put them
    expect(pitch.position.toArray()).toEqual([0, 0.34, -0.55]);
    expect(barrels.getWorldPosition(new THREE.Vector3()).z).toBeLessThan(m.position.z);
    for (const o of [house, barrels]) expect(o.castShadow && o.receiveShadow).toBe(true);
  });
  it('mounts nothing from a file without a house and barrels', () => {
    expect(mountTurrets(hull(), new THREE.Group())).toBe(0);
    expect(mountTurrets(null, gun())).toBe(0);
  });
  it('turns the house and pitches the barrels within their stops', () => {
    const root = hull();
    mountTurrets(root, gun());
    const m = turretAt(root, 'port-1');
    expect(aimTurret(m, 1.2, 0.4)).toEqual([1.2, 0.4]);
    expect(m.userData.gun.yaw.rotation.y).toBe(1.2);
    expect(m.userData.gun.pitch.rotation.x).toBe(0.4);
    expect(aimTurret(m, 0, 3)[1]).toBe(TURRET.pitch[1]);
    expect(aimTurret(m, 0, -3)[1]).toBe(TURRET.pitch[0]);
    expect(aimTurret(m, NaN, 0)).toBeNull();
    expect(aimTurret(new THREE.Group(), 0, 0)).toBeNull();
    // raised barrels lift their muzzles
    aimTurret(m, 0, 0);
    root.updateMatrixWorld(true);
    const level = m.userData.gun.barrels.getWorldPosition(new THREE.Vector3()).y;
    aimTurret(m, 0, 0.8);
    root.updateMatrixWorld(true);
    expect(m.userData.gun.barrels.getWorldPosition(new THREE.Vector3()).y).toBeGreaterThan(level);
  });
  it('runs the barrels back by the recoil in metres, and home again', () => {
    const root = hull();
    mountTurrets(root, gun());
    const m = turretAt(root, 'starboard-4');
    root.updateMatrixWorld(true);
    const home = m.userData.gun.barrels.getWorldPosition(new THREE.Vector3());
    expect(recoilTurret(m, 1)).toBe(true);
    root.updateMatrixWorld(true);
    const back = m.userData.gun.barrels.getWorldPosition(new THREE.Vector3());
    expect(back.z - home.z).toBeCloseTo(TURRET.recoil, 6);
    recoilTurret(m, 5);
    root.updateMatrixWorld(true);
    expect(m.userData.gun.barrels.getWorldPosition(new THREE.Vector3()).z - home.z).toBeCloseTo(TURRET.recoil, 6);
    recoilTurret(m, 0);
    root.updateMatrixWorld(true);
    expect(m.userData.gun.barrels.getWorldPosition(new THREE.Vector3()).distanceTo(home)).toBeLessThan(1e-9);
    expect(recoilTurret(new THREE.Group(), 1)).toBe(false);
  });
  it('gives a bolt the mouth of a barrel to leave from, as the gun is laid', () => {
    const root = hull();
    mountTurrets(root, gun());
    const m = turretAt(root, 'starboard-1');
    const [hx, hy, hz] = HARDPOINTS['starboard-1'];
    const k = TURRET.span / 1.4;
    // at rest, laid to the bow: ahead of the house, above the drum; eight mouths, two rows of four about the middle
    const a = muzzleOf(m, 0);
    const b = muzzleOf(m, 3);
    expect(a.z).toBeCloseTo(hz - 0.95 * k, 6);
    expect(a.y).toBeCloseTo(hy + (0.34 + 0.05) * k, 6);
    expect(muzzleOf(m, 4).y).toBeCloseTo(hy + (0.34 - 0.05) * k, 6);
    expect((a.x + b.x) / 2).toBeCloseTo(hx, 6);
    expect(b.x - a.x).toBeCloseTo(3 * 0.125 * k, 6);
    expect(muzzleOf(m, 8).distanceTo(a)).toBeLessThan(1e-9); // (taken round)
    expect(m.userData.gun.mouth).toHaveLength(8);
    // laid to starboard, the mouths are outboard of the mount
    aimTurret(m, -Math.PI / 2, 0);
    expect(muzzleOf(m, 0).x).toBeGreaterThan(hx + 10);
    expect(muzzleOf(m, 0).z).toBeCloseTo(hz + (a.x - hx), 4);
    // raised, higher; run back in recoil, nearer the house
    aimTurret(m, 0, 0.7);
    expect(muzzleOf(m, 0).y).toBeGreaterThan(a.y);
    aimTurret(m, 0, 0);
    recoilTurret(m, 1);
    expect(muzzleOf(m, 0).z - a.z).toBeCloseTo(TURRET.recoil, 6);
    expect(muzzleOf(new THREE.Group(), 0)).toBeNull();
  });
  it('tables the hull’s own eight heavy batteries for the capital rules: each at its turret, over its own beam', () => {
    expect(HEAVY_BATTERIES).toHaveLength(8);
    for (const b of HEAVY_BATTERIES) {
      expect(b.kind).toBe('heavy');
      expect(b.at).toEqual(HARDPOINTS[b.id]);
      expect(b.facing).toBe(b.id.startsWith('starboard') ? Math.PI / 2 : -Math.PI / 2);
      expect(b.arc.up).toBe(TURRET.pitch[1]);
      expect(b.arc.down).toBeGreaterThan(0);
    }
  });
  it('serves the lighter cut on Low and Mid, both files there and within their weight', () => {
    expect(turretFile('ultra')).toBe('/models/imperial/turrets/turbolaser.glb');
    expect(turretFile('high')).toBe(turretFile('ultra'));
    expect(turretFile('mid')).toBe('/models/imperial/turrets/turbolaser.lo.glb');
    expect(turretFile('low')).toBe(turretFile('mid'));
    for (const [level, most] of [['ultra', 2.5e6], ['low', 4e5]]) {
      const f = new URL(`../../../public${turretFile(level)}`, import.meta.url);
      expect(existsSync(f), turretFile(level)).toBe(true);
      expect(statSync(f).size).toBeLessThan(most);
      // the file's own top node: a House and its Barrels, the pitch axis as `pitchAt` (never `pivot`, which the shared
      // loader takes for its own use and moves the parts by)
      const bytes = readFileSync(f);
      const json = JSON.parse(bytes.subarray(20, 20 + bytes.readUInt32LE(12)).toString('utf8'));
      const top = json.nodes.find((n) => n.name === 'Imperial turbolaser');
      expect(top.extras.pitchAt).toHaveLength(3);
      expect(top.extras.pivot).toBeUndefined();
      expect(json.nodes.map((n) => n.name).sort()).toEqual(['Barrels', 'House', 'Imperial turbolaser']);
    }
  });
  it('leaves the hull as it was when the file will not load', async () => {
    const root = hull();
    expect(await loadTurrets(root, 'ultra', async () => null)).toBe(0);
    expect(await loadTurrets(root, 'ultra', async () => { throw new Error('no'); })).toBe(0);
    expect(root.children).toHaveLength(1);
  });
});
