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
// Three's light chunks are left as includes. The space light's finish (./light/finish.js) inlines
// lights_fragment_begin and lights_fragment_maps for its own swaps, so a second patch that inlined them too would
// find nothing to replace and drop one or the other. Instead the two sky lookups are wrapped: a function of our own,
// declared after three's, and a macro of the lookup's name pointing at it, so every later call (wherever the chunk
// is expanded) reads the bent normal. A wrapper calls the name as it stood before its own macro, so another patch
// wrapping the same lookup composes with this one in either order.
//
//   hullLightShader({ fragmentShader }, { bent }) → { fragmentShader, swapped }   pure strings; `bent`: whether
//     the bent-normal map is bound. Nothing is swapped where the shader has no aomap or light chunk.
//   teachHullLight(material, bent)   chains onBeforeCompile on a classic material to read the rest of the bake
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

// (after three's lookups are declared: each wrapped, the bent normal in place of the surface's where one is baked.
// The wrappers find it themselves from globals alone, so nothing has to be placed in main before the light chunks,
// which the finish may already have expanded)
const WRAP = `
vec3 hlSky( const in vec3 n ) {
#if defined( HULL_BENT ) && defined( USE_AOMAP )
  vec3 t = texture2D( uHlBent, vAoMapUv ).rgb;
  vec3 b = t * 2.0 - 1.0;
  if ( dot( t, t ) > 0.0 && dot( b, b ) > 0.01 ) {
    vec3 w = mat3( modelMatrix ) * b;
    return ( gl_FrontFacing ? 1.0 : -1.0 ) * normalize( ( viewMatrix * vec4( w, 0.0 ) ).xyz );
  }
#endif
  return n;
}
vec3 hlProbeIrradiance( const in vec3 probe[ 9 ], const in vec3 n ) { return getLightProbeIrradiance( probe, hlSky( n ) ); }
#ifdef getLightProbeIrradiance
#undef getLightProbeIrradiance
#endif
#define getLightProbeIrradiance( probe, n ) hlProbeIrradiance( probe, n )
#ifdef USE_ENVMAP
vec3 hlIBLIrradiance( const in vec3 n ) { return getIBLIrradiance( hlSky( n ) ); }
#ifdef getIBLIrradiance
#undef getIBLIrradiance
#endif
#define getIBLIrradiance( n ) hlIBLIrradiance( n )
#endif`;

const AO = `
#ifdef USE_AOMAP
{
  vec3 hlBake = texture2D( aoMap, vAoMapUv ).rgb;
  // (contact occlusion, B: into the indirect diffuse as R already went)
  reflectedLight.indirectDiffuse *= hlBake.b;
  // (sky visibility, G: the reflection of an environment the point cannot see)
  reflectedLight.indirectSpecular *= mix( 1.0, hlBake.g, uHlSky );
}
#endif`;

const NEEDS = ['#include <common>', '#include <lights_pars_begin>', '#include <aomap_fragment>'];

export function hullLightShader({ fragmentShader }, { bent = false } = {}) {
  const swapped = { pars: false, ao: false, sky: false };
  if (!NEEDS.every((n) => fragmentShader.includes(n))) return { fragmentShader, swapped };
  const fs = fragmentShader
    .replace('#include <common>', `#include <common>\n${bent ? '#define HULL_BENT\n' : ''}${PARS}`)
    .replace('#include <lights_pars_begin>', `#include <lights_pars_begin>${WRAP}`)
    .replace('#include <aomap_fragment>', `#include <aomap_fragment>${AO}`);
  return { fragmentShader: fs, swapped: { pars: true, ao: true, sky: true } };
}

// (the plating's shader reads the rest of the bake, after whatever the material was taught before; kept in this
// classic-only module so node renderers loading destroyer.js never reach onBeforeCompile)
export function teachHullLight(material, bent) {
  const uniforms = { uHlSky: { value: HULL_LIGHT_SHADE.sky }, uHlBent: { value: bent } };
  const before = material.onBeforeCompile;
  const key = material.customProgramCacheKey;
  material.onBeforeCompile = function (sh, r) {
    before?.call(this, sh, r);
    const out = hullLightShader(sh, { bent: !!bent });
    if (!out.swapped.ao) return;
    Object.assign(sh.uniforms, uniforms);
    sh.fragmentShader = out.fragmentShader;
  };
  material.customProgramCacheKey = function () {
    return `${key ? key.call(this) : ''}|hullLight${bent ? 'Bent' : ''}`;
  };
}
