// The node renderer's two kinds: three/webgpu's WebGPURenderer, initialised
// before the first frame, with three/tsl's PostProcessing for a post chain
// described as data. 'webgpu' is it on a WebGPU device; 'nodes-webgl' is
// the same renderer forced onto a WebGL 2 context (forceWebGL), for a
// browser without WebGPU or after a device loss, so the same node
// materials draw either way. Only a 'nodes' module gets either (backend.js):
// neither can run a ShaderMaterial, an onBeforeCompile patch or an
// EffectComposer, so a 'shader' pass is refused here. A lost device, or a
// lost WebGL 2 context, is reported through onLost; the runtime comes back
// on 'nodes-webgl'. Tone-mapped the house’s way (Neutral) and bloomed by
// the house’s numbers (lib/three/bloom) unless a world says otherwise,
// drawn the house’s way (lib/three/bloomNode), as the WebGL backend is.
//
// On a WebGPU device the depth buffer is reversed (GPU-first lane N2:
// three's reversedDepthBuffer, a 32-bit float depth with the far plane at
// 0), so a 2 km map has no z-fighting at its far end; over WebGL 2 it
// stays standard until measured there. `reversedDepth` forces either way
// (true over WebGL 2 is the lit fixture's measurement, not a default);
// gfx.reversedDepth says which it is.
//
// createWebGPU(canvas, { budget, onLost, alpha, toneMapping, exposure, forceWebGL, reversedDepth, temporal, trackTimestamp }) → Promise<gfx>
// (`temporal: false`, development's ?traa=off for the reference shots: a
// chain's TRAA pass left out, and gfx.jitter(i) moves the camera by shot
// i's sub-pixel offset, lib/three/jitter; gfx.jitter(null) stops)

import * as THREE from 'three';
import { settle } from '../lib/settle';
import { BLOOM } from '../lib/three/bloom';
import { createChainBloomNode, houseGlow } from '../lib/three/bloomNode';
import { agxToneMapNode } from '../lib/three/filmTone';
import { createAutoExposureNode } from '../astra/post/autoExposureNode';
import { createBlueNoiseDitherNode } from '../astra/post/ditherNode';
import { NODE_PASSES, temporal } from '../lib/three/light/post';
import { watchTextures } from './textureWatch';
import { setMipState } from '../lib/three/mipBias';
import { guardPipelines } from '../lib/three/pipelineGuard';
import { warmUntilQuiet } from '../lib/three/warmNodes';
import { fence } from '../lib/three/gpuWork';
import { flipDepthBias } from '../lib/three/depthBias';
import { guardShadowNodes } from '../lib/three/shadowGuard';
import { makeGfx } from './gfx';
import { createJitter } from '../lib/three/jitter';

export const hasWebGPU = () => typeof navigator !== 'undefined' && Boolean(navigator.gpu);

// Every THREE.Sprite draws the one geometry three makes with the first
// (Sprite.js's own), and the node renderer never makes its buffers again
// once it is disposed: a group given back with every geometry in it freed
// (lib/three's disposeTree, a Road stage left behind) took it with the
// sprite it held, and every sprite still drawn was left on buffers
// destroyed. On WebGPU each frame's submit then failed (the Road froze on
// one frame past Ithilien, under the Phial's glow and Orodruin's). It is
// three's, kept for the page, so it is never freed.
export function keepSpriteGeometry() {
  const shared = new THREE.Sprite().geometry;
  if (!shared.userData.kept) {
    shared.dispose = () => {};
    shared.userData.kept = true;
  }
  return shared;
}

// What a bloom pass adds on this backend: the glow the WebGL backend's
// UnrealBloomPass adds, so a world's bloom is the same on either. BloomNode
// blurs and weighs the mips as that pass does, but hands back strength ×
// the mips; UnrealBloomPass composites 3 × strength × the mips (its
// “backwards compatibility” with an older alpha-based glow), the brightest
// of their channels as its alpha, and adds both to the picture (additive,
// premultiplied: one and one). Plain BloomNode drew every glow at a third
// of the composer’s (Mario 64’s look: 18 dB off it, 32 dB and over with
// this; twin-parity’s mario64:look). Asked for by the pass (`composer:
// true`), so a world tuned on this backend’s own bloom (Battlefront’s
// chain, lib/three/light/post.js) keeps the glow it was tuned on.
export function composerGlow(tsl, glow) {
  const g = glow.rgb.mul(3);
  return tsl.vec4(g, tsl.max(g.r, tsl.max(g.g, g.b)));
}

// A bloom node's buffers at the sizes the composer's bloom has. Both halve
// the picture and halve again, UnrealBloomPass with Math.round and BloomNode
// with Math.floor: on an odd height (905 rows, a 724 px canvas at a ratio of
// 1.25) their half-size buffers are a row apart, 453 and 452, and the bright
// pass reads the picture between two of its rows at a place that drifts down
// the frame differently in each. A light a pixel thin and just over the
// threshold is halved under it by one and glows in the other (the Death
// Star's far deck strips, 3.2 against its look's 2.2: no halo on the
// composer, a full one here). Asked for with the composer's glow
// (`composer: true`); a bloom node without these buffers (another three) is
// left as it is.
export function composerSizes(glow) {
  const levels = glow?._renderTargetsHorizontal;
  if (!glow?._renderTargetBright || !Array.isArray(levels) || !Array.isArray(glow._renderTargetsVertical) || !Array.isArray(glow._separableBlurMaterials)) return glow;
  glow.setSize = function (width, height) {
    let w = Math.round(width / 2);
    let h = Math.round(height / 2);
    this._renderTargetBright.setSize(w, h);
    for (let i = 0; i < levels.length; i++) {
      this._renderTargetsHorizontal[i].setSize(w, h);
      this._renderTargetsVertical[i].setSize(w, h);
      this._separableBlurMaterials[i]?.invSize.value.set(1 / w, 1 / h); // (made at the node's setup)
      w = Math.round(w / 2);
      h = Math.round(h / 2);
    }
  };
  return glow;
}

// A chain's compile: its own passes made as well as loaded. A chain's
// passes (the bloom's eight, the output's quad, the lit chain's) are drawn
// by the chain itself, so compiling the scene links none of them, and
// waiting for the chain to load linked none either: the world's first frame
// made them all, 12 links and a second's stall in the Death Star trench's
// in software. Here the chain is drawn as a frame draws it, into one pixel
// and through the pipeline guard (lib/three/warmNodes), until a draw holds
// nothing back or CHAIN_WARM is up, so its passes are made a few at a time
// off the frame, for the state the world has set (a world enters its view
// before it compiles). With no guard (none on this renderer) it is drawn
// once. A chain let go before it was built, or as it warms, draws nothing.
// Then it waits for the graphics chip to have done what the warm draws gave
// it (lib/three/gpuWork's fence, asked without blocking): a driver finishes
// a pipeline at its first draw, SwiftShader compiles it there, and a first
// frame drawn behind that work waited for it all (the trench's copy, 0.9 s
// becoming 1.3 with the warm and no fence).
export const CHAIN_WARM = 4000; // ms at most, the warm and then the fence
export async function warmChain(renderer, render, { wait = CHAIN_WARM, warm = warmUntilQuiet, done = fence } = {}) {
  const warmed = await warm({ renderer, draw: render, reveal: false, wait });
  await done(renderer, { cap: wait });
  return warmed;
}

// the chain as data → a PostProcessing graph; `ready` resolves once the
// nodes are loaded, and render() draws nothing until then. A chain with any
// of the game light's passes goes to buildLitPost.
// The chain built says whether the picture is temporal, for the mip bias
// (lib/three/mipBias: −0.5 at native under TRAA, lane N2).
// Wrap a post-chain render() with optional live Tier-2/3 WebGPU path tracing
// when `?pt=1|settle|live` (or explicit `opts.pathTracer`) is active on WebGPU.
// Lazy-loads `livePathTracer.js` only when enabled; zero overhead when off.
function attachChainPathTracer(renderer, passes, { pathTracer = null } = {}) {
  const renderPass = passes.find((p) => p?.kind === 'render' && p.scene && p.camera);
  if (!renderPass || !renderer?.backend?.isWebGPUBackend || renderPass.camera?.isOrthographicCamera) return null;
  let ctrl = null;
  let disposed = false;
  let started = false;
  const shouldStart = () => {
    if (pathTracer === false) return false;
    if (pathTracer && typeof pathTracer === 'object') return pathTracer.enabled !== false;
    if (typeof window === 'undefined') return false;
    return /[?&#]pt=(?!0\b|off\b|false\b)/i.test(`${window.location.search}${window.location.hash}`);
  };
  if (shouldStart()) {
    started = true;
    import('../lib/three/livePathTracer.js')
      .then((mod) => {
        const modeCfg = pathTracer && typeof pathTracer === 'object' ? pathTracer : mod.readPathTracerMode();
        if (!modeCfg?.enabled || disposed) return;
        ctrl = mod.createLivePathTracer(renderer, renderPass.scene, renderPass.camera, {
          ...modeCfg,
          maxSamples: modeCfg.maxSamples ?? modeCfg.targetSamples,
        });
        if (typeof window !== 'undefined') window.__WEBGPU_PT__ = ctrl;
      })
      .catch(() => {});
  }
  return {
    tryRender() {
      if (disposed || !started || !ctrl) return false;
      const el = renderer.domElement;
      return ctrl.renderFrame(el?.width || 0, el?.height || 0);
    },
    get controller() {
      return ctrl;
    },
    dispose() {
      disposed = true;
      ctrl?.dispose?.();
      ctrl = null;
    },
  };
}

export function buildPostProcessing(renderer, passes, opts = {}) {
  setMipState({ temporal: temporal(passes) });
  if (passes.some((p) => NODE_PASSES.has(p.kind))) return buildLitPost(renderer, passes, opts);
  let post = null;
  let scenePass = null;
  let disposed = false;
  const ptOverlay = attachChainPathTracer(renderer, passes, opts);
  const free = () => {
    ptOverlay?.dispose?.();
    post?.dispose?.();
    scenePass?.dispose?.();
  };
  const ready = Promise.all([import('three/webgpu'), import('three/tsl'), import('three/addons/tsl/display/BloomNode.js')]).then(async ([webgpu, tsl, bloomMod]) => {
    post = new (webgpu.RenderPipeline ?? webgpu.PostProcessing)(renderer);
    let node = null;
    let displayEncoded = false;
    for (const p of passes) {
      if (p.kind === 'render') {
        // (samples: the multisampling of the scene's buffer, the renderer's
        // unless the pass says; a world whose composer drew into a plain
        // buffer asks for 0, or it draws four times the samples it did)
        scenePass = tsl.pass(p.scene, p.camera, p.samples === undefined ? {} : { samples: p.samples });
        node = scenePass.getTextureNode();
      } else if (p.kind === 'bloom') {
        if (!node) throw new Error('a bloom pass needs a render pass first');
        if (p.chain) {
          const glow = await createChainBloomNode(node, p);
          node = node.add(glow);
        } else {
          const glow = houseGlow(tsl, bloomMod.bloom(node, p.strength ?? BLOOM.strength, p.radius ?? BLOOM.radius, p.threshold ?? BLOOM.threshold), p);
          node = node.add(p.composer ? composerGlow(tsl, composerSizes(glow)) : glow);
        }
      } else if (p.kind === 'chainBloom') {
        if (!node) throw new Error('a bloom pass needs a render pass first');
        node = node.add(await createChainBloomNode(node, p));
      } else if (p.kind === 'autoExposure') {
        if (!node) throw new Error('an autoExposure pass needs a render pass first');
        const ae = createAutoExposureNode(tsl, node, p);
        node = ae.node;
      } else if (p.kind === 'agx') {
        if (!node) throw new Error('an agx pass needs a render pass first');
        node = agxToneMapNode(tsl, node, p);
        if (p.displayEncoded === true || p.outputLinear === false) displayEncoded = true;
      } else if (p.kind === 'agxLut') {
        if (!node) throw new Error('an agxLut pass needs a render pass first');
        if (!p.lut) throw new Error('an agxLut pass needs a lut');
        const [{ agxLutNode }, lutMod] = await Promise.all([
          import('../lib/three/webgpuParity.js'),
          import('three/addons/tsl/display/Lut3DNode.js'),
        ]);
        node = agxLutNode(tsl, lutMod.lut3D, node, p.lut, p.exposure ?? 0);
        displayEncoded = true;
      } else if (p.kind === 'dither') {
        if (!node) throw new Error('a dither pass needs a render pass first');
        node = createBlueNoiseDitherNode(tsl, node, p);
      } else if (p.kind === 'output') {
        // (the output transform is the renderer's own on this backend)
      } else if (p.kind === 'shader') throw new Error('a shader pass needs the webgl backend');
      else throw new Error(`unknown pass ${p.kind}`);
    }
    post.outputNode = node;
    if (displayEncoded) {
      post.outputColorTransform = false;
      post.needsUpdate = true;
    }
    // (let go before it was built, as a world's look switching its bloom
    // twice in a frame does: freed now, and nothing drawn with it)
    if (disposed) {
      free();
      post = null;
    }
    return post;
  });
  return {
    ready,
    get passes() {
      return passes;
    },
    // (the pass the scene is drawn into: gfx.compile links its programs there)
    get scenePass() {
      return notePassDepth(renderer, scenePass);
    },
    render: () => {
      if (ptOverlay?.tryRender()) return;
      post?.render();
    },
    get pathTracer() {
      return ptOverlay?.controller ?? null;
    },
    setSize: () => {},
    compile: () => settle(ready.then((built) => (built && !disposed ? warmChain(renderer, () => !disposed && post?.render()) : null)), 2 * CHAIN_WARM + 1000),
    dispose: () => {
      disposed = true;
      free();
    },
  };
}

// The game light's chain (ssgi, denoise, ao, ssr, godrays, lensflare, lut,
// traa, smaa beside render, bloom and output: lib/three/light/post.js),
// built by lib/three/light/passes.js, the one place their addons are
// imported; the same face as buildPostProcessing's.
export function buildLitPost(renderer, passes, opts = {}) {
  let chain = null;
  let disposed = false;
  const ptOverlay = attachChainPathTracer(renderer, passes, opts);
  const ready = import('../lib/three/light/passes.js')
    .then(({ buildChain }) => buildChain(renderer, passes))
    .then((c) => {
      // (disposed before it was built: nothing of it is kept)
      if (disposed) c.dispose();
      else chain = c;
      return c.pipeline;
    });
  return {
    ready,
    get passes() {
      return passes;
    },
    // (the built chain's parts, its bloom for a world's own controls: none till ready)
    get parts() {
      return chain?.parts ?? null;
    },
    get scenePass() {
      return notePassDepth(renderer, chain?.parts?.scenePass ?? null);
    },
    get pathTracer() {
      return ptOverlay?.controller ?? null;
    },
    render: () => {
      if (ptOverlay?.tryRender()) return;
      chain?.pipeline.render();
    },
    setSize: () => {},
    compile: () => settle(ready.then(() => (chain && !disposed ? warmChain(renderer, () => !disposed && chain?.pipeline.render()) : null)), 2 * CHAIN_WARM + 1000),
    dispose: () => {
      disposed = true;
      ptOverlay?.dispose?.();
      chain?.dispose();
    },
  };
}

// A compile linked where the frame draws. A program is made for the render
// context it is drawn in: three keys that context by the attachments drawn
// into, the MRT outputs and the renderer's call depth (RenderContexts.get(
// renderTarget, mrt, callDepth)), and keys a pipeline through it. A world drawn
// through a post chain draws its scene into the chain's scene pass, its target
// and MRT, some calls deep (the pass draws from inside the pipeline's own draw,
// and a chain that renders nodes to textures nests further: Hogwarts' lit
// chain draws its scene four deep).
// three's compileAsync asks for its context with the renderer's own target
// and at the depth of the call (0.186 with no depth at all; 0.187 at its call
// depth plus one, 0 outside a frame), so everything it compiled was compiled
// for another context, and the frame then linked its own: entering the Great
// Hall, 70 of some 77 programs linked inside frames, a hitch at every door and
// the Sorting's cut. Here the compile starts under the scene pass's target and
// MRT and at the depth the pass last drew at (passDepth: noted as it draws;
// one, the shallowest a pass can be, before its first frame), and is given
// back at once: compileAsync takes its context synchronously, before its
// first await, once the renderer is initialised, so a frame drawn while the
// compile finishes draws as it always did. (three's own PassNode.compileAsync
// holds the target across the await, and a frame in between would draw the
// picture into the pass's buffer.) Without a scene pass the compile is as it
// was. The depth is passed by wrapping the renderer's context lookup for its
// first call, which is compileAsync's own: no change to three's files. And
// since 0.187 compileAsync builds its queued pieces later, each under the
// target and MRT it was queued with, and gives back after each the state it
// took at the start (_beginPreCompile's state: outputRenderTarget,
// outputMRT): that state is pointed at what was before compileUnder, so a
// piece built between two frames leaves the renderer drawing to the canvas,
// not into the pass's buffer. webgpu.test.js reads three's installed source
// and fails the day a fact this leans on changes: compileAsync's lookup and
// the state it gives back, and the frame's lookup at its call depth.
// docs/stack/three.md says how to drop it.
//   compileUnder(renderer, scenePass, compile) → what compile() returned
export const PASS_DEPTH = 1; // (the least a scene pass draws at: inside the pipeline's own draw)
// the depth a pass's scene is drawn at, noted each time it draws: its draw is the
// renderer's own render, one deeper than whatever is drawing when the pass updates
export function notePassDepth(renderer, scenePass) {
  if (!scenePass?.updateBefore || scenePass.passDepth !== undefined) return scenePass;
  const update = scenePass.updateBefore.bind(scenePass);
  scenePass.passDepth = null;
  scenePass.updateBefore = (frame) => {
    const depth = renderer._callDepth;
    if (Number.isInteger(depth)) scenePass.passDepth = depth + 1;
    return update(frame);
  };
  return scenePass;
}
export function compileUnder(renderer, scenePass, compile) {
  const target = scenePass?.renderTarget ?? null;
  if (!target) return compile();
  const was = renderer.getRenderTarget();
  const wasFace = renderer.getActiveCubeFace?.() ?? 0;
  const wasMip = renderer.getActiveMipmapLevel?.() ?? 0;
  const wasMRT = renderer.getMRT();
  const contexts = renderer._renderContexts;
  const get = contexts?.get;
  const ownGet = Boolean(contexts) && Object.hasOwn(contexts, 'get');
  const begin = renderer._beginPreCompile;
  const ownBegin = Object.hasOwn(renderer, '_beginPreCompile');
  // (each wrapper below is for one call: it puts three's own back as it is called, and the finally as the compile returns)
  const putGet = () => {
    if (!get) return;
    if (ownGet) contexts.get = get;
    else delete contexts.get;
  };
  const putBegin = () => {
    if (typeof begin !== 'function') return;
    if (ownBegin) renderer._beginPreCompile = begin;
    else delete renderer._beginPreCompile;
  };
  renderer.setRenderTarget(target);
  renderer.setMRT(scenePass.getMRT?.() ?? null);
  const at = scenePass.passDepth ?? PASS_DEPTH;
  // (the first lookup is compileAsync's own; any after it, a draw nested in the compile, keeps its depth)
  if (get)
    contexts.get = (rt, mrt, depth, ...rest) => {
      putGet();
      return get.call(contexts, rt, mrt, at, ...rest);
    };
  // (the state compileAsync gives back after each of its pieces: what was, not the pass's)
  if (typeof begin === 'function')
    renderer._beginPreCompile = function (state) {
      putBegin();
      if (state && typeof state === 'object') Object.assign(state, { outputRenderTarget: was, activeCubeFace: wasFace, activeMipmapLevel: wasMip, outputMRT: wasMRT });
      return begin.call(this, state);
    };
  try {
    return compile();
  } finally {
    putGet();
    putBegin();
    renderer.setRenderTarget(was, wasFace, wasMip);
    renderer.setMRT(wasMRT);
  }
}

// The limits a device is asked for: the adapter's own values for the ones a
// world's chain can exceed at the defaults. Nothing when there is no WebGPU
// (the renderer then draws on WebGL 2) or the adapter will not say.
// `maxTextureDimension2D` with them: its default is 8192, and Ultra on an 8K
// screen at 1× asks for a drawing buffer 11,520 across
// (docs/decisions/2026-12-14-the-drawing-buffer-is-the-chips-to-limit.md).
// Include maxStorageBufferBindingSize + maxBufferSize so oidn-webgpu runs in
// a single GPU submission (instead of 15 slow tiles) and @pmndrs/bvh +
// @pmndrs/reflections fit large scene BVHs cleanly on desktop GPUs.
export const RAISED_LIMITS = [
  'maxColorAttachmentBytesPerSample',
  'maxColorAttachments',
  'maxStorageBuffersPerShaderStage',
  'maxSampledTexturesPerShaderStage',
  'maxSamplersPerShaderStage',
  'maxTextureDimension2D',
  'maxStorageBufferBindingSize',
  'maxBufferSize',
];
// The longest side a node renderer's drawing buffer and targets may have:
// the device's own limit on WebGPU (the spec's default where it will not
// say), the context's on WebGL 2 (lib/three/renderer's maxSide reads the same three).
export const DEFAULT_SIDE = 8192; // _source: the WebGPU spec's default maxTextureDimension2D
export function bufferSide(renderer, onWebGL = false) {
  if (!onWebGL) {
    const side = renderer?.backend?.device?.limits?.maxTextureDimension2D;
    return Number.isFinite(side) && side > 0 ? side : DEFAULT_SIDE;
  }
  try {
    const gl = renderer.getContext();
    const vp = gl.getParameter(gl.MAX_VIEWPORT_DIMS);
    return Math.min(gl.getParameter(gl.MAX_TEXTURE_SIZE), gl.getParameter(gl.MAX_RENDERBUFFER_SIZE), vp?.[0] ?? Infinity, vp?.[1] ?? Infinity) || DEFAULT_SIDE;
  } catch {
    return DEFAULT_SIDE;
  }
}
// (a canvas of w × h CSS pixels at `ratio`, no side past the limit: a hair
// under, as lib/three/renderer's fitRatio has it for the classic renderer)
export const fitSide = (w, h, ratio, side) => (w > 0 && h > 0 ? Math.min(ratio, (side - 0.5) / w, (side - 0.5) / h) : ratio);
const navigatorGpu = () => (typeof navigator !== 'undefined' ? navigator.gpu : undefined);
async function firstAdapter(gpu = navigatorGpu()) {
  try {
    return (await gpu?.requestAdapter?.({ powerPreference: 'high-performance' })) ?? null;
  } catch {
    return null;
  }
}
function limitsOf(adapter) {
  if (!adapter?.limits) return undefined;
  const limits = {};
  for (const k of RAISED_LIMITS) if (typeof adapter.limits[k] === 'number') limits[k] = adapter.limits[k];
  return Object.keys(limits).length ? limits : undefined;
}
export async function adapterLimits(gpu = navigatorGpu()) {
  return limitsOf(await firstAdapter(gpu));
}
// (a fallback adapter, WebGPU drawn on the CPU: the adapter's info says so
// where the browser follows the spec's newer shape, the adapter itself
// where it follows the older one, and the device's adapterInfo after init)
export const isFallback = (adapter, device = null) => Boolean(device?.adapterInfo?.isFallbackAdapter ?? adapter?.info?.isFallbackAdapter ?? adapter?.isFallbackAdapter);

// The node renderer's own frame loop rested while nothing draws. three
// starts a requestAnimationFrame chain of its own when the renderer is made
// (renderer._animation: it moves the nodes' frame clock) and runs it until
// the renderer is disposed; the runtime keeps its renderer between worlds,
// so after Hogwarts, Earth or Middle-earth the Classic page was woken at the
// display's rate for nothing. Here three's loop stops once `idle` frames
// have passed with no draw (a world up draws every frame its wants() allows,
// so it stops only under a world that holds still, or none), and starts
// again inside the next draw, before it: three's start() steps the clock at
// once, so that draw is stepped as every other is. `_animation` is three's
// own: webgpu.test.js pins what is leaned on, so an upgrade that renames it
// fails there.
//
// restWhenIdle(renderer, { idle }) → { resting, dispose() }
export function restWhenIdle(renderer, { idle = 120 } = {}) {
  const anim = renderer._animation;
  const raf = anim?.getContext?.();
  if (!anim || typeof anim.start !== 'function' || typeof anim.stop !== 'function' || typeof anim.setContext !== 'function' || typeof raf?.requestAnimationFrame !== 'function') return { resting: false, dispose() {} };
  let quiet = 0;
  let resting = false;
  // (three's own beat counted as it comes, through the context it asks its
  // frames of: no frame asked for beside it)
  anim.setContext({
    requestAnimationFrame: (cb) =>
      raf.requestAnimationFrame((time, xr) => {
        cb(time, xr);
        quiet += 1;
        if (quiet >= idle && !resting && anim.getAnimationLoop?.() == null) {
          resting = true;
          anim.stop();
        }
      }),
    cancelAnimationFrame: (id) => raf.cancelAnimationFrame(id),
  });
  const wake = () => {
    quiet = 0;
    if (!resting) return;
    resting = false;
    anim.start();
  };
  const own = {};
  for (const name of ['render', 'renderAsync', 'compute', 'computeAsync']) {
    const fn = renderer[name];
    if (typeof fn !== 'function') continue;
    own[name] = fn;
    renderer[name] = function (...args) {
      wake();
      return fn.apply(this, args);
    };
  }
  return {
    get resting() {
      return resting;
    },
    dispose() {
      for (const [name, fn] of Object.entries(own)) renderer[name] = fn;
      anim.setContext(raf);
      // (three's dispose stops its loop either way)
      resting = false;
    },
  };
}

// What the node renderer keeps of a world after it's gone. three keeps a
// render object for every mesh, material and pass it has drawn
// (renderer._objects._renderObjects), each holding its scene, and lets one
// go only when its mesh, material or geometry is disposed. A world's own are;
// what the page-life caches share between visits (a model's geometry and
// materials, a label's canvas) is not, so every world the runtime let go of
// stayed whole, scene and all, on the renderer it keeps: the Shire's heap
// grew 38 MB a visit. Three more of its own outlive a world the same way:
// its shader builds (renderer._nodes.nodeBuilderCache), each holding the
// material it was built for, and its geometries (renderer._geometries:
// three r187 tracks each by a weak reference in _tracked, its buffers let go
// by its data's onDispose, and a geometry never disposed is never let go,
// its buffers on the chip with it); and its render lists hold the last frame's
// meshes until ten more frames are drawn, which none are with no world up.
// leave() notes what is drawn as the last world goes (unmount: none is up)
// and empties the lists; sweep(), after the next world's first frame, lets
// go of what was noted for a scene that world doesn't draw, then of every
// build and geometry no draw left uses (a geometry let go of goes up again
// when it's next drawn, as three does after a dispose). Not at leave: a
// render object let go of releases its pipeline when it is the last to use
// it, and the next world, here the same one again, would link it again. A
// scene drawn again (one a world keeps between visits) keeps its own.
// three's module-level model nodes (modelWorldMatrix and its five kin, one
// of each for every renderer in the page) keep the last mesh drawn, and so
// its scene, until another world draws: leave() lets go of it (about 8 MB
// a Shire visit). Each sets its object3d from the frame before reading it,
// so a null there is never seen. What still outlives a world is three's
// _bindingGroupsCache (NodeBuilder.js), which nothing outside three can
// clear: the runtime's hand-off has the upstream note.
// These are three's own: webgpu.test.js pins what is leaned on.
//
// leftBehind(renderer, shared = sharedModelNodes(…)) → { leave(), sweep() → render objects let go of }
export function leftBehind(renderer, shared = []) {
  let noted = null;
  const drawn = () => renderer?._objects?._renderObjects;
  return {
    leave() {
      for (const node of shared) node.object3d = null;
      const all = drawn();
      noted = all instanceof Set ? new Set(all) : null;
      const lists = renderer?._renderLists?._activeLists;
      if (lists instanceof Set) {
        for (const list of lists) list.clear?.();
        lists.clear();
      }
    },
    sweep() {
      const all = drawn();
      if (!noted || !(all instanceof Set)) return 0;
      const live = new Set();
      for (const o of all) if (!noted.has(o)) live.add(o.scene);
      let gone = 0;
      for (const o of noted) {
        if (!all.has(o) || live.has(o.scene)) continue;
        o.dispose();
        gone += 1;
      }
      noted = null;
      // what the draws let go of leave behind: builds and geometries no draw uses
      const builds = new Set();
      const shapes = new Set();
      for (const o of all) {
        builds.add(renderer._nodes?.get?.(o)?.nodeBuilderState);
        shapes.add(o.geometry);
      }
      const cache = renderer._nodes?.nodeBuilderCache;
      if (cache instanceof Map) for (const [key, state] of [...cache]) if (!builds.has(state)) cache.delete(key);
      const geometries = renderer._geometries;
      const tracked = geometries?._tracked;
      if (tracked instanceof Set)
        for (const ref of [...tracked]) {
          const geometry = ref?.deref?.();
          if (geometry && !shapes.has(geometry)) geometries.get?.(geometry)?.onDispose?.();
        }
      return gone;
    },
  };
}

// the model nodes three/tsl exports once for the page: every ModelNode in it
// sharedModelNodes(tsl, ModelNode) → [node]
export function sharedModelNodes(tsl, ModelNode) {
  return typeof ModelNode === 'function' ? Object.values(tsl).filter((v) => v instanceof ModelNode) : [];
}

// (hdr, lane H1: a half-float canvas, which three configures with the
// 'extended' tone-mapping mode, so an HDR display shows the chain's range)
export async function createWebGPU(canvas, { budget, onLost, alpha = true, toneMapping = THREE.NeutralToneMapping, exposure = 1, forceWebGL = false, reversedDepth = null, temporal = true, hdr = false, trackTimestamp = false, invalidate = null } = {}) {
  const { WebGPURenderer, NodeMaterialObserver, ShadowNode, ModelNode } = await import('three/webgpu');
  // (a shadow map three has freed is passed by, not read: lib/three/shadowGuard.js)
  guardShadowNodes(ShadowNode);
  keepSpriteGeometry();
  // (a texture a world slides along its surface is drawn where it is: ./textureWatch.js)
  watchTextures(NodeMaterialObserver);
  // A device is made with its adapter's own limits where the defaults are
  // tighter than the chip: a post chain's five colour targets cost more a
  // sample than the default 32 bytes on some chains, and a chip that can
  // take 128 should (the laptop's did not, and drew black, until asked).
  const chosen = forceWebGL ? null : await firstAdapter();
  // (a fallback adapter is WebGPU drawn on the CPU: no GPU, so the make is
  // refused before a renderer is made, and the runtime makes the node
  // renderer over WebGL 2 instead)
  if (isFallback(chosen)) throw new Error('a fallback adapter: no GPU under WebGPU');
  const requiredLimits = limitsOf(chosen);
  // (no adapter, no limits: three would fall back to WebGL 2 by itself, so the standard buffer there)
  // (asked for outright, it is honoured over WebGL 2 too: the fixture's measurement there)
  const asked = Boolean(reversedDepth ?? (!forceWebGL && requiredLimits !== undefined));
  const renderer = new WebGPURenderer({ canvas, alpha, antialias: budget?.antialias ?? true, powerPreference: 'high-performance', forceWebGL, requiredLimits, reversedDepthBuffer: asked, ...(hdr ? { outputType: THREE.HalfFloatType } : {}), ...(trackTimestamp ? { trackTimestamp: true } : {}) });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = toneMapping;
  renderer.toneMappingExposure = exposure;
  if (alpha) renderer.setClearColor(0x000000, 0);
  await renderer.init();
  // (and the device's own word after init: three asked for its adapter itself)
  if (!forceWebGL && isFallback(null, renderer.backend?.device)) {
    renderer.dispose();
    throw new Error('a fallback adapter: no GPU under WebGPU');
  }
  // (no frame waits for a pipeline: lib/three/pipelineGuard, the node
  // renderer's frame guard, on its WebGL 2 backend as on WebGPU)
  const guard = guardPipelines(renderer, { invalidate });
  // (three's own frame loop, rested while nothing draws: restWhenIdle above)
  const rest = restWhenIdle(renderer);
  // (three's renderer, asked for WebGPU and finding no adapter, quietly
  // draws on its WebGL 2 backend: that's the nodes-webgl kind, whatever
  // was asked, and the canvas is what says it's lost)
  const onWebGL = forceWebGL || Boolean(renderer.backend?.isWebGLBackend);
  let lost = false;
  let released = false; // (disposing destroys the device, and a destroyed device says it's lost: not a loss)
  // (what was lost, for the chip's record: the device's reason and message,
  // a hung chip's DXGI_ERROR_DEVICE_HUNG among them, and the adapter's
  // vendor and architecture; lib/gpuProbe's noteLoss keeps it)
  // (three r186 keeps no adapter on its backend; the device's adapterInfo
  // names the chip: without it every loss was kept for a blank chip, and
  // the next visit's tier, judged for the real one, wrote over its count)
  const info = renderer.backend?.device?.adapterInfo ?? chosen?.info ?? null;
  const adapter = info ? { vendor: String(info.vendor ?? ''), architecture: String(info.architecture ?? '') } : null;
  const gone = (why) => {
    if (lost || released || why?.reason === 'destroyed') return;
    lost = true;
    onLost?.({ reason: why?.reason ?? null, message: why?.message ?? null, adapter });
  };
  // on WebGL 2 the canvas says when the context goes (as the classic
  // renderer's does); on WebGPU the device does
  const onContextLost = (e) => {
    e.preventDefault();
    gone({ reason: 'context', message: e.statusMessage ?? null });
  };
  if (onWebGL) canvas.addEventListener('webglcontextlost', onContextLost);
  else renderer.backend?.device?.lost?.then(gone);
  let jitter = null; // (made on the first gfx.jitter: until then render is three's own)
  let lastPost = null; // (the chain the world draws through now: compile links into its scene pass)
  let unhookDirectPt = null;
  if (!onWebGL && typeof window !== 'undefined' && /[?&#]pt=(?!0\b|off\b|false\b)/i.test(`${window.location.search}${window.location.hash}`)) {
    import('../lib/three/directPathTracer.js').then((m) => { if (!released) unhookDirectPt = m.installDirectRenderPathTracer(renderer); }).catch(() => {});
  }
  const gfx = makeGfx({
    backend: onWebGL ? 'nodes-webgl' : 'webgpu',
    renderer,
    canvas,
    compile: (root, camera, scene) => settle(compileUnder(renderer, lastPost?.scenePass ?? null, () => renderer.compileAsync(root, camera, scene ?? root)), 4000),
    upload: (root) =>
      root.traverse((o) => {
        for (const m of Array.isArray(o.material) ? o.material : o.material ? [o.material] : []) {
          for (const v of Object.values(m)) {
            if (v?.isTexture && v.image) {
              try {
                renderer.initTexture(v);
              } catch {
                /* it goes up on its first frame */
              }
            }
          }
        }
      }),
    post: (passes) => {
      const made = buildPostProcessing(renderer, temporal ? passes : passes.filter((p) => p.kind !== 'traa'));
      // (a chain let go is no longer where the world draws)
      const free = made.dispose;
      made.dispose = () => {
        if (lastPost === made) lastPost = null;
        free();
      };
      // (the depth its scene pass draws at noted from its first frame: compile links there)
      Promise.resolve(made.ready).then(() => made.scenePass, () => null);
      lastPost = made;
      return made;
    },
    isLost: () => lost,
    // (the sharpness under the chip's own limit, as the classic renderer's
    // is: past it WebGPU refuses the canvas's texture and nothing is drawn)
    fit: (w, h, r) => fitSide(w, h, r, bufferSide(renderer, onWebGL)),
    release: () => {
      released = true;
      unhookDirectPt?.();
      guard?.dispose();
      rest.dispose();
      jitter?.dispose();
      if (onWebGL) canvas.removeEventListener('webglcontextlost', onContextLost);
    },
  });
  gfx.reversedDepth = (renderer.reversedDepthBuffer ?? asked) === true;
  // (a decal's polygon offset the right way round for that buffer: three flips the test, not the offset)
  flipDepthBias(renderer, gfx.reversedDepth);
  gfx.jitter = (i) => (jitter ??= createJitter(renderer)).set(i);
  // Unified zero-rewrite Tier 1/2/3 hooks for Waves 1-3 (lazy dynamic chunks, zero WebGL2 breakage)
  gfx.attachPathTracer = async (scene, camera, ptOpts = {}) => {
    if (onWebGL) {
      return {
        available: false,
        enabled: false,
        mode: 'off',
        state: 'unavailable',
        reason: 'WebGPU backend is not available',
        renderFrame: () => false,
        getState: () => ({ enabled: false, state: 'unavailable' }),
        dispose() {},
      };
    }
    const { createLivePathTracer } = await import('../lib/three/livePathTracer.js');
    return createLivePathTracer(renderer, scene, camera, ptOpts);
  };
  gfx.attachHybridReflections = async (scene, camera, reflOpts = {}) => {
    if (onWebGL) {
      return {
        available: false,
        mode: 'fallback',
        hasRayTracing: false,
        render: () => false,
        bake() {},
        refit() {},
        getState: () => ({ available: false, mode: 'fallback' }),
        dispose() {},
      };
    }
    const { createHybridReflections } = await import('../lib/three/hybridReflections.js');
    return createHybridReflections(renderer, scene, camera, reflOpts);
  };
  // (a world's draws let go once it's gone: leftBehind above)
  const behind = leftBehind(renderer, sharedModelNodes(await import('three/tsl'), ModelNode));
  gfx.leave = behind.leave;
  gfx.sweep = behind.sweep;
  return gfx;
}
