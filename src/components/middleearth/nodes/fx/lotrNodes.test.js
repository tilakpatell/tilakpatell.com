import * as THREE from 'three';
import { MeshStandardNodeMaterial } from 'three/webgpu';
import { describe, expect, it, vi } from 'vitest';
import { uniform } from 'three/tsl';
import { createMats } from '../../redbook/mats';
import { BLADE, STING_URL, bladeGeometry, createStingBlade, fittingsGeometry, gripGeometry, widthAt } from '../../redbook/stingBlade';
import { eyeMaterial } from '../gorgorothShaders';
import { GOLD, ringGoldMaterial } from './ringGoldNode';
import { sauronEyeMaterial } from './sauronEyeNode';
import { applyStoneDetail } from './stoneDetailNode';
import { drawTengwar } from './tengwarStrokes';

const bounds = (g) => {
  g.computeBoundingBox();
  return g.boundingBox.getSize(new THREE.Vector3());
};

describe('the One Ring’s gold', () => {
  it('is mirror gold whose letters wait on uHeat', () => {
    const map = new THREE.Texture();
    const m = ringGoldMaterial({ roughnessMap: map, emissiveMap: map });
    expect([m.isMeshPhysicalNodeMaterial, m.metalness, m.clearcoat, m.envMapIntensity]).toEqual([true, 1, 0.25, 1.65]);
    expect(m.color.toArray()).toEqual(GOLD);
    expect(Object.keys(m.uniforms)).toEqual(['uHeat', 'uTime']);
    expect(m.uniforms.uHeat.value).toBe(0);
    expect(m.emissiveNode && m.colorNode && m.roughnessNode).toBeTruthy();
    expect(ringGoldMaterial().isNodeMaterial).toBe(true);
  });
});

describe('the Eye', () => {
  it('is one material for Gorgoroth and on its own: added light, no depth written', () => {
    for (const m of [sauronEyeMaterial(), eyeMaterial()]) {
      expect(Object.keys(m.uniforms)).toEqual(['uTime', 'uLook', 'uAnger']);
      expect([m.transparent, m.depthWrite, m.blending, m.fog]).toEqual([true, false, THREE.AdditiveBlending, false]);
    }
  });
});

describe('the white stone’s detail', () => {
  it('draws over what the material had, and keys its program by its size', () => {
    const m = new MeshStandardNodeMaterial({ color: 0xffffff });
    const n = applyStoneDetail(m);
    expect(n).toBe(m);
    expect(n.colorNode && n.roughnessNode && n.normalNode).toBeTruthy();
    const big = applyStoneDetail(new MeshStandardNodeMaterial(), { course: 6 });
    expect(n.customProgramCacheKey()).toContain('stone:0.55');
    expect(big.customProgramCacheKey()).toContain('stone:6');
  });
});

describe('the letters', () => {
  it('are drawn in strokes, the same each time, the vowels riding as marks', () => {
    const calls = () => {
      const log = [];
      const ctx = new Proxy({}, { get: (_, k) => (...a) => log.push([k, ...a]), set: () => true });
      return { ctx, log };
    };
    const [a, b] = [calls(), calls()];
    const line = { width: 1000, height: 100 };
    expect(drawTengwar(a.ctx, 'ash nazg · gimbatul', line)).toBe(2 + 3 + 5);
    drawTengwar(b.ctx, 'ash nazg · gimbatul', line);
    expect(a.log).toEqual(b.log);
    const xs = a.log.filter(([k]) => k === 'bezierCurveTo' || k === 'moveTo').map((c) => c[1]);
    expect(Math.min(...xs)).toBeGreaterThan(-20);
    expect(Math.max(...xs)).toBeLessThan(1020);
  });
});

describe('Sting', () => {
  it('is a leaf blade: waisted, swelling, run to a point, ridged and fullered', () => {
    expect(widthAt(0.24)).toBeLessThan(widthAt(0));
    expect(widthAt(0.62)).toBeGreaterThan(widthAt(0));
    expect(widthAt(1)).toBe(0);
    const size = bounds(bladeGeometry());
    expect(size.y).toBeCloseTo(BLADE, 5);
    expect(size.x).toBeCloseTo(0.053, 3);
    expect(size.z).toBeGreaterThan(0.006);
    expect(bounds(fittingsGeometry()).x).toBeGreaterThan(0.105);
    expect(bounds(gripGeometry()).y).toBeCloseTo(0.095, 5);
    for (const n of bladeGeometry().attributes.normal.array) expect(Number.isFinite(n)).toBe(true);
  });

  const make = (load) => {
    const parent = new THREE.Group();
    const kept = [];
    const mats = createMats();
    const sword = createStingBlade({ mats, uSting: uniform(0), keep: (x) => (kept.push(x), x), parent, load });
    return { parent, kept, sword };
  };

  it('stands whole without its file, everything it made kept for disposal', async () => {
    const { parent, kept, sword } = make(null);
    expect(parent.children.map((m) => m.name)).toEqual(['Blade', 'Fittings', 'Grip']);
    expect(await sword.ready).toBe(false);
    for (const m of parent.children) expect(kept).toContain(m.geometry);
  });

  it('takes the built sword’s shapes onto the same meshes, and keeps its own if the load fails', async () => {
    const scene = new THREE.Group();
    const built = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial({ emissiveMap: new THREE.Texture() }));
    built.name = 'Blade';
    built.scale.setScalar(0.5);
    scene.add(built);
    const load = vi.fn(() => Promise.resolve({ scene }));
    const { sword } = make(load);
    const before = sword.grip.geometry;
    expect(await sword.ready).toBe(true);
    expect(load).toHaveBeenCalledWith(STING_URL);
    expect(sword.blade.geometry.type).toBe('BoxGeometry');
    expect(sword.blade.geometry).not.toBe(built.geometry);
    expect(sword.blade.scale.x).toBe(0.5);
    expect(sword.grip.geometry).toBe(before);
    const failed = make(() => Promise.reject(new Error('offline')));
    expect(await failed.sword.ready).toBe(false);
    expect(failed.sword.blade.geometry.attributes.position.count).toBeGreaterThan(500);
  });
});
