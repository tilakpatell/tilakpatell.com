// One look for every world, after Bruno Simon's folio-2025 (its one
// MeshDefaultMaterial) and Active Theory's one lighting include
// (docs/research/2026-10-06-why-theirs-look-expensive.md): polish made here
// reaches every material a world hands over, and each world supplies only a
// small look.
//
// It goes on last, after three has lit the point (the sun, the sky, lamps,
// shadow maps, occlusion, the baked floor light of lib/three/groundwork all
// count), and does two things to what three worked out:
//
//   - shade is a colour. How lit the point is (`k`, three's light against
//     the full light of the world's sun and sky on the same albedo) picks
//     between three's light and the albedo times the look's shadow colour,
//     with a soft edge between: a soft terminator, and shadows that go
//     violet or blue or warm, never grey. In shade the light three worked
//     out is kept, tinted by the shadow colour against the sky's own light
//     (the form: its normal map, its occlusion, a highlight), held between a
//     floor and a cap of the flat albedo-times-shadow, and the look's `form`
//     mixes that with the flat (0: the flat shade, as it first was; docs/
//     decisions/2026-12-13-shade-keeps-its-form.md). Metals keep their own
//     light; anything glowing is added back as it was.
//   - fog is the sky. Three's fog factor, but its colour is the sky's along
//     the view ray (the horizon below, a horizon-to-zenith gradient above,
//     the sun's halo), so far ground melts into the sky exactly.
//
//   - with a ground map (lib/three/groundmap, `ground(map)`), the light the
//     ground bounces up: low, downward faces take the colour of the ground
//     under them into their albedo, by how near it they are, so nothing
//     floats over it (Bruno's light bounce, 1.5 m deep).
//
//   createHouse(look) → { uniforms, toneMapping, exposure, material(opts: { standard }), adopt(root),
//     set(look), light({ sun, hemi }), sky({ low, high, below, sunDir, halo }),
//     ground(map, { height, strength, offset }) }
//   houseShader(shader, { fog, ground }, chunks) → { vertexShader, fragmentShader, swapped }
//
// A look: { shadow, edge: [from, to], mix, form, formFloor, formCap, fogLow, fogHigh, fogBelow, halo,
// fogMix, exposure, fog (false: leave the world's own fog as it is), hdr (true, under the physical
// look: the scene is drawn into a frame of scene light and mapped by a later pass, so the fog's
// sky, given in the screen's numbers, is turned into the light that maps to them, lib/three/
// light/develop.js's shownLight, at the exposure in `uniforms.uLookExposure`: the air is then
// mixed before the tone map) }. All the materials of one world share one set of uniforms, so a
// frame sets them once. Call adopt() after anything else that patches the
// world's materials (lib/three/groundwork's groundWorld): its shade then
// replaces their tints, and one shadow colour reaches everything.

import * as THREE from 'three';
import { GROUND_GLSL } from './groundmap';
import { SURFACE_GLSL } from './light/surface';
import { LIGHT_GLSL, shownShader } from './light/develop';
import { guardOf } from './frameGuard';

export const LOOK = {
  shadow: 0x9d93c4, // the albedo times this, in full shade (sRGB)
  edge: [0.16, 0.82], // where shade turns to light, as a share of full light
  mix: 1, // how much of the look (0: three's own light)
  // form in shade (docs/decisions/2026-12-13-shade-keeps-its-form.md): how
  // much a shaded point keeps of the light it still takes (the sky's, with
  // its normal map and occlusion; a highlight), tinted by the shadow colour
  // against the sky's own light, in place of the albedo times the shadow
  // colour alone (0: that flat shade, as before)
  form: 1,
  // the least and the most the tinted light may be, as shares of the flat
  // shade: a corner never goes black (nor a world whose lights dim without
  // telling light()), a glint never blows a shadow out
  formFloor: 0.4,
  formCap: 2,
  fogLow: 0xf6dfb0, // the sky at the horizon, and the haze below it
  fogHigh: 0x3f7ccc, // the sky overhead
  fogBelow: 0.92, // the haze below the horizon, as a share of fogLow
  halo: 0x000000, // the sun's glow in the fog (a colour, added)
  fogMix: 1, // how much of the sky's colour the fog takes (0: three's fogColor)
  // the house tone mapper is Neutral, which leaves mid-grey about where it
  // is; ACES (what the worlds were tuned under) lifts it by about 1.4, so a
  // world multiplies its own exposure by this to keep its brightness
  exposure: 1.4,
};

// The physical look (docs/decisions/2026-12-14-the-universe-is-photoreal.md):
// the light three worked out and nothing laid over it, so shade is the
// sky's own light on the surface, a made material is a standard one (it
// takes a highlight, by its roughness and metalness), and the tone mapper
// is the filmic one, at the world's own exposure. The fog stays the sky's.
// A world spreads it into its look: `look: { ...PHYSICAL }`.
export const PHYSICAL = Object.freeze({ physical: true, mix: 0, exposure: 1 });

const PARS = /* glsl */ `
#ifndef LOOK_REF
#define LOOK_REF
uniform vec3 uLookRef;
#endif
uniform vec3 uLookShadow;
uniform vec2 uLookEdge;
uniform float uLookMix;
uniform vec3 uLookTint;
uniform vec3 uLookForm;
uniform vec3 uLookFogLow;
uniform vec3 uLookFogHigh;
uniform float uLookFogBelow;
uniform vec3 uLookSunDir;
uniform vec3 uLookHalo;
uniform float uLookFogMix;
float lookLuma(vec3 c) { return dot(c, vec3(0.2126, 0.7152, 0.0722)); }
// the sky along a direction, as the fog sees it
vec3 houseSky(vec3 d) {
  vec3 c = d.y < 0.0 ? uLookFogLow * uLookFogBelow : mix(uLookFogLow, uLookFogHigh, pow(max(d.y, 0.0), 0.5));
  return c + uLookHalo * pow(max(dot(d, uLookSunDir), 0.0), 6.0);
}
`;

const LOOK_GLSL = (form) => /* glsl */ `
{
  vec3 lkAlbedo = diffuseColor.rgb;
  vec3 lkFlat = lkAlbedo * uLookShadow;
  vec3 lkLight = outgoingLight - totalEmissiveRadiance;
  float lkLit = lookLuma(lkLight) / max(lookLuma(lkAlbedo * uLookRef), 1e-4);
  float lkShade = (1.0 - smoothstep(uLookEdge.x, uLookEdge.y, lkLit)) * uLookMix;
  #ifdef STANDARD
    lkShade *= 1.0 - metalnessFactor;
  #endif
  outgoingLight = ${form ? FORMED : FLAT} + totalEmissiveRadiance;
}
`;
// shade, flat: the albedo times the shadow colour (lib/three/light/finish.js
// hangs its own shade on this line, the albedo-times-shadow part of it)
const FLAT = 'mix(lkLight, lkAlbedo * uLookShadow, lkShade)';
// shade with its form: the light the point still takes, tinted by the shadow
// against the sky's (so its relief, its occlusion and its highlights stay),
// held between a floor and a cap (shares of the flat), and mixed with the
// flat by the form; the same blend as mix(light, mix(flat, formed, form),
// shade), proved in proofs/Proofs/HouseForm.lean
const FORMED = `mix(${FLAT}, mix(lkLight, clamp(lkLight * uLookTint, lkFlat * uLookForm.y, lkFlat * uLookForm.z), lkShade), uLookForm.x)`;

const FOG_LINE = 'gl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor, fogFactor );';
// (the view ray in the world, from the view-space position every lit shader has)
const FOG_SKY = `{
		vec3 lkDir = normalize(transpose(mat3(viewMatrix)) * -vViewPosition);
		gl_FragColor.rgb = mix( gl_FragColor.rgb, mix(fogColor, houseSky(lkDir), uLookFogMix), fogFactor );
	}`;

// The air's fog (`look.air`, for a world flown over a planet's own ground, which
// gives it its numbers through air()): what comes through d metres of air that
// thins with height, a colour at a time, and the sky's own colour put in the
// place of what does not. The path's optical depth is the density at the eye
// times its mean along the climb, (1 − e^(−k)) / k for k scale heights, the
// gas and the haze each on its own scale height; the weather's closing-in
// (three's fogFar brought nearer than the clear day's, uLookAirMie.w) is more
// haze; and the last of the ground melts into the sky before the leaves end
// (from uLookAirMie.z of the way to fogFar).
const AIR_PARS = /* glsl */ `
uniform vec4 uLookAirRay; // the gas a metre at the datum (rgb), one over its scale height
uniform vec4 uLookAirMie; // the haze a metre, one over its scale height, where the last fade starts (a share of fogFar), the clear day's fogFar
uniform float uLookAirEye; // m: the eye over the datum
float lookAirPath(float k) { return abs(k) < 1e-3 ? 1.0 - 0.5 * k : (1.0 - exp(-k)) / k; }
// An aerial-perspective volume, when a planet's renderer gives one (air()'s
// \`volume\`; uLookAirGrid.x 0 when none): its glow and what comes through, a
// grid of rays across the frame by slices of distance spaced by their
// logarithm, laid out as an atlas of tiles, slice k the tile (k mod across,
// floor(k / across)). Read at the fragment's own place in the frame and its
// distance, on the light before the film, in place of the closed form below.
uniform sampler2D uLookAirGlow, uLookAirThrough;
uniform vec4 uLookAirGrid; // rays across, rays down, slices, tiles across
uniform vec3 uLookAirRange; // the first slice (m), ln(the last over the first), the glow's scale to this film
uniform vec2 uLookAirView; // the frame (px)
vec2 lookAirTexel(vec2 uv, float k) {
	vec2 cell = clamp(uv * uLookAirGrid.xy, vec2(0.5), uLookAirGrid.xy - 0.5);
	vec2 tile = vec2(mod(k, uLookAirGrid.w), floor(k / uLookAirGrid.w));
	return (tile * uLookAirGrid.xy + cell) / (uLookAirGrid.xy * vec2(uLookAirGrid.w, ceil(uLookAirGrid.z / uLookAirGrid.w)));
}
void lookAirAt(vec2 uv, float d, out vec3 through, out vec3 glow) {
	float last = uLookAirGrid.z - 1.0;
	float s = d < uLookAirRange.x ? d / uLookAirRange.x - 1.0 : min(last, last * log(d / uLookAirRange.x) / uLookAirRange.y);
	float k = max(0.0, floor(s));
	vec2 a = lookAirTexel(uv, k), b = lookAirTexel(uv, min(k + 1.0, last));
	float w = clamp(s - k, 0.0, 1.0);
	through = mix(texture2D(uLookAirThrough, a).rgb, texture2D(uLookAirThrough, b).rgb, w);
	glow = mix(texture2D(uLookAirGlow, a).rgb, texture2D(uLookAirGlow, b).rgb, w);
	// nearer than the first slice: from nothing at the eye
	if (s < 0.0) { float n = s + 1.0; through = mix(vec3(1.0), texture2D(uLookAirThrough, a).rgb, n); glow = texture2D(uLookAirGlow, a).rgb * n; }
	glow *= uLookAirRange.z;
}
`;
// the volume's air on the light, before the film (after opaque_fragment, which sets it)
const AIR_VOLUME = `
	if (uLookAirGrid.x > 0.0) {
		vec3 lkT, lkG;
		lookAirAt(gl_FragCoord.xy / uLookAirView, length(vViewPosition), lkT, lkG);
		gl_FragColor.rgb = gl_FragColor.rgb * lkT + lkG;
	}`;
const FOG_AIR = `if (uLookAirGrid.x <= 0.0) {
		vec3 lkTo = transpose(mat3(viewMatrix)) * -vViewPosition;
		float lkD = length(lkTo);
		vec3 lkDir = lkTo / max(lkD, 1e-4);
		float lkHaze = uLookAirMie.x + 3.912 * max(0.0, 1.0 / max(fogFar, 1.0) - 1.0 / max(uLookAirMie.w, 1.0));
		vec3 lkDepth = uLookAirRay.rgb * (exp(-max(-2.0, uLookAirEye * uLookAirRay.a)) * lookAirPath(lkTo.y * uLookAirRay.a))
			+ lkHaze * (exp(-max(-2.0, uLookAirEye * uLookAirMie.y)) * lookAirPath(lkTo.y * uLookAirMie.y));
		vec3 lkThrough = exp(-lkDepth * lkD) * (1.0 - smoothstep(max(fogNear, fogFar * uLookAirMie.z), fogFar, vFogDepth));
		gl_FragColor.rgb = mix( mix(fogColor, houseSky(lkDir), uLookFogMix), gl_FragColor.rgb, lkThrough );
	}`;

// the bounce: the world position and normal of each point (instancing
// included), and the ground's colour mixed into the albedo before any light
const BOUNCE_VS = (nrm) => `
{
  vec4 lp = vec4(transformed, 1.0);
  vec3 ln = ${nrm};
  #ifdef USE_INSTANCING
    lp = instanceMatrix * lp;
    ln = mat3(instanceMatrix) * ln;
  #endif
  vLookPos = (modelMatrix * lp).xyz;
  vLookN = mat3(modelMatrix) * ln;
}`;
const BOUNCE_FS = /* glsl */ `
{
  vec2 lkUv = (vLookPos.xz - uGroundRect.xy) * uGroundRect.zw;
  if (lkUv.x > 0.0 && lkUv.y > 0.0 && lkUv.x < 1.0 && lkUv.y < 1.0) {
    float lkNear = pow(clamp(1.0 - (vLookPos.y - groundHeight(vLookPos.xz)) / uLookBounce.x, 0.0, 1.0), 2.0) * uLookBounce.y;
    float lkDown = clamp((-normalize(vLookN).y + uLookBounce.z) * 1.5, 0.0, 1.0);
    diffuseColor.rgb = mix(diffuseColor.rgb, groundColour(vLookPos.xz), lkNear * lkDown);
  }
}`;

// The rewrite of a lit material's shaders, as pure strings. `chunks` is
// three's ShaderChunk (passed in so this can be tested with stubs). A part
// whose line isn't where this expects it (another three version) is left
// out, and says so in `swapped`.
// (`form: false`: the flat shade, for a material whose shade has its form
// another way: lib/three/light/finish.js's)
// (`hdr`: the fog's sky as light, for a frame mapped later: HDR_PARS)
// (and, on a standard material, lighting engine v2's surface terms, ./light/surface.js: the lobe widened by
// the normal map's spread, the sun's light micro-shadowed by the occlusion map, the bounce put back into the
// occlusion's shade by the albedo (not where lib/three/light/finish.js does its own: `form: false`), and the
// environment's reflection faded under the geometry's horizon; `swapped.surface` says it went on)
const HDR_PARS = `uniform float uLookExposure;\n${LIGHT_GLSL}`;
const HDR_SKY = 'shownLight(houseSky(lkDir), uLookExposure)';
// the micro-shadow: three's own direct term, the light's colour first narrowed by the occlusion's cone
const MICRO = /* glsl */ `
#ifdef USE_AOMAP
void RE_Direct_LkMicro( const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight ) {
	IncidentLight lkLight = directLight;
	float lkAo = clamp( ( texture2D( aoMap, vAoMapUv ).r - 1.0 ) * aoMapIntensity + 1.0, 0.0, 1.0 );
	lkLight.color *= lkMicroShadow( lkAo, dot( geometryNormal, directLight.direction ) );
	RE_Direct_Physical( lkLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
}
#undef RE_Direct
#define RE_Direct RE_Direct_LkMicro
#endif`;
const SPEC_AA = '\nmaterial.roughness = lkSpecularAA( material.roughness, normal );';
const BOUNCE_AO = /* glsl */ `
#ifdef USE_AOMAP
	reflectedLight.indirectDiffuse *= lkBounceGain( clamp( ambientOcclusion, 0.0, 1.0 ), material.diffuseContribution );
#endif`;
const HORIZON = '\nreflectedLight.indirectSpecular *= lkHorizon( reflect( - geometryViewDir, normal ), nonPerturbedNormal );';
const SURFACE_AT = ['#include <lights_physical_pars_fragment>', '#include <lights_physical_fragment>', '#include <aomap_fragment>', 'RE_Direct_Physical'];
export function houseShader({ vertexShader, fragmentShader, defines }, { fog = true, ground = false, form = true, air = false, hdr = false } = {}, chunks = THREE.ShaderChunk) {
  const swapped = { look: false, fog: false, ground: false, surface: false };
  if (!fragmentShader.includes('#include <opaque_fragment>')) return { vertexShader, fragmentShader, swapped };
  let vs = vertexShader;
  let fs = fragmentShader.replace('#include <common>', `#include <common>\n${PARS}`).replace('#include <opaque_fragment>', `${LOOK_GLSL(form)}#include <opaque_fragment>`);
  swapped.look = true;
  if (ground && vs.includes('#include <project_vertex>') && fs.includes('#include <color_fragment>')) {
    const nrm = vs.includes('#include <beginnormal_vertex>') ? 'objectNormal' : 'normal';
    vs = vs.replace('#include <common>', '#include <common>\nvarying vec3 vLookPos;\nvarying vec3 vLookN;').replace('#include <project_vertex>', `#include <project_vertex>${BOUNCE_VS(nrm)}`);
    // (a floor painted by the map has its functions already)
    const decl = `varying vec3 vLookPos;\nvarying vec3 vLookN;\nuniform vec3 uLookBounce;\n${fs.includes('uniform sampler2D uGroundMap;') ? '' : GROUND_GLSL}`;
    fs = fs.replace('#include <common>', `#include <common>\n${decl}`).replace('#include <color_fragment>', `#include <color_fragment>${BOUNCE_FS}`);
    swapped.ground = true;
  }
  const chunk = chunks.fog_fragment;
  if (fog && typeof chunk === 'string' && chunk.includes(FOG_LINE) && fs.includes('#include <fog_fragment>')) {
    // (the air's fog reads three's linear fog's own near and far: not under FogExp2)
    let fogged = chunk.replace(FOG_LINE, air ? `\n\t#ifdef FOG_EXP2\n\t${FOG_SKY}\n\t#else\n\t${FOG_AIR}\n\t#endif` : FOG_SKY);
    // A streamed disc can end in plain sight at the sides of a wide view
    // if only camera depth counts. Measure the radius at the fragment:
    // a four-corner sea has no vertices anywhere near the camera.
    if (defines?.HOUSE_RADIAL_FOG) fogged = fogged.replaceAll('vFogDepth', 'length( vViewPosition )');
    if (hdr) fogged = fogged.replaceAll('houseSky(lkDir)', HDR_SKY);
    fs = fs.replace('#include <fog_fragment>', fogged);
    if (air) fs = fs.replace('#include <common>', `#include <common>\n${AIR_PARS}`).replace('#include <opaque_fragment>', `#include <opaque_fragment>${AIR_VOLUME}`);
    if (hdr) fs = fs.replace('#include <common>', `#include <common>\n${HDR_PARS}`);
    swapped.fog = true;
  }
  const pars = chunks.lights_physical_pars_fragment;
  if (SURFACE_AT.slice(0, 3).every((at) => fs.includes(at)) && typeof pars === 'string' && pars.includes(SURFACE_AT[3])) {
    fs = fs
      .replace('#include <common>', `#include <common>\n${SURFACE_GLSL}`)
      .replace(SURFACE_AT[0], `${SURFACE_AT[0]}${MICRO}`)
      .replace(SURFACE_AT[1], `${SURFACE_AT[1]}${SPEC_AA}`)
      .replace(SURFACE_AT[2], `${SURFACE_AT[2]}${form ? BOUNCE_AO : ''}${HORIZON}`);
    swapped.surface = true;
  }
  return { vertexShader: vs, fragmentShader: fs, swapped };
}

// an unlit material kept from the tone map (./light/develop's shownShader turns it to light)
const PAINTED = (m) => Boolean(m && m.toneMapped === false && (m.isMeshBasicMaterial || m.isPointsMaterial || m.isSpriteMaterial || m.isLineBasicMaterial));

// the standard variant's finish, where it says none
const STANDARD = { roughness: 0.6, metalness: 0 };
// a material whose shade has its form another way keeps the flat shade: one
// lib/three/light/finish.js taught (the probe's tint by its normal,
// multi-bounce occlusion), and a floor on baked floor light
// (lib/three/grounding: its mask cuts the sun and the sky, which still says
// how far into shade it is, and its dark tint is the one the house replaces)
const ownShade = (m) => Boolean(m.userData.spaceLight || m.userData.floorShadow);
const LIT = (m) => Boolean(m && (m.isMeshStandardMaterial || m.isMeshLambertMaterial || m.isMeshPhongMaterial || m.isMeshToonMaterial));
const colour = (v, out) => (v?.isColor ? out.copy(v) : out.set(v));

export function createHouse(look = {}) {
  // (`fog: false`: a world whose fog is already the sky's, its own way)
  const fog = look.fog !== false;
  const physical = look.physical === true;
  // (`air: true`: the fog is the planet's air, by its depth: FOG_AIR; air() gives it its numbers)
  const air = fog && look.air === true;
  // (`hdr: true`: drawn into a frame of scene light, the fog's sky turned into light)
  const hdr = fog && physical && look.hdr === true;
  const uniforms = {
    ...(hdr ? { uLookExposure: { value: look.exposure ?? 1 } } : {}),
    ...(air ? { uLookAirRay: { value: new THREE.Vector4(0, 0, 0, 1 / 8000) }, uLookAirMie: { value: new THREE.Vector4(0, 1 / 1280, 0.72, 1e9) }, uLookAirEye: { value: 0 }, uLookAirGlow: { value: null }, uLookAirThrough: { value: null }, uLookAirGrid: { value: new THREE.Vector4() }, uLookAirRange: { value: new THREE.Vector3(1, 1, 1) }, uLookAirView: { value: new THREE.Vector2(1, 1) } } : {}),
    uLookRef: { value: new THREE.Color(1, 1, 1) },
    uLookShadow: { value: new THREE.Color() },
    uLookEdge: { value: new THREE.Vector2() },
    uLookMix: { value: 1 },
    uLookFogLow: { value: new THREE.Color() },
    uLookFogHigh: { value: new THREE.Color() },
    uLookFogBelow: { value: 1 },
    uLookSunDir: { value: new THREE.Vector3(0, 1, 0) },
    uLookHalo: { value: new THREE.Color() },
    uLookFogMix: { value: 1 },
    uLookBounce: { value: new THREE.Vector3(1.5, 0.5, 0.6) },
    uLookTint: { value: new THREE.Color(0, 0, 0) },
    uLookForm: { value: new THREE.Vector3(0, 1, 1) },
  };
  let grounded = false;
  const patched = new Set();

  // the form in shade: the sky's own light on an open face (light() says
  // it; none yet, or none given: the flat shade, as there's nothing to
  // measure shade's light against), and the tint that turns that light into
  // the shadow colour, a channel at a time
  const form = { amount: 1, floor: 1, cap: 1, sky: new THREE.Color(0, 0, 0) };
  const retint = () => {
    const { uLookTint: t, uLookShadow: sh, uLookForm: f } = uniforms;
    const known = lumOf(form.sky) > 1e-4;
    f.value.set(known ? form.amount : 0, form.floor, form.cap);
    if (known) t.value.setRGB(sh.value.r / Math.max(form.sky.r, 1e-4), sh.value.g / Math.max(form.sky.g, 1e-4), sh.value.b / Math.max(form.sky.b, 1e-4));
    else t.value.setRGB(0, 0, 0);
  };
  const set = (o = {}) => {
    const u = uniforms;
    if (o.shadow != null) colour(o.shadow, u.uLookShadow.value);
    if (o.edge) u.uLookEdge.value.set(o.edge[0], o.edge[1]);
    if (o.mix != null) u.uLookMix.value = o.mix;
    if (o.fogLow != null) colour(o.fogLow, u.uLookFogLow.value);
    if (o.fogHigh != null) colour(o.fogHigh, u.uLookFogHigh.value);
    if (o.fogBelow != null) u.uLookFogBelow.value = o.fogBelow;
    if (o.halo != null) colour(o.halo, u.uLookHalo.value);
    if (o.fogMix != null) u.uLookFogMix.value = o.fogMix;
    if (o.form != null) form.amount = o.form;
    if (o.formFloor != null) form.floor = o.formFloor;
    if (o.formCap != null) form.cap = o.formCap;
    retint();
  };
  set({ ...LOOK, ...look });

  // What a world painted in the screen's numbers and kept from the tone map (an engine's glow, a
  // beam: an unlit material with `toneMapped: false`), in a frame of scene light: the light that
  // maps back to its colour, so it shows as it was painted and what is white in it glows. A
  // shader of the world's own is left to the world.
  // (a material's compile, the house's work after whatever it did already, and its programs named apart)
  const onCompile = (m, work, name) => {
    const before = m.onBeforeCompile;
    m.onBeforeCompile = (sh, r) => {
      before?.call(m, sh, r);
      work(sh);
    };
    const key = m.customProgramCacheKey;
    m.customProgramCacheKey = () => `${key ? key.call(m) : ''}|${name()}`;
  };
  const paint = (m) => {
    if (!hdr || !PAINTED(m) || m.userData.house || m.userData.noHouse) return false;
    onCompile(
      m,
      (sh) => {
        const out = shownShader(sh);
        if (!out.swapped) return;
        sh.uniforms.uLookExposure = uniforms.uLookExposure;
        sh.fragmentShader = out.fragmentShader;
      },
      () => 'house:shown',
    );
    Object.defineProperty(m.userData, 'house', { value: uniforms, enumerable: false, configurable: true });
    m.needsUpdate = true;
    return true;
  };

  // the look onto one material, once
  const patch = (m) => {
    if (paint(m)) return false;
    if (!LIT(m) || m.userData.house || m.userData.noHouse) return false;
    onCompile(
      m,
      (sh) => {
        Object.assign(sh.uniforms, uniforms);
        const out = houseShader(sh, { ground: grounded, fog, air, hdr, form: !ownShade(m) });
        sh.vertexShader = out.vertexShader;
        sh.fragmentShader = out.fragmentShader;
      },
      () => `house${grounded ? ':ground' : ''}${fog ? '' : ':nofog'}${air ? ':air' : ''}${hdr ? ':hdr' : ''}${ownShade(m) ? ':flat' : ''}`,
    );
    m.userData.house = uniforms;
    patched.add(m);
    m.needsUpdate = true;
    // (the mark made one a copy doesn't take: Material.copy copies userData
    // through JSON, which would carry it, and the textures in it, to a
    // material the look was never put on)
    Object.defineProperty(m.userData, 'house', { value: uniforms, enumerable: false, configurable: true });
    return true;
  };

  const tmp = new THREE.Color();
  return {
    uniforms,
    toneMapping: physical ? THREE.ACESFilmicToneMapping : THREE.NeutralToneMapping,
    exposure: look.exposure ?? LOOK.exposure,
    physical,
    set,
    // every lit material under `root` (a mesh, a group, a scene) in the
    // look; how many it took on (each is patched once, however often asked)
    adopt(root) {
      let n = 0;
      root?.traverse?.((o) => {
        for (const m of Array.isArray(o.material) ? o.material : [o.material]) if (patch(m)) n += 1;
      });
      return n;
    },
    // a new material, already in the look (a Lambert: no specular, the
    // illustrated finish). `standard` is the opt-in for a surface that
    // should take a highlight (wet stone, glazed tile, lacquer, metal): a
    // MeshStandardMaterial, rough 0.6 and not metal unless it says.
    //   standard: true, or { roughness, metalness }
    // Without it nothing changes: the same Lambert, the same program.
    // Under the physical look every made material is the standard one.
    material({ standard = physical ? true : null, ...opts } = {}) {
      const m = standard ? new THREE.MeshStandardMaterial({ ...STANDARD, ...(standard === true ? {} : standard), ...opts }) : new THREE.MeshLambertMaterial(opts);
      patch(m);
      return m;
    },
    // full light, from the world's sun and sky: what a face square to the
    // sun, open to the sky, takes in (three's Lambert divides by pi). Once a
    // frame where the light moves; never quite nothing, so night still has
    // a scale to measure by.
    // (`env`: { level, intensity }, an HDR environment's mean radiance
    // (envLevel) and the scene's environmentIntensity: its diffuse light on
    // a face is about that, with no pi to divide by)
    light({ sun = null, hemi = null, ambient = null, env = null } = {}) {
      const ref = uniforms.uLookRef.value.setRGB(0, 0, 0);
      // (the sky's share alone, what an open face takes in shade: the form's measure)
      const sky = form.sky.setRGB(0, 0, 0);
      if (hemi) sky.add(tmp.copy(hemi.color).multiplyScalar(hemi.intensity));
      if (ambient) sky.add(tmp.copy(ambient.color).multiplyScalar(ambient.intensity));
      sky.multiplyScalar(1 / Math.PI);
      if (env?.level) sky.add(tmp.copy(env.level).multiplyScalar(env.intensity ?? 1));
      ref.copy(sky);
      if (sun) ref.add(tmp.copy(sun.color).multiplyScalar(sun.intensity / Math.PI));
      ref.setRGB(Math.max(ref.r, 1e-3), Math.max(ref.g, 1e-3), Math.max(ref.b, 1e-3));
      retint();
    },
    // the world's ground map (lib/three/groundmap): its colour bounces up
    // onto everything low that faces down, `height` metres deep, at most
    // `strength`, from faces `offset` short of level. Every material in the
    // look compiles with it from then on (those already made, again).
    ground(map, { height = 1.5, strength = 0.5, offset = 0.6 } = {}) {
      Object.assign(uniforms, map.uniforms);
      uniforms.uLookBounce.value.set(height, strength, offset);
      grounded = true;
      for (const m of patched) m.needsUpdate = true;
    },
    // the planet's air, for the air's fog (`look.air`): `ray` [r, g, b, 1 / its scale height] and
    // `mie` [the haze, 1 / its scale height] a metre at the datum, `fade` the share of fogFar the last
    // fade starts at, `clear` the clear day's fogFar (a nearer fogFar is the weather's haze), and
    // `eye` the eye's height over the datum (m), each frame; `volume` a planet renderer's
    // aerial-perspective volume, { glow, through (textures), grid [across, down, slices, tiles across],
    // range [the first slice (m), ln(the last over the first), the glow's scale to this film] }, which
    // stands in for the closed form while given (null: back to it), and `view` the frame [w, h] (px)
    air({ ray = null, mie = null, fade = null, clear = null, eye = null, volume, view = null } = {}) {
      if (!air) return;
      if (volume !== undefined) {
        uniforms.uLookAirGlow.value = volume?.glow ?? null;
        uniforms.uLookAirThrough.value = volume?.through ?? null;
        if (volume) uniforms.uLookAirGrid.value.fromArray(volume.grid);
        else uniforms.uLookAirGrid.value.set(0, 0, 0, 0);
        if (volume) uniforms.uLookAirRange.value.fromArray(volume.range);
      }
      if (view) uniforms.uLookAirView.value.fromArray(view);
      if (ray) uniforms.uLookAirRay.value.fromArray(ray);
      const m = uniforms.uLookAirMie.value;
      if (mie) m.set(mie[0], mie[1], m.z, m.w);
      if (fade != null) m.z = fade;
      if (clear != null) m.w = clear;
      if (eye != null) uniforms.uLookAirEye.value = eye;
    },
    // the sky the fog is coloured by: its horizon, its zenith, how the haze
    // below the horizon compares, the direction to the sun and its glow
    sky({ low = null, high = null, below = null, sunDir = null, halo = null } = {}) {
      if (low) colour(low, uniforms.uLookFogLow.value);
      if (high) colour(high, uniforms.uLookFogHigh.value);
      if (below != null) uniforms.uLookFogBelow.value = below;
      if (sunDir) uniforms.uLookSunDir.value.copy(sunDir).normalize();
      if (halo) colour(halo, uniforms.uLookHalo.value);
    },
  };
}

// A shadow colour from a sky light, for a world (or a mood) that gives none
// of its own: the sky light's hue leaned a third toward violet, as bright as
// the sky light lets it be: pale lilac under a day sky, deep blue at night,
// never grey. `mood` is { shadow?, hemiSky (hex), hemi (intensity) }; its own
// `shadow` wins. Returns a hex colour.
const VIOLET = new THREE.Color(0x7a6ad8);
const lumOf = (c) => 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;
export function shadowFor(mood) {
  if (mood.shadow != null) return mood.shadow;
  const sky = new THREE.Color(mood.hemiSky ?? 0xcfe2ff);
  const want = 0.42 * lumOf(sky) * (mood.hemi ?? 1);
  const c = sky.clone().lerp(VIOLET, 0.35);
  const l = lumOf(c);
  if (l > 0) c.multiplyScalar(want / l);
  return c.getHex();
}

// A world put on the house look in one call: the house tone mapper (its
// exposure lifted to keep the world's brightness from its ACES days, unless
// `keepExposure`: a world tuned under Neutral already; `toneMap: false`: a
// world whose post pass tone-maps the house's way itself), everything in the
// scene adopted, and follow(): the look's full light from the world's sun
// (and sky light or ambient, if any) and its shadow colour from the sky
// light (or the ambient where there's no sky),
// recomputed when the sky light changes; `{ adopt: true }` also takes on
// whatever has come into the scene since. Call follow() after the world
// sets its lights (once a frame, or when they change). shade(colour) pins a
// world's own shadow colour, which follow() then leaves be, and shade(null)
// hands it back to the sky (a look given with a `shadow` starts pinned): a
// bright sky's own shade can come out near white, and lift every shadow
// back up to the sunlit ground round it.
export function houseOn({ renderer, scene, sun = null, hemi = null, ambient = null, env = null, keepExposure = false, toneMap = true, look = {} }) {
  const house = createHouse(look);
  if (toneMap) {
    renderer.toneMapping = house.toneMapping;
    if (!keepExposure) renderer.toneMappingExposure *= house.exposure;
  }
  // (the shade's colour from the sky light, or from an ambient light where there's no sky)
  const sky = hemi ?? ambient;
  house.adopt(scene);
  // what comes into the scene late, held back by the renderer's frame guard
  // (lib/three/frameGuard), takes the look before its shader is compiled,
  // not on the next follow({ adopt }) after it's been drawn (which compiled
  // it again, mid-frame)
  guardOf(renderer)?.adopt(scene, (object) => house.adopt(object));
  const seen = { hex: -1, k: -1 };
  let pinned = look.shadow ?? null;
  house.shade = (colour = null) => {
    pinned = colour;
    if (colour != null) house.set({ shadow: colour });
    // (handed back: the sky's shade is worked out again at the next follow())
    seen.hex = -1;
    seen.k = -1;
  };
  // (an HDR environment: its mean radiance, measured again whenever its
  // picture is swapped for another)
  const envLight = env ? { level: null, intensity: 1, of: null } : null;
  house.follow = ({ adopt = false } = {}) => {
    if (envLight) {
      if (env.texture !== envLight.of) {
        envLight.of = env.texture;
        envLight.level = envLevel(env.texture);
        seen.k = -1;
      }
      envLight.intensity = typeof env.intensity === 'function' ? env.intensity() : (env.intensity ?? 1);
    }
    house.light({ sun, hemi, ambient, env: envLight });
    if (pinned != null) {
      // (the world's own shade, left as it set it)
    } else if (envLight?.level) {
      // (lit mostly by its environment: the shade's hue is the environment's)
      if (envLight.intensity !== seen.k) {
        seen.k = envLight.intensity;
        house.set({ shadow: shadowFromEnv(envLight.level, envLight.intensity) });
      }
    } else if (sky) {
      const hex = sky.color.getHex();
      if (hex !== seen.hex || sky.intensity !== seen.k) {
        seen.hex = hex;
        seen.k = sky.intensity;
        house.set({ shadow: shadowFor({ hemiSky: hex, hemi: sky.intensity }) });
      }
    }
    if (adopt) house.adopt(scene);
  };
  house.follow();
  return house;
}

// An HDR environment's mean radiance (an equirect DataTexture's pixels, RGB
// or RGBA, float or half float), each row weighted by the area of sky it
// covers: about the diffuse light it gives a face, by three's Lambert.
export function envLevel(texture) {
  const img = texture?.image;
  const data = img?.data;
  // (a PMREM has no pixels to read: lib/hdri measures the HDR it was made from)
  if (!data || !img.width || !img.height) return texture?.userData?.level ?? null;
  const { width: w, height: h } = img;
  const ch = Math.round(data.length / (w * h));
  const half = data instanceof Uint16Array;
  const read = (k) => (half ? THREE.DataUtils.fromHalfFloat(data[k]) : data[k]);
  const sum = [0, 0, 0];
  let weight = 0;
  // (about 256 x 128 of its texels are plenty: a 2K sky in a few milliseconds)
  const sx = Math.max(1, Math.floor(w / 256));
  const sy = Math.max(1, Math.floor(h / 128));
  for (let y = 0; y < h; y += sy) {
    const lat = (0.5 - (y + 0.5) / h) * Math.PI;
    const wy = Math.cos(lat);
    for (let x = 0; x < w; x += sx) {
      const k = (y * w + x) * ch;
      sum[0] += read(k) * wy;
      sum[1] += read(k + 1) * wy;
      sum[2] += read(k + 2) * wy;
      weight += wy;
    }
  }
  return new THREE.Color(sum[0] / weight, sum[1] / weight, sum[2] / weight);
}

// A shadow colour for a world lit by its environment: the environment's
// hue leaned a third toward violet, about a third brighter than the light
// it gives a shaded face (as shadowFor has it under a sky light).
export function shadowFromEnv(level, intensity = 1) {
  const c = level.clone();
  const l = lumOf(c);
  if (l <= 0) return 0x000000;
  c.multiplyScalar(1 / Math.max(c.r, c.g, c.b)).lerp(VIOLET, 0.35);
  c.multiplyScalar((1.33 * l * intensity) / lumOf(c));
  return c.getHex();
}
