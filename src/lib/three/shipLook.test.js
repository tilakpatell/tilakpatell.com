import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { dressShip, shipRow } from './shipLook';

const tex = (w = 4096) => Object.assign(new THREE.Texture({ width: w, height: w }), { anisotropy: 1 });

function hull({ maps = true, color = false, name = 'hull' } = {}) {
  const g = new THREE.BoxGeometry(1, 1, 1);
  if (color) g.setAttribute('color', new THREE.Float32BufferAttribute(new Array(g.attributes.position.count * 3).fill(1), 3));
  const orm = tex();
  orm.userData.orm = true;
  const m = new THREE.MeshStandardMaterial({ name });
  if (maps) Object.assign(m, { map: tex(8192), normalMap: tex(), roughnessMap: orm, metalnessMap: orm });
  const root = new THREE.Group();
  root.add(new THREE.Mesh(g, m));
  return { root, m };
}

describe('dressShip', () => {
  it('casts and takes shadow on every mesh', () => {
    const { root } = hull();
    expect(shipRow(root).shadows).toBe(false);
    expect(shipRow(dressShip(root)).shadows).toBe(true);
  });

  it('puts colour maps in sRGB and data maps linear, sharp at a slant', () => {
    const { root, m } = hull();
    dressShip(root, { anisotropy: 16 });
    expect(m.map.colorSpace).toBe(THREE.SRGBColorSpace);
    expect(m.normalMap.colorSpace).toBe(THREE.NoColorSpace);
    expect(m.roughnessMap.colorSpace).toBe(THREE.NoColorSpace);
    expect(m.map.anisotropy).toBe(16);
    expect(m.normalMap.minFilter).toBe(THREE.LinearMipmapLinearFilter);
  });

  it('binds the layers the file holds: the ORM map as occlusion, the vertex colours', () => {
    const { root, m } = hull({ color: true });
    dressShip(root);
    expect(m.aoMap).toBe(m.roughnessMap);
    expect(m.vertexColors).toBe(true);
    expect(shipRow(root).vertexColors).toBe(true);
  });

  it('lights the running lights and takes the sky at the asked strength', () => {
    const { root, m } = hull({ name: 'engine_glow' });
    m.color.set(0x66aaff);
    dressShip(root, { envIntensity: 0.8 });
    expect(m.emissive.getHex()).toBe(0x66aaff);
    expect(m.emissiveIntensity).toBeGreaterThanOrEqual(2.5);
    expect(m.envMapIntensity).toBe(0.8);
  });

  it('keeps a baked light map on its own UV set and preserves authored lamp values', () => {
    const { root, m } = hull({ name: 'Engine liner' });
    const g = root.children[0].geometry;
    g.setAttribute('uv1', g.attributes.uv.clone());
    m.lightMap = Object.assign(tex(1024), { channel: 1, colorSpace: THREE.LinearSRGBColorSpace });
    m.aoMap = Object.assign(tex(512), { channel: 1 });
    m.emissiveMap = tex();
    m.emissive.set(0x88bbff);
    m.emissiveIntensity = 1.2;
    dressShip(root);
    expect(m.lightMap.channel).toBe(1);
    expect(m.lightMap.anisotropy).toBe(16);
    expect(m.lightMap.colorSpace).toBe(THREE.LinearSRGBColorSpace);
    expect(m.aoMap.channel).toBe(1);
    expect(m.emissiveMap.colorSpace).toBe(THREE.SRGBColorSpace);
    expect(m.emissiveIntensity).toBe(1.2);
    expect(shipRow(root).maps).toMatchObject({ lightMap: 1024, aoMap: 512 });
  });

  it('relinks only when binding a declared occlusion channel, never inferring one from metal and roughness', () => {
    const { root, m } = hull();
    const before = m.version;
    delete m.roughnessMap.userData.orm;
    dressShip(root);
    expect(m.aoMap).toBeNull();
    expect(m.version).toBe(before);
    m.roughnessMap.userData.orm = true;
    dressShip(root);
    expect(m.version).toBeGreaterThan(before);
  });

  it('keeps the unlit housing around an engine in shadow', () => {
    const { root, m } = hull({ name: 'engine_casing' });
    m.userData.hull = true;
    dressShip(root);
    expect(m.emissive.getHex()).toBe(0);
    expect(shipRow(root).shadows).toBe(true);
  });

  it('says what a ship lacks, and at what size it has the rest', () => {
    expect(shipRow(hull({ maps: false }).root).missing).toEqual(['map', 'normalMap', 'roughnessMap', 'metalnessMap']);
    const row = shipRow(hull().root);
    expect(row.missing).toEqual([]);
    expect(row.maps.map).toBe(8192);
    expect(row.maps.normalMap).toBe(4096);
  });
});
