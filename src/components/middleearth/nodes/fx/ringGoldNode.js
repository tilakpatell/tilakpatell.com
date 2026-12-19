// The One Ring's gold, in TSL: 24K mirror gold, its polish in the roughness,
// its edge shifting from warm copper to pale at a grazing view, and the
// letters that come up out of it as it is held to the fire: a molten crimson,
// then orange, then near white, the heat crawling along the script.
//
//   ringGoldMaterial({ roughnessMap, emissiveMap }) → a MeshPhysicalNodeMaterial
//     with .uniforms = { uHeat (0..1), uTime }

import * as THREE from 'three';
import { MeshPhysicalNodeMaterial } from 'three/webgpu';
import { clamp, dot, float, mix, mx_noise_float, normalViewGeometry, normalize, positionViewDirection, pow, sin, smoothstep, texture, uniform, uv, vec2, vec3 } from 'three/tsl';

export const GOLD = [1, 0.782, 0.344];
const COPPER = [1, 0.766, 0.336];
const GRAZE = [1, 0.96, 0.86];
export const FIRE_PEAK = 14;
const lin = (hex) => vec3(...new THREE.Color(hex).toArray());

export function ringGoldMaterial({ roughnessMap = null, emissiveMap = null } = {}) {
  const uniforms = { uHeat: uniform(0), uTime: uniform(0) };
  const { uHeat, uTime } = uniforms;
  const mat = new MeshPhysicalNodeMaterial({ metalness: 1, roughness: 0.045, clearcoat: 0.25, clearcoatRoughness: 0.05 });
  mat.color.setRGB(...GOLD);
  mat.envMapIntensity = 1.65;
  const away = clamp(dot(normalize(normalViewGeometry), positionViewDirection), 0, 1).oneMinus();
  const copper = mix(vec3(...GOLD), vec3(...COPPER).mul(vec3(1, 0.9, 0.8)), pow(away, 2).mul(0.8));
  mat.colorNode = mix(copper, vec3(...GRAZE), pow(away, 5));
  if (roughnessMap) mat.roughnessNode = mix(float(0.035), float(0.06), smoothstep(0.26, 0.46, texture(roughnessMap).g));
  const at = uv();
  const flicker = mx_noise_float(vec2(at.x.mul(90).sub(uTime.mul(1.3)), at.y.mul(40).add(uTime.mul(0.7))))
    .mul(0.3)
    .add(sin(at.x.mul(44).sub(uTime.mul(3.1))).mul(0.08));
  const heat = clamp(uHeat.mul(flicker.add(1)), 0, 1);
  const fire = mix(mix(lin(0xc81d00).mul(1.4), lin(0xff6a10).mul(5), smoothstep(0.2, 0.65, heat)), lin(0xfff2b8).mul(FIRE_PEAK), smoothstep(0.68, 1, heat));
  const mask = emissiveMap ? texture(emissiveMap).r : float(0);
  mat.emissiveNode = fire.mul(mask).mul(smoothstep(0.03, 0.25, uHeat));
  mat.roughnessMap = roughnessMap;
  mat.emissiveMap = emissiveMap;
  mat.uniforms = uniforms;
  return mat;
}
