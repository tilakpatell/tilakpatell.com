// The rest of the Star Destroyer's baked light, read in the plating's shader (./hullLightLoad.js lays the bake;
// ./hullLight.js names its maps). Its R, occlusion to 24 m, is three's own aoMap; this adds what three has no
// slot for, as the formats agreed on #3001 (7796471224, answered 7796732326) set out:
//   B, contact occlusion to 3 m   multiplies into the occlusion, so the crease where a gallery meets the deck
//                                 is dark where the 24 m rays alone would leave it grey
//   G, sky visibility             dims what the plating reflects of the environment (its specular), so a deck
//                                 under a tower does not mirror the open sky it cannot see
//   the bent normal (hull-bent)   turns the sky's light, the light probe's and the environment's irradiance,
//                                 toward the open sky each point sees: the mean unoccluded direction, in the
//                                 hull's own frame as 0.5 + 0.5 n, so world = mat3(modelMatrix) (2t − 1)
// Direct sun is never touched: the ship turns under it, and its shadow is live.
//
//   hullLightShader({ fragmentShader }, { bent, chunks }) → { fragmentShader, swapped }   pure strings; `bent`:
//     whether the bent-normal map is bound; `chunks`: three's ShaderChunk (its two light chunks are inlined with
//     the bent normal in place of the surface's). Nothing is swapped where the shader has no aomap or light chunk.
//   HULL_LIGHT_SHADE       how far sky visibility dims the reflection (1: wholly; 0: not at all)

export const HULL_LIGHT_SHADE = Object.freeze({ sky: 1 });

// (three's fragment shader has no model matrix of its own; a uniform of the same name and type as the vertex
// shader's is one uniform in the program, and three sets it on every draw)
const PARS = `
uniform float uHlSky;
#ifdef HULL_BENT
uniform sampler2D uHlBent;
uniform mat4 modelMatrix;
#endif`;

// (before any light is summed: the point's sky direction in view space, the vertex normal where none is baked)
const BENT = `
vec3 hlSkyNormal = geometryNormal;
#if defined( HULL_BENT ) && defined( USE_AOMAP )
  vec3 hlBentT = texture2D( uHlBent, vAoMapUv ).rgb;
  if ( dot( hlBentT, hlBentT ) > 0.0 ) {
    vec3 hlBentW = mat3( modelMatrix ) * ( hlBentT * 2.0 - 1.0 );
    hlSkyNormal = normalize( ( viewMatrix * vec4( hlBentW, 0.0 ) ).xyz );
    hlSkyNormal = faceDirection * hlSkyNormal;
  }
#endif`;

const AO = `
#ifdef USE_AOMAP
  vec3 hlBake = texture2D( aoMap, vAoMapUv ).rgb;
  // (contact occlusion, B: into the indirect diffuse as R already went)
  reflectedLight.indirectDiffuse *= hlBake.b;
  // (sky visibility, G: the reflection of an environment the point cannot see)
  reflectedLight.indirectSpecular *= mix( 1.0, hlBake.g, uHlSky );
#endif`;

export function hullLightShader({ fragmentShader }, { bent = false, chunks = {} } = {}) {
  let fs = fragmentShader;
  const swapped = { pars: false, ao: false, probe: false, ibl: false };
  if (!fs.includes('#include <aomap_fragment>') || !fs.includes('#include <lights_fragment_begin>')) return { fragmentShader: fs, swapped };
  fs = fs.replace('#include <common>', `#include <common>\n${bent ? '#define HULL_BENT\n' : ''}${PARS}`);
  swapped.pars = true;
  fs = fs.replace('#include <aomap_fragment>', `#include <aomap_fragment>${AO}`);
  swapped.ao = true;
  // (three's chunks are inlined here, so the sky's two lookups read the bent normal in place of the surface's)
  const begin = (chunks.lights_fragment_begin ?? '').replace('getLightProbeIrradiance( lightProbe, geometryNormal )', 'getLightProbeIrradiance( lightProbe, hlSkyNormal )');
  if (begin.includes('hlSkyNormal')) {
    fs = fs.replace('#include <lights_fragment_begin>', `${BENT}\n${begin}`);
    swapped.probe = true;
  }
  const maps = (chunks.lights_fragment_maps ?? '').replace('getIBLIrradiance( geometryNormal )', 'getIBLIrradiance( hlSkyNormal )');
  if (swapped.probe && maps.includes('hlSkyNormal') && fs.includes('#include <lights_fragment_maps>')) {
    fs = fs.replace('#include <lights_fragment_maps>', maps);
    swapped.ibl = true;
  }
  return { fragmentShader: fs, swapped };
}

