// The core surfaces every world wears, so the worlds read as one place
// (docs/superpowers/specs/2026-10-07-house-look-design.md). Shared scan
// loading, meanColour, dress and rolesFor live in ./coreShared.js so
// coreNodes.js reaches no GLSL.

import { CORE, coreFiles, coreOf, dressWith, loadCore, meanColour, rolesForWith } from './coreShared';

export { CORE, coreFiles, coreOf, loadCore, meanColour };

const VERT_HEAD = /* glsl */ `
varying vec3 vCorePos;
varying vec3 vCoreNormal;
`;
const vertBody = (nrm) => /* glsl */ `
{
  vec4 cw = vec4(transformed, 1.0);
  vec3 cn = ${nrm};
  #ifdef USE_INSTANCING
  cw = instanceMatrix * cw;
  cn = mat3(instanceMatrix) * cn;
  #endif
  cw = modelMatrix * cw;
  vCorePos = cw.xyz;
  vCoreNormal = normalize(mat3(modelMatrix) * cn);
}
`;
const FRAG_HEAD = /* glsl */ `
uniform sampler2D uCoreMap;
uniform sampler2D uCoreNormal;
uniform float uCoreScale;
uniform float uCoreStrength;
uniform float uCoreNormalStrength;
uniform float uCoreMean;
varying vec3 vCorePos;
varying vec3 vCoreNormal;
vec3 coreWeights(vec3 n) {
  vec3 w = pow(abs(n), vec3(4.0));
  return w / (w.x + w.y + w.z);
}
`;
const FRAG_COLOUR = /* glsl */ `
{
  vec3 cwt = coreWeights(normalize(vCoreNormal));
  vec3 cp = vCorePos * uCoreScale;
  vec3 cc = texture2D(uCoreMap, cp.zy).rgb * cwt.x + texture2D(uCoreMap, cp.xz).rgb * cwt.y + texture2D(uCoreMap, cp.xy).rgb * cwt.z;
  diffuseColor.rgb *= mix(vec3(1.0), cc / uCoreMean, uCoreStrength);
}
`;
const FRAG_NORMAL = /* glsl */ `
{
  vec3 nw = normalize(vCoreNormal);
  vec3 cwt = coreWeights(nw);
  vec3 cp = vCorePos * uCoreScale;
  vec3 tx = texture2D(uCoreNormal, cp.zy).xyz * 2.0 - 1.0;
  vec3 ty = texture2D(uCoreNormal, cp.xz).xyz * 2.0 - 1.0;
  vec3 tz = texture2D(uCoreNormal, cp.xy).xyz * 2.0 - 1.0;
  tx = vec3(tx.xy * uCoreNormalStrength + nw.zy, nw.x);
  ty = vec3(ty.xy * uCoreNormalStrength + nw.xz, nw.y);
  tz = vec3(tz.xy * uCoreNormalStrength + nw.xy, nw.z);
  vec3 dn = normalize(tx.zyx * cwt.x + ty.xzy * cwt.y + tz.xyz * cwt.z);
  vec3 shift = (viewMatrix * vec4(dn - nw, 0.0)).xyz;
  normal = normalize(normal + shift * faceDirection);
}
`;

export function wearShader({ vertexShader, fragmentShader }, { normal = true } = {}) {
  const swapped = { colour: false, normal: false };
  if (!vertexShader.includes('#include <project_vertex>') || !fragmentShader.includes('#include <map_fragment>')) return { vertexShader, fragmentShader, swapped };
  const nrm = vertexShader.includes('#include <beginnormal_vertex>') ? 'objectNormal' : 'normal';
  const vs = vertexShader.replace('#include <common>', `#include <common>${VERT_HEAD}`).replace('#include <project_vertex>', `#include <project_vertex>${vertBody(nrm)}`);
  let fs = fragmentShader.replace('#include <common>', `#include <common>${FRAG_HEAD}`).replace('#include <map_fragment>', `#include <map_fragment>${FRAG_COLOUR}`);
  swapped.colour = true;
  if (normal && fs.includes('#include <normal_fragment_maps>')) {
    fs = fs.replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>${FRAG_NORMAL}`);
    swapped.normal = true;
  }
  return { vertexShader: vs, fragmentShader: fs, swapped };
}

const LIT = (m) => Boolean(m && (m.isMeshStandardMaterial || m.isMeshLambertMaterial || m.isMeshPhongMaterial || m.isMeshToonMaterial));

export function wear(material, scan, { metres = 2, strength = 0.55, normal = 0.8, mean = 0.8 } = {}) {
  if (!LIT(material) || !scan?.map || material.userData.core) return material;
  const uniforms = {
    uCoreMap: { value: scan.map },
    uCoreNormal: { value: scan.normalMap ?? null },
    uCoreScale: { value: 1 / metres },
    uCoreStrength: { value: strength },
    uCoreNormalStrength: { value: scan.normalMap ? normal : 0 },
    uCoreMean: { value: mean ** 2.2 },
  };
  Object.defineProperty(material.userData, 'core', { value: uniforms, enumerable: false, configurable: true });
  const withNormal = Boolean(scan.normalMap);
  const before = material.onBeforeCompile;
  material.onBeforeCompile = (sh, r) => {
    before?.call(material, sh, r);
    Object.assign(sh.uniforms, uniforms);
    const out = wearShader(sh, { normal: withNormal });
    sh.vertexShader = out.vertexShader;
    sh.fragmentShader = out.fragmentShader;
  };
  const key = material.customProgramCacheKey;
  material.customProgramCacheKey = () => `${key ? key.call(material) : ''}|core${withNormal ? ':n' : ''}`;
  material.needsUpdate = true;
  return material;
}

export const dress = (materials, roles, opts) => dressWith(wear, LIT, materials, roles, opts);
export const rolesFor = (materials) => rolesForWith(LIT, materials);
