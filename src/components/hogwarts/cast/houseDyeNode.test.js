import { describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { GLSLNodeBuilder, MeshStandardNodeMaterial, WebGPURenderer, WGSLNodeBuilder } from 'three/webgpu';
import { figure, forgetFigures } from './figures';
import { HOUSES, TRIM } from './house';
import { createHouseDyeMaterial, prepareHouseDyeMask } from './houseDyeNode';

function cloth() {
  const map = new THREE.Texture();
  map.colorSpace = THREE.SRGBColorSpace;
  return new THREE.MeshStandardMaterial({ map, roughness: 0.85, transparent: true, opacity: 0.9 });
}

describe('house robe material', () => {
  it.each(['slytherin', 'ravenclaw', 'hufflepuff'])('builds a node palette for %s over the atlas', (house) => {
    const base = cloth();
    const mat = createHouseDyeMaterial(base, house, TRIM['student-d']);
    expect(mat).toBeInstanceOf(MeshStandardNodeMaterial);
    expect(mat.colorNode.isNode).toBe(true);
    expect(mat.map).toBe(base.map);
    expect(mat.roughness).toBe(base.roughness);
    expect(mat.opacity).toBe(base.opacity);
    expect(mat.transparent).toBe(true);
    const { uPrimary, uSecondary, uStrength } = mat.userData.houseDye;
    expect(uPrimary.isUniformNode).toBe(true);
    expect(uSecondary.isUniformNode).toBe(true);
    expect(uPrimary.value.toArray()).toEqual(HOUSES[house].first.map((v) => v / 255));
    expect(uSecondary.value.toArray()).toEqual(HOUSES[house].second.map((v) => v / 255));
    expect(uStrength.value).toBe(1);
  });

  it('leaves the original material alone for Gryffindor, an unknown house or a body without trim', () => {
    const base = cloth();
    expect(createHouseDyeMaterial(base, 'gryffindor', TRIM.harry)).toBeNull();
    expect(createHouseDyeMaterial(base, 'unknown', TRIM.harry)).toBeNull();
    expect(createHouseDyeMaterial(base, 'slytherin', null)).toBeNull();
    expect(createHouseDyeMaterial(new THREE.MeshStandardMaterial(), 'slytherin', TRIM.harry)).toBeNull();
    expect(base.colorNode).toBeUndefined();
  });

  it('shares the dyed material across cloned meshes with the same house and body', () => {
    const body = new THREE.Mesh(new THREE.BoxGeometry(), cloth());
    const clone = body.clone();
    const dye = createHouseDyeMaterial(body.material, 'Slytherin', TRIM.harry);
    expect(createHouseDyeMaterial(clone.material, 'slytherin', TRIM.harry)).toBe(dye);
    expect(createHouseDyeMaterial(clone.material, 'ravenclaw', TRIM.harry)).not.toBe(dye);
    expect(createHouseDyeMaterial(clone.material, 'slytherin', TRIM.ron)).not.toBe(dye);
  });

  it('keeps a shared robe live after an individual figure leaves', async () => {
    const scene = new THREE.Group();
    const hips = new THREE.Bone();
    hips.name = 'Hips';
    const body = new THREE.Mesh(new THREE.BoxGeometry(), cloth());
    body.name = 'robe';
    scene.add(hips, body);
    const rt = { quality: { tier: 'low' }, assets: { gltf: async (url) => (
      url.endsWith('.lo.glb') ? { scene } : { animations: [new THREE.AnimationClip('loco', 1, [])] }
    ) } };
    const first = figure('harry', { rt, house: 'ravenclaw', ink: false });
    const second = figure('harry', { rt, house: 'ravenclaw', ink: false });
    try {
      expect(await Promise.all([first.ready, second.ready])).toEqual([true, true]);
      const dye = first.group.getObjectByName('robe').material;
      expect(dye.isNodeMaterial).toBe(true);
      expect(dye.map).toBe(body.material.map);
      expect(second.group.getObjectByName('robe').material).toBe(dye);
      const disposed = vi.fn();
      dye.addEventListener('dispose', disposed);
      first.dispose();
      expect(disposed).not.toHaveBeenCalled();
      dye.removeEventListener('dispose', disposed);
    } finally {
      first.dispose();
      second.dispose();
      forgetFigures();
    }
  });

  it('keeps cloth sheen and shares its source maps', () => {
    const map = new THREE.Texture();
    const normalMap = new THREE.Texture();
    const base = new THREE.MeshPhysicalMaterial({ map, normalMap, sheen: 1, sheenRoughness: 0.75, sheenColor: 0x626581 });
    const dye = createHouseDyeMaterial(base, 'hufflepuff', TRIM.harry);
    expect(dye).toBeInstanceOf(MeshStandardNodeMaterial);
    expect(dye.isMeshPhysicalNodeMaterial).toBe(true);
    expect(dye.sheen).toBe(1);
    expect(dye.sheenRoughness).toBe(0.75);
    expect(dye.sheenColor.getHex()).toBe(0x626581);
    expect(dye.map).toBe(map);
    expect(dye.normalMap).toBe(normalMap);
  });

  it('protects hair and exactly three texels around skin with one single-channel mask', () => {
    const map = cloth().map;
    const width = 9;
    const pixels = new Uint8Array(width * 4);
    pixels.set([232, 160, 128, 255], 8 * 4);
    const hair = new Uint8Array(width);
    hair[2] = 1;
    const mask = prepareHouseDyeMask(map, pixels, width, 1, hair);
    expect(mask.format).toBe(THREE.RedFormat);
    expect(mask.flipY).toBe(map.flipY);
    expect(mask.matrix).toBe(map.matrix);
    expect([...mask.image.data]).toEqual([0, 0, 255, 0, 0, 255, 255, 255, 255]);
  });

  it.each([['WGSL', WGSLNodeBuilder], ['GLSL', GLSLNodeBuilder]])('builds %s with both palettes, atlas and protection samples, and the UV band', (language, Builder) => {
    const base = cloth();
    prepareHouseDyeMask(base.map, new Uint8Array(4), 1, 1);
    const material = createHouseDyeMaterial(base, 'ravenclaw', { ...TRIM['student-e'], yMin: 0.2, yMax: 0.7 });
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(), material);
    const renderer = new WebGPURenderer({
      canvas: { style: {}, addEventListener() {}, removeEventListener() {}, getContext: () => null, width: 1, height: 1 },
      forceWebGL: language === 'GLSL',
    });
    renderer.hasFeature = () => false;
    renderer.backend.renderer = renderer;
    // (three r187 shares bind groups through the renderer's bindings, which init() makes: none here, so each group is its own)
    renderer._bindings = { getSharedBindGroup: (group) => group };
    const builder = new Builder(mesh, renderer);
    builder.material = material;
    builder.camera = new THREE.PerspectiveCamera();
    builder.scene = new THREE.Scene();
    builder.lightsNode = renderer.lighting.getNode(builder.scene, builder.camera);
    builder.build();
    for (const uniform of ['uPrimary', 'uSecondary', 'uStrength']) expect(builder.fragmentShader).toContain(uniform);
    expect(builder.fragmentShader.match(/\b(?:textureSample|textureLoad|texture)\(/g)).toHaveLength(2);
    expect(builder.fragmentShader).toMatch(/\.y >= 0\.2/);
    expect(builder.fragmentShader).toMatch(/\.y <= 0\.7/);
  });
});
