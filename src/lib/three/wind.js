// One wind for a world, after Bruno Simon's folio-2025. Shared noise
// generation and CPU sampling live in ./windCore.js so windNodes.js reaches
// no GLSL.

import { WIND_SCALE, createWindBase, sampleNoise, windNoise, windOffsetAt } from './windCore';

export { WIND_SCALE, sampleNoise, windNoise, windOffsetAt };

export const WIND_GLSL = /* glsl */ `
uniform sampler2D uWindNoise;
uniform float uWindTime;
uniform float uWindStrength;
uniform vec2 uWindDir;
vec2 windOffset(vec2 xz) {
  float a = texture2D(uWindNoise, xz * 0.1 + uWindDir * uWindTime).r;
  float b = texture2D(uWindNoise, xz * 0.05 + uWindDir * uWindTime * 0.2).r;
  return uWindDir * (a + b - 1.0) * uWindStrength;
}
`;

export function swayShader({ vertexShader, fragmentShader }, { strength = 0.2, height = 1 } = {}) {
  if (!vertexShader.includes('#include <begin_vertex>')) return { vertexShader, fragmentShader, swapped: false };
  const vs = vertexShader.replace('#include <common>', `#include <common>\n${WIND_GLSL}`).replace(
    '#include <begin_vertex>',
    `#include <begin_vertex>
    {
      vec3 swRoot = (modelMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
      #ifdef USE_INSTANCING
        swRoot = (modelMatrix * vec4(instanceMatrix[3].xyz, 1.0)).xyz;
      #endif
      float swUp = clamp(position.y / ${height.toFixed(3)}, 0.0, 2.0);
      transformed.xz += windOffset(swRoot.xz) * swUp * swUp * ${strength.toFixed(3)};
    }`,
  );
  return { vertexShader: vs, fragmentShader, swapped: true };
}

const DEPS = {
  makeUniforms: (noise, strength, dir) => ({ uWindNoise: { value: noise }, uWindTime: { value: 0 }, uWindStrength: { value: strength }, uWindDir: { value: dir } }),
  extra: () => ({ glsl: WIND_GLSL }),
  swayMaterial(material, uniforms, _extras, { strength: k = 0.2, height = 1 } = {}) {
    if (!material || material.userData.sway) return material;
    const before = material.onBeforeCompile;
    material.onBeforeCompile = (sh, r) => {
      before?.call(material, sh, r);
      Object.assign(sh.uniforms, uniforms);
      const out = swayShader(sh, { strength: k, height });
      sh.vertexShader = out.vertexShader;
      sh.fragmentShader = out.fragmentShader;
    };
    const key = material.customProgramCacheKey;
    material.customProgramCacheKey = () => `${key ? key.call(material) : ''}|sway:${k}:${height}`;
    material.userData.sway = uniforms;
    material.needsUpdate = true;
    return material;
  },
};

export const createWind = (opts) => createWindBase(DEPS, opts);
