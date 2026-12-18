import { describe, expect, it, vi } from 'vitest';
import { BufferAttribute, Group, InstancedMesh, Mesh, MeshStandardMaterial, NoColorSpace, PlaneGeometry, ShaderLib, Texture } from 'three';
import { applyHullLight, plateWithoutVertexAO } from './hullLightLoad';

const SIG = 'd72c8491';
const sheet = (o = {}) => ({ version: 1, signature: SIG, uv: 1, sizes: [8192, 4096, 2048, 1024], ...o });

function ship({ uv1 = true, ...o } = {}) {
  const signature = 'signature' in o ? o.signature : SIG; // (a default would take an undefined signature as SIG)
  const root = new Group();
  const g = new PlaneGeometry(10, 10);
  if (uv1) g.setAttribute('uv1', g.attributes.uv.clone());
  g.setAttribute('_ao', new BufferAttribute(new Uint8Array(g.attributes.position.count).fill(200), 1, true));
  g.userData = { aoMean: 0.8, aoSignature: signature };
  const hull = new Mesh(g, new MeshStandardMaterial({ name: 'Painted alloy' }));
  hull.name = 'Hull';
  const parts = new InstancedMesh(new PlaneGeometry(), new MeshStandardMaterial({ name: 'Service galleries' }), 3);
  parts.name = 'box';
  parts.geometry.setAttribute('_ao', new BufferAttribute(new Uint8Array(3).fill(90), 1, true));
  root.add(hull, parts);
  return { root, hull, parts };
}

describe("the Star Destroyer's baked light laid on its plating", () => {
  it("lays the bake on the second UVs as the plating's occlusion, linear, as glTF lays its maps", async () => {
    const { root, hull } = ship();
    const map = new Texture();
    const mapOf = vi.fn().mockResolvedValue(map);
    await applyHullLight(root, { level: 'mid', sheet: sheet(), mapOf });
    expect(mapOf).toHaveBeenCalledWith('/ship-light/destroyer/hull-light-2048.webp');
    expect(mapOf).toHaveBeenCalledWith('/ship-light/destroyer/hull-bent-2048.webp');
    expect(hull.material.aoMap).toBe(map);
    expect(map.channel).toBe(1);
    expect(map.flipY).toBe(false);
    expect(map.colorSpace).toBe(NoColorSpace);
    expect(hull.material.userData.hullLight).toEqual({ size: 2048, version: 1, bent: true });
  });

  it("drops the plating's own vertex occlusion so no corner is shaded twice, and leaves the galleries theirs", async () => {
    const { root, hull, parts } = ship();
    const before = hull.geometry;
    await applyHullLight(root, { level: 'high', sheet: sheet(), mapOf: async () => new Texture() });
    expect(hull.geometry).not.toBe(before);
    expect(hull.geometry.attributes._ao).toBeUndefined();
    expect(before.attributes._ao).toBeDefined(); // (another copy of the hull, drawn elsewhere, keeps the shared geometry as it was)
    expect(hull.geometry.attributes.position).toBe(before.attributes.position);
    expect(hull.geometry.attributes.uv1).toBe(before.attributes.uv1);
    expect(hull.geometry.userData).toMatchObject({ aoMean: 0.8, aoSignature: SIG, lightBaked: true });
    expect(parts.geometry.attributes._ao).toBeDefined();
  });

  it('leaves the hull as it is when the bake is not its own, not there, or will not load', async () => {
    for (const [why, opts, made] of [
      ['another model', { sheet: sheet({ signature: 'other' }) }, ship()],
      ['no sheet yet', { sheet: null }, ship()],
      ['no second UVs (the far cut)', { sheet: sheet() }, ship({ uv1: false })],
      ['no signature to check', { sheet: sheet() }, ship({ signature: undefined })],
      ['a map that fails', { sheet: sheet(), mapOf: () => Promise.reject(new Error('offline')) }, ship()],
    ]) {
      const { root, hull } = made;
      const before = hull.geometry;
      await applyHullLight(root, { level: 'high', mapOf: async () => new Texture(), ...opts });
      expect(hull.material.aoMap, why).toBeNull();
      expect(hull.geometry, why).toBe(before);
    }
  });

  it('shares every attribute but the vertex occlusion, and its index and groups', () => {
    const { hull } = ship();
    hull.geometry.addGroup(0, 3, 0);
    const plate = plateWithoutVertexAO(hull.geometry);
    expect(Object.keys(plate.attributes).sort()).toEqual(Object.keys(hull.geometry.attributes).filter((k) => k !== '_ao').sort());
    expect(plate.index).toBe(hull.geometry.index);
    expect(plate.groups).toEqual(hull.geometry.groups);
  });

  it('teaches the plating the rest of the bake, and keeps the bake when only the bent map fails', async () => {
    const { root, hull } = ship();
    const before = vi.fn();
    hull.material.onBeforeCompile = before;
    const mapOf = (url) => (url.includes('hull-bent') ? Promise.reject(new Error('missing')) : Promise.resolve(new Texture()));
    await applyHullLight(root, { level: 'low', sheet: sheet(), mapOf });
    expect(hull.material.aoMap).not.toBeNull();
    expect(hull.material.userData.hullLight).toEqual({ size: 1024, version: 1, bent: false });
    expect(hull.material.customProgramCacheKey()).toContain('|hullLight');
    const sh = { uniforms: {}, vertexShader: ShaderLib.standard.vertexShader, fragmentShader: ShaderLib.standard.fragmentShader };
    hull.material.onBeforeCompile(sh, null);
    expect(before).toHaveBeenCalled(); // (whatever the material was taught before still runs first)
    expect(sh.uniforms.uHlSky.value).toBe(1);
    expect(sh.fragmentShader).toContain('hlBake.b');
    expect(sh.fragmentShader).not.toContain('#define HULL_BENT');
  });

  it('disposes both baked textures and closes their bitmaps when the plating material is disposed', async () => {
    const { root, hull } = ship();
    const light = new Texture({ close: vi.fn() });
    const bent = new Texture({ close: vi.fn() });
    const lightGone = vi.fn();
    const bentGone = vi.fn();
    light.addEventListener('dispose', lightGone);
    bent.addEventListener('dispose', bentGone);
    const mapOf = (url) => Promise.resolve(url.includes('hull-bent') ? bent : light);
    await applyHullLight(root, { level: 'high', sheet: sheet(), mapOf });
    expect(light.anisotropy).toBeGreaterThan(1);
    hull.material.dispose();
    expect(lightGone).toHaveBeenCalledTimes(1);
    expect(bentGone).toHaveBeenCalledTimes(1);
    expect(light.image.close).toHaveBeenCalledTimes(1);
    expect(bent.image.close).toHaveBeenCalledTimes(1);
  });

  it('lays the occlusion map on a node material without reaching GLSL or fetching the bent map', async () => {
    const { root, hull } = ship();
    hull.material.isNodeMaterial = true;
    const mapOf = vi.fn().mockResolvedValue(new Texture());
    await applyHullLight(root, { level: 'high', sheet: sheet(), mapOf });
    expect(mapOf).toHaveBeenCalledTimes(1);
    expect(mapOf).toHaveBeenCalledWith('/ship-light/destroyer/hull-light-4096.webp');
    expect(hull.material.aoMap).not.toBeNull();
    expect(hull.geometry.attributes._ao).toBeUndefined();
    expect(hull.material.userData.hullLight).toEqual({ size: 4096, version: 1, bent: false });
  });
});
