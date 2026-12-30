// Dust for a hit: soft cards cut from puffsCore's blob, rising and fading in
// the vertex shader. Shared pool logic lives in ./dustCore.js so dustNodes.js
// reaches no GLSL.

import * as THREE from 'three';
import { createDustBase } from './dustCore';

const PARS_VS = /* glsl */ `
attribute float aStart;
attribute float aSeed;
uniform float uDustTime;
uniform float uDustLife;
uniform float uDustRise;
varying float vDustFade;
`;
const PARS_FS = /* glsl */ `
varying float vDustFade;
`;

export function dustShader({ vertexShader, fragmentShader }) {
  const ok = vertexShader.includes('#include <project_vertex>') && fragmentShader.includes('#include <map_fragment>');
  if (!ok) return { vertexShader, fragmentShader, swapped: false };
  const vs = vertexShader.replace('#include <common>', `#include <common>\n${PARS_VS}`).replace(
    '#include <project_vertex>',
    `vec4 mvPosition;
{
  float dustAge = (uDustTime - aStart) / uDustLife;
  float dustLive = step(0.0, dustAge) * step(dustAge, 1.0);
  float dustA = clamp(dustAge, 0.0, 1.0);
  vDustFade = dustLive * smoothstep(0.0, 0.08, dustA) * (1.0 - dustA) * (1.0 - dustA);
  float dustUp = uDustRise * (1.0 - (1.0 - dustA) * (1.0 - dustA));
  mat4 dustM = modelMatrix;
  #ifdef USE_INSTANCING
  dustM = modelMatrix * instanceMatrix;
  #endif
  mvPosition = viewMatrix * dustM * vec4(0.0, dustUp, 0.0, 1.0);
  float dustTurn = aSeed * 6.2831853 + dustA * (aSeed - 0.5) * 2.0;
  float dustC = cos(dustTurn);
  float dustS = sin(dustTurn);
  vec2 dustXy = mat2(dustC, dustS, -dustS, dustC) * position.xy * (1.0 + dustA) * length(modelMatrix[0].xyz);
  mvPosition.xy += dustXy * dustLive;
  gl_Position = projectionMatrix * mvPosition;
}`,
  );
  const fs = fragmentShader.replace('#include <common>', `#include <common>\n${PARS_FS}`).replace(
    '#include <map_fragment>',
    `#ifdef USE_MAP
  diffuseColor.a *= texture2D(map, vMapUv).r;
#endif
  diffuseColor.a *= vDustFade;
  if (diffuseColor.a < 0.01) discard;`,
  );
  return { vertexShader: vs, fragmentShader: fs, swapped: true };
}

function classicDustMaterial({ colour, texture, life, rise }) {
  const uniforms = { uDustTime: { value: 0 }, uDustLife: { value: life }, uDustRise: { value: rise } };
  const material = new THREE.MeshBasicMaterial({ color: colour, map: texture, transparent: true, depthWrite: false });
  material.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uniforms);
    const out = dustShader(sh);
    sh.vertexShader = out.vertexShader;
    sh.fragmentShader = out.fragmentShader;
  };
  material.customProgramCacheKey = () => 'dust';
  return { material, uniforms };
}

export const createDust = (opts) => createDustBase(classicDustMaterial, opts);
