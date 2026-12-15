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
//   teachShade(material, { horizon, sun }) → whether the loop took both changes
//   HORIZON_LINE, SHADOW_LINE: the lines of three's chunk it changes

import * as THREE from 'three';
import { CODE } from './horizon';

export const HORIZON_LINE = 'getDirectionalLightInfo( directionalLight, directLight );';
export const SHADOW_LINE =
  'directLight.color *= ( directLight.visible && receiveShadow ) ? getShadow( directionalShadowMap[ i ], directionalLightShadow.shadowMapSize, directionalLightShadow.shadowIntensity, directionalLightShadow.shadowBias, directionalLightShadow.shadowRadius, vDirectionalShadowCoord[ i ] ) : 1.0;';
const SHADOW_FADED =
  'directLight.color *= ( directLight.visible && receiveShadow ) ? mix( 1.0, getShadow( directionalShadowMap[ i ], directionalLightShadow.shadowMapSize, directionalLightShadow.shadowIntensity, directionalLightShadow.shadowBias, directionalLightShadow.shadowRadius, vDirectionalShadowCoord[ i ] ), flightShadowIn( vDirectionalShadowCoord[ i ] ) ) : 1.0;';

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
  const loop = chunk.replace(SHADOW_LINE, SHADOW_FADED).replace(HORIZON_LINE, horizon ? `${HORIZON_LINE}\n\t\t#ifdef FLIGHT_HORIZON\n\t\tdirectLight.color *= FLIGHT_SUN;\n\t\t#endif` : HORIZON_LINE);
  if (horizon) material.defines = { ...(material.defines ?? {}), FLIGHT_HORIZON: '', ...(sun ? { FLIGHT_WAYS: '' } : {}) };
  const before = material.onBeforeCompile;
  material.onBeforeCompile = (sh, r) => {
    before?.call(material, sh, r);
    if (horizon && sun) sh.uniforms.uFlightSun = sun;
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>${PARS}`)
      .replace('#include <lights_fragment_begin>', loop)
      .replace('#include <aomap_fragment>', `#include <aomap_fragment>${SKY}`);
    if (horizon)
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', sun ? '#include <common>\nattribute vec3 aLight;\nvarying vec3 vFlightLight;' : '#include <common>\nattribute vec2 aLight;\nvarying vec2 vFlightLight;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvFlightLight = aLight;');
  };
  const key = material.customProgramCacheKey;
  material.customProgramCacheKey = () => `${key ? key.call(material) : ''}|flightShade${horizon ? ':horizon' : ''}${horizon && sun ? ':ways' : ''}`;
  material.needsUpdate = true;
  return true;
}
