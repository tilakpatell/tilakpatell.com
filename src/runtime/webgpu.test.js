import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';

// WebGPURenderer needs a browser; a stand-in records what it was made with
const made = [];
let fallBack = false; // (three's renderer, finding no adapter, on its WebGL 2 backend)
let software = false; // (a fallback adapter: WebGPU drawn on the CPU)
// (three's observer of what changed between draws: the runtime teaches it textures' places, ./textureWatch.js)
class NodeMaterialObserver {
  equals() {
    return true;
  }
}
// (three's shadow node, whose update createWebGPU guards: lib/three/shadowGuard.js)
class ShadowNode {
  updateBefore() {
    return 'updated';
  }
}

vi.mock('three/webgpu', () => ({
  NodeMaterialObserver,
  ShadowNode,
  // (no model node: three/tsl's shared ones are webgpu.three.test.js's)
  ModelNode: undefined,
  WebGPURenderer: class {
    constructor(options) {
      this.options = options;
      let destroyed;
      const lost = new Promise((resolve) => (destroyed = resolve));
      // (three r186 keeps no adapter on its backend: the device's adapterInfo is the chip)
      this.backend = fallBack ? { isWebGLBackend: true } : { isWebGPUBackend: true, device: { lost, adapterInfo: { vendor: 'amd', architecture: 'rdna-3', description: '', isFallbackAdapter: software } } };
      // (a device destroyed on dispose says it's lost, as a real one does)
      this.destroy = () => destroyed({ reason: 'destroyed' });
      // (and one lost while drawing says why: a hung chip's 'unknown')
      this.lose = () => destroyed({ reason: 'unknown', message: 'DXGI_ERROR_DEVICE_HUNG' });
      this.init = vi.fn(async () => {});
      this.setPixelRatio = vi.fn();
      this.setSize = vi.fn();
      this.dispose = vi.fn(() => this.destroy());
      this.getPixelRatio = vi.fn(() => 1);
      this.setClearColor = vi.fn();
      made.push(this);
    }
  },
  // (the plain chain's graph, by three r186's name for it: only whether it is let go is looked at)
  RenderPipeline: class {
    constructor(renderer) {
      this.renderer = renderer;
      this.render = vi.fn();
      this.dispose = vi.fn();
      posts.push(this);
    }
  },
}));
const posts = [];
vi.mock('three/addons/tsl/display/Lut3DNode.js', () => ({
  lut3D: vi.fn((node, lut, size, intensity) => ({ kind: 'lut3D', node, lut, size, intensity, rgb: { kind: 'lut3D-rgb', node, lut, size, intensity } })),
}));
vi.mock('../lib/settle', () => ({ settle: (p) => p }));
// the game light's chain is lib/three/light/passes.js's to build (its own test builds every kind)
const built = [];
vi.mock('../lib/three/light/passes.js', () => ({
  buildChain: vi.fn(async (renderer, passes) => {
    const chain = { pipeline: { render: vi.fn() }, dispose: vi.fn(), passes, parts: { scenePass: null, bloom: null } };
    built.push(chain);
    return chain;
  }),
}));

const { CHAIN_WARM, DEFAULT_SIDE, PASS_DEPTH, adapterLimits, bufferSide, fitSide, buildPostProcessing, compileUnder, warmChain, notePassDepth, composerGlow, composerSizes, createWebGPU, isFallback, keepSpriteGeometry, RAISED_LIMITS } = await import('./webgpu');
const { mipBias, setMipState } = await import('../lib/three/mipBias');

const fakeCanvas = () => ({ addEventListener: vi.fn(), removeEventListener: vi.fn() });

describe('createWebGPU', () => {
  beforeEach(() => {
    made.length = 0;
    fallBack = false;
  });

  it('hdr asks for a half-float canvas, and nothing else does (lane H1)', async () => {
    const plain = await createWebGPU(fakeCanvas(), { forceWebGL: true });
    expect(plain.renderer.options.outputType).toBeUndefined();
    plain.dispose();
    const hdr = await createWebGPU(fakeCanvas(), { forceWebGL: true, hdr: true });
    expect(hdr.renderer.options.outputType).toBe(THREE.HalfFloatType);
    hdr.dispose();
  });

  it('passes trackTimestamp through to WebGPURenderer only when requested', async () => {
    const plain = await createWebGPU(fakeCanvas(), { forceWebGL: true });
    expect(plain.renderer.options.trackTimestamp).toBeUndefined();
    plain.dispose();
    const timed = await createWebGPU(fakeCanvas(), { forceWebGL: true, trackTimestamp: true });
    expect(timed.renderer.options.trackTimestamp).toBe(true);
    timed.dispose();
  });

  it('a shadow map three has freed is passed by, on every renderer made (lib/three/shadowGuard.js)', async () => {
    const gfx = await createWebGPU(fakeCanvas(), { forceWebGL: true });
    const node = new ShadowNode();
    node.shadowMap = null;
    expect(node.updateBefore({})).toBeUndefined();
    node.shadowMap = {};
    expect(node.updateBefore({})).toBe('updated');
    gfx.dispose();
  });

  it('forceWebGL makes the nodes-webgl kind on a WebGL 2 context', async () => {
    const gfx = await createWebGPU(fakeCanvas(), { forceWebGL: true });
    expect(gfx.backend).toBe('nodes-webgl');
    expect(made[0].options.forceWebGL).toBe(true);
  });

  it('tone-maps the house’s way unless a world asks otherwise', async () => {
    await createWebGPU(fakeCanvas());
    expect(made[0].toneMapping).toBe(THREE.NeutralToneMapping);
    await createWebGPU(fakeCanvas(), { toneMapping: THREE.NoToneMapping });
    expect(made[1].toneMapping).toBe(THREE.NoToneMapping);
  });

  it('draws on a reversed depth buffer on a WebGPU device, and on the standard one over WebGL 2 or when asked (lane N2)', async () => {
    const was = globalThis.navigator;
    Object.defineProperty(globalThis, 'navigator', { value: { gpu: { requestAdapter: async () => ({ limits: { maxColorAttachments: 8 } }) } }, configurable: true });
    try {
      const gfx = await createWebGPU(fakeCanvas());
      expect(made.at(-1).options.reversedDepthBuffer).toBe(true);
      expect(gfx.reversedDepth).toBe(true);
      await createWebGPU(fakeCanvas(), { reversedDepth: false });
      expect(made.at(-1).options.reversedDepthBuffer).toBe(false);
      expect((await createWebGPU(fakeCanvas(), { forceWebGL: true })).reversedDepth).toBe(false);
      expect(made.at(-1).options.reversedDepthBuffer).toBe(false);
      // (asked outright over WebGL 2: the fixture's measurement)
      expect((await createWebGPU(fakeCanvas(), { forceWebGL: true, reversedDepth: true })).reversedDepth).toBe(true);
    } finally {
      Object.defineProperty(globalThis, 'navigator', { value: was, configurable: true });
    }
    // (no adapter: three falls back to WebGL 2 by itself, so the standard buffer, until measured there)
    await createWebGPU(fakeCanvas());
    expect(made.at(-1).options.reversedDepthBuffer).toBe(false);
  });

  it('without it the kind is webgpu', async () => {
    const canvas = fakeCanvas();
    const gfx = await createWebGPU(canvas);
    expect(gfx.backend).toBe('webgpu');
    expect(made[0].options.forceWebGL).toBe(false);
    expect(canvas.addEventListener).not.toHaveBeenCalled(); // (the device says when it's lost)
  });

  it('a fallback adapter is no GPU: the renderer let go and the make refused, for WebGL 2 to be made instead', async () => {
    software = true;
    try {
      await expect(createWebGPU(fakeCanvas(), {})).rejects.toThrow(/fallback adapter/);
      expect(made.at(-1).dispose).toHaveBeenCalled();
    } finally {
      software = false;
    }
  });

  it('a fallback adapter is refused before a renderer is made, by the adapter’s info or its own flag', async () => {
    const was = globalThis.navigator;
    for (const adapter of [{ limits: {}, info: { isFallbackAdapter: true } }, { limits: {}, isFallbackAdapter: true }]) {
      Object.defineProperty(globalThis, 'navigator', { value: { gpu: { requestAdapter: async () => adapter } }, configurable: true });
      const before = made.length;
      try {
        await expect(createWebGPU(fakeCanvas(), {})).rejects.toThrow(/fallback adapter/);
        expect(made.length).toBe(before);
      } finally {
        Object.defineProperty(globalThis, 'navigator', { value: was, configurable: true });
      }
    }
    // (a hardware adapter's info is the chip named in a loss, where the device has none)
    expect(isFallback({ info: { isFallbackAdapter: false } })).toBe(false);
    expect(isFallback(null, { adapterInfo: { isFallbackAdapter: true } })).toBe(true);
  });

  it('a device lost while drawing is reported, and one destroyed by its own dispose is not', async () => {
    const onLost = vi.fn();
    const gfx = await createWebGPU(fakeCanvas(), { onLost });
    made[0].lose();
    await Promise.resolve();
    expect(onLost).toHaveBeenCalledTimes(1);
    expect(onLost).toHaveBeenCalledWith(expect.objectContaining({ reason: 'unknown', message: 'DXGI_ERROR_DEVICE_HUNG', adapter: { vendor: 'amd', architecture: 'rdna-3' } }));
    const onLost2 = vi.fn();
    const gfx2 = await createWebGPU(fakeCanvas(), { onLost: onLost2 });
    gfx2.dispose();
    await new Promise((r) => setTimeout(r, 0));
    expect(onLost2).not.toHaveBeenCalled();
    gfx.dispose();
  });

  it('asked for WebGPU but fallen back to WebGL 2 (no adapter), it says so, and listens to the canvas', async () => {
    fallBack = true;
    const onLost = vi.fn();
    const canvas = fakeCanvas();
    const gfx = await createWebGPU(canvas, { onLost });
    expect(gfx.backend).toBe('nodes-webgl');
    const [, handler] = canvas.addEventListener.mock.calls.find((c) => c[0] === 'webglcontextlost');
    handler({ preventDefault() {} });
    expect(onLost).toHaveBeenCalledTimes(1);
  });

  it('a WebGL 2 context lost is reported through onLost, and the listener goes with the gfx', async () => {
    const onLost = vi.fn();
    const canvas = fakeCanvas();
    const gfx = await createWebGPU(canvas, { forceWebGL: true, onLost });
    const [, handler] = canvas.addEventListener.mock.calls.find((c) => c[0] === 'webglcontextlost');
    const preventDefault = vi.fn();
    handler({ preventDefault });
    expect(onLost).toHaveBeenCalledTimes(1);
    expect(preventDefault).toHaveBeenCalled();
    expect(gfx.lost).toBe(true);
    gfx.dispose();
    expect(canvas.removeEventListener).toHaveBeenCalledWith('webglcontextlost', handler);
  });
});

describe('the node renderer’s observer', () => {
  it('is taught textures’ places when a renderer is made', async () => {
    await createWebGPU(fakeCanvas());
    const map = new THREE.Texture();
    const ro = { material: new THREE.MeshBasicMaterial({ map }) };
    const o = new NodeMaterialObserver();
    o.equals(ro);
    map.offset.x = 0.5;
    expect(o.equals(ro)).toBe(false);
  });
});

describe('keepSpriteGeometry', () => {
  it('the sprites’ one geometry outlives any sprite given back', async () => {
    const THREE = await import('three');
    const shared = keepSpriteGeometry();
    expect(new THREE.Sprite().geometry).toBe(shared);
    const gone = vi.fn();
    shared.addEventListener('dispose', gone);
    // (as disposeTree frees a group's every geometry, a sprite's among them)
    new THREE.Sprite().geometry.dispose();
    expect(gone).not.toHaveBeenCalled();
    expect(keepSpriteGeometry()).toBe(shared);
    shared.removeEventListener('dispose', gone);
  });
});

describe('buildPostProcessing', () => {
  it('a chain with the game light’s passes is built by lib/three/light, drawn and disposed through it', async () => {
    const passes = [{ kind: 'render' }, { kind: 'ssgi' }, { kind: 'ao' }, { kind: 'traa' }, { kind: 'output' }];
    const post = buildPostProcessing({}, passes);
    await post.ready;
    const chain = built.at(-1);
    expect(chain.passes).toBe(passes);
    expect(post.parts).toBe(chain.parts);
    post.render();
    expect(chain.pipeline.render).toHaveBeenCalledTimes(1);
    post.dispose();
    expect(chain.dispose).toHaveBeenCalled();
  });
  it('draws the scene at the samples its render pass asks for, the renderer’s when it asks none', async () => {
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera();
    const asks = buildPostProcessing({}, [{ kind: 'render', scene, camera, samples: 0 }, { kind: 'output' }]);
    await asks.ready;
    expect(posts.at(-1).outputNode.passNode.options).toEqual({ samples: 0 });
    asks.dispose();
    const plain = buildPostProcessing({}, [{ kind: 'render', scene, camera }, { kind: 'output' }]);
    await plain.ready;
    expect(posts.at(-1).outputNode.passNode.options.samples).toBeUndefined();
    plain.dispose();
  });
  it('lets go of a plain chain let go before it was built, once it is', async () => {
    const chain = buildPostProcessing({}, [{ kind: 'render', scene: new THREE.Scene(), camera: new THREE.PerspectiveCamera() }, { kind: 'output' }]);
    chain.dispose();
    await chain.ready;
    expect(posts.at(-1).dispose).toHaveBeenCalled();
    chain.render();
    expect(posts.at(-1).render).not.toHaveBeenCalled();
  });
  it('links a chain’s own passes as it compiles: the chain drawn as a frame draws it, not only loaded', async () => {
    const chain = buildPostProcessing({}, [{ kind: 'render', scene: new THREE.Scene(), camera: new THREE.PerspectiveCamera() }, { kind: 'output' }]);
    await chain.compile();
    // (no pipeline guard on this renderer: drawn once, all it makes made in the draw)
    expect(posts.at(-1).render).toHaveBeenCalledTimes(1);
    chain.dispose();
  });
  it('draws nothing to compile a chain let go before it was built', async () => {
    const chain = buildPostProcessing({}, [{ kind: 'render', scene: new THREE.Scene(), camera: new THREE.PerspectiveCamera() }, { kind: 'output' }]);
    chain.dispose();
    await chain.compile();
    expect(posts.at(-1).render).not.toHaveBeenCalled();
  });
  it('links the game light’s chain as it compiles, and not once it is let go', async () => {
    const lit = buildPostProcessing({}, [{ kind: 'render' }, { kind: 'ssgi' }, { kind: 'output' }]);
    await lit.compile();
    expect(built.at(-1).pipeline.render).toHaveBeenCalledTimes(1);
    const gone = buildPostProcessing({}, [{ kind: 'render' }, { kind: 'ao' }, { kind: 'output' }]);
    gone.dispose();
    await gone.compile();
    expect(built.at(-1).pipeline.render).not.toHaveBeenCalled();
    lit.dispose();
  });
  it('warms a chain through the pipeline guard, everything it shows and nothing more, then waits for the chip, each for CHAIN_WARM at most', async () => {
    const order = [];
    const warm = vi.fn(async () => (order.push('warm'), { draws: 3, most: 2, settled: true }));
    const done = vi.fn(async () => order.push('fence'));
    const renderer = {};
    const render = () => {};
    expect(await warmChain(renderer, render, { warm, done })).toEqual({ draws: 3, most: 2, settled: true });
    expect(warm).toHaveBeenCalledWith({ renderer, draw: render, reveal: false, wait: CHAIN_WARM });
    // (and then the chip's work waited for, so a first frame doesn't wait behind it)
    expect(done).toHaveBeenCalledWith(renderer, { cap: CHAIN_WARM });
    expect(order).toEqual(['warm', 'fence']);
  });
  it('says whether the chain is temporal, for the mip bias at native (lane N2)', async () => {
    setMipState({ scale: 1, classic: false });
    // (each built before it is let go: a chain's import left resolving past
    // the file's end reached the real passes.js, its mock gone)
    const traa = buildPostProcessing({}, [{ kind: 'render' }, { kind: 'traa' }, { kind: 'output' }]);
    expect(mipBias()).toBe(-0.5);
    await traa.ready;
    traa.dispose();
    const smaa = buildPostProcessing({}, [{ kind: 'render' }, { kind: 'smaa' }, { kind: 'output' }]);
    expect(mipBias()).toBe(0);
    await smaa.ready;
    smaa.dispose();
  });
  it('adds the bloom the WebGL backend’s UnrealBloomPass adds: 3 × the glow, its brightest channel on the alpha', () => {
    // (numbers standing in for nodes: the arithmetic is the point, the
    // picture is twin-parity's mario64:look)
    const rgb = (r, g, b) => ({ r, g, b, mul: (k) => rgb(r * k, g * k, b * k), list: [r, g, b] });
    const tsl = { max: Math.max, vec4: (v, a) => [...v.list, a] };
    const out = composerGlow(tsl, { rgb: rgb(0.1, 0.4, 0.2) });
    expect(out.map((v) => +v.toFixed(6))).toEqual([0.3, 1.2, 0.6, 1.2]);
  });
  it('sizes a bloom node’s buffers as UnrealBloomPass sizes its own: halved with a round, not a floor', () => {
    // (a stand-in with BloomNode's buffers: each remembers the size it was set)
    const target = () => ({ size: null, setSize(w, h) { this.size = [w, h]; } });
    const blur = () => ({ invSize: { value: { at: null, set(x, y) { this.at = [x, y]; } } } });
    const glow = { _renderTargetBright: target(), _renderTargetsHorizontal: [target(), target(), target()], _renderTargetsVertical: [target(), target(), target()], _separableBlurMaterials: [blur(), blur(), blur()], setSize: vi.fn() };
    expect(composerSizes(glow)).toBe(glow);
    // a 724 px canvas at a ratio of 1.25: 905 rows, 453 at a round and 452 at a floor
    glow.setSize(1600, 905);
    expect(glow._renderTargetBright.size).toEqual([800, 453]);
    expect(glow._renderTargetsHorizontal.map((t) => t.size)).toEqual([[800, 453], [400, 227], [200, 114]]);
    expect(glow._renderTargetsVertical.map((t) => t.size)).toEqual([[800, 453], [400, 227], [200, 114]]);
    expect(glow._separableBlurMaterials.map((m) => m.invSize.value.at)).toEqual([[1 / 800, 1 / 453], [1 / 400, 1 / 227], [1 / 200, 1 / 114]]);
    // (an even size is the same either way)
    glow.setSize(1280, 800);
    expect(glow._renderTargetsVertical.map((t) => t.size)).toEqual([[640, 400], [320, 200], [160, 100]]);
  });
  it('leaves a bloom node without those buffers as it is', () => {
    const own = vi.fn();
    const other = { setSize: own };
    expect(composerSizes(other).setSize).toBe(own);
    expect(composerSizes(null)).toBeNull();
  });

  it('disables RenderPipeline.outputColorTransform and flags needsUpdate for agxLut passes', async () => {
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera();
    const lutTex = new THREE.Data3DTexture(new Uint16Array(2 * 2 * 2 * 4), 2, 2, 2);
    lutTex.type = THREE.HalfFloatType;
    const chain = buildPostProcessing({}, [
      { kind: 'render', scene, camera },
      { kind: 'agxLut', lut: { texture: lutTex, size: 2 }, exposure: 0.25 },
      { kind: 'output' },
    ]);
    await chain.ready;
    const post = posts.at(-1);
    expect(post.outputColorTransform).toBe(false);
    expect(post.needsUpdate).toBe(true);
    chain.dispose();
  });

  it('disables RenderPipeline.outputColorTransform for agx passes marked displayEncoded or outputLinear: false, and leaves linear/non-agx chains alone', async () => {
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera();

    const linear = buildPostProcessing({}, [
      { kind: 'render', scene, camera },
      { kind: 'agx', punchy: true },
      { kind: 'output' },
    ]);
    await linear.ready;
    expect(posts.at(-1).outputColorTransform).toBeUndefined();
    expect(posts.at(-1).needsUpdate).toBeUndefined();
    linear.dispose();

    const encoded = buildPostProcessing({}, [
      { kind: 'render', scene, camera },
      { kind: 'agx', punchy: true, displayEncoded: true },
      { kind: 'output' },
    ]);
    await encoded.ready;
    expect(posts.at(-1).outputColorTransform).toBe(false);
    expect(posts.at(-1).needsUpdate).toBe(true);
    encoded.dispose();

    const notLinear = buildPostProcessing({}, [
      { kind: 'render', scene, camera },
      { kind: 'agx', outputLinear: false },
      { kind: 'output' },
    ]);
    await notLinear.ready;
    expect(posts.at(-1).outputColorTransform).toBe(false);
    expect(posts.at(-1).needsUpdate).toBe(true);
    notLinear.dispose();
  });

  it('rejects agxLut passes missing a render pass or lut', async () => {
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera();
    await expect(buildPostProcessing({}, [{ kind: 'agxLut', lut: {} }]).ready).rejects.toThrow(/render pass first/);
    await expect(buildPostProcessing({}, [{ kind: 'render', scene, camera }, { kind: 'agxLut' }]).ready).rejects.toThrow(/needs a lut/);
  });
});

describe('the reference shots’ hooks', () => {
  it('leaves a chain’s TRAA out with temporal off, and keeps it by default', async () => {
    const passes = [{ kind: 'render' }, { kind: 'ao' }, { kind: 'traa' }, { kind: 'output' }];
    built.length = 0;
    const on = await createWebGPU(fakeCanvas());
    await on.post(passes).ready;
    expect(built.at(-1).passes.map((p) => p.kind)).toEqual(['render', 'ao', 'traa', 'output']);
    const off = await createWebGPU(fakeCanvas(), { temporal: false });
    await off.post(passes).ready;
    expect(built.at(-1).passes.map((p) => p.kind)).toEqual(['render', 'ao', 'output']);
  });

  it('jitters through the renderer’s render only once asked', async () => {
    const gfx = await createWebGPU(fakeCanvas());
    const own = vi.fn();
    const renderer = made.at(-1);
    renderer.render = own;
    expect(typeof gfx.jitter).toBe('function');
    expect(renderer.render).toBe(own);
    gfx.jitter(0);
    expect(renderer.render).not.toBe(own);
    gfx.jitter(null);
  });
});

describe('adapterLimits', () => {
  it('asks for the adapter’s own values of the limits a chain can exceed', async () => {
    const gpu = { requestAdapter: async () => ({ limits: { maxColorAttachmentBytesPerSample: 128, maxColorAttachments: 8, maxStorageBuffersPerShaderStage: 10, maxBindGroups: 4 } }) };
    expect(await adapterLimits(gpu)).toEqual({ maxColorAttachmentBytesPerSample: 128, maxColorAttachments: 8, maxStorageBuffersPerShaderStage: 10 });
    expect(RAISED_LIMITS).toContain('maxColorAttachmentBytesPerSample');
  });
  it('asks for the adapter’s longest texture side too: 8192 by default is under an 8K screen at Ultra', async () => {
    expect(RAISED_LIMITS).toContain('maxTextureDimension2D');
    const gpu = { requestAdapter: async () => ({ limits: { maxTextureDimension2D: 16384 } }) };
    expect(await adapterLimits(gpu)).toEqual({ maxTextureDimension2D: 16384 });
  });
  it('asks for storage buffer and max buffer limits too so OIDN and GPU BVHs run in a single pass', async () => {
    expect(RAISED_LIMITS).toContain('maxStorageBufferBindingSize');
    expect(RAISED_LIMITS).toContain('maxBufferSize');
    const gpu = { requestAdapter: async () => ({ limits: { maxStorageBufferBindingSize: 2147483644, maxBufferSize: 4294967292 } }) };
    expect(await adapterLimits(gpu)).toEqual({ maxStorageBufferBindingSize: 2147483644, maxBufferSize: 4294967292 });
  });
  it('exposes lazy attachPathTracer and attachHybridReflections hooks with clean WebGL2 fallbacks', async () => {
    const gl = await createWebGPU(fakeCanvas(), { forceWebGL: true });
    const glPt = await gl.attachPathTracer({}, {});
    const glRefl = await gl.attachHybridReflections({}, {});
    expect(glPt.available).toBe(false);
    expect(glPt.renderFrame()).toBe(false);
    expect(glRefl.available).toBe(false);
    expect(glRefl.render()).toBe(false);
    gl.dispose();

    const gpu = await createWebGPU(fakeCanvas());
    expect(typeof gpu.attachPathTracer).toBe('function');
    expect(typeof gpu.attachHybridReflections).toBe('function');
    gpu.dispose();
  });
  it('is nothing without WebGPU, an adapter, or when the adapter throws', async () => {
    expect(await adapterLimits(undefined)).toBeUndefined();
    expect(await adapterLimits({ requestAdapter: async () => null })).toBeUndefined();
    expect(await adapterLimits({ requestAdapter: async () => { throw new Error('no'); } })).toBeUndefined();
  });
});

describe('a compile linked where the frame draws (compileUnder)', () => {
  const rig = () => {
    const state = { target: 'canvas', mrt: null, seen: null };
    const asked = [];
    const contexts = { get: (rt, mrt, depth = 0) => asked.push([rt, mrt, depth]) };
    const renderer = {
      _renderContexts: contexts,
      getRenderTarget: () => state.target,
      getMRT: () => state.mrt,
      setRenderTarget: (t) => (state.target = t),
      setMRT: (m) => (state.mrt = m),
    };
    const scenePass = { renderTarget: 'scene-pass', getMRT: () => 'outputs' };
    // (three's compileAsync, as far as it matters: its context taken from the renderer's state, no depth said)
    const compileAsync = () => {
      renderer._renderContexts.get(state.target, state.mrt);
      state.seen = [state.target, state.mrt];
      return new Promise(() => {});
    };
    return { state, asked, contexts, renderer, scenePass, compileAsync };
  };

  it('takes its context under the scene pass’s target and outputs, at the pass’s depth, and gives all back at once', () => {
    const { state, asked, contexts, renderer, scenePass, compileAsync } = rig();
    const get = contexts.get;
    compileUnder(renderer, scenePass, compileAsync);
    expect(asked).toEqual([['scene-pass', 'outputs', PASS_DEPTH]]);
    expect(state.seen).toEqual(['scene-pass', 'outputs']);
    // (back before the compile resolves: a frame drawn meanwhile draws to the canvas, at its own depths)
    expect([state.target, state.mrt]).toEqual(['canvas', null]);
    expect(contexts.get).toBe(get);
  });

  it('takes the first lookup, compileAsync’s own, at the pass’s depth though it says one, lets any after it keep theirs, and gives all back when the compile throws', () => {
    const { state, asked, contexts, renderer, scenePass } = rig();
    const get = contexts.get;
    expect(() =>
      compileUnder(renderer, scenePass, () => {
        // (three r187's compileAsync says its own depth: its call depth plus one, 0 outside a frame)
        renderer._renderContexts.get('x', null, 0, 'camera');
        renderer._renderContexts.get('y', null, -1);
        throw new Error('lost');
      }),
    ).toThrow('lost');
    expect(asked).toEqual([
      ['x', null, PASS_DEPTH],
      ['y', null, -1],
    ]);
    expect([state.target, state.mrt]).toEqual(['canvas', null]);
    expect(contexts.get).toBe(get);
  });

  it('points the state three r187 gives back after each queued piece at what was, so a piece built between frames leaves the canvas drawn to', () => {
    const { state, contexts, renderer, scenePass } = rig();
    // (three r187's compileAsync, as far as it matters: its state taken and begun, its context looked up, its pieces queued
    // with a copy of that state, built after an await, each begun under its own target and MRT and finished back to the
    // state's outputs)
    renderer._callDepth = -1;
    const queued = [];
    renderer._beginPreCompile = function (s) {
      if (s.useFrameBufferTarget) this.setRenderTarget(s.renderTarget);
      this.setMRT(s.mrt);
      this._callDepth++;
      this._precompilationState = s;
    };
    renderer._finishPreCompile = function () {
      const s = this._precompilationState;
      if (s.useFrameBufferTarget) this.setRenderTarget(s.outputRenderTarget, s.activeCubeFace, s.activeMipmapLevel);
      this.setMRT(s.outputMRT);
      this._callDepth--;
      this._precompilationState = null;
    };
    const begin = renderer._beginPreCompile;
    const compileAsync = () => {
      const top = { useFrameBufferTarget: false, renderTarget: state.target, outputRenderTarget: state.target, activeCubeFace: 0, activeMipmapLevel: 0, mrt: state.mrt, outputMRT: state.mrt, item: null };
      renderer._beginPreCompile(top);
      contexts.get(state.target, state.mrt, renderer._callDepth, 'camera');
      queued.push({ ...renderer._precompilationState, useFrameBufferTarget: true, renderTarget: renderer.getRenderTarget(), mrt: renderer.getMRT() });
      renderer._finishPreCompile();
      return new Promise(() => {});
    };
    compileUnder(renderer, scenePass, compileAsync);
    expect([state.target, state.mrt]).toEqual(['canvas', null]);
    expect(renderer._beginPreCompile).toBe(begin);
    // (a piece built later: under the pass's target and outputs, and the canvas given back after it)
    renderer._beginPreCompile(queued[0]);
    expect([state.target, state.mrt]).toEqual(['scene-pass', 'outputs']);
    renderer._finishPreCompile();
    expect([state.target, state.mrt]).toEqual(['canvas', null]);
    expect(renderer._callDepth).toBe(-1);
  });

  it('compiles at the depth the pass was last seen drawing at, noted as it draws', () => {
    const { asked, renderer, scenePass, compileAsync } = rig();
    let drew = 0;
    scenePass.updateBefore = () => (drew += 1);
    notePassDepth(renderer, scenePass);
    notePassDepth(renderer, scenePass); // (once: a second note wraps nothing more)
    expect(scenePass.passDepth).toBeNull();
    // (the pipeline's quad at 0, a node drawn to a texture inside it, … : the pass updated with the renderer at 3)
    renderer._callDepth = 3;
    scenePass.updateBefore({});
    expect(drew).toBe(1);
    expect(scenePass.passDepth).toBe(4);
    compileUnder(renderer, scenePass, compileAsync);
    expect(asked).toEqual([['scene-pass', 'outputs', 4]]);
  });

  it('compiles as it did where there is no scene pass', () => {
    const { asked, renderer, compileAsync } = rig();
    compileUnder(renderer, null, compileAsync);
    expect(asked).toEqual([['canvas', null, 0]]);
  });
});

describe('what compileUnder leans on in the installed three', async () => {
  // (if either fails, three has changed how compileAsync or the frame takes its render context:
  // read docs/stack/three.md's paragraph on compileUnder, then mend or drop the override)
  const { readFile } = await import('node:fs/promises');
  const src = await readFile(new URL('../../node_modules/three/build/three.webgpu.js', import.meta.url), 'utf8');
  const body = (start) => {
    const i = src.indexOf(start);
    return i < 0 ? '' : src.slice(i, src.indexOf('\n\t}\n', i));
  };
  it('compileAsync takes its context, its first lookup, from the renderer’s target and MRT, before its first await but init and a drawing pipeline’s own', () => {
    const c = body('async compileAsync( scene, camera, targetScene = null');
    expect(c).not.toBe('');
    expect(c).toContain('this._renderContexts.get( renderTarget, this._mrt, this._callDepth, camera );');
    expect(c).toContain('const renderTarget = useFrameBufferTarget ? this._getFrameBufferTarget() : outputRenderTarget;');
    expect(c).toContain('const useFrameBufferTarget = this.needsFrameBufferTarget && this._renderTarget === null;');
    const awaits = [...c.matchAll(/await /g)].map((m) => m.index);
    const taken = c.indexOf('this._renderContexts.get(');
    expect(c.indexOf('this._beginPreCompile( precompilationState );')).toBeLessThan(taken);
    // (only the renderer's own init is awaited before the context is taken, and the drawing pipeline's prepare, which
    // three's standard pipeline does not give: its prepareAsync returns nothing, so nothing is awaited)
    expect(awaits.filter((i) => i < taken).map((i) => c.slice(i, c.indexOf(';', i) + 1))).toEqual(['await this.init();', 'await prepare;']);
    expect(c).toContain('if ( prepare !== undefined ) await prepare;');
    expect(src).toContain('prepareAsync( /* scene, camera */ ) {}');
  });
  it('compileAsync gives back, after each piece it builds, the outputs of the state it began with, which each piece queued copies', () => {
    const c = body('async compileAsync( scene, camera, targetScene = null');
    expect(c).toMatch(/const precompilationState = \{[^\n]*outputRenderTarget: useFrameBufferTarget \? outputRenderTarget : this\._renderTarget,[^\n]*outputMRT: this\._mrt \};/);
    const finish = body('_finishPreCompile() {');
    expect(finish).toContain('const { useFrameBufferTarget, outputRenderTarget, activeCubeFace, activeMipmapLevel, outputMRT, previousRenderContext, item, materialSide } = this._precompilationState;');
    expect(finish).toContain('if ( useFrameBufferTarget === true ) this.setRenderTarget( outputRenderTarget, activeCubeFace, activeMipmapLevel );');
    expect(finish).toContain('this.setMRT( outputMRT );');
    const queue = body('_createObjectPipeline( object, material, scene, camera, lightsNode, group, clippingContext, passId ) {');
    expect(queue).toContain('...this._precompilationState,');
    expect(queue).toContain('useFrameBufferTarget: true,');
  });
  it('the frame takes its context at its call depth, which a pass draws one deeper than the pipeline', () => {
    const r = body('_renderScene( scene, camera, useFrameBufferTarget = true )');
    expect(r).not.toBe('');
    expect(r).toContain('this._callDepth ++;');
    expect(r).toContain('this._renderContexts.get( renderTarget, this._mrt, this._callDepth, camera );');
    expect(src).toContain('this._callDepth = -1;');
    expect(PASS_DEPTH).toBe(1);
  });
});

describe('the node renderer’s own loop, rested while nothing draws (restWhenIdle)', async () => {
  const { restWhenIdle } = await import('./webgpu');
  // three's Animation, as r186 has it: start() steps at once and asks its context for the next
  const make = () => {
    const frames = new Map();
    let next = 1;
    const raf = {
      requestAnimationFrame: (cb) => (frames.set(next, cb), next++),
      cancelAnimationFrame: (id) => frames.delete(id),
    };
    const anim = {
      ctx: raf,
      id: null,
      steps: 0,
      loop: null,
      start: vi.fn(() => {
        const update = () => {
          anim.id = anim.ctx.requestAnimationFrame(update);
          anim.steps += 1;
        };
        update();
      }),
      stop: vi.fn(() => {
        anim.ctx.cancelAnimationFrame(anim.id);
        anim.id = null;
      }),
      getContext: () => anim.ctx,
      setContext: (c) => (anim.ctx = c),
      getAnimationLoop: () => anim.loop,
    };
    anim.start();
    const drawn = [];
    const renderer = {
      _animation: anim,
      render: vi.fn(function (s) {
        drawn.push([s, anim.id !== null]);
        return 'drawn';
      }),
      compute: vi.fn(),
    };
    const beat = (n = 1) => {
      for (let i = 0; i < n; i++) {
        const now = [...frames.values()];
        frames.clear();
        for (const cb of now) cb(0);
      }
    };
    return { anim, renderer, beat, drawn, frames };
  };

  it('stops three’s loop after its idle frames with no draw, and starts it before the next draw', () => {
    const { anim, renderer, beat, drawn, frames } = make();
    const rest = restWhenIdle(renderer, { idle: 3 });
    beat(1); // (the frame three asked for before it was watched)
    beat(2);
    expect(anim.stop).not.toHaveBeenCalled();
    beat(1);
    expect(anim.stop).toHaveBeenCalledTimes(1);
    expect(rest.resting).toBe(true);
    expect(frames.size).toBe(0);
    const steps = anim.steps;
    expect(renderer.render('scene')).toBe('drawn');
    expect(drawn).toEqual([['scene', true]]);
    expect(anim.steps).toBe(steps + 1); // (the clock stepped before the draw)
    expect(rest.resting).toBe(false);
  });

  it('asks for no frame of its own: one callback a beat, three’s', () => {
    const { renderer, beat, frames } = make();
    restWhenIdle(renderer, { idle: 100 });
    for (let i = 0; i < 5; i++) {
      beat(1);
      expect(frames.size).toBe(1);
    }
  });

  it('never stops it while a world draws each frame, nor while three has a loop of its own set', () => {
    const { anim, renderer, beat } = make();
    restWhenIdle(renderer, { idle: 3 });
    for (let i = 0; i < 10; i++) {
      renderer.render('scene');
      beat(1);
    }
    expect(anim.stop).not.toHaveBeenCalled();
    anim.loop = () => {};
    beat(10);
    expect(anim.stop).not.toHaveBeenCalled();
  });

  it('gives the renderer back its draws and three its context on dispose', () => {
    const { anim, renderer } = make();
    const own = renderer.render;
    const ctx = anim.ctx;
    const rest = restWhenIdle(renderer, { idle: 2 });
    rest.dispose();
    expect(renderer.render).toBe(own);
    expect(anim.ctx).toBe(ctx);
  });

  it('leans on what three r186 has: a renderer’s _animation with start, stop, its context and its loop', async () => {
    const { readFile } = await import('node:fs/promises');
    const src = await readFile(new URL('../../node_modules/three/src/renderers/common/Animation.js', import.meta.url), 'utf8');
    for (const m of ['start()', 'stop()', 'getContext()', 'setContext( context )', 'getAnimationLoop()', 'this._requestId = this._context.requestAnimationFrame( update );', 'this._context.cancelAnimationFrame( this._requestId );', 'this.nodes.nodeFrame.update();']) expect(src).toContain(m);
    const r = await readFile(new URL('../../node_modules/three/src/renderers/common/Renderer.js', import.meta.url), 'utf8');
    expect(r).toContain('this._animation = new Animation( this, this._nodes, this.info );');
    expect(r).toContain('this._animation.start();');
  });
});

describe('what the node renderer keeps of a world after it’s gone (leftBehind)', async () => {
  const { leftBehind } = await import('./webgpu');
  const drawOf = (scene) => {
    const o = { scene, dispose: vi.fn(() => set.delete(o)) };
    return o;
  };
  let set;
  const renderer = () => ({ _objects: { _renderObjects: set } });

  it('lets go, after the next world’s first frame, of what was drawn for a scene it doesn’t draw', () => {
    set = new Set();
    const old = {};
    const a = drawOf(old);
    const b = drawOf(old);
    set.add(a).add(b);
    const behind = leftBehind(renderer());
    behind.leave();
    expect(a.dispose).not.toHaveBeenCalled();
    const next = drawOf({});
    set.add(next);
    expect(behind.sweep()).toBe(2);
    expect(a.dispose).toHaveBeenCalled();
    expect(b.dispose).toHaveBeenCalled();
    expect(next.dispose).not.toHaveBeenCalled();
    expect([...set]).toEqual([next]);
    // (once: nothing noted until the next leave)
    expect(behind.sweep()).toBe(0);
  });

  it('keeps what was drawn for a scene the next world draws again', () => {
    set = new Set();
    const kept = {};
    const a = drawOf(kept);
    set.add(a);
    const behind = leftBehind(renderer());
    behind.leave();
    set.add(drawOf(kept));
    expect(behind.sweep()).toBe(0);
    expect(a.dispose).not.toHaveBeenCalled();
  });

  it('empties the render lists as the world goes, and after the sweep lets go of the builds and geometries no draw uses', () => {
    set = new Set();
    const old = {};
    const a = drawOf(old);
    const kept = drawOf({});
    const oldBuild = {};
    const keptBuild = {};
    const states = new Map([
      [a, { nodeBuilderState: oldBuild }],
      [kept, { nodeBuilderState: keptBuild }],
    ]);
    a.geometry = { id: 'old' };
    kept.geometry = { id: 'kept' };
    set.add(a);
    const list = { clear: vi.fn() };
    const lists = new Set([list]);
    const freeOld = vi.fn();
    const freeKept = vi.fn();
    const r = {
      _objects: { _renderObjects: set },
      _renderLists: { _activeLists: lists },
      _nodes: { get: (o) => states.get(o) ?? {}, nodeBuilderCache: new Map([['old', oldBuild], ['kept', keptBuild]]) },
      // (three r187's: each geometry drawn tracked by a weak reference, let go by its data's onDispose)
      _geometries: { _tracked: new Set([new WeakRef(a.geometry), new WeakRef(kept.geometry)]), get: (g) => new Map([[a.geometry, { onDispose: freeOld }], [kept.geometry, { onDispose: freeKept }]]).get(g) },
    };
    const behind = leftBehind(r);
    behind.leave();
    expect(list.clear).toHaveBeenCalled();
    expect(lists.size).toBe(0);
    set.add(kept);
    behind.sweep();
    expect([...r._nodes.nodeBuilderCache.keys()]).toEqual(['kept']);
    expect(freeOld).toHaveBeenCalled();
    expect(freeKept).not.toHaveBeenCalled();
  });

  it('does nothing on a renderer without three’s render objects', () => {
    const behind = leftBehind({});
    behind.leave();
    expect(behind.sweep()).toBe(0);
  });

  it('leans on what three r187 has: the renderer’s _objects, a Set of render objects each with its scene and a dispose', async () => {
    const { readFile } = await import('node:fs/promises');
    const src = await readFile(new URL('../../node_modules/three/src/renderers/common/RenderObjects.js', import.meta.url), 'utf8');
    for (const m of ['this._renderObjects = new Set();', 'this._renderObjects.delete( renderObject );', 'this._renderObjects.add( renderObject );']) expect(src).toContain(m);
    const one = await readFile(new URL('../../node_modules/three/src/renderers/common/RenderObject.js', import.meta.url), 'utf8');
    for (const m of ['this.scene = scene;', 'dispose() {', 'this.onDispose();']) expect(one).toContain(m);
    const r = await readFile(new URL('../../node_modules/three/src/renderers/common/Renderer.js', import.meta.url), 'utf8');
    expect(r).toContain('this._objects = new RenderObjects(');
    expect(r).toContain('this._nodes = new NodeManager(');
    expect(r).toContain('this._geometries = new Geometries(');
    expect(r).toContain('this._renderLists = new RenderLists(');
    const nodes = await readFile(new URL('../../node_modules/three/src/renderers/common/nodes/NodeManager.js', import.meta.url), 'utf8');
    for (const m of ['this.nodeBuilderCache = new Map();', 'renderObjectData.nodeBuilderState = nodeBuilderState;']) expect(nodes).toContain(m);
    const geometries = await readFile(new URL('../../node_modules/three/src/renderers/common/Geometries.js', import.meta.url), 'utf8');
    for (const m of ['this._tracked = new Set();', 'geometryData.onDispose = () => {', 'geometryData.ref = new WeakRef( geometry );', 'this._tracked.add( geometryData.ref );']) expect(geometries).toContain(m);
    const lists = await readFile(new URL('../../node_modules/three/src/renderers/common/RenderLists.js', import.meta.url), 'utf8');
    for (const m of ['this._activeLists = new Set();', 'list.clear();']) expect(lists).toContain(m);
  });
});

describe('the drawing buffer under the chip’s limit', () => {
  it('reads the device’s limit on WebGPU, the spec’s default where it will not say', () => {
    expect(bufferSide({ backend: { device: { limits: { maxTextureDimension2D: 16384 } } } })).toBe(16384);
    expect(bufferSide({ backend: { device: { limits: {} } } })).toBe(DEFAULT_SIDE);
    expect(bufferSide(null)).toBe(8192);
  });
  it('reads the context’s smallest limit on WebGL 2', () => {
    const gl = { MAX_VIEWPORT_DIMS: 1, MAX_TEXTURE_SIZE: 2, MAX_RENDERBUFFER_SIZE: 3, getParameter: (k) => ({ 1: [16384, 8192], 2: 16384, 3: 16384 })[k] };
    expect(bufferSide({ getContext: () => gl }, true)).toBe(8192);
    expect(
      bufferSide(
        {
          getContext: () => {
            throw new Error('lost');
          },
        },
        true,
      ),
    ).toBe(DEFAULT_SIDE);
  });
  it('lets every screen up to 8K through at Ultra’s ratios on a desktop chip, and cuts only past the limit', () => {
    // (a 4K monitor at 1×, Ultra's 1.5: 5760 × 3240)
    expect(fitSide(3840, 2160, 1.5, 16384)).toBe(1.5);
    // (a 5K Retina display: 5120 × 2880; a 6K: 6016 × 3384)
    expect(fitSide(2560, 1440, 2, 16384)).toBe(2);
    expect(fitSide(3008, 1692, 2, 16384)).toBe(2);
    // (an 8K screen at 1×, Ultra's 1.5: 11,520 × 6480)
    expect(fitSide(7680, 4320, 1.5, 16384)).toBe(1.5);
    // (the same at the default limit: held to 8191 across, where it was refused whole)
    expect(Math.floor(7680 * fitSide(7680, 4320, 1.5, 8192))).toBe(8191);
    expect(fitSide(0, 0, 2, 8192)).toBe(2);
  });
});
