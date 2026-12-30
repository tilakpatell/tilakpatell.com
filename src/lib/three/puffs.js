// Trees as Bruno Simon makes them (folio-2025's Foliage.js and Trees.js):
// crowns of shell-heavy cards cut out of a wind-turned blob and lit two-tone.
// Shared geometry and pool logic live in ./puffsCore.js so puffsNodes.js
// reaches no GLSL.

import * as THREE from 'three';
import { spherifyNormals } from './foliage';
import { blob, buildCrownGeometry, buildPuffForGeometry, createPuffsBase, sharedPuffMaps } from './puffsCore';
import { WIND_GLSL } from './wind';

export { blob };
export const puffGeometry = (opts) => buildCrownGeometry(spherifyNormals, opts);

const PARS_VS = /* glsl */ `
varying vec2 vPuffXz;
varying vec3 vPuffNormal;
`;
const PARS_FS = (trunk, wind) => /* glsl */ `
uniform sampler2D uPuffBlob;
uniform vec3 uPuffA;
uniform vec3 uPuffB;
uniform vec3 uPuffSun;
varying vec2 vPuffXz;
varying vec3 vPuffNormal;
${trunk ? TRUNK_FS : ''}${wind ? WIND_GLSL : ''}
`;
const TRUNK_VS = /* glsl */ `attribute float puffTrunk;
varying float vPuffTrunk;
`;
const TRUNK_FS = /* glsl */ `uniform vec3 uPuffBark;
varying float vPuffTrunk;
`;
const TURN = (wind) =>
  wind
    ? `
  float puffA = length(windOffset(vPuffXz)) * 2.2;
  vec2 puffUv = vMapUv - 0.5;
  puffUv = mat2(cos(puffA), -sin(puffA), sin(puffA), cos(puffA)) * puffUv + 0.5;`
    : `
  vec2 puffUv = vMapUv;`;
const TONE = 'mix(uPuffA, uPuffB, smoothstep(0.0, 1.0, dot(normalize(vPuffNormal), normalize(uPuffSun))))';

export function puffShader({ vertexShader, fragmentShader }, { trunk = false, wind = true } = {}) {
  const ok = vertexShader.includes('#include <worldpos_vertex>') && fragmentShader.includes('#include <color_fragment>') && fragmentShader.includes('#include <map_fragment>');
  if (!ok) return { vertexShader, fragmentShader, swapped: false };
  const vs = vertexShader
    .replace('#include <common>', `#include <common>\n${PARS_VS}${trunk ? TRUNK_VS : ''}`)
    .replace(
      '#include <worldpos_vertex>',
      `#include <worldpos_vertex>
{
  mat4 puffM = modelMatrix;
  #ifdef USE_INSTANCING
  puffM = modelMatrix * instanceMatrix;
  #endif
  vPuffXz = (puffM * vec4(0.0, 0.0, 0.0, 1.0)).xz;
  vPuffNormal = normalize(mat3(puffM) * objectNormal);${trunk ? '\n  vPuffTrunk = puffTrunk;' : ''}
}`,
    );
  const fs = fragmentShader
    .replace('#include <common>', `#include <common>\n${PARS_FS(trunk, wind)}`)
    .replace(
      '#include <map_fragment>',
      `#include <map_fragment>
${trunk ? 'if (vPuffTrunk < 0.5) {' : '{'}${TURN(wind)}
  float puffCut = texture2D(uPuffBlob, puffUv).r - 0.3;
  if (puffCut < 0.1) discard;
}`,
    )
    .replace('#include <color_fragment>', `#include <color_fragment>\ndiffuseColor.rgb *= ${trunk ? `vPuffTrunk > 0.5 ? uPuffBark : ${TONE}` : TONE};`);
  return { vertexShader: vs, fragmentShader: fs, swapped: true };
}

const DEPS = {
  spherifyNormals,
  makeCrownMaterial({ texture, white, species, wind, sun }) {
    const uniforms = {
      uPuffBlob: { value: texture },
      uPuffA: { value: new THREE.Color(species.a) },
      uPuffB: { value: new THREE.Color(species.b) },
      uPuffSun: { value: new THREE.Vector3(...sun).normalize() },
    };
    const material = new THREE.MeshLambertMaterial({ color: 0xffffff, map: white, side: THREE.DoubleSide });
    material.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, wind.uniforms, uniforms);
      const out = puffShader(sh);
      sh.vertexShader = out.vertexShader;
      sh.fragmentShader = out.fragmentShader;
    };
    material.customProgramCacheKey = () => 'puff';
    return { material, uniforms };
  },
  makeTrunkMaterial: (bark) => new THREE.MeshLambertMaterial({ color: bark }),
};

export const createPuffs = (opts) => createPuffsBase(DEPS, opts);

export function puffFor(tones, { radius, height, trunk = 0, wind = null, sun = [0.4, 1, 0.3], bark = [0.16, 0.11, 0.07], seed = 1, house = null } = {}) {
  const geometry = buildPuffForGeometry(spherifyNormals, { radius, height, trunk, seed });
  const { blob: cut, white } = sharedPuffMaps();
  const uniforms = {
    uPuffBlob: { value: cut },
    uPuffA: { value: new THREE.Color().fromArray(tones[0]) },
    uPuffB: { value: new THREE.Color().fromArray(tones[1]) },
    uPuffSun: { value: new THREE.Vector3(...sun).normalize() },
    uPuffBark: { value: new THREE.Color().fromArray(bark) },
  };
  const opts = { color: 0xffffff, map: white, side: THREE.DoubleSide };
  const material = house ? house.material(opts) : new THREE.MeshLambertMaterial(opts);
  material.name = 'puff';
  const before = material.onBeforeCompile;
  material.onBeforeCompile = (sh, renderer) => {
    before?.call(material, sh, renderer);
    Object.assign(sh.uniforms, wind?.uniforms, uniforms);
    const out = puffShader(sh, { trunk: true, wind: Boolean(wind) });
    sh.vertexShader = out.vertexShader;
    sh.fragmentShader = out.fragmentShader;
  };
  const key = material.customProgramCacheKey;
  material.customProgramCacheKey = () => `${key ? key.call(material) : ''}|puff:trunk${wind ? '' : ':still'}`;
  return { geometry, material };
}
