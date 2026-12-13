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
//   teachShade(material, { horizon }) → whether the loop took both changes
//   HORIZON_LINE, SHADOW_LINE: the lines of three's chunk it changes

import * as THREE from 'three';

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
varying vec2 vFlightLight;
#endif
`;
const SKY = /* glsl */ `
#ifdef FLIGHT_HORIZON
reflectedLight.indirectDiffuse *= vFlightLight.y;
reflectedLight.indirectSpecular *= vFlightLight.y;
#endif
`;

let warned = false;
export function teachShade(material, { horizon = false } = {}) {
  if (material.userData.flightShade) return material.userData.flightShade.ok;
  const chunk = THREE.ShaderChunk.lights_fragment_begin;
  const ok = chunk.includes(HORIZON_LINE) && chunk.includes(SHADOW_LINE);
  if (!ok && !warned) {
    warned = true;
    console.warn('flight: three’s light loop has moved; the ground’s own shade and the shadows’ edge are left out');
  }
  material.userData.flightShade = { ok, horizon };
  if (!ok) return false;
  const loop = chunk.replace(SHADOW_LINE, SHADOW_FADED).replace(HORIZON_LINE, horizon ? `${HORIZON_LINE}\n\t\t#ifdef FLIGHT_HORIZON\n\t\tdirectLight.color *= vFlightLight.x;\n\t\t#endif` : HORIZON_LINE);
  if (horizon) material.defines = { ...(material.defines ?? {}), FLIGHT_HORIZON: '' };
  const before = material.onBeforeCompile;
  material.onBeforeCompile = (sh, r) => {
    before?.call(material, sh, r);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>${PARS}`)
      .replace('#include <lights_fragment_begin>', loop)
      .replace('#include <aomap_fragment>', `#include <aomap_fragment>${SKY}`);
    if (horizon)
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nattribute vec2 aLight;\nvarying vec2 vFlightLight;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvFlightLight = aLight;');
  };
  const key = material.customProgramCacheKey;
  material.customProgramCacheKey = () => `${key ? key.call(material) : ''}|flightShade${horizon ? ':horizon' : ''}`;
  material.needsUpdate = true;
  return true;
}
