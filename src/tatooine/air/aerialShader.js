// Aerial perspective in a material: the GLSL of aerial.js, put into any
// three.js material after its lighting and before the tone map. The uniforms
// are shared with the sky (light.js keeps them current), so the ground, the
// rocks and the sky always see the same air.
import { DUST_SCALE_HEIGHT, RAYLEIGH_SCALE_HEIGHT } from '../sky/air.js'

const f = (x) => (Number.isInteger(x) ? `${x}.0` : String(x))

export const AERIAL_GLSL = /* glsl */ `
uniform vec3 tAirRayleigh;
uniform vec3 tAirDustScatter;
uniform vec3 tAirDustAbsorb;
uniform float tAirG;
uniform vec3 tAirSunDir[5];
uniform vec3 tAirSunLight[5]; // colour × illuminance at the ground, pre-exposed: two suns, three moons
uniform vec3 tAirSecond;      // the secondary source, pre-exposed
uniform float tAirSecondDust; // air.js's secondDust
uniform float tAirStorm;      // a storm's dust at the ground, extinction per metre (0 in clear air)
uniform float tAirGroundY;    // the ground's height under the camera
varying vec3 vTatWorld;
// a storm's dust: dense near the ground (300 m scale height), browner as it absorbs the blue
const vec3 STORM_EXT = vec3(0.92, 1.0, 1.12);
// (the diffuse light inside is already reddened by the storm's load: the dust's own albedo is only a little warm)
const vec3 STORM_ALBEDO = vec3(0.9, 0.84, 0.74);
float tatooineStormDust(float h) { return tAirStorm * exp(-max(h - tAirGroundY, 0.0) / 300.0); }
// the storm's veil over a path of length d whose mean height is h: what is left of color, plus the dust's own glow
vec3 tatooineStormVeil(vec3 color, float d, float h) {
  if (tAirStorm <= 0.0) return color;
  vec3 sigma = tatooineStormDust(h) * STORM_EXT;
  vec3 t = exp(-sigma * d);
  // the dust inside a storm is lit by the diffuse light alone: the suns are buried
  vec3 glow = tAirSecond * STORM_ALBEDO;
  return color * t + glow * (1.0 - t);
}
vec3 tatooineAir(vec3 color, vec3 worldPos) {
  vec3 v = worldPos - cameraPosition;
  float d = length(v);
  if (d < 1e-3) return color;
  vec3 dir = v / d;
  float h = max(0.5 * (worldPos.y + cameraPosition.y), 0.0);
  float rm = exp(-h / ${f(RAYLEIGH_SCALE_HEIGHT)});
  float rd = exp(-h / ${f(DUST_SCALE_HEIGHT)});
  vec3 sigma = tAirRayleigh * rm + (tAirDustScatter + tAirDustAbsorb) * rd;
  vec3 s = tAirSecond * (tAirRayleigh * rm + tAirSecondDust * tAirDustScatter * rd);
  float g2 = tAirG * tAirG;
  for (int i = 0; i < 5; i++) {
    if (tAirSunDir[i].y < -0.05) continue;
    float c = dot(dir, tAirSunDir[i]);
    float pr = 3.0 / (16.0 * 3.141592653589793) * (1.0 + c * c);
    float pm = 3.0 * (1.0 - g2) * (1.0 + c * c) / (8.0 * 3.141592653589793 * (2.0 + g2) * pow(1.0 + g2 - 2.0 * tAirG * c, 1.5));
    s += tAirSunLight[i] * (tAirRayleigh * rm * pr + tAirDustScatter * rd * pm);
  }
  vec3 t = exp(-sigma * d);
  return tatooineStormVeil(color * t + s / sigma * (1.0 - t), d, h);
}
`

/** Fresh uniforms for the air in materials; light.js updates them each frame. */
export function aerialUniforms(THREE) {
  return {
    tAirRayleigh: { value: new THREE.Vector3() },
    tAirDustScatter: { value: new THREE.Vector3() },
    tAirDustAbsorb: { value: new THREE.Vector3() },
    tAirG: { value: 0.76 },
    tAirSunDir: { value: Array.from({ length: 5 }, () => new THREE.Vector3(0, 1, 0)) },
    tAirSunLight: { value: Array.from({ length: 5 }, () => new THREE.Vector3()) },
    tAirSecond: { value: new THREE.Vector3() },
    tAirSecondDust: { value: 0.3 },
    tAirStorm: { value: 0 },
    tAirGroundY: { value: 0 },
    tSalt: { value: 0 }, // dust.js's saltation, 0..1
    tWind: { value: new THREE.Vector2(1, 0) }, // the wind's direction over the ground (x, z)
    tTime: { value: 0 },
  }
}

/** Sand streaming over the ground: ribbons of moving grains along the wind, in the ground's own colour. */
export const SALTATION_GLSL = /* glsl */ `
uniform float tSalt;
uniform vec2 tWind;
uniform float tTime;
float tSaltHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float tSaltNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(tSaltHash(i), tSaltHash(i + vec2(1, 0)), u.x), mix(tSaltHash(i + vec2(0, 1)), tSaltHash(i + vec2(1, 1)), u.x), u.y);
}
// brightness of the streaming sand at a ground point: long ribbons across the wind, racing downwind
float tSaltRibbons(vec3 p) {
  if (tSalt <= 0.0) return 0.0;
  vec2 along = tWind;
  vec2 across = vec2(-tWind.y, tWind.x);
  float a = dot(p.xz, along);
  float c = dot(p.xz, across);
  float speed = 1.5 + 4.0 * tSalt;
  float ribbons = tSaltNoise(vec2((a - tTime * speed) * 0.35, c * 2.2)) * tSaltNoise(vec2((a - tTime * speed * 1.3) * 0.9, c * 5.0 + 3.1));
  // fades with distance: grains are not seen past a few tens of metres
  float fade = 1.0 - smoothstep(15.0, 60.0, distance(p, cameraPosition));
  return tSalt * smoothstep(0.15, 0.55, ribbons) * fade;
}
// the saltation sheet: grains hopping in the bottom half-metre, a thin veil over the ground that
// thickens at a graze and races downwind in sheets; in a storm it hides the ground's grain
vec3 tSaltSheets(vec3 color, vec3 p) {
  if (tSalt <= 0.0) return color;
  vec3 v = p - cameraPosition;
  float d = length(v);
  float graze = max(-v.y / max(d, 1e-3), 0.03);
  vec2 along = tWind;
  vec2 across = vec2(-tWind.y, tWind.x);
  float a = dot(p.xz, along);
  float c = dot(p.xz, across);
  float speed = 3.0 + 8.0 * tSalt;
  float sheets = tSaltNoise(vec2((a - tTime * speed) * 0.08, c * 0.25)) * 0.6 + tSaltNoise(vec2((a - tTime * speed * 1.4) * 0.3, c * 0.9)) * 0.4;
  float density = tSalt * tSalt * smoothstep(0.25, 0.8, sheets) * (1.0 + 6.0 * min(tAirStorm / 0.08, 1.0));
  float tau = density * 0.35 / graze;
  float cover = (1.0 - exp(-tau)) * (1.0 - smoothstep(60.0, 250.0, d));
  // the grains are the ground's own sand, lit from above and a little brighter in the air
  return mix(color, color * 1.18 + tAirSecond * 0.04, cover);
}
`

/**
 * Puts the air into a built-in material (MeshStandardMaterial, MeshPhysicalMaterial…),
 * keeping any onBeforeCompile it already has. Call once per material.
 * @param {import('three').Material} material
 * @param {ReturnType<typeof aerialUniforms>} uniforms the shared set from light.js
 * @param {{ ground?: boolean }} [o] ground: also stream the sand over it when the wind blows
 */
export function applyAir(material, uniforms, { ground = false } = {}) {
  const before = material.onBeforeCompile
  material.onBeforeCompile = (shader, renderer) => {
    before?.call(material, shader, renderer)
    Object.assign(shader.uniforms, uniforms)
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vTatWorld;')
      .replace(
        '#include <project_vertex>',
        `#include <project_vertex>
  #ifdef USE_INSTANCING
    vTatWorld = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;
  #else
    vTatWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;
  #endif`,
      )
    let fragment = shader.fragmentShader.replace('#include <common>', `#include <common>\n${AERIAL_GLSL}${ground ? SALTATION_GLSL : ''}`)
    if (ground) {
      // the moving grains are a little lighter and smoother than the bed they run over
      fragment = fragment.replace('#include <color_fragment>', '#include <color_fragment>\n  diffuseColor.rgb *= 1.0 + 0.35 * tSaltRibbons(vTatWorld);')
    }
    shader.fragmentShader = fragment
      .replace('#include <opaque_fragment>', `#include <opaque_fragment>\n  gl_FragColor.rgb = tatooineAir(${ground ? 'tSaltSheets(gl_FragColor.rgb, vTatWorld)' : 'gl_FragColor.rgb'}, vTatWorld);`)
  }
  const key = material.customProgramCacheKey?.bind(material)
  material.customProgramCacheKey = () => `${key ? key() : ''}|tatooine-air${ground ? '-ground' : ''}`
  material.needsUpdate = true
  return material
}
