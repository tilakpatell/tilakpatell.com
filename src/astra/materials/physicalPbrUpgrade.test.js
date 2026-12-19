import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { MeshPhysicalNodeMaterial } from 'three/webgpu';
import { float, vec3 } from 'three/tsl';
import {
  PBR_PRESETS, auditPbrMaterial, auditPbrTree, classifyMaterial, upgradeToPhysicalPbr,
  upgradeTreeToPhysicalPbr, wrapScatterNode,
} from './physicalPbrUpgrade.js';

const standard = (name, props = {}) => Object.assign(new THREE.MeshStandardMaterial(), { name, ...props });
const mesh = (material) => new THREE.Mesh(new THREE.BoxGeometry(), material);

describe('classifyMaterial', () => {
  it.each([
    ['ScratchedMetal', 'hull-painted'],
    ['NabooChrome', 'mirror-metal'],
    ['c3po_body', 'mirror-metal'],
    ['mat_armour', 'clearcoat-armor'],
    ['M_Helmet', 'clearcoat-armor'],
    ['Cape_M', 'cloth-sheen'],
    ['captainphasma_cape', 'cloth-sheen'],
    ['mat_eyes', 'cornea-glass'],
    ['xwing_canopy', 'cornea-glass'],
    ['handsM', 'skin-sss'],
    ['mat_head', 'skin-sss'],
    ['M_Grievous_01_Head', 'default-pbr'],
    ['BlueEngineGlow', 'emissive-glow'],
    ['tex/t_arcticbase_rock_large_02_c.ktx2', 'matte-regolith'],
    ['lambert1', 'default-pbr'],
  ])('%s is %s', (name, cls) => {
    expect(classifyMaterial(name)).toBe(cls);
  });

  it('has a preset for every class it names', () => {
    expect(PBR_PRESETS['cornea-glass']).toMatchObject({ ior: 1.376, clearcoat: 1, clearcoatRoughness: 0.04 });
    expect(PBR_PRESETS['mirror-metal']).toMatchObject({ metalness: 1, roughness: 0.06, envMapIntensity: 1.8 });
    expect(PBR_PRESETS['skin-sss'].subsurfaceColor).toEqual([0.85, 0.28, 0.18]);
  });
});

describe('upgradeToPhysicalPbr', () => {
  it('turns a Lambert into a physical material, keeping maps and fixing color spaces', () => {
    const map = new THREE.Texture();
    const normalMap = Object.assign(new THREE.Texture(), { colorSpace: THREE.SRGBColorSpace });
    const source = new THREE.MeshLambertMaterial({ name: 'mat_armour', map, normalMap, side: THREE.DoubleSide });
    const out = upgradeToPhysicalPbr(source);
    expect(out.isMeshPhysicalMaterial).toBe(true);
    expect(out.map).toBe(map);
    expect(out.side).toBe(THREE.DoubleSide);
    expect(map.colorSpace).toBe(THREE.SRGBColorSpace);
    expect(normalMap.colorSpace).toBe(THREE.NoColorSpace);
    expect(out.clearcoat).toBe(0.85);
  });

  it('fixes the accidental chrome, but not on a mirror', () => {
    const bad = upgradeToPhysicalPbr(standard('lambert1', { metalness: 1, roughness: 0 }));
    expect([bad.metalness, bad.roughness]).toEqual([0, 0.62]);
    const chrome = upgradeToPhysicalPbr(standard('chrome', { metalness: 1, roughness: 0 }));
    expect([chrome.metalness, chrome.roughness]).toEqual([1, 0.06]);
  });

  it('keeps authored factors and authored extensions', () => {
    const kept = upgradeToPhysicalPbr(standard('hull', { metalness: 0.7, roughness: 0.3 }));
    expect([kept.metalness, kept.roughness]).toEqual([0.7, 0.3]);
    const source = Object.assign(new THREE.MeshPhysicalMaterial(), { name: 'helmet', clearcoat: 0.2 });
    source.userData.gltfExtensions = { KHR_materials_clearcoat: {} };
    expect(upgradeToPhysicalPbr(source)).toBe(source);
    expect(source.clearcoat).toBe(0.2);
  });

  it('does not change the factors under an ORM map', () => {
    const orm = new THREE.Texture();
    const out = upgradeToPhysicalPbr(standard('hull', { metalness: 1, roughness: 1, metalnessMap: orm, roughnessMap: orm }));
    expect([out.metalness, out.roughness]).toEqual([1, 1]);
  });

  it('gives cloth a sheen that shows and eyes a wet cornea', () => {
    const cloth = upgradeToPhysicalPbr(standard('jedi_robe'));
    expect(cloth.sheen).toBe(0.75);
    expect(cloth.sheenColor.getHex()).not.toBe(0);
    expect(upgradeToPhysicalPbr(standard('mat_eyes')).ior).toBe(1.376);
  });

  it('keeps a basic glow glowing', () => {
    const out = upgradeToPhysicalPbr(new THREE.MeshBasicMaterial({ name: 'RedGlow', color: 0xff0000 }));
    expect(out.emissive.getHex()).toBe(0xff0000);
    expect(out.emissiveIntensity).toBeGreaterThan(1);
    expect(out.color.getHex()).toBe(0);
  });

  it('leaves unlit effects alone', () => {
    const fx = new THREE.MeshBasicMaterial({ name: 'flash' });
    fx.userData.unlitFx = true;
    expect(upgradeToPhysicalPbr(fx)).toBe(fx);
    const additive = new THREE.MeshBasicMaterial({ blending: THREE.AdditiveBlending });
    expect(upgradeToPhysicalPbr(additive)).toBe(additive);
  });

  it('builds node materials and wires skin scattering only with a sun direction', () => {
    const dark = upgradeToPhysicalPbr(standard('skin'), { mode: 'node' });
    expect(dark).toBeInstanceOf(MeshPhysicalNodeMaterial);
    expect(dark.userData.dermalSss.wired).toBe(false);
    expect(dark.emissiveNode).toBeFalsy();
    const lit = upgradeToPhysicalPbr(standard('skin'), { mode: 'node', lightDir: new THREE.Vector3(0, 1, 0) });
    expect(lit.userData.dermalSss.wired).toBe(true);
    expect(lit.emissiveNode).toBeTruthy();
  });

  it('takes an override class and refuses one it does not know', () => {
    expect(upgradeToPhysicalPbr(standard('x'), { overrideClass: 'mirror-metal' }).metalness).toBe(1);
    expect(() => upgradeToPhysicalPbr(standard('x'), { overrideClass: 'nope' })).toThrow('unknown PBR class');
  });
});

describe('wrapScatterNode', () => {
  it('returns a node', () => {
    const node = wrapScatterNode({
      normal: vec3(0, 1, 0), lightDir: vec3(0, 1, 0), albedo: vec3(1, 1, 1), scatterColor: vec3(0.85, 0.28, 0.18), wrap: float(0.45),
    });
    expect(node.isNode).toBe(true);
  });
});

describe('trees and audits', () => {
  it('upgrades shared materials once and reports', () => {
    const shared = new THREE.MeshPhongMaterial({ name: 'hull' });
    const root = new THREE.Group();
    root.add(mesh(shared), mesh([shared, new THREE.ShadowMaterial()]));
    const result = upgradeTreeToPhysicalPbr(root);
    expect(result).toMatchObject({ upgraded: 1, skipped: 1 });
    expect(result.report.classes).toEqual({ 'hull-painted': 1 });
    expect(root.children[0].material).toBe(root.children[1].material[0]);
  });

  it('counts channels, chrome bugs and wrong color spaces', () => {
    const map = new THREE.Texture();
    const audit = auditPbrMaterial(standard('lambert1', { map, metalness: 1, roughness: 0 }));
    expect(audit).toMatchObject({ total: 1, hasBaseColor: 1, chromeBugCount: 1, colorSpaceFixes: 1, coveragePct: 25, physicalCount: 0 });
    const root = new THREE.Group();
    root.add(mesh(new THREE.MeshBasicMaterial()), mesh(new THREE.MeshPhysicalMaterial()));
    expect(auditPbrTree(root)).toMatchObject({ total: 2, physicalCount: 1, lambertOrBasicCount: 1, coveragePct: 0 });
  });
});
