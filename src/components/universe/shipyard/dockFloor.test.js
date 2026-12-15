import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { LENGTH } from '../shipModels';
import { FLOOR, disposeFloor, dressFloor, floorRepeat } from './dockFloor';

const tex = () => Object.assign(new THREE.Texture(), { anisotropy: 16 });
const scan = () => ({ map: tex(), normalMap: tex(), arm: tex() });

describe('the Shipyard’s floor, a worn deck', () => {
  it('lays the deck scan at its real size against the ship', () => {
    // (a ship of LENGTH a fighter FLOOR.metres long: a 0.5 m plate a ship-length ÷ 26)
    const plate = (0.5 * LENGTH) / FLOOR.metres;
    expect(floorRepeat(LENGTH, 0.5)).toBeCloseTo((2 * LENGTH) / plate, 9);
  });

  it('takes every map of the scan: colour, relief, and occlusion, roughness and metalness from its ARM map', async () => {
    const m = new THREE.MeshStandardMaterial();
    const s = scan();
    const asked = [];
    expect(await dressFloor(m, { radius: LENGTH, load: async (role, o) => (asked.push([role, o]), s) })).toBe(true);
    expect(asked).toEqual([[FLOOR.role, { small: false }]]);
    expect(m.map).not.toBe(s.map); // (its own copies, its own repeat)
    expect(m.map.source).toBe(s.map.source);
    // (the floor is seen at grazing angles: its copies keep the page's anisotropy)
    expect([m.map.anisotropy, m.normalMap.anisotropy, m.aoMap.anisotropy]).toEqual([16, 16, 16]);
    expect(m.normalMap.source).toBe(s.normalMap.source);
    expect(m.aoMap).toBe(m.roughnessMap);
    expect(m.roughnessMap).toBe(m.metalnessMap);
    expect(m.aoMap.source).toBe(s.arm.source);
    // (painted plate: the scan's roughness whole, its metalness scaled to paint's)
    expect([m.roughness, m.metalness]).toEqual([1, FLOOR.metal]);
    expect(FLOOR.metal).toBeLessThan(0.3);
    expect(m.map.repeat.x).toBeCloseTo(floorRepeat(LENGTH, 2), 9);
    expect(m.color.getHex()).toBe(FLOOR.tint);
  });

  it('asks the lowest tier’s set where asked, dresses once, and stays as it was without a scan', async () => {
    const m = new THREE.MeshStandardMaterial();
    let small = null;
    await dressFloor(m, { radius: 1, small: true, load: async (_, o) => ((small = o.small), scan()) });
    expect(small).toBe(true);
    expect(await dressFloor(m, { radius: 1, load: async () => scan() })).toBe(false);
    const bare = new THREE.MeshStandardMaterial();
    expect(await dressFloor(bare, { radius: 1, load: async () => null })).toBe(false);
    expect(bare.map).toBe(null);
  });

  it('gives its own copies back', async () => {
    const m = new THREE.MeshStandardMaterial();
    await dressFloor(m, { radius: 1, load: async () => scan() });
    let gone = 0;
    for (const t of [m.map, m.normalMap, m.aoMap]) t.addEventListener('dispose', () => (gone += 1));
    disposeFloor(m);
    expect(gone).toBe(3);
  });
});
