// A world's ground as data, after Bruno Simon's terrain map (folio-2025's
// Terrain.js; docs/research/2026-10-06-why-theirs-look-expensive.md).
// Shared painting and CPU reads live in ./groundmapCore.js so groundmapNodes.js
// reaches no GLSL.

import { createGroundMapBase, paintGround } from './groundmapCore';

export { paintGround };

export const GROUND_GLSL = /* glsl */ `
uniform sampler2D uGroundMap;
uniform sampler2D uGroundHeight;
uniform vec4 uGroundRect;
vec2 groundUv(vec2 xz) { return clamp((xz - uGroundRect.xy) * uGroundRect.zw, 0.0, 1.0); }
vec3 groundColour(vec2 xz) { return texture2D(uGroundMap, groundUv(xz)).rgb; }
float groundGrass(vec2 xz) { return texture2D(uGroundMap, groundUv(xz)).a; }
float groundHeight(vec2 xz) { return texture2D(uGroundHeight, groundUv(xz)).r; }
`;

export function groundPaintShader({ vertexShader, fragmentShader }) {
  if (!fragmentShader.includes('#include <color_fragment>') || !vertexShader.includes('#include <project_vertex>')) return { vertexShader, fragmentShader, swapped: false };
  const vs = vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vGroundPaint;').replace('#include <project_vertex>', 'vGroundPaint = (modelMatrix * vec4(transformed, 1.0)).xyz;\n#include <project_vertex>');
  const decl = fragmentShader.includes('uniform sampler2D uGroundMap;') ? '' : GROUND_GLSL;
  const fs = fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vGroundPaint;\n${decl}`).replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= groundColour(vGroundPaint.xz);');
  return { vertexShader: vs, fragmentShader: fs, swapped: true };
}

const DEPS = {
  makeUniforms: (texture, heightTexture, rect) => ({ uGroundMap: { value: texture }, uGroundHeight: { value: heightTexture }, uGroundRect: { value: rect } }),
  extra: () => ({ glsl: GROUND_GLSL }),
  paintMaterial(material, uniforms) {
    if (!material || material.userData.groundPaint) return material;
    const before = material.onBeforeCompile;
    material.onBeforeCompile = (sh, r) => {
      before?.call(material, sh, r);
      Object.assign(sh.uniforms, uniforms);
      const out = groundPaintShader(sh);
      sh.vertexShader = out.vertexShader;
      sh.fragmentShader = out.fragmentShader;
    };
    const key = material.customProgramCacheKey;
    material.customProgramCacheKey = () => `${key ? key.call(material) : ''}|groundPaint`;
    material.userData.groundPaint = uniforms;
    material.needsUpdate = true;
    return material;
  },
};

export function createGroundMap(opts) {
  return createGroundMapBase(DEPS, opts);
}
