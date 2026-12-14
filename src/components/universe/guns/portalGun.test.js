import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { PORTAL_GUN, buildPortalGun } from './portalGun';
import { GUNS, buildGun } from '../gunplay';

const build = (level = 'high') => {
  const owned = [];
  const g = buildPortalGun(new THREE.Group(), owned, { level });
  g.updateMatrixWorld(true);
  return { g, owned };
};
const tris = (g) => {
  let n = 0;
  g.traverse((o) => o.isMesh && (n += (o.geometry.index?.count ?? o.geometry.attributes.position.count) / 3));
  return n;
};
const meshes = (g) => {
  let n = 0;
  g.traverse((o) => o.isMesh && n++);
  return n;
};

describe('Rick’s portal gun, modelled', () => {
  it('keeps the frame every gun in the hand is built in', () => {
    const { g } = build();
    // (the muzzle where the old one's was, so the aim, the flash and the view out of their eyes hold)
    expect(g.getObjectByName('muzzle').position.toArray()).toEqual(PORTAL_GUN.muzzle);
    expect(PORTAL_GUN.muzzle).toEqual([0, 0.045, 0.172]);
    // (the grip a mesh of its own, where the fingers close)
    const grip = g.getObjectByName('grip');
    expect(grip.isMesh).toBe(true);
    expect(grip.position.toArray()).toEqual(PORTAL_GUN.grip.at);
    // (metres: a hand's size, its muzzle the furthest thing forward but the prongs' tips)
    const box = new THREE.Box3().setFromObject(g);
    const size = box.getSize(new THREE.Vector3());
    expect(size.z).toBeGreaterThan(0.18);
    expect(size.z).toBeLessThan(0.26);
    expect(size.y).toBeGreaterThan(0.18);
    expect(size.y).toBeLessThan(0.26);
    expect(size.x).toBeLessThan(0.08);
    expect(box.max.z).toBeGreaterThan(PORTAL_GUN.muzzle[2] - 0.01);
  });

  it('has its parts: the tube and its fluid, the display, the dial, the lens, the label', () => {
    const { g } = build();
    for (const name of ['tube', 'fluid', 'display', 'dial', 'lens', 'label', 'light0', 'light1', 'light2']) expect(g.getObjectByName(name), name).toBeTruthy();
    // (the tube stands on the housing's top, the fluid inside it)
    const top = PORTAL_GUN.body.at[1] + PORTAL_GUN.body.size[1] / 2;
    const tube = new THREE.Box3().setFromObject(g.getObjectByName('tube'));
    const fluid = new THREE.Box3().setFromObject(g.getObjectByName('fluid'));
    expect(tube.min.y).toBeGreaterThan(top);
    expect(tube.containsBox(fluid)).toBe(true);
    // (the display faces back and up, toward whoever holds it; the lens is at the front)
    const facing = new THREE.Vector3(0, 0, 1).transformDirection(g.getObjectByName('display').matrixWorld);
    expect(facing.z).toBeLessThan(-0.5);
    expect(facing.y).toBeGreaterThan(0.5);
    expect(g.getObjectByName('lens').position.z).toBeGreaterThan(PORTAL_GUN.body.at[2] + PORTAL_GUN.body.size[2] / 2);
  });

  it('is finer where the device is, and draws in a few calls at every level', () => {
    const low = build('low').g;
    const high = build('high').g;
    const ultra = build('ultra').g;
    expect(tris(low)).toBeLessThan(tris(high));
    expect(tris(high)).toBeLessThan(tris(ultra));
    expect(tris(high)).toBeGreaterThan(20000); // (modelled, not boxed: the old one was under 400)
    // (merged by material: the same handful of meshes whatever the level)
    expect(meshes(low)).toBe(meshes(ultra));
    expect(meshes(high)).toBeLessThanOrEqual(22);
  });

  it('moves by itself, and flares at a shot', () => {
    const { g } = build();
    const gun = g.userData.portalGun;
    const lens = g.getObjectByName('lens').material;
    const dial = g.getObjectByName('dial');
    gun.step();
    const calm = lens.emissiveIntensity;
    gun.fire();
    gun.step();
    expect(lens.emissiveIntensity).toBeGreaterThan(calm + 3);
    expect(gun.state.flare).toBeGreaterThan(0.9);
    // (and settles, the dial turned on)
    const turned = dial.rotation.z;
    gun.state.last -= 0.1;
    gun.step();
    expect(dial.rotation.z).toBeGreaterThan(turned);
    gun.state.flare = 0;
    gun.harvest(true);
    gun.step();
    expect(lens.emissiveIntensity).toBeGreaterThan(calm + 0.8);
    gun.harvest(false);
    expect(gun.state.harvest).toBe(false);
  });

  it('turns its digits and its label back where it’s drawn mirrored', () => {
    const { g } = build('low');
    g.userData.portalGun.step();
    expect(g.getObjectByName('display').scale.x).toBe(1);
    g.scale.x = -1;
    g.updateMatrixWorld(true);
    g.userData.portalGun.step();
    expect(g.getObjectByName('display').scale.x).toBe(-1);
    expect(g.getObjectByName('label').scale.x).toBe(-1);
  });

  it('gives back everything it made, to be freed', () => {
    const { g, owned } = build('low');
    const made = new Set();
    g.traverse((o) => {
      if (!o.isMesh) return;
      made.add(o.geometry);
      made.add(o.material);
    });
    for (const o of made) expect(owned.includes(o)).toBe(true);
    for (const o of owned) expect(typeof o.dispose).toBe('function');
  });

  it('is the gun the map’s landings and the flight’s walk carry', () => {
    const owned = [];
    const g = buildGun('portal', owned);
    expect(g.name).toBe('gun:portal');
    expect(g.userData.portalGun).toBeTruthy();
    expect(g.getObjectByName('muzzle')).toBeTruthy();
    expect(GUNS.portal.hands).toBe(1);
  });
});
