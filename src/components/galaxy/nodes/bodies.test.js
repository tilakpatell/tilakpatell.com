import * as THREE from 'three';
import * as GPU from 'three/webgpu';
import { describe, expect, it } from 'vitest';
import * as glsl from '../bodies';
import * as nodes from './bodies';
import { ORBIT_SKIN } from '../bodySkin';

const plain = (v) => {
  if (Array.isArray(v)) return v.map(plain);
  if (v?.isTexture) return 'texture';
  return v?.toArray ? v.toArray() : v;
};
// (toneMapped too, but on a ShaderMaterial: its GLSL had no tone-mapping
// chunk, so it never was, and the twin says so with toneMapped: false)
const flags = ['transparent', 'blending', 'side', 'depthWrite', 'depthTest'];
const glslGlow = ORBIT_SKIN.glow.toFixed(1); // (3.5: how the node builder writes it)
const toneMapped = (m) => (m.isShaderMaterial ? false : m.toneMapped);
const sameUniforms = (n, a, what) => {
  expect(Object.keys(n).sort(), what).toEqual(Object.keys(a).sort());
  for (const k of Object.keys(a)) expect(plain(n[k].value), `${what} ${k}`).toEqual(plain(a[k].value));
};

describe('nodes/bodies, the twin of ../bodies', () => {
  it('exports what bodies.js exports, its looks and pure rules the same', () => {
    expect(Object.keys(nodes).sort()).toEqual(Object.keys(glsl).sort());
    expect(nodes.FAMILIES).toEqual(glsl.FAMILIES);
    expect(nodes.LOOKS).toEqual(glsl.LOOKS);
    for (const L of Object.values(glsl.LOOKS)) expect(nodes.detailScans(L)).toEqual(glsl.detailScans(L));
    // (and a look made from another, an uncharted world's: wilds.js)
    for (const look of ['hoth', { base: 'tatooine', hue: 0.2, sat: 0.9, light: 1.05 }, { base: 'bespin', hue: -0.1, sat: 1.1, light: 0.9 }]) expect(nodes.lookOf(look)).toEqual(glsl.lookOf(look));
    for (const kind of ['big', 'small', 'moon']) for (const level of ['low', 'mid', 'high', 'ultra']) expect(nodes.segmentsFor(kind, level)).toEqual(glsl.segmentsFor(kind, level));
    for (const tier of ['low', 'mid', 'high', 'ultra']) for (const px of [100, 301, 900]) expect(nodes.nearOctaves({ tier, pxTall: px })).toBe(glsl.nearOctaves({ tier, pxTall: px }));
    expect(nodes.FINE_PX).toBe(glsl.FINE_PX);
    for (const a of [{ r: 1, dist: 2, fov: 60, height: 720 }, { r: 3, dist: 2, fov: 60, height: 720 }, { r: 40, dist: 900, fov: 50, height: 1080 }]) expect(nodes.pxTall(a)).toBe(glsl.pxTall(a));
  });

  it('builds every look as bodies.js does, its materials node materials with the same flags and uniforms', () => {
    const camera = new THREE.PerspectiveCamera(60, 1, 0.05, 9000);
    camera.position.set(0, 0, 200);
    const suns = [{ dir: new THREE.Vector3(1, 0, 0), color: new THREE.Color(1.2, 1.1, 1) }, { dir: new THREE.Vector3(0, 0, 1), color: new THREE.Color(0.6, 0.5, 0.4) }];
    for (const id of Object.keys(glsl.LOOKS)) {
      for (const [small, tier] of [[false, 'mid'], [true, 'mid'], [false, 'ultra'], [false, 'low']]) {
        const what = `${id} ${small ? 'small' : 'big'} ${tier}`;
        const a = glsl.buildBody(id, { r: 30, small, tier });
        const n = nodes.buildBody(id, { r: 30, small, tier });
        expect(Object.keys(n).sort(), what).toEqual(Object.keys(a).sort());
        expect(n.radius, what).toBe(a.radius);
        expect(n.reach, what).toBe(a.reach);
        expect(n.surface, what).toBe(n.group.children[0]);
        expect(n.group.children.length, what).toBe(a.group.children.length);
        n.group.children.forEach((o, i) => {
          const g = a.group.children[i];
          expect(o.type, `${what} ${i}`).toBe(g.type);
          expect(o.visible, `${what} ${i}`).toBe(g.visible);
          expect(o.material.isNodeMaterial, `${what} ${i}`).toBe(true);
          for (const k of flags) expect(o.material[k], `${what} ${i} ${k}`).toBe(g.material[k]);
          expect(o.material.toneMapped, `${what} ${i}`).toBe(toneMapped(g.material));
          expect(o.geometry.attributes.position.count, `${what} ${i}`).toBe(g.geometry.attributes.position.count);
          if (g.material.uniforms) sameUniforms(o.material.uniforms, g.material.uniforms, `${what} ${i}`);
        });
        // (the surface's #defines, as the ShaderMaterial had them)
        expect(n.surface.material.defines, what).toEqual(a.surface.material.defines);
        for (const b of [a, n]) {
          b.setSuns(suns);
          b.update(12.5, camera);
          b.set('shield', 1);
          b.set('nonsense', 3);
          b.setDetail(0.5);
        }
        n.group.children.forEach((o, i) => {
          const g = a.group.children[i];
          expect(o.visible, `${what} ${i}`).toBe(g.visible);
          if (g.material.uniforms) sameUniforms(o.material.uniforms, g.material.uniforms, `${what} ${i} after a frame`);
        });
        a.dispose();
        n.dispose();
      }
    }
  }, 60000); // (every look, four ways, twice: spheres of up to 256 × 192)

  it('wears an orbit map as bodies.js does', async () => {
    // (an 8 × 4 baked map: row 0 the north pole, alpha 0 under water, and its relief)
    const rgba = new Uint8ClampedArray(8 * 4 * 4);
    for (let k = 0; k < 32; k++) rgba.set(k < 16 ? [40, 90, 160, 0] : [120, 110, 70, 255], k * 4);
    const map = { width: 8, height: 4, rgba, biome: new Uint8Array(32), relief: new Uint8Array(8 * 4 * 4).fill(128) };
    const never = () => new Promise(() => {});
    const camera = new THREE.PerspectiveCamera(60, 1, 0.05, 9000);
    camera.position.set(0, 0, 30 * 1.1);
    for (const [id, small, glow] of [['endor', false, true], ['mustafar', false, false], ['moon-grey', true, false]]) {
      const what = `${id} ${small ? 'small' : 'big'} ${glow ? 'glowing' : ''}`;
      const a = glsl.buildBody(id, { r: 30, small, tier: 'mid', load: never, orbit: { map: Promise.resolve(map), glow } });
      const n = nodes.buildBody(id, { r: 30, small, tier: 'mid', load: never, orbit: { map: Promise.resolve(map), glow } });
      expect(n.surface.material.defines, what).toEqual(a.surface.material.defines);
      expect(n.surface.material.defines.SKIN, what).toBe('');
      expect(n.surface.material.colorNode?.isNode, what).toBe(true);
      sameUniforms(n.surface.material.uniforms, a.surface.material.uniforms, what);
      await new Promise((r) => setTimeout(r, 0));
      for (let i = 0; i <= 6; i++) for (const b of [a, n]) b.update(i / 10, camera);
      expect(n.orbitIn(), what).toBeCloseTo(1, 6);
      expect(n.orbitIn(), what).toBe(a.orbitIn());
      sameUniforms(n.surface.material.uniforms, a.surface.material.uniforms, `${what} once it's in`);
      for (const slot of ['uSkinColor', 'uSkinNormal']) {
        const [tn, ta] = [n, a].map((b) => b.surface.material.uniforms[slot].value);
        expect([tn.image.width, tn.image.height, tn.colorSpace, tn.wrapS, tn.minFilter], `${what} ${slot}`).toEqual([ta.image.width, ta.image.height, ta.colorSpace, ta.wrapS, ta.minFilter]);
        expect(Array.from(tn.image.data), `${what} ${slot}`).toEqual(Array.from(ta.image.data));
      }
      a.dispose();
      n.dispose();
    }
  });

  it('stands a painted skin’s maps in with textures WebGPU binds a sampler to', () => {
    // (a 1 × 1 DataTexture is nearest by default, which WebGPU counts
    // unfilterable: no sampler, and the skin's sample by slope did not compile)
    const never = () => new Promise(() => {});
    const n = nodes.buildBody('tatooine', { r: 30, tier: 'mid', load: never });
    const u = n.surface.material.uniforms;
    for (const slot of ['uSkinColor', 'uSkinNormal', 'uSkinClouds']) {
      expect(u[slot].value.magFilter, slot).toBe(THREE.LinearFilter);
      expect(u[slot].value.minFilter, slot).toBe(THREE.LinearFilter);
    }
    n.dispose();
  });

  it('keeps the close map when a slower preview or fine map arrives on either backend', async () => {
    const camera = new THREE.PerspectiveCamera(60, 1, 0.05, 9000);
    const renderer = { getDrawingBufferSize: (v) => v.set(1920, 1080) };
    const map = (width) => ({ width, height: width / 2, skinReady: true, rgba: new Uint8Array(width * width * 2), relief: new Uint8Array(width * width * 2) });
    for (const backend of [glsl, nodes]) {
      let preview, fine, close;
      const orbit = {
        map: new Promise((resolve) => { preview = resolve; }),
        fine: () => new Promise((resolve) => { fine = resolve; }),
        ultra: () => new Promise((resolve) => { close = resolve; }),
      };
      const b = backend.buildBody('moon-grey', { r: 30, tier: 'high', small: true, orbit });
      camera.position.z = 180;
      b.surface.onBeforeRender(renderer, null, camera);
      expect(typeof fine).toBe('function');
      expect(close).toBeUndefined();
      camera.position.z = 45;
      b.surface.onBeforeRender(renderer, null, camera);
      const sharp = map(32);
      close(sharp);
      await Promise.resolve();
      fine(map(16));
      preview(map(8));
      await Promise.resolve();
      const u = b.surface.material.uniforms;
      expect(u.uSkinColor.value.image.data).toBe(sharp.rgba);
      expect(u.uSkinNormal.value.image.data).toBe(sharp.relief);
      b.dispose();
    }
  });

  it('fades an orbit map in on the frame’s step as bodies.js does, the clock standing still', async () => {
    const map = { width: 8, height: 4, rgba: new Uint8ClampedArray(8 * 4 * 4).fill(200), biome: new Uint8Array(32), relief: null };
    const camera = new THREE.PerspectiveCamera(60, 1, 0.05, 9000);
    camera.position.set(0, 0, 30 * 6);
    const a = glsl.buildBody('endor', { r: 30, tier: 'mid', orbit: { map: Promise.resolve(map) } });
    const n = nodes.buildBody('endor', { r: 30, tier: 'mid', orbit: { map: Promise.resolve(map) } });
    await new Promise((r) => setTimeout(r, 0));
    for (const step of [undefined, 0.1, 0.1, 5]) {
      for (const b of [a, n]) b.update(0, camera, step);
      expect(n.orbitIn()).toBe(a.orbitIn());
    }
    expect(Math.abs(n.orbitIn() - 0.5)).toBeLessThanOrEqual(0.01);
    sameUniforms(n.surface.material.uniforms, a.surface.material.uniforms, 'half in');
    a.dispose();
    n.dispose();
  });

  it('lets an orbit map’s lava glow in its colour node, and nothing else', () => {
    // (the surface's fragment program as WebGL 2 builds it from the node graph, in Node: no device)
    const fragmentOf = (mesh) => {
      const canvas = { style: {}, addEventListener() {}, removeEventListener() {}, getContext: () => null, width: 1, height: 1 };
      const renderer = new GPU.WebGPURenderer({ canvas, forceWebGL: true });
      // (three r187 shares bind groups through the renderer's bindings, which init() makes: none here, so each group is its own)
      renderer._bindings = { getSharedBindGroup: (group) => group };
      const b = new GPU.GLSLNodeBuilder(mesh, renderer);
      b.scene = new THREE.Scene();
      b.camera = new THREE.PerspectiveCamera();
      b.material = mesh.material;
      b.context.material = mesh.material;
      const warn = console.warn;
      console.warn = () => {};
      try {
        b.build();
      } finally {
        console.warn = warn;
      }
      return b.fragmentShader;
    };
    const [hot, cold] = [true, false].map((glow) => fragmentOf(nodes.buildBody('mustafar', { r: 30, tier: 'mid', orbit: { map: null, glow } }).surface));
    expect(hot).toContain(` * vec3( ${glslGlow} ) ), nodeUniform`);
    expect(cold).not.toContain(`vec3( ${glslGlow} )`);
  });

  it('drops its noise octaves with the detail asked for, never under 4', () => {
    const octaves = (b) => b.surface.material.uniforms.uMaxOct.value;
    const b = nodes.buildBody('tatooine', { r: 30, small: false });
    for (const [k, want] of [[1, 9], [0, 4], [0.5, 7], [7, 9], [-1, 4]]) {
      b.setDetail(k);
      expect(octaves(b)).toBe(want);
    }
  });

  it('lights Scarif’s shield where a ship bumps it, then lets it fade', () => {
    const b = nodes.buildBody('scarif', { r: 32 });
    expect(b.reach).toBeCloseTo(32 * 1.12);
    b.set('shield', 1);
    expect(b.hitLeft).toBe(0);
    expect(b.hit(new THREE.Vector3(0, 0, 32 * 1.12))).toBe(true);
    expect(b.hitLeft).toBe(1);
    b.update(10);
    b.update(10.05);
    expect(b.hitLeft).toBeCloseTo(1 - 0.05 * 1.1, 5);
    for (let t = 10.1; t < 12; t += 0.05) b.update(t);
    expect(b.hitLeft).toBe(0);
    expect(nodes.buildBody('hoth', { r: 36 }).hit(new THREE.Vector3(0, 0, 40))).toBe(false);
  });

  it('works its ground finer from orbit on high and ultra, eased in as bodies.js does', () => {
    const near = (b) => b.surface.material.uniforms.uNearOct.value;
    const camera = new THREE.PerspectiveCamera(60, 16 / 9, 0.05, 9000);
    const renderer = { getDrawingBufferSize: (v) => v.set(1280, 720) };
    for (const [tier, small] of [['high', false], ['ultra', false], ['mid', false], ['high', true]]) {
      const a = glsl.buildBody('tatooine', { r: 30, small, tier });
      const n = nodes.buildBody('tatooine', { r: 30, small, tier });
      for (const [z, frames] of [[2.4, 2], [2.4, 60], [40, 60]]) {
        camera.position.set(0, 0, 30 * z);
        for (let i = 0; i < frames; i++) {
          for (const b of [a, n]) {
            b.surface.onBeforeRender?.(renderer, null, camera);
            b.update(i / 30, camera);
          }
        }
        expect(near(n), `${tier} ${z}`).toBe(near(a));
      }
    }
  });
});
