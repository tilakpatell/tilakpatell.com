// The space light's finish, on the classic renderer's lit materials (GLSL),
// on top of whatever else they're taught (the livery, then the house look:
// lib/three/house.js): Battlefront's diffuse and F90 (Frostbite's
// Material.hlsl), the occlusion baked into a model (lib/three/light/aoBake.js,
// its `_AO`) with the multi-bounce fit and Lagarde's specular occlusion
// (CommonLighting.hlsl), and the house look's shade tinted by the light
// probe toward each face. The design: docs/superpowers/specs/2026-12-11-space-light-design.md (E, D, A).
//
//   FINISH                 the uniforms every taught material shares (1 on, 0 the material as it was)
//   finishShader(shaders, { ao }, chunks) → { vertexShader, fragmentShader, swapped }   pure strings
//   teachFinish(material, { ao, lift }) → whether it was taught (once each)
//
// Burley's shape is kept at Lambert's level: Frostbite's renormalisation
// (1/1.51 at full roughness) took 4 % off a close view of the Falcon, and
// the house look was tuned on Lambert.

import * as THREE from 'three';

export const FINISH = {
  uSlBurley: { value: 1 },
  uSlF90: { value: 1 },
  uSlAo: { value: 1 },
  // the probe's tint on the house look's shade, and its mean (the map's ambient level)
  uSlShade: { value: 0 },
  uSlMean: { value: new THREE.Vector3(1, 1, 1) },
};

const VS_PARS = `
#ifdef SL_AO
attribute vec4 _ao;
varying float vSlOpen;
#endif`;
const VS_MAIN = `
#ifdef SL_AO
vSlOpen = 1.0 - _ao.x;
#endif`;
const FS_PARS = `
uniform float uSlBurley;
uniform float uSlF90;
uniform float uSlAo;
uniform float uSlShade;
uniform vec3 uSlMean;
uniform float uSlLift;
#ifdef SL_AO
varying float vSlOpen;
#endif
float slOpen() {
  #ifdef SL_AO
    return mix( 1.0, vSlOpen, uSlAo );
  #else
    return 1.0;
  #endif
}
float slLift() {
  #ifdef SL_AO
    return mix( 1.0, uSlLift, uSlAo );
  #else
    return 1.0;
  #endif
}
float slBurley( float nv, float nl, float lh, float r ) {
  float fd90 = 0.5 * r + 2.0 * lh * lh * r;
  return ( 1.0 + ( fd90 - 1.0 ) * pow( 1.0 - nl, 5.0 ) ) * ( 1.0 + ( fd90 - 1.0 ) * pow( 1.0 - nv, 5.0 ) );
}
vec3 slMultiBounce( vec3 albedo, float open ) {
  vec3 a = 2.0404 * albedo - 0.3324;
  vec3 b = -4.7951 * albedo + 0.6417;
  vec3 c = 2.7552 * albedo + 0.6903;
  return clamp( open * ( ( open * a + b ) * open + c ), 0.0, 1.0 );
}`;
const SHADE_FN = `
vec3 slShadeTint( vec3 nView ) {
  #if defined( USE_LIGHT_PROBES )
    vec3 n = inverseTransformDirection( nView, viewMatrix );
    vec3 irr = max( shGetIrradianceAt( n, lightProbe ), vec3( 0.0 ) );
    return mix( vec3( 1.0 ), clamp( irr / max( uSlMean, vec3( 1e-4 ) ), 0.3, 3.0 ), uSlShade );
  #else
    return vec3( 1.0 );
  #endif
}`;
// (three r186's lines the finish hangs on; a three that moves one leaves that part out, and says so)
export const BURLEY_FROM = 'reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseContribution ) * ( 1.0 - F );';
const BURLEY_TO = `{
  float slNV = saturate( dot( geometryNormal, geometryViewDir ) );
  float slLH = saturate( dot( directLight.direction, halfDir ) );
  float slB = mix( 1.0, slBurley( slNV, dotNL, slLH, material.roughness ), uSlBurley );
  reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseContribution ) * ( 1.0 - F ) * slB;
}`;
const F90 = `
material.specularF90 = mix( material.specularF90, saturate( 50.0 * dot( material.specularColor, vec3( 0.33 ) ) ), uSlF90 );`;
const AO = `
#if defined( STANDARD ) && defined( SL_AO )
{
  float slO = slOpen();
  float slNV = saturate( dot( geometryNormal, geometryViewDir ) );
  reflectedLight.indirectDiffuse *= slMultiBounce( material.diffuseColor, slO ) * slLift();
  reflectedLight.indirectSpecular *= computeSpecularOcclusion( slNV, slO, material.roughness );
}
#endif`;
export const SHADE_FROM = 'lkAlbedo * uLookShadow, lkShade)';
const SHADE_TO = 'lkAlbedo * uLookShadow * slShadeTint( normal ) * slMultiBounce( lkAlbedo, slOpen() ) * slLift(), lkShade)';

export function finishShader({ vertexShader, fragmentShader }, chunks = THREE.ShaderChunk) {
  const swapped = { burley: false, f90: false, ao: false, shade: false };
  let vs = vertexShader;
  let fs = fragmentShader;
  if (!vs.includes('#include <begin_vertex>') || !fs.includes('#include <common>')) return { vertexShader, fragmentShader, swapped };
  vs = vs.replace('#include <common>', `#include <common>${VS_PARS}`).replace('#include <begin_vertex>', `#include <begin_vertex>${VS_MAIN}`);
  fs = fs.replace('#include <common>', `#include <common>${FS_PARS}`);
  const pars = chunks.lights_physical_pars_fragment;
  if (fs.includes('#include <lights_physical_pars_fragment>') && pars?.includes(BURLEY_FROM)) {
    // (expanded here, so its direct diffuse line can be reached)
    fs = fs.replace('#include <lights_physical_pars_fragment>', pars.replace(BURLEY_FROM, BURLEY_TO));
    swapped.burley = true;
  }
  if (fs.includes('#include <lights_physical_fragment>')) {
    fs = fs.replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>${F90}`);
    swapped.f90 = true;
  }
  if (fs.includes('#include <aomap_fragment>')) {
    fs = fs.replace('#include <aomap_fragment>', `#include <aomap_fragment>${AO}`);
    swapped.ao = true;
  }
  if (fs.includes(SHADE_FROM) && fs.includes('#include <lights_pars_begin>')) {
    fs = fs.replace(SHADE_FROM, SHADE_TO).replace('#include <lights_pars_begin>', `#include <lights_pars_begin>${SHADE_FN}`);
    swapped.shade = true;
  }
  return { vertexShader: vs, fragmentShader: fs, swapped };
}

const LIT = (m) => m && (m.isMeshStandardMaterial || m.isMeshLambertMaterial || m.isMeshPhongMaterial);

// `ao`: the model it's on carries a baked `_ao`; `lift`: how far its ambient
// is raised for it (aoBake.js's aoLevel). Call after the house look's adopt,
// before the material is first drawn.
export function teachFinish(material, { ao = false, lift = 1 } = {}) {
  if (!LIT(material) || material.userData.spaceLight) return false;
  const before = material.onBeforeCompile;
  // (it moves no vertex and discards nothing, so a material lib/three/depthMask.js
  // could put in a cover before can still go in)
  const maskSafe = before === THREE.Material.prototype.onBeforeCompile || material.userData.maskSafe === true;
  const key = material.customProgramCacheKey;
  const own = { uSlLift: { value: lift } };
  material.onBeforeCompile = function (sh, r) {
    before?.call(this, sh, r);
    Object.assign(sh.uniforms, FINISH, own);
    const out = finishShader(sh);
    sh.vertexShader = out.vertexShader;
    sh.fragmentShader = out.fragmentShader;
  };
  material.customProgramCacheKey = function () {
    return `${key ? key.call(this) : ''}|spaceLight`;
  };
  if (maskSafe) material.userData.maskSafe = true;
  if (ao) material.defines = { ...material.defines, SL_AO: '' };
  // (not enumerable: Material.copy carries userData through JSON, and a copy isn't taught)
  Object.defineProperty(material.userData, 'spaceLight', { value: own, enumerable: false, configurable: true });
  material.needsUpdate = true;
  return true;
}
