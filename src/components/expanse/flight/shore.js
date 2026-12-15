// A generated sea's shore, drawn by the ground itself: a band of foam where
// the land meets the water, from a metre under its level to a reach the sea's
// chop sets (a glassy sea laps, a rough one runs far up the sand), its edge
// broken by the waves' own crests (./waveMap.js, the texture the sea wears)
// and breathing in and out with the scene's time. It is worked out from the
// ground's own height, so it sits on the ground's shoreline at the ground's
// own resolution, with no draw or texture of its own; a beach wears a wide
// band and a cliff a thin line, by the slope alone.
//
// It reads the waves as the sea does: the sheet's v runs along −z (./water.js's plane, turned), so
// at (x, −z) over the tile, drifting by the sea's own drift, wrapped at 25 tiles as the sea's is.
// Every reading's scale makes 25 tiles a whole number of its own (the lace's 0.4 of the tile, turned
// by a 3-4-5 rotation), so neither a rebase of the origin nor a wrap of the drift moves it.
//
// It is spliced in after the ground's look (lib/three/groundLook.js), never
// in place of it, its program keyed on the look's own key, and only where the
// sea wears waves (./water.js's rule: a generated sea with a chop, never on
// the low tier or a touch screen, nor on the fifty's or a site's ground).
//
//   shoreBand(material, spec, { tier, touch }?) → { set(t, at), uniforms } | null (no shore)
//   shoreAt(t, at) → [u, v]: the origin and the drift in tiles, as uShoreAt holds them
//   runOf(above, rise, chop) → 0…1: how much of the band a point keeps by its run from the waterline

import * as THREE from 'three';
import { DRIFT, TILE, touchScreen } from './water';
import { WAVE_SIZE, waveMap } from './waveMap';

// the band's reach over the level, metres: a calm sea's and how much more the chop adds
export const REACH = { calm: 0.6, chop: 2.5 };
// and how far across the land it may run at most, metres (a calm sea's, and how much more the chop adds)
export const RUN = { calm: 8, chop: 32 };
// (under the water a metre of depth counts as UNDER metres of run, so the band under the level reaches
// a third as far out: a flat seabed a hand under the surface, far from any shore, wears none)
export const UNDER = 3;
// the lace's size against the tile's (25 tiles × 0.4 is whole, so its turned reading is whole tiles)
export const LACE = 0.4;
// (and how far out it is read, metres)
export const LACE_FAR = 600;
// the swash's beat, radians a second (about eight seconds a run up the sand and back)
const SWASH = 0.8;
// (at.xz wrapped to whole tiles: the lace reads world-fixed across a rebase and stays precise far out)
const WRAP = TILE * 25;
const wrap = (a, n) => ((a % n) + n) % n;

export function shoreAt(t, at) {
  return [wrap(wrap(at[0], WRAP) / TILE + ((t * DRIFT[0]) % 25), 25), wrap(wrap(-at[2], WRAP) / TILE + ((t * DRIFT[1]) % 25), 25)];
}

// (the shader's cut, the same numbers: the height over the level against the slope, the run it says)
export function runOf(above, rise, chop) {
  const run = (above > 0 ? above : -above * UNDER) / Math.max(rise, 0.004) / (RUN.calm + RUN.chop * chop);
  const k = Math.min(1, Math.max(0, (run - 0.6) / 0.4));
  return 1 - k * k * (3 - 2 * k);
}

export function shoreBand(material, spec, { tier = 'mid', touch = touchScreen() } = {}) {
  const w = spec.water;
  if (spec.round && !touch && (tier === 'high' || tier === 'ultra') && w?.kind === 'lava') return lavaBank(material, w.level);
  const own = w && (w.kind === 'sea' || w.kind === 'lake');
  // (every level and a touch screen wear it: the same band, the ground's own, no draw of its own)
  if (!spec.round || !own || typeof w.chop !== 'number') return null;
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
  vec2 sp = vec2(vGround.x, -vGround.z) / ${TILE.toFixed(1)} + uShoreAt;
  float slod = log2(max(max(length(dFdx(sp)), length(dFdy(sp))) * ${WAVE_SIZE.toFixed(1)}, 1.0));
  // (the rest only within the band's widest reach: the rest of the ground pays a compare)
  if (above > -1.0 && above < uShore.w * 1.25) {
    // (never further from the waterline than a swash runs, up the land or out under the water: the
    // height over the level, or the depth under it UNDER times over, against the slope; so a flat plain
    // a metre over the sea, or a flat seabed a hand under it, far from any shore, wears no foam; and
    // gone with distance)
    float dist = length(vGround - cameraPosition);
    float rise = sqrt(max(1.0 - vGroundN.y * vGroundN.y, 0.0)) / max(vGroundN.y, 0.05);
    float run = (above > 0.0 ? above : -above * ${UNDER.toFixed(1)}) / max(rise, 0.004) / (${RUN.calm.toFixed(1)} + ${RUN.chop.toFixed(1)} * uShore.y);
    float keep = (1.0 - smoothstep(0.6, 1.0, run))
      * (1.0 - smoothstep(1500.0, 4000.0, dist));
    // (and the waves read only where it keeps any)
    if (keep > 0.0) {
      float crest = textureLod(uShoreWaves, sp, slod).a;
      // (the lace moves with the sea's swell: the same drift, ./water.js's; LACE the size, so its level
      // lower; read only within LACE_FAR, past which it is finer than the band and the crests alone break
      // it; and faded into the crests over the last fifth, so no ring shows where the reading stops)
      float lace = crest;
      if (dist < ${LACE_FAR.toFixed(1)}) lace = mix(textureLod(uShoreWaves, mat2(0.8, -0.6, 0.6, 0.8) * sp * ${LACE.toFixed(2)} + 0.31, max(slod - ${(-Math.log2(LACE)).toFixed(2)}, 0.0)).a, crest, smoothstep(${(LACE_FAR * 0.8).toFixed(1)}, ${LACE_FAR.toFixed(1)}, dist));
      // (the swash: the band's top running up and back, each stretch of shore at its own beat)
      float swash = 0.62 + 0.38 * sin(uShore.z + lace * 9.0);
      float top = uShore.w * max(.04, swash + (crest - 0.5) * .5);
      float band = smoothstep(-1.0, -0.15, above) * (1.0 - smoothstep(top * 0.55, top, above)) * keep;
      // (broken into lace by the crests; a bright rim where the run-up stops)
      float holes = smoothstep(0.28, 0.6, crest * 0.6 + lace * 0.6 - 0.1);
      float rim = smoothstep(top * 0.4, top * 0.8, above) * band;
      float foam = band * mix(0.25, 0.9, holes) + rim * 0.35;
      // A thin film outlasts the withdrawing front. The crest reaches
      // farther up the bank than the slower draining sheen behind it.
      float retreat = .62 + .38 * sin(uShore.z + lace * 9.0 - .91);
      float damp = keep * smoothstep(-1., -.4, above) * (1. - smoothstep(.42, 1.1, above / (uShore.w * max(retreat, swash))));
      diffuseColor.rgb *= 1. - .28 * damp;
      roughnessFactor = mix(roughnessFactor, .18, damp * (1. - min(1., foam)));
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.9, 0.94, 0.96), clamp(foam, 0.0, 1.0) * 0.85);
    }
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
      uniforms.uShoreAt.value.fromArray(shoreAt(t, at));
    },
  };
}

function lavaBank(material, level) {
  const uLavaBank = { value: new THREE.Vector4(level, 0, 0, 0) };
  const before = material.onBeforeCompile;
  const key = material.customProgramCacheKey();
  material.onBeforeCompile = (sh, renderer) => {
    before.call(material, sh, renderer);
    sh.uniforms.uLavaBank = uLavaBank;
    sh.uniforms.uBankStone = { value: waveMap() };
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec4 uLavaBank;\nuniform sampler2D uBankStone;')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
{
  float above = vGround.y - uLavaBank.x;
  float slope = max(.015, length(vGroundN.xz));
  float bank = abs(above) / slope;
  vec2 uv = .19 * vec2(vGround.x, -vGround.z) + uLavaBank.zw;
  float mip = log2(max(1., 256. * max(length(dFdx(uv)), length(dFdy(uv)))));
  if (bank < 8.) {
    vec4 stone = textureLod(uBankStone, uv, mip);
    float rim = 1. - smoothstep(.15, 1.6 + stone.a, bank);
    float pulse = .82 + .18 * sin(uLavaBank.y + stone.a * 8.);
    #ifdef AS_LAVA
      // The scanned terrain supplies its own broad radiant halo.
      pulse *= .32;
    #endif
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.033,.022,.019) * (.63 + stone.a), rim * .86);
    roughnessFactor = mix(roughnessFactor, .8, rim);
    totalEmissiveRadiance += vec3(1.,.123,.009) * pulse * (1. - smoothstep(0., 8., bank))
      * (.07 + .24 * slope + rim * (.13 + .65 * stone.a));
  }
}`);
  };
  material.customProgramCacheKey = () => key + '|lava-bank';
  return {
    uniforms: { uLavaBank },
    set(t, at) {
      uLavaBank.value.set(level - at[1], t * .8 % (2 * Math.PI), (at[0] * .19) % 1, (-at[2] * .19) % 1);
    },
  };
}
