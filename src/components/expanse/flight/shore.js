// A generated sea's shore, drawn by the ground itself: a band of foam where
// the land meets the water, from a metre under its level to a reach the sea's
// chop sets (a glassy sea laps, a rough one runs far up the sand), its edge
// broken by the waves' own crests (./waveMap.js, the texture the sea wears)
// and breathing in and out with the scene's time. It is worked out from the
// ground's own height, so it sits on the ground's shoreline at the ground's
// own resolution, with no draw or texture of its own; a beach wears a wide
// band and a cliff a thin line, by the slope alone.
//
// It is spliced in after the ground's look (lib/three/groundLook.js), never
// in place of it, its program keyed on the look's own key, and only where the
// sea wears waves (./water.js's rule: a generated sea with a chop, never on
// the low tier or a touch screen, nor on the fifty's or a site's ground).
//
//   shoreBand(material, spec, { tier, touch }?) → { set(t, at), uniforms } | null (no shore)

import * as THREE from 'three';
import { DRIFT, TILE, touchScreen } from './water';
import { WAVE_SIZE, waveMap } from './waveMap';

// the band's reach over the level, metres: a calm sea's and how much more the chop adds
export const REACH = { calm: 0.6, chop: 2.5 };
// and how far across the land it may run at most, metres (a calm sea's, and how much more the chop adds)
export const RUN = { calm: 8, chop: 32 };
// the swash's beat, radians a second (about eight seconds a run up the sand and back)
const SWASH = 0.8;
// (at.xz wrapped to whole tiles: the lace reads world-fixed across a rebase and stays precise far out)
const WRAP = TILE * 25;

export function shoreBand(material, spec, { tier = 'mid', touch = touchScreen() } = {}) {
  const w = spec.water;
  const own = w && (w.kind === 'sea' || w.kind === 'lake');
  if (!spec.round || !own || typeof w.chop !== 'number' || tier === 'low' || touch) return null;
  // x: the level in render space, y: the chop, z: the swash's phase, w: the reach over the level
  const uniforms = {
    uShore: { value: new THREE.Vector4(w.level, w.chop, 0, REACH.calm + REACH.chop * w.chop) },
    // (in tiles: the floating origin, wrapped, and the swell's drift)
    uShoreAt: { value: new THREE.Vector2() },
    uShoreWaves: { value: waveMap() },
  };
  const before = material.onBeforeCompile;
  const key = material.customProgramCacheKey();
  material.onBeforeCompile = (sh, renderer) => {
    before.call(material, sh, renderer);
    Object.assign(sh.uniforms, uniforms);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec4 uShore;\nuniform vec2 uShoreAt;\nuniform sampler2D uShoreWaves;')
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
{
  // the shore: foam from a metre under the sea's level to its reach above, by the ground's own height
  float above = vGround.y - uShore.x;
  // (its mip level taken before the branch, where every pixel of a quad still runs, so the band's edge
  // never picks the wrong one; read at it plainly, with none of the sea's anisotropy: lace needs none)
  vec2 sp = vGround.xz / ${TILE.toFixed(1)} + uShoreAt;
  float slod = log2(max(max(length(dFdx(sp)), length(dFdy(sp))) * ${WAVE_SIZE.toFixed(1)}, 1.0));
  // (the rest only within the band's widest reach: the rest of the ground pays a compare)
  if (above > -1.0 && above < uShore.w * 1.25) {
    // (never further up the land than a swash runs: the height over the level against the slope, so
    // a flat plain a metre over the sea, far from it, wears no contour of foam; and gone with distance)
    float rise = sqrt(max(1.0 - vGroundN.y * vGroundN.y, 0.0)) / max(vGroundN.y, 0.05);
    float keep = (1.0 - smoothstep(0.6, 1.0, max(above, 0.0) / max(rise, 0.004) / (${RUN.calm.toFixed(1)} + ${RUN.chop.toFixed(1)} * uShore.y)))
      * (1.0 - smoothstep(1500.0, 4000.0, length(vGround - cameraPosition)));
    float crest = textureLod(uShoreWaves, sp, slod).a;
    // (the lace moves with the sea's swell: the same drift, ./water.js's; 0.43 the size, so its level lower)
    float lace = textureLod(uShoreWaves, mat2(0.8, -0.6, 0.6, 0.8) * sp * 0.43 + 0.31, max(slod - 1.22, 0.0)).a;
    // (the swash: the band's top running up and back, each stretch of shore at its own beat)
    float swash = 0.62 + 0.38 * sin(uShore.z + lace * 9.0);
    float top = uShore.w * swash + (crest - 0.5) * uShore.w * 0.5;
    float band = smoothstep(-1.0, -0.15, above) * (1.0 - smoothstep(top * 0.55, top, above)) * keep;
    // (broken into lace by the crests; a bright rim where the run-up stops)
    float holes = smoothstep(0.28, 0.6, crest * 0.6 + lace * 0.6 - 0.1);
    float rim = smoothstep(top * 0.4, top * 0.8, above) * band;
    float foam = band * mix(0.25, 0.9, holes) + rim * 0.35;
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.9, 0.94, 0.96), clamp(foam, 0.0, 1.0) * 0.85);
  }
}`,
      );
  };
  material.customProgramCacheKey = () => `${key}|shore`;
  return {
    uniforms,
    // the scene's time and the floating origin, once a frame
    set(t, at) {
      const u = uniforms.uShore.value;
      u.x = w.level - at[1];
      // (each wrapped to whole cycles, so a long flight keeps its fine steps)
      u.z = (t * SWASH) % (2 * Math.PI);
      const tiles = (a, d) => ((((a % WRAP) + WRAP) % WRAP) / TILE + ((t * d) % 1)) % 25;
      uniforms.uShoreAt.value.set(tiles(at[0], DRIFT[0]), tiles(at[2], DRIFT[1]));
    },
  };
}
