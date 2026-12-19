// The space light's finish, on the classic renderer's lit materials (GLSL),
// on top of whatever else they're taught (the livery, then the house look:
// lib/three/house.js): Battlefront's diffuse and F90 (Frostbite's
// Material.hlsl), the occlusion baked into a model (lib/three/light/aoBake.js,
// its `_AO`) with the multi-bounce fit and Lagarde's specular occlusion
// (CommonLighting.hlsl), and the house look's shade tinted by the light
// probe toward each face. The design: docs/superpowers/specs/2026-12-11-space-light-design.md (E, D, A).
//
// A material may also ask for a fill in its shade (`userData.fill`, a gain:
// stone does, lib/three/rock.js's ROCK_FILL): the light that reaches a face
// from all round it, the probe's irradiance at its normal (the sky's glow and
// the near worlds' lit sides; the ambient where there's no probe, the low
// tier), half its colour, added to the house look's shade before the albedo
// takes it. The image-based fill Battlefront's surfaces have from their
// irradiance probes (bf2-engine-src's ObjectLighting.hlsl, the half-Lambert of
// a directional light map): a far side lit by what's round it, its shape kept,
// never the flat hole the shade's colour alone made of dark stone (0.05 of a
// rock's albedo in the home belt).
//
// The fill multiplies the albedo with no 1/π: three lights a face with
// albedo · E / π, so a gain of 1 is π times the sky light three gives the same
// face, and stone's 1.2 about 3.8 times. That is the house look's stylisation,
// as its shade colour is: dividing by π here would drop the far sides 3.8
// times, back to the hole. And the shade with its fill is held under
// `FILL.cap` of the house look's full light (`uLookRef`, by luma): above
// ref · edge the house's soft terminator dips past its edge before it climbs
// to the shade (a darker ring on the lit side), at most 1.75 % at 0.35 of it,
// where a face turned to a bright lit world could have taken it past 10 %.
//
//   FINISH                 the uniforms every taught material shares (1 on, 0 the material as it was)
//   FILL                   { colour, cap }: how much of the probe's colour the fill keeps (the rest its
//                          grey); the shade with its fill at most `cap` of the full light, by luma
//   finishShader(shaders, chunks, { parts }) → { vertexShader, fragmentShader, swapped }   pure strings (`parts`:
//                          the swaps wanted, by their names in `swapped`; none, every one)
//   teachFinish(material, { ao, lift, detailShadow, pcss, parts }) → whether it was taught (once each); `pcss` a level's
//     detail for the star's shadow edge (./starShadow.js), or set later by its teachPcss; off by default; `parts`
//     as finishShader's (the galaxy's ships: ['traced'] and the star's edge, nothing of the look)
//   (and ./traced.js's shadow and reflection, traced against the nearest worlds as spheres, its TRACED uniforms
//   shared too: off till the scene turns them on, components/universe/spaceLight.js on High and Ultra)
//   shadeLight({ shadow, irradiance, fill, ref }) → linear [r, g, b]: the light the shade gives an albedo
//     of one, the GLSL's sum as numbers (its tint by the probe left at one: on the map it is ~1; `ref`, the
//     house look's full light, caps it; none, no cap)
//   SPEC_AA                specular anti-aliasing's numbers (the swap `aa`, FINISH.uSlSpecAA): Tokuyoshi and
//                          Kaplanyan's kernel on the shaded normal and Toksvig's from the normal map's mip;
//                          lib/three/surface/compose.js's specularAAValue is its sum as numbers, with these
//
// Specular anti-aliasing (`aa`). A glint is the GGX lobe of one normal per
// pixel; where the normal turns faster than a pixel (a far ship's edges and
// greebles, a normal map's relief at a fine mip) the lobe lands on a
// different pixel each frame and the glint crawls, which no sample count
// mends (MSAA shades once a pixel). So the roughness is widened by the spread
// of normals the pixel covers, the way Tokuyoshi and Kaplanyan filter the NDF
// ("Improved Geometric Specular Antialiasing", I3D 2019, and its listing in
// JCGT 10(2), 2021): α² + min(2σ² (|∂n/∂x|² + |∂n/∂y|²), κ), on the normal the
// light is shaded with (three's own term reads only the geometry's, before
// the normal map). A normal map's mip adds what its averaging lost (Toksvig,
// 2005): the averaged normal's length ν against its finest level's, α² +
// 2 (1 − ν) / ν, so a map's own quantisation and authoring are not counted
// and a far surface's relief turns into roughness rather than into sparkle.
//
// Burley's shape is kept at Lambert's level: Frostbite's renormalisation
// (1/1.51 at full roughness) took 4 % off a close view of the Falcon, and
// the house look was tuned on Lambert.

import * as THREE from 'three';
import { luma } from '../../colour';
import { liftFor } from './aoBake';
import { DIRECT_FROM, REFLECT_FROM, TRACED, TRACE_DIRECT, TRACE_PARS, TRACE_REFLECT } from './traced';
import { pcssKey, pcssPatch } from './starShadow';

export const FINISH = {
  uSlBurley: { value: 1 },
  uSlF90: { value: 1 },
  uSlAo: { value: 1 },
  // the probe's tint on the house look's shade, and its mean (the map's ambient level)
  uSlShade: { value: 0 },
  uSlMean: { value: new THREE.Vector3(1, 1, 1) },
  // the environment's diffuse on a lit face (1, as three has it; 0 where a light probe is the one diffuse light)
  uSlEnvDiffuse: { value: 1 },
  // specular anti-aliasing (the `aa` swap: SPEC_AA)
  uSlSpecAA: { value: 1 },
};

// σ²: the screen-space pixel filter's variance, 1 / 2π; κ: the most the kernel may add to α² (the clamp that
// keeps a silhouette's normals, which turn by most of a radian in a pixel, from going matt)
export const SPEC_AA = Object.freeze({ sigma2: 1 / (2 * Math.PI), kappa: 0.18, _source: 'Tokuyoshi and Kaplanyan, Improved Geometric Specular Antialiasing (I3D 2019); JCGT 10(2) 2021, listing 2; Toksvig, Mipmapping Normal Maps (JGT 2005)' });

export const FILL = Object.freeze({ colour: 0.5, cap: 0.35 });

export function shadeLight({ shadow, irradiance, fill = 0, ref = null }) {
  const grey = luma(irradiance);
  let f = irradiance.map((e) => (grey + (e - grey) * FILL.colour) * fill);
  if (ref) {
    // (the fill scaled down, never its hue, so the shade's luma is within the cap; the shade alone is kept)
    const room = Math.max(0, FILL.cap * luma(ref) - luma(shadow));
    const lf = luma(f);
    if (lf > room) f = f.map((c) => c * (room / Math.max(lf, 1e-5)));
  }
  return shadow.map((s, i) => s + f[i]);
}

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
// (the key's star as a disc in the direct glint: sin θ of it at this point, set in the directional loop for the
// key alone, 0 for every other light; the roughness three takes for it, lib/light/realStar.js's keyRoughness)
float slDisc = 0.0;
float slDiscRough( float roughness, float s ) { return sqrt( length( vec2( roughness * roughness, 0.5 * s ) ) ); }
uniform float uSlBurley;
uniform float uSlF90;
uniform float uSlAo;
uniform float uSlShade;
uniform vec3 uSlMean;
uniform float uSlEnvDiffuse;
uniform float uSlSpecAA;
uniform float uSlFill;
uniform float uSlLift;
uniform float uSlAoFloor;
#ifdef SL_AO
varying float vSlOpen;
#endif
float slOpen() {
  #ifdef SL_AO
    return mix( 1.0, max( vSlOpen, uSlAoFloor ), uSlAo );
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
}
// the light from all round a face, for a material that asks for it (uSlFill): the probe's at its normal,
// or the ambient's (the low tier's: one or the other is lit), half its colour
vec3 slFill( vec3 nView ) {
  if ( uSlFill <= 0.0 ) return vec3( 0.0 );
  vec3 e = ambientLightColor;
  #if defined( USE_LIGHT_PROBES )
    e += max( shGetIrradianceAt( inverseTransformDirection( nView, viewMatrix ), lightProbe ), vec3( 0.0 ) );
  #endif
  float g = dot( e, vec3( 0.2126, 0.7152, 0.0722 ) );
  return mix( vec3( g ), e, ${FILL.colour.toFixed(3)} ) * uSlFill;
}
// the shade's light: the house look's colour tinted by the probe, and the fill, scaled down (never its hue)
// so the sum's luma stays within the cap of the full light (\`ref\`: the house's uLookRef, handed in, since
// the finish's pars may come before the house's)
vec3 slShade( vec3 nView, vec3 shadow, vec3 ref ) {
  vec3 base = shadow * slShadeTint( nView );
  vec3 f = slFill( nView );
  float lf = dot( f, vec3( 0.2126, 0.7152, 0.0722 ) );
  float room = max( 0.0, ${FILL.cap.toFixed(3)} * dot( ref, vec3( 0.2126, 0.7152, 0.0722 ) ) - dot( base, vec3( 0.2126, 0.7152, 0.0722 ) ) );
  return base + ( lf > room ? f * ( room / max( lf, 1e-5 ) ) : f );
}`;
// (three r187's lines the finish hangs on; a three that moves one leaves that part out, and says so)
export const BURLEY_FROM = 'reflectedLight.directDiffuse += irradiance * diffuseBRDF * ( 1.0 - F );';
// (three's diffuseBRDF is Lambert's, or under diffuseRoughness EON's rough diffuse, whose own retro-reflection
// Burley's would count twice: there the factor is 1)
const BURLEY_TO = `{
  #ifdef USE_DIFFUSE_ROUGHNESS
  float slB = 1.0;
  #else
  float slNV = saturate( dot( geometryNormal, geometryViewDir ) );
  float slLH = saturate( dot( directLight.direction, halfDir ) );
  float slB = mix( 1.0, slBurley( slNV, dotNL, slLH, material.roughness ), uSlBurley );
  #endif
  reflectedLight.directDiffuse += irradiance * diffuseBRDF * ( 1.0 - F ) * slB;
}`;
// A polished face's glint of the key: three draws a star as a point, so its glint's peak is the same whatever the
// star's size, and near it far over the real disc's (and past a half-float frame's 65,504: a black hull speckled
// white at four of the Sun's radii). The key's lobe is widened by its star's size where it is drawn, the rule of
// lib/light/realStar.js's keyAlpha (√(α² + (sin θ / 2)²)): about 1 % on a polished face at home, about 31 times
// lower a peak at four radii; every other light (engines, lamps, a bolt) is as three draws it.
export const SPECULAR_FROM = 'vec3 specularBRDF = BRDF_GGX( directLight.direction, geometryViewDir, geometryNormal, material );';
const SPECULAR_TO = `PhysicalMaterial slKey = material;
  slKey.roughness = slDisc > 0.0 ? slDiscRough( material.roughness, slDisc ) : material.roughness;
  vec3 specularBRDF = BRDF_GGX( directLight.direction, geometryViewDir, geometryNormal, slKey );`;
// (in the directional loop, after the traced shadow's line: the key told by its way, as that line tells it; its star's
// place and radius in the view, ./traced.js's uSlStar; inside the star, the disc fills half the sky)
const KEY_DISC = `
		slDisc = ( uSlTrace.x > 0.0 && dot( directLight.direction, uSlKeyDir ) > 0.999 ) ? min( 1.0, uSlStar.w / max( length( uSlStar.xyz - geometryPosition ), 1e-6 ) ) : 0.0;`;
// the GLSL's slDiscRough, in JS for its test
export const discRough = (roughness, s) => Math.sqrt(Math.hypot(roughness * roughness, s / 2));
// (after three's roughness, its floor and its geometry's term: on the shaded normal, and the normal map's mip)
const AA = `
{
  vec3 slDu = dFdx( normal );
  vec3 slDv = dFdy( normal );
  float slKernel = min( ${(2 * SPEC_AA.sigma2).toFixed(8)} * ( dot( slDu, slDu ) + dot( slDv, slDv ) ), ${SPEC_AA.kappa.toFixed(4)} );
  #if defined( USE_NORMALMAP_TANGENTSPACE ) && !defined( USE_PACKED_NORMALMAP )
  {
    float slLen = length( texture2D( normalMap, vNormalMapUv ).xyz * 2.0 - 1.0 );
    float slLen0 = length( textureLod( normalMap, vNormalMapUv, 0.0 ).xyz * 2.0 - 1.0 );
    float slNu = clamp( slLen / max( slLen0, 1e-3 ), 1e-3, 1.0 );
    slKernel += 2.0 * ( 1.0 - slNu ) / slNu * min( 1.0, 0.5 * dot( normalScale, normalScale ) );
  }
  #endif
  float slA2 = material.roughness * material.roughness;
  material.roughness = mix( material.roughness, sqrt( sqrt( saturate( slA2 * slA2 + slKernel ) ) ), uSlSpecAA );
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
const SHADE_TO = 'lkAlbedo * slShade( normal, uLookShadow, uLookRef ) * slMultiBounce( lkAlbedo, slOpen() ) * slLift(), lkShade)';

// (three r187's: the environment's irradiance on a face, scaled by uSlEnvDiffuse)
export const ENV_DIFFUSE_FROM = 'iblIrradiance += getIBLIrradiance( geometryNormal );';
const ENV_DIFFUSE_TO = 'iblIrradiance += getIBLIrradiance( geometryNormal ) * uSlEnvDiffuse;';

export function finishShader({ vertexShader, fragmentShader }, chunks = THREE.ShaderChunk, { parts = null } = {}) {
  // (a material may want only some of the swaps: `parts`, by their names in `swapped`; none given, all of them)
  const want = (p) => !parts || parts.includes(p);
  const swapped = { burley: false, glint: false, f90: false, aa: false, ao: false, shade: false, traced: false, reflected: false, envDiffuse: false };
  let vs = vertexShader;
  let fs = fragmentShader;
  if (!vs.includes('#include <begin_vertex>') || !fs.includes('#include <common>')) return { vertexShader, fragmentShader, swapped };
  vs = vs.replace('#include <common>', `#include <common>${VS_PARS}`).replace('#include <begin_vertex>', `#include <begin_vertex>${VS_MAIN}`);
  fs = fs.replace('#include <common>', `#include <common>${FS_PARS}${TRACE_PARS}`);
  const pars = chunks.lights_physical_pars_fragment;
  const burley = want('burley') && Boolean(pars?.includes(BURLEY_FROM));
  const glint = want('glint') && Boolean(pars?.includes(SPECULAR_FROM));
  if ((burley || glint) && fs.includes('#include <lights_physical_pars_fragment>')) {
    // (expanded here, so its direct diffuse and specular lines can be reached)
    let p = pars;
    if (burley) p = p.replace(BURLEY_FROM, BURLEY_TO);
    if (glint) p = p.replace(SPECULAR_FROM, SPECULAR_TO);
    fs = fs.replace('#include <lights_physical_pars_fragment>', p);
    swapped.burley = burley;
    swapped.glint = glint;
  }
  // (the key's shadow traced from each point, and the worlds traced into a reflection: ./traced.js)
  const begin = chunks.lights_fragment_begin;
  // (and the key's star as a disc for the glint, beside it: the glint's own part, so it is set where the glint is)
  const traced = want('traced');
  if ((traced || swapped.glint) && fs.includes('#include <lights_fragment_begin>') && begin?.includes(DIRECT_FROM)) {
    fs = fs.replace('#include <lights_fragment_begin>', begin.replace(DIRECT_FROM, `${traced ? TRACE_DIRECT : DIRECT_FROM}${swapped.glint ? KEY_DISC : ''}`));
    swapped.traced = traced;
  }
  const maps = chunks.lights_fragment_maps;
  if (want('reflected') && fs.includes('#include <lights_fragment_maps>') && maps?.includes(REFLECT_FROM)) {
    fs = fs.replace('#include <lights_fragment_maps>', maps.replace(REFLECT_FROM, TRACE_REFLECT).replace(ENV_DIFFUSE_FROM, ENV_DIFFUSE_TO));
    swapped.reflected = true;
    swapped.envDiffuse = maps.includes(ENV_DIFFUSE_FROM);
  }
  if (want('f90') && fs.includes('#include <lights_physical_fragment>')) {
    fs = fs.replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>${F90}`);
    swapped.f90 = true;
  }
  // (the standard and physical materials alone: a Phong or Lambert one has no `material.roughness`)
  if (want('aa') && fs.includes('#include <lights_physical_fragment>')) {
    fs = fs.replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>${AA}`);
    swapped.aa = true;
  }
  if (want('ao') && fs.includes('#include <aomap_fragment>')) {
    fs = fs.replace('#include <aomap_fragment>', `#include <aomap_fragment>${AO}`);
    swapped.ao = true;
  }
  if (want('shade') && fs.includes(SHADE_FROM) && fs.includes('#include <lights_pars_begin>')) {
    fs = fs.replace(SHADE_FROM, SHADE_TO).replace('#include <lights_pars_begin>', `#include <lights_pars_begin>${SHADE_FN}`);
    swapped.shade = true;
  }
  return { vertexShader: vs, fragmentShader: fs, swapped };
}

// a mesh's baked occlusion: whether it has it, and how far its ambient is raised for it
export function aoOf(geometry) {
  const ao = Boolean(geometry?.attributes?._ao);
  const mean = geometry?.userData?.aoMean;
  return { ao, lift: ao && mean > 0 ? liftFor(mean) : 1 };
}

const LIT = (m) => m && (m.isMeshStandardMaterial || m.isMeshLambertMaterial || m.isMeshPhongMaterial);

// `ao`: the model it's on carries a baked `_ao`; `lift`: how far its ambient
// is raised for it (aoBake.js's aoLevel). Call after the house look's adopt,
// before the material is first drawn.
export function teachFinish(material, { ao = false, lift = 1, detailShadow = null, pcss = null, parts = null } = {}) {
  if (!LIT(material) || material.userData.spaceLight) return false;
  const before = material.onBeforeCompile;
  // (it moves no vertex and discards nothing, so a material lib/three/depthMask.js
  // could put in a cover before can still go in)
  const maskSafe = before === THREE.Material.prototype.onBeforeCompile || material.userData.maskSafe === true;
  const key = material.customProgramCacheKey;
  // (the fill read as the material has it when drawn: a Meshy rock's look sets it on a copy after)
  const own = {
    uSlLift: { value: lift },
    uSlAoFloor: {
      get value() {
        return material.userData.aoFloor ?? 0;
      },
    },
    uSlFill: {
      get value() {
        return material.userData.fill ?? 0;
      },
    },
  };
  material.onBeforeCompile = function (sh, r) {
    before?.call(this, sh, r);
    Object.assign(sh.uniforms, FINISH, TRACED, own);
    const out = finishShader(sh, THREE.ShaderChunk, { parts });
    sh.vertexShader = out.vertexShader;
    sh.fragmentShader = out.fragmentShader;
    detailShadow?.patch(sh);
    if (material.userData.slPcss) pcssPatch(sh, material.userData.slPcss);
  };
  material.customProgramCacheKey = function () {
    return `${key ? key.call(this) : ''}|spaceLight${detailShadow ? '|detailShadow' : ''}${parts ? `|parts:${parts.join(',')}` : ''}${pcssKey(material.userData.slPcss)}`;
  };
  if (maskSafe) material.userData.maskSafe = true;
  if (ao) material.defines = { ...material.defines, SL_AO: '' };
  if (pcss) material.userData.slPcss = pcss;
  // (not enumerable: Material.copy carries userData through JSON, and a copy isn't taught)
  Object.defineProperty(material.userData, 'spaceLight', { value: own, enumerable: false, configurable: true });
  material.needsUpdate = true;
  return true;
}
