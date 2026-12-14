import { describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import * as GPU from 'three/webgpu';
import * as glsl from './core';
import * as nodes from './coreNodes';
import { vec3 } from 'three/tsl';

const tex = () => new THREE.DataTexture(new Uint8Array([200, 180, 160, 255]), 1, 1);
const plain = (v) => (v?.toArray ? v.toArray() : v);

describe('coreNodes, the twin of core', () => {
  it('exports what core exports, but the GLSL string; the kit and its files the same', () => {
    expect(Object.keys(nodes).sort()).toEqual(Object.keys(glsl).filter((k) => k !== 'wearShader').sort());
    expect(nodes.CORE).toBe(glsl.CORE);
    for (const role of Object.keys(glsl.CORE).slice(0, 4)) expect(nodes.coreFiles(role, { xl: true })).toEqual(glsl.coreFiles(role, { xl: true }));
    const mats = { stone: new THREE.MeshStandardMaterial(), glow: new THREE.MeshStandardMaterial(), oak_timber: new THREE.MeshLambertMaterial() };
    expect(nodes.rolesFor(mats)).toEqual(glsl.rolesFor(mats));
  });

  it('wears a scan: a node material, the same uniforms by name and value, once', () => {
    const scan = { map: tex(), normalMap: tex() };
    const a = glsl.wear(new THREE.MeshStandardMaterial(), scan, { metres: 3, strength: 0.4, normal: 0.6, mean: 0.7 });
    const n = nodes.wear(new THREE.MeshStandardMaterial(), scan, { metres: 3, strength: 0.4, normal: 0.6, mean: 0.7 });
    expect(n.isNodeMaterial).toBe(true);
    expect(Object.keys(n.userData.core).sort()).toEqual(Object.keys(a.userData.core).sort());
    for (const k of Object.keys(a.userData.core)) expect(plain(n.userData.core[k].value)).toEqual(plain(a.userData.core[k].value));
    expect(nodes.wear(n, scan)).toBe(n);
    // (a mark a copy doesn't take)
    expect(Object.keys(n.userData)).not.toContain('core');
    expect(n.customProgramCacheKey()).toContain('core:n');
    expect(nodes.wear(new THREE.MeshBasicMaterial(), scan).isNodeMaterial).toBeFalsy(); // (unlit: as it was)
    // (a node material already made is worn in place: a 'nodes' world’s own)
    const own = new GPU.MeshLambertNodeMaterial();
    expect(nodes.wear(own, scan)).toBe(own);
    expect(own.userData.core.uCoreScale.value).toBe(0.5);
    expect(nodes.wear(new GPU.MeshBasicNodeMaterial(), scan).userData.core).toBeUndefined();
  });

  it('reads a scan once a pixel with `single`, three times without; its program keyed apart', () => {
    const quiet = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const reads = (opts) => {
      const m = new GPU.MeshStandardNodeMaterial();
      // (what three's own setup would return, so the hooks can be run here without a renderer)
      m.setupDiffuseColor = () => null;
      m.setupNormal = () => vec3(0, 0, 1);
      nodes.wear(m, { map: tex(), normalMap: tex() }, opts);
      const n = { colour: 0, relief: 0 };
      for (const [k, what] of [['uCoreMap', 'colour'], ['uCoreNormal', 'relief']]) {
        const u = m.userData.core[k];
        const sample = u.sample.bind(u);
        u.sample = (...a) => (n[what]++, sample(...a));
      }
      m.setupDiffuseColor({});
      m.setupNormal({});
      return { ...n, key: m.customProgramCacheKey() };
    };
    const three = reads({});
    const one = reads({ single: true });
    const scattered = reads({ scatter: true });
    const scatteredOne = reads({ single: true, scatter: true });
    quiet.mockRestore();
    // (`scatter`: two shifted reads a plane, blended, so a long wall’s repeat is broken; keyed apart, off by default)
    expect([scattered.colour, scattered.relief]).toEqual([6, 6]);
    expect([scatteredOne.colour, scatteredOne.relief]).toEqual([2, 2]);
    expect(scattered.key).toMatch(/\|core:n:r:[\d,]+\|core:normal:r$/);
    expect(scatteredOne.key).toMatch(/\|core:n:1:r:[\d,]+\|core:normal:1:r$/);
    expect([three.colour, three.relief]).toEqual([3, 3]);
    expect([one.colour, one.relief]).toEqual([1, 1]);
    // (off by default, its key as it always was, so every other world's program is the one it had)
    expect(three.key).toMatch(/\|core:n:[\d,]+\|core:normal$/);
    expect(one.key).toMatch(/\|core:n:1:[\d,]+\|core:normal:1$/);
  });

  it('dresses a world’s materials as core does, on stand-ins with `keep`', async () => {
    const scan = { map: tex(), normalMap: tex() };
    const mats = { stone: new THREE.MeshStandardMaterial({ color: 0x808080 }) };
    const done = await nodes.dress(mats, { stone: 'stone' }, { keep: true, load: () => Promise.resolve(scan), tier: 'high' });
    expect(done).toBe(1);
    expect(mats.stone.isNodeMaterial).toBe(true);
    expect(mats.stone.userData.core.uCoreMap.value).toBe(scan.map);
    // (low is dressed too, from the scan's small set)
    const asked = [];
    const low = { stone: new THREE.MeshStandardMaterial({ color: 0x808080 }) };
    expect(await nodes.dress(low, { stone: 'stone' }, { keep: true, load: (role, opts) => (asked.push(opts), Promise.resolve(scan)), tier: 'low' })).toBe(1);
    expect(asked).toEqual([{ small: true }]);
    expect(low.stone.userData.core.uCoreMap.value).toBe(scan.map);
  });
});
