// One look for every world, after Bruno Simon's folio-2025 (its one
// MeshDefaultMaterial) and Active Theory's one lighting include
// (docs/research/2026-10-06-why-theirs-look-expensive.md): polish made here
// reaches every material a world hands over, and each world supplies only a
// small look. Shared pure helpers live in ./houseCore.js so houseNodes.js
// reaches no GLSL.

import * as THREE from 'three';
import { GROUND_GLSL } from './groundmap';
import { SURFACE_GLSL } from './light/surface';
import { LIGHT_GLSL, shownShader } from './light/develop';
import { guardOf } from './frameGuard';
import { LIT, LOOK, PHYSICAL, STANDARD, createHouseBase, envLevel, houseOnWith, makeLookUniforms, ownShade, shadowFor, shadowFromEnv } from './houseCore';

export { LOOK, PHYSICAL, envLevel, shadowFor, shadowFromEnv };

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
const FLAT = 'mix(lkLight, lkAlbedo * uLookShadow, lkShade)';
// proved in proofs/Proofs/HouseForm.lean
const FORMED = `mix(${FLAT}, mix(lkLight, clamp(lkLight * uLookTint, lkFlat * uLookForm.y, lkFlat * uLookForm.z), lkShade), uLookForm.x)`;

const FOG_LINE = 'gl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor, fogFactor );';
const FOG_SKY = `{
		vec3 lkDir = normalize(transpose(mat3(viewMatrix)) * -vViewPosition);
		gl_FragColor.rgb = mix( gl_FragColor.rgb, mix(fogColor, houseSky(lkDir), uLookFogMix), fogFactor );
	}`;

const AIR_PARS = /* glsl */ `
uniform vec4 uLookAirRay;
uniform vec4 uLookAirMie;
uniform float uLookAirEye;
float lookAirPath(float k) { return abs(k) < 1e-3 ? 1.0 - 0.5 * k : (1.0 - exp(-k)) / k; }
uniform sampler2D uLookAirGlow, uLookAirThrough;
uniform vec4 uLookAirGrid;
uniform vec3 uLookAirRange;
uniform vec2 uLookAirView;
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
	if (s < 0.0) { float n = s + 1.0; through = mix(vec3(1.0), texture2D(uLookAirThrough, a).rgb, n); glow = texture2D(uLookAirGlow, a).rgb * n; }
	glow *= uLookAirRange.z;
}
`;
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

const HDR_PARS = `uniform float uLookExposure;\n${LIGHT_GLSL}`;
const HDR_SKY = 'shownLight(houseSky(lkDir), uLookExposure)';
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
    const decl = `varying vec3 vLookPos;\nvarying vec3 vLookN;\nuniform vec3 uLookBounce;\n${fs.includes('uniform sampler2D uGroundMap;') ? '' : GROUND_GLSL}`;
    fs = fs.replace('#include <common>', `#include <common>\n${decl}`).replace('#include <color_fragment>', `#include <color_fragment>${BOUNCE_FS}`);
    swapped.ground = true;
  }
  const chunk = chunks.fog_fragment;
  if (fog && typeof chunk === 'string' && chunk.includes(FOG_LINE) && fs.includes('#include <fog_fragment>')) {
    let fogged = chunk.replace(FOG_LINE, air ? `\n\t#ifdef FOG_EXP2\n\t${FOG_SKY}\n\t#else\n\t${FOG_AIR}\n\t#endif` : FOG_SKY);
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

const PAINTED = (m) => Boolean(m && m.toneMapped === false && (m.isMeshBasicMaterial || m.isPointsMaterial || m.isSpriteMaterial || m.isLineBasicMaterial));

export function createHouse(look = {}) {
  const fog = look.fog !== false;
  const physical = look.physical === true;
  const air = fog && look.air === true;
  const hdr = fog && physical && look.hdr === true;
  const uniforms = makeLookUniforms((value) => ({ value }), {
    ...(hdr ? { uLookExposure: { value: look.exposure ?? 1 } } : {}),
    ...(air ? { uLookAirRay: { value: new THREE.Vector4(0, 0, 0, 1 / 8000) }, uLookAirMie: { value: new THREE.Vector4(0, 1 / 1280, 0.72, 1e9) }, uLookAirEye: { value: 0 }, uLookAirGlow: { value: null }, uLookAirThrough: { value: null }, uLookAirGrid: { value: new THREE.Vector4() }, uLookAirRange: { value: new THREE.Vector3(1, 1, 1) }, uLookAirView: { value: new THREE.Vector2(1, 1) } } : {}),
  });
  let grounded = false;
  const patched = new Set();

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
    Object.defineProperty(m.userData, 'house', { value: uniforms, enumerable: false, configurable: true });
    return true;
  };

  const base = createHouseBase({
    look,
    uniforms,
    patched,
    patch,
    makeMaterial: ({ standard = physical ? true : null, ...opts } = {}) =>
      standard ? new THREE.MeshStandardMaterial({ ...STANDARD, ...(standard === true ? {} : standard), ...opts }) : new THREE.MeshLambertMaterial(opts),
    onGround: () => {
      grounded = true;
    },
  });
  return {
    ...base,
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
  };
}

export function houseOn(opts) {
  return houseOnWith(createHouse, opts, (renderer, scene, house) => {
    guardOf(renderer)?.adopt(scene, (object) => house.adopt(object));
  });
}
