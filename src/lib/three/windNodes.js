// wind.js on the node renderer: TSL windOffset and sway hook via
// ./hookNodes.js. Shared noise generation and CPU sampling live in
// ./windCore.js (free of GLSL).

import { clamp, modelWorldMatrix, positionGeometry, texture, uniform, vec3, vec4 } from 'three/tsl';
import { asNode, instanceMatrixOf, onPosition } from './hookNodes';
import { WIND_SCALE, createWindBase, sampleNoise, windNoise, windOffsetAt } from './windCore';

export { WIND_SCALE, sampleNoise, windNoise, windOffsetAt };

export function windFns(u) {
  return {
    windOffset: (xz) => {
      const a = u.uWindNoise.sample(xz.mul(WIND_SCALE.quick).add(u.uWindDir.mul(u.uWindTime))).level(0).r;
      const b = u.uWindNoise.sample(xz.mul(WIND_SCALE.slow).add(u.uWindDir.mul(u.uWindTime).mul(WIND_SCALE.slowTime))).level(0).r;
      return u.uWindDir.mul(a.add(b).sub(1)).mul(u.uWindStrength);
    },
  };
}

const DEPS = {
  makeUniforms: (noise, strength, dir) => ({ uWindNoise: texture(noise), uWindTime: uniform(0), uWindStrength: uniform(strength), uWindDir: uniform(dir) }),
  extra: windFns,
  swayMaterial(material, uniforms, fns, { strength: k = 0.2, height = 1 } = {}) {
    if (!material || material.userData.sway) return material;
    const m = asNode(material);
    onPosition(
      m,
      (p, builder) => {
        const im = instanceMatrixOf(builder);
        const root = modelWorldMatrix.mul(vec4(im ? im.mul(vec4(0, 0, 0, 1)).xyz : vec3(0, 0, 0), 1)).xyz;
        const up = clamp(positionGeometry.y.div(height), 0, 2);
        const xz = p.xz.add(fns.windOffset(root.xz).mul(up.mul(up)).mul(k));
        return vec3(xz.x, p.y, xz.y);
      },
      `sway:${k}:${height}`,
      uniforms,
    );
    m.userData.sway = uniforms;
    return m;
  },
};

export const createWind = (opts) => createWindBase(DEPS, opts);
