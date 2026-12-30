// groundmap.js on the node renderer: TSL functions over uniform nodes
// (groundFns) and floor paint via ./hookNodes.js. Shared painting and CPU
// reads live in ./groundmapCore.js (free of GLSL).

import { clamp, positionWorld, texture as tslTexture, uniform } from 'three/tsl';
import { createGroundMapBase, paintGround } from './groundmapCore';
import { asNode, onColor } from './hookNodes';

export { paintGround };

export function groundFns(u) {
  const at = (xz) => clamp(xz.sub(u.uGroundRect.xy).mul(u.uGroundRect.zw), 0, 1);
  return {
    groundUv: at,
    groundColour: (xz) => u.uGroundMap.sample(at(xz)).rgb,
    groundGrass: (xz) => u.uGroundMap.sample(at(xz)).a,
    groundHeight: (xz) => u.uGroundHeight.sample(at(xz)).r,
  };
}

const DEPS = {
  makeUniforms: (texture, heightTexture, rect) => ({ uGroundMap: tslTexture(texture), uGroundHeight: tslTexture(heightTexture), uGroundRect: uniform(rect) }),
  extra: groundFns,
  paintMaterial(material, uniforms, fns) {
    if (!material || material.userData.groundPaint) return material;
    const m = asNode(material);
    onColor(m, (d) => d.rgb.mul(fns.groundColour(positionWorld.xz)), 'groundPaint', uniforms);
    m.userData.groundPaint = uniforms;
    return m;
  },
};

export function createGroundMap(opts) {
  return createGroundMapBase(DEPS, opts);
}
