// The WebGL backend: lib/three/renderer's WebGLRenderer (sRGB out, a
// pixel ratio the runtime sets, the context given back on dispose), its
// precompile for `compile`, and an EffectComposer for a post chain
// described as data. Tone-mapped the house’s way (Neutral, lib/three/house)
// unless a world asks for none, and a bloom pass that names no numbers
// takes the house’s (lib/three/bloom: only what is over white glows), drawn
// the house’s way (lib/three/bloomPass: the light over the line, the mips
// falling away from the sharpest), with a look’s knee, peak and falloff.
//
// The chain's vocabulary and what it draws at each level are chain.js's;
// an output asked to develop its frame (the veil, the local exposure, the
// grade) is lib/three/light/developPass's.
//
// createWebGL(canvas, { budget, chain, onLost, alpha, toneMapping, exposure }) → gfx
// (`chain`: { row() , level() }, the runtime's budget row and pace step,
// read as a composer's drawn ratio or step changes; without it, the
// backend's own budget at the sharpest step)

import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { SMAAPass } from 'three/examples/jsm/postprocessing/SMAAPass.js';
import { GTAOPass } from 'three/examples/jsm/postprocessing/GTAOPass.js';
import { BLOOM } from '../lib/three/bloom';
import { HouseBloomPass } from '../lib/three/bloomPass';
import { blueNoiseTexture } from '../lib/three/noise';
import { developOutput } from '../lib/three/light/developPass';
import { occludes } from '../lib/three/stageOcclusion';
import { createRenderer, fitRatio, maxSide, precompile, precompilePasses, uploadTextures } from '../lib/three/renderer';
import { chainLook, checkChain } from './chain';
import { makeGfx } from './gfx';

// the occlusion's numbers where a world gives none: a metre of
// reach, a thin surface's thickness, and full strength over what was drawn
export const AO = { radius: 1, thickness: 1, samples: 16, falloff: 1, intensity: 1 };

// passes (chain.js's vocabulary: render, ao, bloom, shader, output, smaa)
// → a composer with those passes, in that order, on a half-float target
// multisampled as chain.js's chainLook has it for the row and the drawn
// ratio, SMAA where it has no samples (at the end, where the chain named
// none), occlusion while the pace is at its sharpest, and the dither in
// the output. `row` () → the budget row, read again whenever the drawn
// ratio or the pace's step (`level` () → the step) changes: the runtime's
// are lib/device's budget and the quality level; a test's or a page's,
// none (as it was: no samples, nothing new) at step 0.
export function buildComposer(renderer, passes, size, { row = () => null, level = () => 0 } = {}) {
  checkChain(passes);
  // (the ratio the composer draws at: its own once made, which a world sets
  // with setPixelRatio, else the renderer's)
  let composer = null;
  const ratioNow = () => composer?._pixelRatio ?? renderer.getPixelRatio?.() ?? 1;
  const wantsAo = passes.some((p) => p.kind === 'ao' && p.enabled !== false);
  const plan = () => chainLook({ row: row(), level: level(), ratio: ratioNow(), ao: wantsAo });
  let state = plan();
  // (the composer's own target, as EffectComposer makes it, with samples)
  const sized = new THREE.Vector2();
  renderer.getSize?.(sized);
  const target = new THREE.WebGLRenderTarget(Math.max(1, sized.x * ratioNow()), Math.max(1, sized.y * ratioNow()), { type: THREE.HalfFloatType, samples: state.samples });
  target.texture.name = 'EffectComposer.rt1';
  composer = new EffectComposer(renderer, target);
  const made = [];
  let ao = null;
  let output = null;
  // (SMAA is made the first time its pixels want it, where it stands: its
  // two lookup pictures are decoded then, never on a chain that has no use
  // for them, Mid's or Low's)
  let smaa = null;
  let smaaAt = null; // { index in the composer, index in `made` (null: not named) }
  for (const p of passes) {
    let pass;
    if (p.kind === 'render') pass = new RenderPass(p.scene, p.camera);
    else if (p.kind === 'ao') pass = ao = new HalfGTAOPass(p.scene, p.camera, Math.max(1, size.w / 2), Math.max(1, size.h / 2), undefined, { radius: p.radius ?? AO.radius, thickness: p.thickness ?? AO.thickness, samples: p.samples ?? AO.samples, distanceFallOff: AO.falloff });
    else if (p.kind === 'bloom') pass = new HouseBloomPass(new THREE.Vector2(size.w, size.h), p.strength ?? BLOOM.strength, p.radius ?? BLOOM.radius, p.threshold ?? BLOOM.threshold, { knee: p.knee, peak: p.peak, falloff: p.falloff });
    else if (p.kind === 'shader') pass = new ShaderPass(p.material, p.textureID ?? 'tDiffuse');
    else if (p.kind === 'output') pass = output = p.develop ? developOutput(new DitheredOutputPass(), p.develop) : new DitheredOutputPass();
    else if (p.kind === 'smaa') {
      smaaAt = { at: composer.passes.length, made: made.length, off: p.enabled === false };
      made.push(null);
      continue;
    }
    if (p.kind === 'ao') ao.blendIntensity = p.intensity ?? AO.intensity;
    if (p.enabled === false) pass.enabled = false;
    composer.addPass(pass);
    made.push(pass);
  }
  // (a chain that named no SMAA gets one last, when its pixels want it)
  smaaAt ??= { at: composer.passes.length, made: null, off: false };
  const asked = new Map(made.map((pass) => [pass, pass?.enabled]));
  const at = { ratio: ratioNow(), level: level() };
  // (a target sampled anew is made again, at its size, as it is next drawn to)
  const apply = () => {
    if (composer.renderTarget1.samples !== state.samples) {
      for (const t of [composer.renderTarget1, composer.renderTarget2]) {
        t.samples = state.samples;
        t.dispose();
      }
    }
    if (state.smaa && !smaa && !smaaAt.off) {
      smaa = new SMAAPass();
      composer.insertPass(smaa, smaaAt.at);
      if (smaaAt.made !== null) made[smaaAt.made] = smaa;
    }
    if (smaa) smaa.enabled = state.smaa && !smaaAt.off;
    if (ao) ao.enabled = state.ao && asked.get(ao) !== false;
    if (output) output.uniforms.uDither.value = state.dither ? 1 : 0;
  };
  apply();
  const restate = () => {
    at.ratio = ratioNow();
    at.level = level();
    state = plan();
    apply();
  };
  return {
    composer,
    passes: made,
    // (what it draws now, for a check: the target's samples, SMAA, occlusion, the dither)
    get state() {
      return { ...state };
    },
    render: () => {
      if (ratioNow() !== at.ratio || level() !== at.level) restate();
      composer.render();
    },
    setSize: (w, h) => {
      restate();
      composer.setSize(w, h);
    },
    compile: (camera) => precompilePasses(renderer, composer, camera),
    dispose: () => {
      for (const pass of made) pass?.dispose?.();
      if (smaa && !made.includes(smaa)) smaa.dispose();
      composer.dispose();
    },
  };
}

// GTAO at half the drawn size: the composer sizes every pass at its own,
// and the occlusion is soft enough to be worked out at a quarter of the
// pixels (the blend reads it back filtered). Only what blocks light is
// drawn into its normals (lib/three/stageOcclusion's `occludes`, the
// stage's own rule): three's pass draws every mesh with one normal
// material, so a cut-out leaf card or a fence was a solid square shading
// the ground in squares, and grass or water moved by a shader of its own
// shaded where it isn't. The sky isn't drawn there either: its depth stays
// far, where the pass finds no shade.
class HalfGTAOPass extends GTAOPass {
  setSize(w, h) {
    super.setSize(Math.max(1, Math.ceil(w / 2)), Math.max(1, Math.ceil(h / 2)));
  }

  _overrideVisibility() {
    const cache = this._visibilityCache;
    this.scene.traverse((o) => {
      if (o.visible && (o.isMesh || o.isPoints || o.isLine || o.isLine2 || o.isSprite) && !occludes(o)) {
        o.visible = false;
        cache.push(o);
      }
    });
  }

  _renderOverride(renderer, material, target, clearColor, clearAlpha) {
    const { background } = this.scene;
    this.scene.background = null;
    try {
      super._renderOverride(renderer, material, target, clearColor, clearAlpha);
    } finally {
      this.scene.background = background;
    }
  }
}

// three's OutputPass (the tone map and the sRGB encode) with a static
// blue-noise dither after the encode, under a step of the 8 bits the
// canvas holds: a dark gradient (a corridor's falloff, a sky toward its
// horizon) otherwise shows its steps as bands. Static: a moving one reads
// as grain. A uniform turns it off (Low), since OutputPass writes its
// defines afresh whenever the tone mapping changes.
const NOISE = 64;
let noise = null;
class DitheredOutputPass extends OutputPass {
  constructor() {
    super();
    noise ??= blueNoiseTexture(NOISE, 7);
    this.uniforms.tNoise = { value: noise };
    this.uniforms.uDither = { value: 1 };
    const fs = this.material.fragmentShader;
    const end = fs.lastIndexOf('}');
    this.material.fragmentShader = `${fs.slice(0, end)}
      gl_FragColor.rgb += uDither * (texture2D( tNoise, gl_FragCoord.xy / ${NOISE.toFixed(1)} ).r - 0.5) / 255.0;
    }`.replace('uniform sampler2D tDiffuse;', 'uniform sampler2D tDiffuse;\n\t\tuniform sampler2D tNoise;\n\t\tuniform float uDither;');
    this.material.uniforms = this.uniforms;
  }
}

// (`invalidate`: the runtime's, asked for a frame when something the frame
// guard held back is ready)
export function createWebGL(canvas, { budget, chain = null, onLost, invalidate, alpha = true, toneMapping = THREE.NeutralToneMapping, exposure = 1 } = {}) {
  const gl = createRenderer(canvas, { alpha, antialias: budget?.antialias ?? true, ratio: budget?.ratio ?? 2, toneMapping, exposure, onLost, guard: { invalidate } });
  const { renderer } = gl;
  // The gfx sizes the renderer itself, at the runtime's ratio, never through
  // gl.setSize: that put back lib/three/renderer's own ratio (the budget's,
  // for the page scenes and their watchdog), so the runtime and that one
  // took turns at the canvas, the galaxy drew at 2 on a 2× screen under its
  // 1.5 cap, and each quality step jumped from one to the other.
  const side = maxSide(renderer);
  // (a world that asked for no anti-aliasing, runtime.js's `aa`, gets none in its chain either)
  const rowNow = () => {
    const row = chain?.row?.() ?? budget ?? null;
    return row && budget?.antialias === false ? { ...row, samples: 0 } : row;
  };
  const gfx = makeGfx({
    backend: 'webgl',
    renderer,
    canvas,
    compile: (root, camera, scene, target) => precompile(renderer, root, camera, scene, target),
    upload: (root) => uploadTextures(renderer, root),
    post: (passes) => buildComposer(renderer, passes, gfx.size, { row: rowNow, level: () => chain?.level?.() ?? 0 }),
    isLost: () => gl.lost,
    release: () => gl.dispose(),
    fit: (w, h, r) => fitRatio(w, h, r, { side }),
  });
  return gfx;
}
