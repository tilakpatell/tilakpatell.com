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
// createWebGPU(canvas, { budget, onLost, alpha, toneMapping, exposure, forceWebGL, reversedDepth, temporal }) → Promise<gfx>
// (`temporal: false`, development's ?traa=off for the reference shots: a
// chain's TRAA pass left out, and gfx.jitter(i) moves the camera by shot
// i's sub-pixel offset, lib/three/jitter; gfx.jitter(null) stops)

import * as THREE from 'three';
import { settle } from '../lib/settle';
import { BLOOM } from '../lib/three/bloom';
import { houseGlow } from '../lib/three/bloomNode';
import { NODE_PASSES, temporal } from '../lib/three/light/post';
import { watchTextures } from './textureWatch';
import { setMipState } from '../lib/three/mipBias';
import { guardPipelines } from '../lib/three/pipelineGuard';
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

// the chain as data → a PostProcessing graph; `ready` resolves once the
// nodes are loaded, and render() draws nothing until then. A chain with any
// of the game light's passes goes to buildLitPost.
// The chain built says whether the picture is temporal, for the mip bias
// (lib/three/mipBias: −0.5 at native under TRAA, lane N2).
export function buildPostProcessing(renderer, passes) {
  setMipState({ temporal: temporal(passes) });
  if (passes.some((p) => NODE_PASSES.has(p.kind))) return buildLitPost(renderer, passes);
  let post = null;
  let scenePass = null;
  let disposed = false;
  const free = () => {
    post?.dispose?.();
    scenePass?.dispose?.();
  };
  const ready = Promise.all([import('three/webgpu'), import('three/tsl'), import('three/addons/tsl/display/BloomNode.js')]).then(([webgpu, tsl, bloomMod]) => {
    post = new (webgpu.RenderPipeline ?? webgpu.PostProcessing)(renderer);
    let node = null;
    for (const p of passes) {
      if (p.kind === 'render') {
        // (samples: the multisampling of the scene's buffer, the renderer's
        // unless the pass says; a world whose composer drew into a plain
        // buffer asks for 0, or it draws four times the samples it did)
        scenePass = tsl.pass(p.scene, p.camera, p.samples === undefined ? {} : { samples: p.samples });
        node = scenePass.getTextureNode();
      } else if (p.kind === 'bloom') {
        if (!node) throw new Error('a bloom pass needs a render pass first');
        const glow = houseGlow(tsl, bloomMod.bloom(node, p.strength ?? BLOOM.strength, p.radius ?? BLOOM.radius, p.threshold ?? BLOOM.threshold), p);
        node = node.add(p.composer ? composerGlow(tsl, composerSizes(glow)) : glow);
      } else if (p.kind === 'output') {
        // (the output transform is the renderer's own on this backend)
      } else if (p.kind === 'shader') throw new Error('a shader pass needs the webgl backend');
      else throw new Error(`unknown pass ${p.kind}`);
    }
    post.outputNode = node;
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
    render: () => post?.render(),
    setSize: () => {},
    compile: () => settle(ready, 4000),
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
export function buildLitPost(renderer, passes) {
  let chain = null;
  let disposed = false;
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
    render: () => chain?.pipeline.render(),
    setSize: () => {},
    compile: () => settle(ready, 4000),
    dispose: () => {
      disposed = true;
      chain?.dispose();
    },
  };
}

// The limits a device is asked for: the adapter's own values for the ones a
// world's chain can exceed at the defaults. Nothing when there is no WebGPU
// (the renderer then draws on WebGL 2) or the adapter will not say.
export const RAISED_LIMITS = ['maxColorAttachmentBytesPerSample', 'maxColorAttachments', 'maxStorageBuffersPerShaderStage', 'maxSampledTexturesPerShaderStage', 'maxSamplersPerShaderStage'];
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

// (hdr, lane H1: a half-float canvas, which three configures with the
// 'extended' tone-mapping mode, so an HDR display shows the chain's range)
export async function createWebGPU(canvas, { budget, onLost, alpha = true, toneMapping = THREE.NeutralToneMapping, exposure = 1, forceWebGL = false, reversedDepth = null, temporal = true, hdr = false, invalidate = null } = {}) {
  const { WebGPURenderer, NodeMaterialObserver } = await import('three/webgpu');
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
  const renderer = new WebGPURenderer({ canvas, alpha, antialias: budget?.antialias ?? true, powerPreference: 'high-performance', forceWebGL, requiredLimits, reversedDepthBuffer: asked, ...(hdr ? { outputType: THREE.HalfFloatType } : {}) });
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
  const gfx = makeGfx({
    backend: onWebGL ? 'nodes-webgl' : 'webgpu',
    renderer,
    canvas,
    compile: (root, camera, scene) => settle(renderer.compileAsync(root, camera, scene ?? root), 4000),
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
    post: (passes) => buildPostProcessing(renderer, temporal ? passes : passes.filter((p) => p.kind !== 'traa')),
    isLost: () => lost,
    release: () => {
      released = true;
      guard?.dispose();
      jitter?.dispose();
      if (onWebGL) canvas.removeEventListener('webglcontextlost', onContextLost);
    },
  });
  gfx.reversedDepth = (renderer.reversedDepthBuffer ?? asked) === true;
  gfx.jitter = (i) => (jitter ??= createJitter(renderer)).set(i);
  return gfx;
}
