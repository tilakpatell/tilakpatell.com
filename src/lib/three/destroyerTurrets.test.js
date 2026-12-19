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
    const house = yaw.getObjectByName('House');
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
  it('takes the mouths the file names (Muzzle_0 …) over the grid laid on the barrels’ box', () => {
    const file = gun();
    const barrels = file.getObjectByName('Barrels');
    // eight named mouths in the barrels' own frame, given out of order: they are taken by their numbers
    const named = Array.from({ length: 8 }, (_, i) => [((i % 4) - 1.5) * 0.1, i < 4 ? 0.06 : -0.06, -0.3]);
    for (const i of [3, 0, 7, 1, 2, 6, 4, 5]) {
      const m = new THREE.Object3D();
      m.name = `Muzzle_${i}`;
      m.position.fromArray(named[i]);
      barrels.add(m);
    }
    const root = hull();
    mountTurrets(root, file);
    const m = turretAt(root, 'port-1');
    const at = (i) => new THREE.Vector3().fromArray(named[i]).add(barrels.position);
    expect(m.userData.gun.mouth.map((v) => v.toArray().map((x) => Math.round(x * 1e6) / 1e6))).toEqual(named.map((_, i) => at(i).toArray().map((x) => Math.round(x * 1e6) / 1e6)));
    // and a bolt leaves the named mouth, wherever the gun is laid
    const k = TURRET.span / 1.4;
    const [hx, hy, hz] = HARDPOINTS['port-1'];
    const a = muzzleOf(m, 5);
    expect(a.x).toBeCloseTo(hx + at(5).x * k, 6);
    expect(a.y).toBeCloseTo(hy + at(5).y * k, 6);
    expect(a.z).toBeCloseTo(hz + at(5).z * k, 6);
  });
  it('mounts the served house as a file in metres that names its parts and eight mouths', async () => {
    const { readGltf, boundsOf } = await import('../../../scripts/scale/glb.mjs');
    for (const level of ['ultra', 'low']) {
      const file = `public${turretFile(level)}`;
      const json = readGltf(file);
      const names = json.nodes.map((n) => n.name);
      for (const part of ['Turret', 'House', 'Barrels']) expect(names, file).toContain(part);
      expect(names.filter((n) => /^Muzzle_\d$/.test(n)).sort(), file).toEqual(Array.from({ length: 8 }, (_, i) => `Muzzle_${i}`));
      // (no node scaled: the file is in metres with its transforms applied)
      expect(json.nodes.every((n) => !n.scale || n.scale.every((x) => x === 1)), file).toBe(true);
      // the house and its barrels ahead of it: a little over 26 m long with them, under the 30 m drum across
      const [x, , z] = boundsOf(json).size;
      expect(x, file).toBeLessThan(TURRET.span);
      expect(z, file).toBeGreaterThan(TURRET.span);
    }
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
      // the file's own top node: its Turret with a House and its Barrels and their eight mouths, the pitch axis as
      // `pitchAt` (never `pivot`, which the shared loader takes for its own use and moves the parts by)
      const bytes = readFileSync(f);
      const json = JSON.parse(bytes.subarray(20, 20 + bytes.readUInt32LE(12)).toString('utf8'));
      const top = json.nodes.find((n) => n.name === 'Imperial turbolaser');
      expect(top.extras.pitchAt).toHaveLength(3);
      expect(top.extras.pivot).toBeUndefined();
      expect(json.nodes.map((n) => n.name).sort()).toEqual(['Barrels', 'House', 'Imperial turbolaser', ...Array.from({ length: 8 }, (_, i) => `Muzzle_${i}`), 'Turret']);
    }
  });
  it('leaves the hull as it was when the file will not load', async () => {
    const root = hull();
    expect(await loadTurrets(root, 'ultra', async () => null)).toBe(0);
    expect(await loadTurrets(root, 'ultra', async () => { throw new Error('no'); })).toBe(0);
    expect(root.children).toHaveLength(1);
  });
  it('chars and droops a knocked-out gun house, restores it on repair, and re-binds cloned hull templates independently', async () => {
    const { setTurretOut } = await import('./destroyerTurrets');
    const root = hull();
    mountTurrets(root, gun());
    const clone = root.clone(true);
    const mA = turretAt(root, 'port-1');
    const mB = turretAt(clone, 'port-1');
    aimTurret(mA, 0.4, 0.6);
    aimTurret(mB, -0.5, 0.2);
    expect(mA.getObjectByName('Turret yaw').rotation.y).toBeCloseTo(0.4, 6);
    expect(mB.getObjectByName('Turret yaw').rotation.y).toBeCloseTo(-0.5, 6);
    const houseB = mB.getObjectByName('House');
    const origMat = houseB.material;
    expect(setTurretOut(mB, true)).toBe(true);
    expect(houseB.material).not.toBe(origMat);
    expect(houseB.material.color.r).toBeCloseTo(0.18, 6);
    expect(mB.getObjectByName('Turret pitch').rotation.x).toBe(TURRET.pitch[0]);
    // template A stays bright and elevated
    expect(mA.getObjectByName('House').material.color.r).toBeCloseTo(1, 6);
    expect(mA.getObjectByName('Turret pitch').rotation.x).toBeCloseTo(0.6, 6);
    // repaired: original material comes back
    expect(setTurretOut(mB, false)).toBe(true);
    expect(houseB.material).toBe(origMat);
  });
  it('is copied without writing its objects out: a copy keeps the gun’s numbers and finds its own parts', () => {
    // (Object3D.copy takes userData through JSON: the house's objects, with their maps, written out whole at every
    // mount of every copy, held /galaxy/endor's page for minutes on Ultra's 4,096 maps)
    const root = hull();
    mountTurrets(root, gun());
    const m = turretAt(root, 'port-2');
    m.getObjectByName('House').material.map = new THREE.Texture();
    const sold = [THREE.Object3D, THREE.Material, THREE.Texture].map((C) => [C.prototype, C.prototype.toJSON]);
    let written = 0;
    for (const [p] of sold) p.toJSON = () => (written++, {});
    let copy;
    try {
      copy = root.clone(true);
    } finally {
      for (const [p, f] of sold) p.toJSON = f;
    }
    expect(written).toBe(0);
    const c = turretAt(copy, 'port-2');
    expect(c.userData.gun.yaw).toBeUndefined();
    expect(c.userData.gun.metre).toBe(m.userData.gun.metre);
    expect(c.userData.gun.mouth).toHaveLength(m.userData.gun.mouth.length);
    expect(aimTurret(c, 0.3, 0.1)).toEqual([0.3, 0.1]);
    expect(c.getObjectByName('Turret yaw').rotation.y).toBe(0.3);
    expect(m.getObjectByName('Turret yaw').rotation.y).toBe(0);
    const home = c.userData.gun.barrels.position.clone();
    recoilTurret(c, 1);
    expect(c.userData.gun.barrels.position.z - home.z).toBeCloseTo(TURRET.recoil * c.userData.gun.metre, 6);
  });
});
