// What the flight's light adds to a material's shader, after three's own
// lighting and before the house look reads it (lib/three/house.js measures
// shade by how lit a point is against full light, so less light here is
// shade there, in the look's colour).
//
//   - the ground's own shade (`horizon`): the leaf's baked light
//     (./horizon.js, the `aLight` attribute: the sun's share, the sky's)
//     takes the sun's direct light where the land stands between, and the
//     sky's (the sky light, or the environment baked from the dome) where
//     the land hides the sky;
//   - the edge of the shadow map's square (`fade`): the sun's shadow map
//     covers a square round the ship (./flightLight.js); over its last 8%
//     its shadows fade to none, so the clutter's shadows thin out at the
//     edge instead of stopping on a line.
//
// The light's loop is three's own chunk (lights_fragment_begin) with two
// lines changed; if three's text moves, the change is skipped (the shader
// stays three's) and `teachShade` says so once.
//
//   - a sun that moves (`sun`, a generated planet's): the leaf keeps its
//     horizon toward the two ways the sun is low in (three a vertex), and
//     the sun's own height is set against it here, each frame, from
//     `sun.value` (its height in radians, its share of the second way, the
//     edge's softness, and 1 while it is the sun that lights the ground:
//     the moons' light at night is not held by this horizon).
//
//   - the sun's two shadow squares (./flightSun.js: a black SunLight that only casts; here its
//     squares cut the sun's own light, the first directional light's, and three's loop for the
//     black light itself is left out, since it would light nothing): three's
//     filter blurs an edge by a count of texels, which is 5 cm on Ultra's near square and 80 on
//     Low's far one. Here each square's edge is the same width on the ground (`filter.penumbra`
//     metres, ./sunShadowRules.js), its disc worked out from the square's own texel, read off its
//     matrix; the samples a pixel are the level's (`filter.taps`), turned by a noise so the few
//     of them dither and never band; and the point is lifted off its face by a share of that
//     texel before it is looked up, so a coarse square does not shade its own slope (acne).
//
//   teachShade(material, { horizon, sun }) → whether the loop took its changes
//   shadowFilter({ taps, penumbra } | null): the filter every material taught from here on is given
//   HORIZON_LINE, SHADOW_LINE, SUN_LOOP: the lines of three's chunk it changes

import * as THREE from 'three';
import { CODE } from './horizon';
import { CONTACT, FLOOR, GAPS, REACH_GAP, SUN_HALF } from './sunShadowRules';

export const HORIZON_LINE = 'getDirectionalLightInfo( directionalLight, directLight );';
export const SHADOW_LINE =
  'directLight.color *= ( directLight.visible && receiveShadow ) ? getShadow( directionalShadowMap[ i ], directionalLightShadow.shadowMapSize, directionalLightShadow.shadowIntensity, directionalLightShadow.shadowBias, directionalLightShadow.shadowRadius, vDirectionalShadowCoord[ i ] ) : 1.0;';
const SHADOW_FADED =
  'directLight.color *= ( directLight.visible && receiveShadow ) ? mix( 1.0, getShadow( directionalShadowMap[ i ], directionalLightShadow.shadowMapSize, directionalLightShadow.shadowIntensity, directionalLightShadow.shadowBias, directionalLightShadow.shadowRadius, vDirectionalShadowCoord[ i ] ), flightShadowIn( vDirectionalShadowCoord[ i ] ) ) : 1.0;';

export const SUN_LOOP = '#if ( NUM_SUN_LIGHTS > 0 ) && defined( RE_Direct )';
// (the squares on the sun's light: the first directional light is the sun, ./scene.js adds it first)
const SQUARES = `
		#if defined( USE_SHADOWMAP ) && NUM_SUN_LIGHT_SHADOWS > 0
		if ( UNROLLED_LOOP_INDEX == 0 && directLight.visible && receiveShadow ) directLight.color *= flightSunShadow( sunShadowMap[ 0 ], sunLightShadows[ 0 ], 0 );
		#endif`;
// texels of its own square a point is lifted along its face's normal before the look-up
export const LIFT = 1.6;

let filter = null;
export function shadowFilter(next) {
  filter = next?.taps > 0 && next?.penumbra > 0 ? { taps: Math.round(next.taps), penumbra: next.penumbra, search: Math.max(0, Math.round(next.search ?? 0)) } : null;
}

// the squares' own filter (after three's shadow chunk, whose noise and disc it uses)
// (sharp at contact: the point's edge from its casters' gap, searched with `search` taps)
const contactEdge = ({ search, penumbra }) => /* glsl */ `
      // (sharp at contact, softening with distance: how far the casters stand over this point, from
      // ${search} taps over the widest edge's disc, each tested here and at each gap nearer the sun)
      float zk = length(vec3(m[0][2], m[1][2], m[2][2]));
      float reachDisc = ${penumbra.toFixed(4)} / texel;
      float b0 = 0.0;
      vec3 bg = vec3(0.0);
      for (int k = 0; k < ${search}; k++) {
        vec2 uv = c.xy + vogelDiskSample(k, ${search}, phi + 1.7) * reachDisc / sh.shadowMapSize;
        b0 += 1.0 - texture(map, vec3(uv, c.z));
        bg.x += 1.0 - texture(map, vec3(uv, c.z - ${GAPS[0].toFixed(2)} * zk));
        bg.y += 1.0 - texture(map, vec3(uv, c.z - ${GAPS[1].toFixed(2)} * zk));
        bg.z += 1.0 - texture(map, vec3(uv, c.z - ${GAPS[2].toFixed(2)} * zk));
      }
      vec3 r = b0 > 0.5 ? clamp(bg / b0, 0.0, 1.0) : vec3(1.0);
      float gap = ${(GAPS[0] / 2).toFixed(4)} * (1.0 + r.x) + ${((GAPS[1] - GAPS[0]) / 2).toFixed(4)} * (r.x + r.y) + ${((GAPS[2] - GAPS[1]) / 2).toFixed(4)} * (r.y + r.z) + ${(REACH_GAP - GAPS[2]).toFixed(4)} * r.z;
      float pen = clamp(gap * ${SUN_HALF.toFixed(6)}, ${CONTACT.toFixed(4)}, ${penumbra.toFixed(4)});`;

const sunPars = ({ taps, penumbra, search = 0 }) => /* glsl */ `
#if defined( USE_SHADOWMAP ) && NUM_SUN_LIGHT_SHADOWS > 0 && defined( SHADOWMAP_TYPE_PCF )
float flightSunShadow(sampler2DShadow map, SunLightShadow sh, int index) {
  float viewDepth = vSunShadowWorldPosition.w;
  int off = index * SUN_LIGHT_CASCADES;
  float shadow = 1.0;
  float phi = interleavedGradientNoise(gl_FragCoord.xy) * PI2;
  for (int i = SUN_LIGHT_CASCADES - 1; i >= 0; i--) {
    vec4 cascade = sunShadowCascade[off + i];
    if (viewDepth >= cascade.x && viewDepth < cascade.y) {
      mat4 m = sunShadowMatrix[off + i];
      // (metres a texel of this square: the matrix turns a metre across the light into that much of the map)
      float texel = 1.0 / (length(vec3(m[0][0], m[1][0], m[2][0])) * sh.shadowMapSize.x);
      vec4 c = m * vec4(vSunShadowWorldPosition.xyz + vSunShadowWorldNormal * (${LIFT.toFixed(2)} * texel), 1.0);
      c.xyz /= c.w;
      c.z += sh.shadowBias;
      float half_ = 0.5 * texel;
      ${search > 0 ? contactEdge({ search, penumbra }) : `float pen = ${penumbra.toFixed(4)};`}
      float disc = half_ < pen ? sqrt(pen * pen - half_ * half_) / texel : ${FLOOR.toFixed(2)};
      float lit = 0.0;
      for (int k = 0; k < ${taps}; k++) lit += texture(map, vec3(c.xy + vogelDiskSample(k, ${taps}, phi) * disc / sh.shadowMapSize, c.z));
      lit = c.z <= 1.0 ? lit / ${taps}.0 : 1.0;
      shadow = mix(mix(1.0, lit, sh.shadowIntensity), shadow, smoothstep(cascade.z, cascade.y, viewDepth));
    }
  }
  return shadow;
}
#elif defined( USE_SHADOWMAP ) && NUM_SUN_LIGHT_SHADOWS > 0
#define flightSunShadow getSunShadow
#endif
`;

const PARS = /* glsl */ `
float flightShadowIn(vec4 sc) {
  vec2 c = sc.xy / sc.w;
  vec2 e = min(c, 1.0 - c);
  return smoothstep(0.0, 0.08, min(e.x, e.y));
}
#ifdef FLIGHT_HORIZON
#ifdef FLIGHT_WAYS
varying vec3 vFlightLight;
uniform vec4 uFlightSun;
float flightSunSeen() {
  float top = ${CODE.from.toFixed(4)} + mix(vFlightLight.x, vFlightLight.y, uFlightSun.y) * ${CODE.span.toFixed(4)};
  return mix(1.0, smoothstep(-uFlightSun.z, uFlightSun.z, uFlightSun.x - top), uFlightSun.w);
}
#define FLIGHT_SUN flightSunSeen()
#define FLIGHT_SKY vFlightLight.z
#else
varying vec2 vFlightLight;
#define FLIGHT_SUN vFlightLight.x
#define FLIGHT_SKY vFlightLight.y
#endif
#endif
`;
const SKY = /* glsl */ `
#ifdef FLIGHT_HORIZON
reflectedLight.indirectDiffuse *= FLIGHT_SKY;
reflectedLight.indirectSpecular *= FLIGHT_SKY;
#endif
`;

let warned = false;
export function teachShade(material, { horizon = false, sun = null } = {}) {
  if (material.userData.flightShade) return material.userData.flightShade.ok;
  const chunk = THREE.ShaderChunk.lights_fragment_begin;
  const ok = chunk.includes(HORIZON_LINE) && chunk.includes(SHADOW_LINE);
  if (!ok && !warned) {
    warned = true;
    console.warn('flight: three’s light loop has moved; the ground’s own shade and the shadows’ edge are left out');
  }
  material.userData.flightShade = { ok, horizon };
  if (!ok) return false;
  const shaded = (line) => (horizon ? `${line}\n\t\t#ifdef FLIGHT_HORIZON\n\t\tdirectLight.color *= FLIGHT_SUN;\n\t\t#endif` : line);
  // (the squares' filter is the one set as the program is made, not as the material was taught:
  // the ground's is taught before the light is)
  const squaresNow = () => (chunk.includes(SUN_LOOP) ? filter : null);
  const loopFor = (squares) => {
    const loop = chunk.replace(SHADOW_LINE, SHADOW_FADED).replace(HORIZON_LINE, `${shaded(HORIZON_LINE)}${squares ? SQUARES : ''}`);
    return squares ? loop.replace(SUN_LOOP, '#if 0') : loop;
  };
  if (horizon) material.defines = { ...(material.defines ?? {}), FLIGHT_HORIZON: '', ...(sun ? { FLIGHT_WAYS: '' } : {}) };
  const before = material.onBeforeCompile;
  material.onBeforeCompile = (sh, r) => {
    before?.call(material, sh, r);
    if (horizon && sun) sh.uniforms.uFlightSun = sun;
    const squares = squaresNow();
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>${PARS}`)
      .replace('#include <shadowmap_pars_fragment>', squares ? `#include <shadowmap_pars_fragment>${sunPars(squares)}` : '#include <shadowmap_pars_fragment>')
      .replace('#include <lights_fragment_begin>', loopFor(squares))
      .replace('#include <aomap_fragment>', `#include <aomap_fragment>${SKY}`);
    // (a hook taught before this one may have written three's loop out already, the crew's body
    // light does: the squares go on the sun's line where it stands)
    if (squares && !sh.fragmentShader.includes('flightSunShadow( sunShadowMap') && sh.fragmentShader.includes(HORIZON_LINE))
      sh.fragmentShader = sh.fragmentShader.replace(HORIZON_LINE, `${HORIZON_LINE}${SQUARES}`).replace(SUN_LOOP, '#if 0');
    if (horizon)
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', sun ? '#include <common>\nattribute vec3 aLight;\nvarying vec3 vFlightLight;' : '#include <common>\nattribute vec2 aLight;\nvarying vec2 vFlightLight;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvFlightLight = aLight;');
  };
  const key = material.customProgramCacheKey;
  material.customProgramCacheKey = () => {
    const squares = squaresNow();
    return `${key ? key.call(material) : ''}|flightShade${horizon ? ':horizon' : ''}${horizon && sun ? ':ways' : ''}${squares ? `:squares${squares.taps}:${squares.penumbra}:${squares.search}` : ''}`;
  };
  material.needsUpdate = true;
  return true;
}
