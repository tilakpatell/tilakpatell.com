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
//   PICTURE, pictureFor(level)        what each level spends  (pure)
//   createPicture(renderer, { level, samples }) → {
//     room(scene, camera, air)        the room drawn next: its beams and haze (a room's `air`)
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

export const PICTURE = Object.freeze({
  ultra: Object.freeze({ occlusion: { share: 0.5, samples: 16 }, bloom: 1 }),
  high: Object.freeze({ occlusion: { share: 0.5, samples: 12 }, bloom: 1 }),
  mid: Object.freeze({ occlusion: { share: 0.4, samples: 8 }, bloom: 0.75 }),
  low: Object.freeze({ occlusion: { share: 0.33, samples: 6 }, bloom: 0.6 }),
});
export const pictureFor = (level) => PICTURE[level] ?? PICTURE.high;

// How a deck's corners are shaded: a closed room's, tighter than a stage's.
const DECK_OCCLUSION = { radius: 0.7, intensity: 1, thickness: 1, falloff: 1 };

export function createPicture(renderer, { level = 'high', samples = 0 } = {}) {
  const row = pictureFor(level);
  filmOn(renderer);
  renderer.outputColorSpace = T.SRGBColorSpace;
  const target = new T.WebGLRenderTarget(1, 1, { type: T.HalfFloatType, samples });
  target.depthTexture = new T.DepthTexture(1, 1);
  target.depthTexture.type = T.UnsignedIntType;
  const composer = new EffectComposer(renderer, target);
  // (EffectComposer clones its first target for the second: each has its own depth texture)
  const scenePass = new RenderPass(new T.Scene(), new T.PerspectiveCamera());
  composer.addPass(scenePass);
  let occlusion = null;
  let air = null;
  let motes = null;
  const bloom = new HouseBloomPass(new T.Vector2(256, 256), BLOOM.strength * row.bloom, BLOOM.radius, BLOOM.threshold);
  const output = new OutputPass();
  let size = [1, 1, 1];

  function rebuild(scene, camera, spec) {
    // (the hull outside draws under three's ACES: a room takes the film back,
    // at the one exposure times the room's own `exposure`, which holds its
    // lamps where it was lit for them)
    filmOn(renderer);
    renderer.toneMappingExposure *= spec?.exposure ?? 1;
    composer.passes.length = 0;
    occlusion?.dispose();
    air?.dispose();
    if (motes) {
      motes.parent?.remove(motes);
      motes.geometry.dispose();
      motes.material.dispose();
    }
    scenePass.scene = scene;
    scenePass.camera = camera;
    composer.addPass(scenePass);
    occlusion = createOcclusion(scene, camera, { ...DECK_OCCLUSION, samples: row.occlusion.samples, share: row.occlusion.share, hide: [] });
    composer.addPass(occlusion);
    air = null;
    motes = null;
    if (spec?.beams?.length) {
      air = new LampAirPass({ beams: spec.beams, camera, level, haze: spec.haze, sigma: spec.sigma, reach: spec.reach });
      composer.addPass(air);
      motes = createMotes(spec.beams, { level, brightness: spec.motes ?? 0.9 });
      motes.setPixelRatio(size[2]);
      scene.add(motes);
    }
    composer.addPass(bloom);
    composer.addPass(output);
    composer.setPixelRatio(size[2]);
    composer.setSize(size[0], size[1]);
  }

  return {
    composer,
    get passes() {
      return { occlusion, air, motes, bloom };
    },
    room(scene, camera, spec) {
      rebuild(scene, camera, spec);
    },
    setSize(w, h, ratio) {
      size = [w, h, ratio];
      composer.setPixelRatio(ratio);
      composer.setSize(w, h);
      motes?.setPixelRatio(ratio);
    },
    tick(seconds) {
      motes?.tick(seconds);
    },
    render() {
      composer.render();
    },
    dispose() {
      occlusion?.dispose();
      air?.dispose();
      if (motes) {
        motes.parent?.remove(motes);
        motes.geometry.dispose();
        motes.material.dispose();
      }
      bloom.dispose();
      output.dispose();
      composer.dispose();
      target.depthTexture?.dispose();
    },
  };
}
