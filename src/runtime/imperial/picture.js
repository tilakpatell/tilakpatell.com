// The tour's picture: every room of the Star Destroyer drawn through one
// chain, on the classic renderer. The scene into a float buffer with its
// depth, its corners shaded (GTAO, lib/three/stageOcclusion), the air under
// its lamps added (the shafts, the haze: lib/three/light/lampAir), the house
// bloom over what is hotter than white (the lamps, the screens), and the
// film the one picture maps tone through (lib/three/picture's filmOn, at
// its one exposure), so the decks are lit and graded as every world is.
//
// Every level draws all of it (docs/health/RULES.md, “Photoreal”): a lower
// level has its occlusion at a smaller share of the frame and fewer
// samples, fewer steps through the air and fewer motes (PICTURE, and
// lampAir's AIR), and its bloom's glow at the device row's share.
//
// Its edges: the scene is drawn multisampled (`samples`: the device row's,
// at most the renderer's maxSamples and at most MSAA_MAX, four: eight
// half-float samples a pixel at 4K were the frame's own cost; its depth is
// resolved into the depth texture the occlusion reads), and where it is
// drawn with fewer than four, on High and Ultra three's SMAA runs on the
// finished picture after the film (`smaa`), so thin rails, slits and the
// viewports' frames hold their lines as the eye moves. Four samples hold
// them already: SMAA over them was a second pass for the same edges. Every
// map the rooms carry is filtered at the renderer's greatest anisotropy
// (`sharpen`).
//
// One chain for the visit: a room walked into is aimed at, not built for.
// The occlusion is made once and turned on each room's scene and eye; each
// room's air (its beams, haze and motes) is made the first time it is drawn
// and kept with its scene until the tour lets the room go (`forget`), its
// motes hidden while another room is drawn; the chain is sized again only
// when the frame's size or sharpness has changed. So a door walked through
// compiles and allocates nothing.
//
//   PICTURE, pictureFor(level)        what each level spends  (pure)
//   MSAA_MAX, msaaFor(samples) → n    the samples the scene is drawn with (pure)
//   smaaFor(row, samples) → bool      whether SMAA runs over the picture (pure)
//   sharpen(root, anisotropy) → n     every map under root filtered at that anisotropy; how many changed
//   createPicture(renderer, { level, samples }) → {
//     room(scene, camera, air)        the room drawn next: its beams and haze (a room's `air`), and what
//                                     its occlusion leaves out (`air.hide`: the hull beyond the glass)
//     forget(scene)                   a room let go: its air and motes freed
//     effectiveSamples, smaa          the samples drawn with, and whether SMAA runs
//     render(), setSize(w, h, ratio), tick(seconds), dispose() }

import * as T from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { BLOOM } from '../../lib/three/bloom';
import { HouseBloomPass } from '../../lib/three/bloomPass';
import { createOcclusion } from '../../lib/three/stageOcclusion';
import { filmOn } from '../../lib/three/picture';
import { LampAirPass, createMotes } from '../../lib/three/light/lampAir';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { SMAAPass } from 'three/examples/jsm/postprocessing/SMAAPass.js';

// A power's shock in the air: the picture bent outward in a ring that runs
// from where it landed (its place on the screen) over SHOCK.life seconds,
// thinning as it goes. Nothing is drawn but the room through it; with no
// shock running the pass is off and costs nothing.
export const SHOCK = Object.freeze({ life: 0.6, reach: 0.55, width: 0.06, bend: 0.018 });
export function shockAt(age, strength = 1) {
  if (age < 0 || age >= SHOCK.life) return { radius: 0, bend: 0 };
  const u = age / SHOCK.life;
  return { radius: SHOCK.reach * (1 - (1 - u) * (1 - u)), bend: SHOCK.bend * strength * (1 - u) * (1 - u) };
}
const SHOCK_SHADER = {
  uniforms: { tDiffuse: { value: null }, uCentre: { value: new T.Vector2(0.5, 0.5) }, uRadius: { value: 0 }, uBend: { value: 0 }, uWidth: { value: SHOCK.width }, uAspect: { value: 1 } },
  vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `
    uniform sampler2D tDiffuse; uniform vec2 uCentre; uniform float uRadius, uBend, uWidth, uAspect; varying vec2 vUv;
    void main() {
      vec2 d = vUv - uCentre; d.x *= uAspect;
      float r = length(d);
      float ring = exp(-pow((r - uRadius) / uWidth, 2.0));
      vec2 dir = r > 1e-4 ? d / r : vec2(0.0);
      dir.x /= uAspect;
      gl_FragColor = texture2D(tDiffuse, vUv - dir * ring * uBend);
    }`,
};

export const PICTURE = Object.freeze({
  ultra: Object.freeze({ occlusion: { share: 0.5, samples: 12 }, bloom: 1, smaa: true }),
  high: Object.freeze({ occlusion: { share: 0.5, samples: 12 }, bloom: 1, smaa: true }),
  mid: Object.freeze({ occlusion: { share: 0.4, samples: 8 }, bloom: 0.75, smaa: false }),
  low: Object.freeze({ occlusion: { share: 0.33, samples: 6 }, bloom: 0.6, smaa: false }),
});
export const pictureFor = (level) => PICTURE[level] ?? PICTURE.high;
export const MSAA_MAX = 4;
export const msaaFor = (samples) => Math.max(0, Math.min(Math.floor(Number(samples) || 0), MSAA_MAX));
// (SMAA only where the samples leave edges to it: a level that asks for it, drawn with fewer than four)
export const smaaFor = (row, samples) => Boolean(row?.smaa) && msaaFor(samples) < MSAA_MAX;

const MAPS = ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap', 'emissiveMap', 'bumpMap', 'alphaMap', 'clearcoatNormalMap', 'lightMap'];
export function sharpen(root, anisotropy = 1) {
  const seen = new Set();
  let changed = 0;
  root?.traverse?.((o) => {
    for (const m of [o.material].flat()) {
      if (!m) continue;
      for (const key of MAPS) {
        const t = m[key];
        if (!t?.isTexture || seen.has(t)) continue;
        seen.add(t);
        if (t.anisotropy === anisotropy) continue;
        t.anisotropy = anisotropy;
        // (a map already up on the card takes its new filtering at its next upload)
        if (t.image) t.needsUpdate = true;
        changed++;
      }
    }
  });
  return changed;
}

// How a deck's corners are shaded: a closed room's, tighter than a stage's.
const DECK_OCCLUSION = { radius: 0.7, intensity: 1, thickness: 1, falloff: 1 };

export function createPicture(renderer, { level = 'high', samples = 0 } = {}) {
  const row = pictureFor(level);
  const effectiveSamples = msaaFor(samples);
  filmOn(renderer);
  renderer.outputColorSpace = T.SRGBColorSpace;
  const target = new T.WebGLRenderTarget(1, 1, { type: T.HalfFloatType, samples: effectiveSamples });
  target.depthTexture = new T.DepthTexture(1, 1);
  target.depthTexture.type = T.UnsignedIntType;
  const composer = new EffectComposer(renderer, target);
  // (EffectComposer clones its first target for the second: each has its own depth texture)
  const blank = new T.Scene();
  const scenePass = new RenderPass(blank, new T.PerspectiveCamera());
  composer.addPass(scenePass);
  let occlusion = null;
  // each room's air, by its scene: { spec, air, motes }, made once and kept till the room is let go
  const airs = new Map();
  let active = null;
  const bloom = new HouseBloomPass(new T.Vector2(256, 256), BLOOM.strength * row.bloom, BLOOM.radius, BLOOM.threshold);
  const output = new OutputPass();
  // (SMAA's lookup tables are images: none where there is no Image to make them, as under a test)
  const smaa = smaaFor(row, effectiveSamples) && typeof globalThis.Image !== 'undefined' ? new SMAAPass() : null;
  const shock = new ShaderPass(SHOCK_SHADER);
  shock.enabled = false;
  const shocks = [];
  const seen = new T.Vector3();
  let camera = null;
  let size = [1, 1, 1];
  // the size the chain was last set to, and each pass's ([w, h, ratio]: a pass is sized again only when it differs)
  let applied = null;
  const sizedAt = new WeakMap();
  const sizeKey = () => `${size[0]}x${size[1]}@${size[2]}`;
  function put(pass) {
    composer.passes.push(pass);
    const key = sizeKey();
    if (sizedAt.get(pass) === key) return;
    sizedAt.set(pass, key);
    pass.setSize(size[0] * size[2], size[1] * size[2]);
  }
  function apply() {
    const key = sizeKey();
    if (applied === key) return;
    applied = key;
    composer.setPixelRatio(size[2]);
    composer.setSize(size[0], size[1]);
    // (the passes in the chain now are sized with it; the others as they are put back)
    for (const pass of composer.passes) sizedAt.set(pass, key);
  }
  function freeAir(own) {
    own.air.dispose();
    own.motes.parent?.remove(own.motes);
    own.motes.geometry.dispose();
    own.motes.material.dispose();
  }
  // the occlusion turned on another room's scene and eye, its targets and its compiled shading kept
  function aim(pass, scene, eye, hide) {
    pass.scene = scene;
    pass.camera = eye;
    pass.hide = hide;
    pass.depthRenderMaterial.uniforms.cameraNear.value = eye.near;
    pass.depthRenderMaterial.uniforms.cameraFar.value = eye.far;
  }

  function rebuild(scene, eye, spec) {
    camera = eye;
    // (the hull outside draws under three's ACES: a room takes the film back,
    // at the one exposure times the room's own `exposure`, which holds its
    // lamps where it was lit for them)
    filmOn(renderer);
    renderer.toneMappingExposure *= spec?.exposure ?? 1;
    composer.passes.length = 0;
    scenePass.scene = scene;
    scenePass.camera = camera;
    shocks.length = 0;
    put(scenePass);
    const hide = spec?.hide ?? [];
    if (occlusion) aim(occlusion, scene, camera, hide);
    else occlusion = createOcclusion(scene, camera, { ...DECK_OCCLUSION, samples: row.occlusion.samples, share: row.occlusion.share, hide });
    put(occlusion);
    // (the room left keeps its air for its return, its motes out of sight)
    if (active) active.motes.visible = false;
    active = null;
    if (spec?.beams?.length) {
      let own = airs.get(scene);
      if (own && own.spec !== spec) {
        freeAir(own);
        own = null;
      }
      if (!own) {
        const air = new LampAirPass({ beams: spec.beams, camera, level, haze: spec.haze, sigma: spec.sigma, reach: spec.reach });
        const motes = createMotes(spec.beams, { level, brightness: spec.motes ?? 0.9 });
        motes.setPixelRatio(size[2]);
        scene.add(motes);
        own = { spec, air, motes };
        airs.set(scene, own);
      }
      own.air.camera = camera;
      own.motes.visible = true;
      if (own.motes.parent !== scene) scene.add(own.motes);
      put(own.air);
      active = own;
    }
    put(shock);
    put(bloom);
    put(output);
    if (smaa) put(smaa);
    apply();
  }

  return {
    composer,
    effectiveSamples,
    get smaa() {
      return Boolean(smaa);
    },
    get passes() {
      return { occlusion, air: active?.air ?? null, motes: active?.motes ?? null, bloom, shock, smaa };
    },
    room(scene, camera, spec) {
      rebuild(scene, camera, spec);
    },
    // a room let go: its air and motes freed, and nothing of the chain left aimed at its scene
    forget(scene) {
      const own = airs.get(scene);
      if (own) {
        freeAir(own);
        airs.delete(scene);
        if (active === own) active = null;
      }
      if (scenePass.scene === scene) scenePass.scene = blank;
      if (occlusion?.scene === scene) {
        occlusion.scene = blank;
        occlusion.hide = [];
      }
    },
    setSize(w, h, ratio) {
      size = [w, h, ratio];
      apply();
      for (const own of airs.values()) own.motes.setPixelRatio(ratio);
    },
    tick(seconds) {
      active?.motes.tick(seconds);
    },
    // a power's shock, from a place in the room (the newest one is drawn)
    shock(at, strength = 1) {
      shocks.push({ at: [...at], age: 0, strength });
      if (shocks.length > 3) shocks.shift();
    },
    tickShock(dt) {
      for (const s of shocks) s.age += dt;
      while (shocks.length && shocks[0].age >= SHOCK.life) shocks.shift();
      const s = shocks[shocks.length - 1];
      shock.enabled = Boolean(s && camera);
      if (!shock.enabled) return;
      const { radius, bend } = shockAt(s.age, s.strength);
      seen.fromArray(s.at).project(camera);
      const u = shock.uniforms;
      u.uCentre.value.set(seen.x * 0.5 + 0.5, seen.y * 0.5 + 0.5);
      u.uRadius.value = radius;
      u.uBend.value = seen.z < 1 ? bend : 0;
      u.uAspect.value = size[0] / Math.max(1, size[1]);
    },
    render() {
      composer.render();
    },
    dispose() {
      occlusion?.dispose();
      for (const own of airs.values()) freeAir(own);
      airs.clear();
      active = null;
      bloom.dispose();
      shock.dispose();
      output.dispose();
      smaa?.dispose();
      composer.dispose();
      target.depthTexture?.dispose();
    },
  };
}
