// Ambient occlusion for lib/stage3d: three's GTAOPass, at half the
// composer's size, its shade multiplied into the scene's picture before the
// bloom. A scene asks for it (`createStage`'s `occlusion`); the stage gives
// it on High and Ultra only, and its ladder sheds it first
// (lib/three/stageLadder).
//
// What differs from three's pass:
//
// - Half size. The pass is a second draw of the scene's solid meshes (their
//   normals and depth) and a 16-tap search a pixel; at half size it costs a
//   quarter, and the shade it finds is soft anyway (its denoise blurs it).
// - Only what blocks light is drawn into its normals. GTAOPass draws every
//   mesh with one MeshNormalMaterial, which knows nothing of a cut-out (an
//   alpha-tested leaf card, a fence) or of a shader that moves its vertices
//   (grass in the wind, water's waves): drawn so, a tree's cards are solid
//   squares that shade the ground in squares, and a wave's shade sits on
//   flat water. `occludes(object)` leaves out what is transparent, cut out,
//   drawn by a shader of its own, or writes no depth, as three leaves out
//   points and lines; where it was, the shade is what's behind it, which is
//   faint, where a solid card's was wrong.
// - The scene's background is not drawn into its normals (its depth is
//   cleared to far, where the pass finds no shade).
// - No copy. Three's pass copies the picture to a second buffer and blends
//   the shade over it there; here the shade is blended over the picture
//   where it is, a full-size draw saved.
//
// createOcclusion(scene, camera, { radius, intensity, thickness, falloff, samples, scale, exponent, share, hide }) → the pass,
//   with `.tune(opts)`, `.hidden(scene)` (for the tests) and three's own
//   `.dispose()`; enabled false to skip it.
//   scale, exponent: three's own `scale` and `distanceExponent` (1 and 1 unless given)
//   share: its size as a share of the composer's (a half unless given)
//   hide: what else it leaves out of its normals, whatever its material (a
//     scene's own list: a station's glass, its dust, its sky)

import { GTAOPass } from 'three/examples/jsm/postprocessing/GTAOPass.js';

// The numbers for a world in metres: a person's contact shade, a room's
// corners; a scene of another size passes its own radius.
export const OCCLUSION = { radius: 0.6, intensity: 0.85, thickness: 1, falloff: 1, samples: 16 };

// Whether a thing blocks light, as the occlusion pass sees it.
export function occludes(o) {
  if (!o.isMesh || o.isSprite) return false;
  const mats = Array.isArray(o.material) ? o.material : [o.material];
  return mats.every((m) => m && !m.transparent && !(m.alphaTest > 0) && !m.alphaHash && m.depthWrite !== false && !m.isShaderMaterial && m.visible !== false);
}

export function hideNonOccluders(scene, cache, extra = null) {
  scene.traverse((o) => {
    if (o.visible && (o.isMesh || o.isPoints || o.isLine || o.isLine2 || o.isSprite) && !occludes(o)) {
      o.visible = false;
      cache.push(o);
    }
  });
  for (const o of extra ?? [])
    if (o.visible) {
      o.visible = false;
      cache.push(o);
    }
}

class StageOcclusion extends GTAOPass {
  constructor(scene, camera, opts) {
    super(scene, camera, 2, 2);
    this.share = 0.5;
    this.hide = null;
    this.needsSwap = false; // (drawn over the picture where it is)
    this.output = GTAOPass.OUTPUT.Off; // (super draws the shade alone; render() blends it)
    this.tune(opts);
  }

  tune(opts = {}) {
    const o = { ...OCCLUSION, scale: 1, exponent: 1, ...opts };
    this.updateGtaoMaterial({ radius: o.radius, thickness: o.thickness, distanceFallOff: o.falloff, samples: o.samples, scale: o.scale, distanceExponent: o.exponent });
    this.blendIntensity = o.intensity;
    if (opts.hide !== undefined) this.hide = opts.hide;
    if (opts.share && opts.share !== this.share) {
      this.share = opts.share;
      if (this.full) this.setSize(...this.full);
    }
  }

  setSize(width, height) {
    this.full = [width, height]; // (the composer's: three's own width and height are the pass's)
    super.setSize(Math.max(1, Math.ceil(width * (this.share ?? 0.5))), Math.max(1, Math.ceil(height * (this.share ?? 0.5))));
  }

  _overrideVisibility() {
    hideNonOccluders(this.scene, this._visibilityCache, this.hide);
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

  // what the pass leaves out of its normals (for the tests)
  hidden(scene = this.scene) {
    const out = [];
    scene.traverse((o) => {
      if ((o.isMesh || o.isPoints || o.isLine || o.isSprite) && !occludes(o)) out.push(o);
    });
    return out;
  }

  render(renderer, writeBuffer, readBuffer, deltaTime, maskActive) {
    super.render(renderer, writeBuffer, readBuffer, deltaTime, maskActive);
    this.blendMaterial.uniforms.intensity.value = this.blendIntensity;
    this.blendMaterial.uniforms.tDiffuse.value = this.pdRenderTarget.texture;
    this._renderPass(renderer, this.blendMaterial, readBuffer);
  }
}

export function createOcclusion(scene, camera, opts = {}) {
  return new StageOcclusion(scene, camera, opts);
}
