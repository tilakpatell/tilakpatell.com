import { describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { BLOOM } from '../lib/three/bloom';

// the classic renderer needs a browser; a stand-in records what it was made with
const made = [];
vi.mock('../lib/three/renderer', () => ({
  createRenderer: (canvas, options) => {
    made.push(options);
    return { renderer: { capabilities: { maxTextureSize: 4096 } }, lost: false, dispose: vi.fn() };
  },
  fitRatio: () => 1,
  maxSide: () => 4096,
  precompile: vi.fn(),
  precompilePasses: vi.fn(),
  uploadTextures: vi.fn(),
}));

const { buildComposer, createWebGL } = await import('./webgl');

// (SMAA's two lookup pictures are images: enough of one for Node)
globalThis.Image ??= class {
  src = '';
};

// enough of a renderer for an EffectComposer to be made on it
const stub = () => ({ getSize: (v) => v.set(64, 64), getPixelRatio: () => 1, setRenderTarget() {}, render() {} });

describe('the WebGL backend’s defaults', () => {
  it('tone-maps the house’s way unless a world asks otherwise', () => {
    createWebGL({}, {});
    expect(made.at(-1).toneMapping).toBe(THREE.NeutralToneMapping);
    createWebGL({}, { toneMapping: THREE.NoToneMapping });
    expect(made.at(-1).toneMapping).toBe(THREE.NoToneMapping);
  });

  it('blooms by the house’s numbers when a pass gives none of its own', () => {
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera();
    const { passes } = buildComposer(stub(), [{ kind: 'render', scene, camera }, { kind: 'bloom' }], { w: 64, h: 64 });
    expect([passes[1].threshold, passes[1].strength, passes[1].radius]).toEqual([BLOOM.threshold, BLOOM.strength, BLOOM.radius]);
    const own = buildComposer(stub(), [{ kind: 'render', scene, camera }, { kind: 'bloom', threshold: 2.2, strength: 0.6 }], { w: 64, h: 64 }).passes[1];
    expect([own.threshold, own.strength, own.radius]).toEqual([2.2, 0.6, BLOOM.radius]);
  });
});

describe('the game light’s passes', () => {
  it('are refused by name where the classic chain has none: they need the node renderer', () => {
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera();
    for (const kind of ['ssgi', 'ssr', 'godrays', 'lensflare', 'lut', 'traa', 'denoise']) {
      expect(() => buildComposer(stub(), [{ kind: 'render', scene, camera }, { kind }], { w: 64, h: 64 })).toThrow(`a ${kind} pass needs the node renderer`);
    }
    expect(() => buildComposer(stub(), [{ kind: 'vignette' }], { w: 64, h: 64 })).toThrow('unknown pass vignette');
  });
});

describe('the classic chain’s edges, occlusion and dither', () => {
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera();
  const chain = (extra = []) => [{ kind: 'render', scene, camera }, ...extra, { kind: 'bloom' }, { kind: 'output' }];
  const at = (ratio) => ({ ...stub(), getPixelRatio: () => ratio });
  const high = { tier: 'high', samples: 4 };

  it('multisamples its target on High under a sharp screen: bloom no longer costs the edges', () => {
    const post = buildComposer(at(1.25), chain(), { w: 64, h: 64 }, { row: () => high });
    expect(post.composer.renderTarget1.samples).toBe(2);
    expect(post.composer.renderTarget1.texture.type).toBe(THREE.HalfFloatType);
    expect(post.state).toMatchObject({ samples: 2, smaa: false, dither: true });
  });

  it('puts SMAA last on a retina screen, where the samples are none', () => {
    const post = buildComposer(at(2), chain(), { w: 64, h: 64 }, { row: () => high });
    expect(post.composer.renderTarget1.samples).toBe(0);
    const last = post.composer.passes.at(-1);
    expect(last.constructor.name).toBe('SMAAPass');
    expect(last.enabled).toBe(true);
  });

  it('draws as it did with no row: no samples, SMAA off, the dither off', () => {
    const post = buildComposer(at(2), chain(), { w: 64, h: 64 });
    expect(post.state).toEqual({ samples: 0, smaa: false, ao: false, dither: false });
    expect(post.composer.passes.map((p) => p.constructor.name)).not.toContain('SMAAPass');
  });

  it('builds occlusion where asked, and sheds it at the pace’s first step', () => {
    let level = 0;
    const post = buildComposer(at(2), chain([{ kind: 'ao', scene, camera, radius: 2 }]), { w: 64, h: 64 }, { row: () => high, level: () => level });
    const ao = post.passes[1];
    expect(ao.constructor.name).toBe('HalfGTAOPass');
    expect(ao.enabled).toBe(true);
    level = 1;
    post.setSize(64, 64);
    expect(ao.enabled).toBe(false);
  });

  it('makes a named SMAA where it stands, once wanted, and keeps the passes’ indices', () => {
    const grade = new THREE.ShaderMaterial();
    const post = buildComposer(at(1), [...chain(), { kind: 'smaa' }, { kind: 'shader', material: grade }], { w: 64, h: 64 }, { row: () => high });
    expect(post.passes[3]).toBe(null);
    post.composer.setPixelRatio(2);
    post.setSize(64, 64);
    expect(post.passes[3].constructor.name).toBe('SMAAPass');
    expect(post.composer.passes.map((p) => p.constructor.name)).toEqual(['RenderPass', 'HouseBloomPass', 'DitheredOutputPass', 'SMAAPass', 'ShaderPass']);
  });

  it('works occlusion out at half the size it is given', () => {
    const post = buildComposer(at(1), chain([{ kind: 'ao', scene, camera }]), { w: 64, h: 64 }, { row: () => high });
    post.passes[1].setSize(200, 100);
    expect([post.passes[1].width, post.passes[1].height]).toEqual([100, 50]);
  });

  it('draws only what blocks light into its normals: a cut-out leaf, glass, a shader’s own and the sky are left out, and put back', () => {
    const world = new THREE.Scene();
    world.background = new THREE.Color(0x223344);
    const box = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial());
    const leaf = new THREE.Mesh(new THREE.PlaneGeometry(), new THREE.MeshStandardMaterial({ alphaTest: 0.5 }));
    const glass = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial({ transparent: true, opacity: 0.4 }));
    const grass = new THREE.Mesh(new THREE.PlaneGeometry(), new THREE.ShaderMaterial());
    const dust = new THREE.Points(new THREE.BufferGeometry(), new THREE.PointsMaterial());
    world.add(box, leaf, glass, grass, dust);
    const post = buildComposer(at(1), [{ kind: 'render', scene: world, camera }, { kind: 'ao', scene: world, camera }, { kind: 'output' }], { w: 64, h: 64 }, { row: () => high });
    const ao = post.passes[1];
    const seen = [];
    ao._renderOverride = () => seen.push({ shown: world.children.filter((o) => o.visible) });
    ao._overrideVisibility();
    ao._renderOverride();
    ao._restoreVisibility();
    expect(seen[0].shown).toEqual([box]);
    expect(world.children.every((o) => o.visible)).toBe(true);
  });

  it('clears the sky out of its normals while it draws them, and puts it back', () => {
    const world = new THREE.Scene();
    const sky = new THREE.Color(0x223344);
    world.background = sky;
    const post = buildComposer(at(1), [{ kind: 'render', scene: world, camera }, { kind: 'ao', scene: world, camera }, { kind: 'output' }], { w: 64, h: 64 }, { row: () => high });
    const ao = post.passes[1];
    let during = 'unset';
    const renderer = { getClearColor: (c) => c, getClearAlpha: () => 1, autoClear: true, setRenderTarget() {}, setClearColor() {}, setClearAlpha() {}, clear() {}, render: () => (during = world.background), getRenderTarget: () => null };
    ao._renderOverride(renderer, ao.normalMaterial, ao.normalRenderTarget, 0x7777ff, 1);
    expect(during).toBe(null);
    expect(world.background).toBe(sky);
  });
});
