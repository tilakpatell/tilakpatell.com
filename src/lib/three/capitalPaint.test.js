import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { paintCapital } from './capitalPaint';
import { dressShip } from './shipLook';

function part(name, params = {}, geometry = new THREE.BoxGeometry()) {
  return new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ name, ...params }));
}

describe('the galaxy’s capital ships', () => {
  it('follows the Venator’s separate stripe mesh and preserves a supplied map', () => {
    const map = new THREE.Texture();
    const sheet = part('M_VenatorStarDestroyer_Hull_01_lods');
    const stripe = part('red', { map });
    const bridge = part('M_VenatorStarDestroyer_ControlTower_01');
    const glass = part('VenatorStarDestroyer_Window_M_lods', { color: 0x374153 });
    const root = new THREE.Group().add(sheet, stripe, bridge, glass);
    paintCapital(root, 'venator');
    expect(stripe.material.color.r).toBeGreaterThan(4 * stripe.material.color.g);
    expect(stripe.material.map).toBe(map);
    for (const o of [sheet, stripe, bridge]) {
      expect(o.material.userData.plate).toBe(true);
      expect(o.material.metalness).toBeGreaterThan(0);
      expect(o.material.roughness).toBeGreaterThan(0);
    }
    expect(glass.material.color.getHex()).toBe(0x374153);
    expect(glass.material.userData.plate).toBeUndefined();
    expect(sheet.material.color.getHex()).not.toBe(0xffffff);
  });

  it('keeps the MC80’s panel map and gives its portholes their own light', () => {
    const map = new THREE.Texture();
    const sheet = part('MC_80_Met', { map, metalness: 0 });
    const ports = part('MC_80_light_Met', { map });
    const root = new THREE.Group().add(sheet, ports);
    dressShip(paintCapital(root, 'moncal'));
    expect(sheet.material.map).toBe(map);
    expect(sheet.material.userData.plate).toBe(true);
    expect(sheet.material.color.r).toBeLessThan(sheet.material.color.b);
    expect(sheet.material.metalness).toBeGreaterThan(0);
    expect(ports.material.emissive.getHex()).not.toBe(0);
    expect(ports.material.userData.plate).toBeUndefined();
  });

  it('puts the glow in the recess, keeps the casings in shadow and preserves the cache', () => {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 40, 0, 0, 0, 10, 0, 0, 0, 130, 12, 0, 130, 0, 12, 130], 3));
    const drive = part('M_VenatorStarDestroyer_Engine_01_lods', { map: new THREE.Texture() }, geometry);
    drive.position.set(57.8, -22.9, -522);
    const sister = drive.clone();
    const root = new THREE.Group().add(drive, sister);
    dressShip(paintCapital(root, 'venator'));
    const uv = drive.geometry.attributes.uv2;
    expect(uv.getX(0)).toBeCloseTo(0.5);
    expect(uv.getY(0)).toBeCloseTo(0.5);
    expect(uv.getX(1)).toBeGreaterThan(1);
    expect(uv.getX(3)).not.toBeCloseTo(0.5);
    expect(geometry.attributes.uv2).toBeUndefined();
    expect(sister.geometry.attributes.uv2.getX(0)).toBeCloseTo(0.5);
    expect(drive.material.emissiveMap.channel).toBe(2);
    expect(drive.material.emissiveMap.image.data[0]).toBe(0);
    expect(drive.castShadow && drive.receiveShadow).toBe(true);
  });

  it('gives only the dorsal spine a red tint in a far copy without changing the shared geometry', () => {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute([0, 35, 243, 12, 35, 240, 12, 35, 243, 80, 30, 240, 80, 32, 243, 0, -35, 240, 12, -35, 240, 0, -35, 243], 3));
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(Array(24).fill(1), 3));
    geometry.setIndex([0, 1, 2, 1, 3, 4, 5, 6, 7]);
    const hull = part('venator-lod', {}, geometry);
    paintCapital(new THREE.Group().add(hull), 'venator');
    const c = hull.geometry.attributes.color;
    expect(c.getX(0)).toBeGreaterThan(c.getY(0));
    expect(c.getX(3)).toBe(c.getY(3));
    expect(c.getX(6)).toBe(c.getY(6));
    expect(geometry.attributes.color.getY(0)).toBe(1);
  });

  it('marks bare hulls for plating and preserves existing light maps and unrelated models', () => {
    const emissiveMap = new THREE.Texture();
    const drive = part('M_MC80_Engine_Module_01', { emissiveMap });
    const bare = part('MC_80_Met');
    const skirt = part('M_MC80_Engine_Skirt_01');
    dressShip(paintCapital(new THREE.Group().add(drive, skirt, bare), 'moncal'));
    expect(skirt.material.emissive.getHex()).toBe(0);
    expect(drive.material.emissiveIntensity).toBe(1);
    expect(drive.material.emissiveMap).toBe(emissiveMap);
    expect(bare.material.userData.plate).toBe(true);
    expect(bare.material.color.getHex()).toBe(0xffffff);
    const other = part('red');
    paintCapital(new THREE.Group().add(other), 'falcon');
    expect(other.material.color.getHex()).toBe(0xffffff);
  });
});
