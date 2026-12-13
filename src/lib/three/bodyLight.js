// A world lit as it is out in space: by its own star and nothing else, as the
// 2017 Battlefront engine lights a body by a light of a size (its source is
// the owner's, bf2-engine-src: Render/sourcedata/source/Shader/AnalyticLighting.hlsl).
// The universe map's hand-made worlds and their clouds wear it
// (universe/planets.js); a hook on a standard material, after its other hooks.
//
// - Its star, and only its star. The map's key light is found by its
//   direction (`key`, shared, set from the key each frame) and turned to the
//   world's own star (`sun`), at the world's share of its light (`share`,
//   lighting.js's worldShare through the scene), what a world's shadow took
//   at the ship given back (`fix`), in its own star's colour (`hue`: three's
//   key is the colour of the star where the camera is). The map's cool fill,
//   the probe at the camera and the environment made round the ship are the
//   ship's light, not a world's: from where the camera's star is, every side
//   at once, they lit a world flat and filled its terminator in. A world
//   takes none of them.
// - The star is a sphere of light, not a point: its day fades into its night
//   over the star's size as the ground sees it (Frostbite's
//   irradianceSphereOrDiskApprox, `sunWrap`), wider under air, whose twilight
//   reaches past the line where the sun sets on the ground (`sizeOf`).
// - Its relief lights only where its ground does: the normal map's slopes
//   fade out as the ground's own sun goes down (`irradiance`), so no ridge is
//   lit on the night side, and its sea's glint goes with them.
// - The light comes through its air: thinned by Beer and Lambert along the
//   air a ray of sunlight crosses, its length by Schüler's approximation of
//   the Chapman function (GPU Pro 3), each colour by how much of it the air
//   lets through, which the world's sunset says: the light at a sun
//   `BODY.dusk` high is that colour (`through`). Its noon is the light the
//   maps were painted under, so only its dusk changes.
// - Its night side by the sky, as before (nightSide.js), as light on its
//   ground rather than glowing from it; and its shade is that, not the
//   house look's lilac (lib/three/house.js: `noHouse`), which painted every
//   world's dark side at a third of its colour whatever its star did.
//
// BODY: the numbers. `sun`: the world's own star against the key, 1.5: the key
//   and the environment's star (universe/spaceEnvironment.js), both from where
//   the camera's sun is, lit a world's day side at half again the key (its
//   land on Middle-earth's noon side 0.075 in linear luminance against the
//   key's 0.050, both through the house tone mapping, `middleearth` pose, high),
//   so its own sun keeps that light and the maps keep the noon they were
//   painted under; its night side is a share of it. `relief`: how fast the
//   relief comes in with the ground's sun (full from n·l 1/relief); `airless`: a world with no air's star's size
//   (the sine of its radius); `twilight`: how much of an air's twilight the
//   sun's light reaches into; `dusk`: the sine of the sun's height at which
//   its light is the world's sunset colour; `deep`: the most air a ray under
//   the ground is taken to cross, as a power of e (finite, so a colour the air
//   doesn't thin isn't 0 × ∞); `falloff` and `sunset`, an air's when it
//   doesn't say (lib/three/atmosphere.js's)
// sunWrap(c, s2) → 0 … 1: how lit ground is under a star whose radius's
//   sine squared is s2, its centre at cosine c from overhead, against the
//   star overhead (irradianceSphereOrDiskApprox over π·s2)
// sunWrapExact(c, s2) → the same, exactly (irradianceSphereOrDisk): the tests
//   hold the approximation to it
// irradiance(g, d, s2) → 0 … 1: the ground's light, g the cosine to the sun
//   from the sphere's own normal and d from the relief's
// sizeOf(air) → s2 for a world with that air (null: none)
// chapman(x, mu) → how much air a ray at mu from overhead crosses against one
//   straight up, x the world's radius over its air's scale height (mu ≥ 0)
// airMass(x, hr, mu) → the same from `hr` radii up, the sun at any height,
//   against straight up from the ground
// scaleOf(air) → x for that air: its height over how fast it thins
// through(mu, air) → linear [r, g, b], 1 at noon: the sun's light at the ground
//   with the sun at mu
// extinctionOf(air) → { ext: linear [r, g, b], x }: what the shader reads
// AIR_GLSL: chapman, airMass and sunThrough(ext, x, hr, mu) in GLSL
// BODY_GLSL: sunWrap, the irradiance and the light through the air at the
//   ground, in GLSL, the same numbers (uBodySun2, uBodyX, uBodyExt its uniforms)
// bodyLight(mat, { key, sun, share, fix, hue, air, night }) → its uniforms: the
//   hook (`hue`: its star's colour, linear [r, g, b], its luminance 1; `air`:
//   universes.js's, or null; `night`: what its night side gives a white ground,
//   linear [r, g, b] (nightSide.js's nightLight), or null for a world whose
//   night side is drawn by its style, Dot Matrix's darkest green)

import * as THREE from 'three';
import { NIGHT_GLSL } from './nightSide';
import { linearOf } from '../colour';

export const BODY = Object.freeze({ sun: 1.5, relief: 4, airless: 0.05, twilight: 0.6, dusk: 0.04, falloff: 3.5, sunset: '#ffa070', deep: 60 });

const clamp01 = (x) => Math.min(1, Math.max(0, x));

export function sunWrap(c, s2) {
  const a = -0.6905764279078392 * s2 + 0.5596360872817733;
  const b = ((-10.482754040641785 * s2 + 18.258890855931938) * s2 - 11.710918966746307) * s2 + 4.997864091319427;
  const p = c * 0.5 + 0.5;
  const pb = p ** b;
  return Math.max(clamp01(c), a * c * (p - pb) + pb);
}

export function sunWrapExact(c, s2) {
  if (c * c > s2) return clamp01(c);
  const sin = Math.sqrt(1 - c * c);
  const x = Math.sqrt(1 / s2 - 1);
  const y = -x * (c / sin);
  const st = sin * Math.sqrt(1 - y * y);
  return Math.max(0, ((c * Math.acos(y) - x * st) * s2 + Math.atan(st / x)) / (Math.PI * s2));
}

export const irradiance = (g, d, s2) => clamp01(sunWrap(g, s2) + (d - clamp01(g)) * clamp01(BODY.relief * g));

// (the air's height over the world's radius, as lib/three/atmosphere.js lays it: its top, and how fast it thins)
export const scaleOf = (air) => (air?.falloff ?? BODY.falloff) / Math.max(1e-3, (air?.top ?? 1.06) - 1);
export function sizeOf(air) {
  const own = BODY.airless * BODY.airless;
  if (!air || air.flat) return own;
  const top = air.top ?? 1.06;
  const s = BODY.twilight * Math.sqrt(1 - 1 / (top * top));
  return Math.max(own, s * s);
}

export function chapman(x, mu) {
  const c = Math.sqrt((Math.PI * x) / 2);
  return c / ((c - 1) * Math.max(0, mu) + 1);
}
// how much air a ray toward the sun crosses from a point `hr` radii up, the
// sun at `mu` from its overhead, against one straight up from the ground: a sun
// below its horizon by the air at the ray's lowest point, twice over, less the
// half it doesn't cross (Schüler's)
export function airMass(x, hr, mu) {
  const up = Math.exp(-hr * x);
  if (mu >= 0) return up * chapman(x, mu);
  const low = (1 + hr) * Math.sqrt(1 - mu * mu) - 1;
  // (a ray that passes under the ground: as good as none, and held finite, so a colour the air lets through whole isn't 0 × ∞)
  return 2 * Math.exp(Math.min(-low * x, BODY.deep)) * chapman(x, 0) - up * chapman(x, -mu);
}

export function extinctionOf(air) {
  if (!air || air.flat) return { ext: [0, 0, 0], x: 1 };
  const x = scaleOf(air);
  const k = chapman(x, BODY.dusk) - 1;
  return { ext: linearOf(air.sunset ?? BODY.sunset).map((v) => -Math.log(Math.min(1, Math.max(0.02, v))) / k), x };
}
export function through(mu, air) {
  const { ext, x } = extinctionOf(air);
  const m = chapman(x, mu) - 1;
  return ext.map((e) => Math.exp(-e * m));
}

const f = (v) => v.toFixed(16);
// (chapman, airMass and the light through the air at a height, as above, for the
// ground and lib/three/atmosphere.js's air alike)
export const AIR_GLSL = /* glsl */ `
float chapman(float x, float mu) {
  float c = sqrt(${f(Math.PI / 2)} * x);
  return c / ((c - 1.0) * max(mu, 0.0) + 1.0);
}
float airMass(float x, float hr, float mu) {
  float up = exp(-hr * x);
  if (mu >= 0.0) return up * chapman(x, mu);
  float low = (1.0 + hr) * sqrt(max(0.0, 1.0 - mu * mu)) - 1.0;
  return 2.0 * exp(min(-low * x, ${BODY.deep.toFixed(1)})) * chapman(x, 0.0) - up * chapman(x, -mu);
}
vec3 sunThrough(vec3 ext, float x, float hr, float mu) {
  return min(vec3(1.0), exp(-ext * (airMass(x, hr, mu) - 1.0)));
}`;
export const BODY_GLSL = /* glsl */ `
uniform float uBodySun2;
uniform float uBodyX;
uniform vec3 uBodyExt;
${AIR_GLSL}
float bodyWrap(float c, float s2) {
  float a = ${f(-0.6905764279078392)} * s2 + ${f(0.5596360872817733)};
  float b = ((${f(-10.482754040641785)} * s2 + ${f(18.258890855931938)}) * s2 - ${f(11.710918966746307)}) * s2 + ${f(4.997864091319427)};
  float p = c * 0.5 + 0.5;
  float pb = pow(p, b);
  return max(saturate(c), a * c * (p - pb) + pb);
}
float bodyIrradiance(float g, float d) {
  return saturate(bodyWrap(g, uBodySun2) + (d - saturate(g)) * saturate(${BODY.relief.toFixed(1)} * g));
}
vec3 bodyThrough(float mu) {
  return sunThrough(uBodyExt, uBodyX, 0.0, max(mu, 0.0));
}`;

const LUMA = 'vec3( 0.2126, 0.7152, 0.0722 )';

// The light loop's directional lights, the key turned to the world's own star and the rest left out
const KEYED = `getDirectionalLightInfo( directionalLight, directLight );
        if ( dot( directLight.direction, normalize( ( viewMatrix * vec4( uKeyW, 0.0 ) ).xyz ) ) > 0.9999 ) {
          directLight.direction = normalize( ( viewMatrix * vec4( uKeySunW, 0.0 ) ).xyz );
          directLight.color *= uKeyShare * uKeyFix * ${BODY.sun.toFixed(3)};
          #ifdef BODY_HUE
          directLight.color = uBodyHue * dot( directLight.color, ${LUMA} );
          #endif
          directLight.color *= bodyThrough( dot( bodyN, directLight.direction ) );
        } else {
          directLight.color = vec3( 0.0 );
        }`;

// three's own direct light (r186's RE_Direct_Physical), its diffuse taking the star's size and the relief's fade
const DIRECT = /* glsl */ `
void RE_Direct_Body( const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight ) {
  float dotNL = saturate( dot( geometryNormal, directLight.direction ) );
  float g = dot( bodyN, directLight.direction );
  float fade = saturate( ${BODY.relief.toFixed(1)} * g );
  vec3 halfDir = normalize( directLight.direction + geometryViewDir );
  vec3 F = F_Schlick( material.specularColor, material.specularF90, saturate( dot( geometryViewDir, halfDir ) ) );
  reflectedLight.directSpecular += dotNL * fade * directLight.color * BRDF_GGX( directLight.direction, geometryViewDir, geometryNormal, material ) * material.multiScatteringCompensation;
  reflectedLight.directDiffuse += bodyIrradiance( g, dotNL ) * directLight.color * BRDF_Lambert( material.diffuseContribution ) * ( 1.0 - F );
}
#undef RE_Direct
#define RE_Direct RE_Direct_Body`;

export function bodyLight(mat, { key, sun, share = null, fix = null, hue = null, air = null, night = null } = {}) {
  const { ext, x } = extinctionOf(air);
  const u = {
    uKeyW: key,
    uKeySunW: { value: sun },
    uKeyShare: share ?? { value: 1 },
    uKeyFix: fix ?? { value: new THREE.Color(1, 1, 1) },
    uBodyHue: { value: hue ? new THREE.Color(...hue) : new THREE.Color(1, 1, 1) },
    uBodySun2: { value: sizeOf(air) },
    uBodyX: { value: x },
    uBodyExt: { value: new THREE.Vector3(...ext) },
    // (the night side's light, as the sky's light on the ground, a share of the world's own full
    // sun, which is BODY.sun of the key: three's diffuse is the light over π)
    uBodyNight: { value: new THREE.Vector3(...(night ?? [0, 0, 0])).multiplyScalar(Math.PI * BODY.sun) },
  };
  mat.userData.body = u;
  // (and its shade is its own: the house look's painted shade, lib/three/house.js, is for what the
  // key and the sky light where the camera is, not a world on the far side of its own sun)
  mat.userData.noHouse = true;
  const prev = mat.onBeforeCompile;
  const prevKey = Object.hasOwn(mat, 'customProgramCacheKey') ? mat.customProgramCacheKey : null;
  mat.onBeforeCompile = (shader, renderer) => {
    prev?.call(mat, shader, renderer);
    // (the sun's vector may already be there, the air's: the one the map turns)
    shader.uniforms.uKeySunW ??= u.uKeySunW;
    for (const [k, v] of Object.entries(u)) if (k !== 'uKeySunW') shader.uniforms[k] = v;
    const begin = THREE.ShaderChunk.lights_fragment_begin
      .replace('getDirectionalLightInfo( directionalLight, directLight );', KEYED)
      // (the sky's light alone on it, on its night side: no ambient, no probe)
      .replace('vec3 irradiance = getAmbientLightIrradiance( ambientLightColor );', `vec3 irradiance = ${night ? 'uBodyNight * nightOf( dot( bodyN, normalize( ( viewMatrix * vec4( uKeySunW, 0.0 ) ).xyz ) ) )' : 'vec3( 0.0 )'};`)
      .replace('irradiance += getLightProbeIrradiance( lightProbe, geometryNormal );', '');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n#define KEY_SUN\n${hue ? '#define BODY_HUE\n' : ''}uniform vec3 uKeyW;\nuniform vec3 uKeySunW;\nuniform float uKeyShare;\nuniform vec3 uKeyFix;\nuniform vec3 uBodyHue;\nuniform vec3 uBodyNight;\nvec3 bodyN;\n${night && !shader.fragmentShader.includes('float nightOf(') ? NIGHT_GLSL : ''}\n${BODY_GLSL}`)
      .replace('#include <lights_physical_pars_fragment>', `#include <lights_physical_pars_fragment>\n${DIRECT}`)
      .replace('#include <normal_fragment_maps>', 'bodyN = nonPerturbedNormal;\n#include <normal_fragment_maps>')
      .replace('#include <lights_fragment_begin>', begin)
      // (nothing from the environment made round the ship: space is black round a world)
      .replace('#include <lights_fragment_maps>', '');
  };
  mat.customProgramCacheKey = () => `sun-body${hue ? '-hue' : ''}${night ? '' : '-dark'}${prevKey ? `-${prevKey.call(mat)}` : ''}`;
  return u;
}
