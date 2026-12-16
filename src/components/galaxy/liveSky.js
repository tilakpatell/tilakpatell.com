// What a ship's metal and glass mirror in the Star Wars galaxy, taken from
// where it is. Before this, every system's environment was a stand-in
// (scene.js's systemEnvironment: a dark blue ball, painted sun blobs and a
// blue blob for a fill), made once a system. A polished hull mirrored none
// of what was round it.
//
// Now the scene itself is drawn into a cube at the ship, one face a frame
// (../universe/skyReflect.js, the universe map's probe, used here as it is).
// That cube holds the system's baked sky (the band, its core, the nebulae,
// the game's star field), the live stars, the planet and its moons, the
// capital ships and the fleet near you, and the gate home. Three's PMREM
// prefilters it (fromCubemap, into the same target each time, so the
// texture the materials read never changes and nothing recompiles). Three's
// standard materials read the scene's environment for diffuse light as well
// as their glints, so the planet below fills a hull's underside with its own
// colour (planet-shine), and a Destroyer alongside does the same for a
// fighter beside it (ship-shine), with no light added for either.
//
// The suns' sprites are left out of the cube. The key lights carry the
// suns, so a star in the environment would be its light twice: once as the
// key's highlight and once through the blur on a rough face turned from it.
// This is the universe map's rule ("joined", ./spaceEnvironment.js). The
// ship, its flames, the dust and what rides on the camera are left out too.
//
// Cost per level (LIVE_SKY): one extra draw of the scene a frame while a
// capture runs (six frames), then one PMREM pass (a cube's worth of blur
// at the PMREM's size). On Low the capture runs once per system and is kept:
// a cheap static environment, but the real one.
//
//   LIVE_SKY: { [level]: { size (cube texels a face; also the PMREM's), every (seconds between captures) } }
//   liveSkyTier({ level, coarse }) → its row (a touch screen at most Mid's)
//   sunsOf(group) → the sky's sun sprites (sky.js's: additive ShaderMaterials with a uColor)
//   createLiveSky({ renderer, sky, root, level, coarse }) → {
//     size: the PMREM's cube size (the stand-in is made at it too, so the swap compiles nothing),
//     step(dt, { ready, at, hide }) → the environment texture on the frame a capture becomes it, else null,
//     soon(): capture at once (a new system), made(): how many captures have become the environment, dispose() }

import * as THREE from 'three';
import { createSkyReflect } from '../universe/shared/rig';

export const LIVE_SKY = Object.freeze({
  ultra: Object.freeze({ size: 512, every: 2 }),
  high: Object.freeze({ size: 256, every: 3 }),
  mid: Object.freeze({ size: 128, every: 6 }),
  low: Object.freeze({ size: 64, every: Infinity }),
});

export function liveSkyTier({ level = 'high', coarse = false } = {}) {
  const row = LIVE_SKY[level] ?? LIVE_SKY.high;
  return coarse && row.size > LIVE_SKY.mid.size ? LIVE_SKY.mid : row;
}

export function sunsOf(group) {
  const out = [];
  group?.traverse?.((o) => {
    const m = o.material;
    if (o.isMesh && m?.isShaderMaterial && m.blending === THREE.AdditiveBlending && m.uniforms?.uColor && o.geometry?.type === 'PlaneGeometry') out.push(o);
  });
  return out;
}

export function createLiveSky({ renderer, sky, root, level = 'high', coarse = false } = {}) {
  const { size, every } = liveSkyTier({ level, coarse });
  const probe = createSkyReflect({ renderer, sky, root, size, every });
  const pmrem = new THREE.PMREMGenerator(renderer);
  const suns = sunsOf(sky);
  let target = null;
  let gone = false;
  let made = 0;
  return {
    size,
    step(dt = 0, { ready = true, at = null, hide = [] } = {}) {
      if (gone) return null;
      const whole = probe.step(dt, { ready, at, hide: [...suns, ...hide], drawn: true });
      if (!whole) return null;
      // (the first allocates the target and the generator's ping-pong; after, both are drawn into again)
      target = target ? pmrem.fromCubemap(probe.texture, target) : pmrem.fromCubemap(probe.texture);
      made += 1;
      return target.texture;
    },
    soon() {
      probe.soon();
    },
    made: () => made,
    dispose() {
      if (gone) return;
      gone = true;
      probe.dispose();
      pmrem.dispose();
      target?.dispose();
    },
  };
}
