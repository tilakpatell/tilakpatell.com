// The rocks a game's space level placed (lane Q: scripts/bf2017-space.mjs),
// the pieces of the second Death Star's debris over Endor, each where the map
// put it and turning on the game's own asteroid track for its size.
// Shared layout/track core in ./rocksPlacedCore.js; GLSL vertex spin here.

import * as THREE from 'three';
import { createPlacedRocksCore, trackTurn } from './rocksPlacedCore';

export { trackTurn };

const SPIN = /* glsl */ `
attribute float aTrack;
uniform vec4 uTurn[3];
vec3 rockTurn(vec3 v, vec4 q) { return v + 2.0 * cross(q.xyz, cross(q.xyz, v) + q.w * v); }
`;

function turning(material, turns) {
  const m = material.clone();
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uTurn = turns;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>${SPIN}`)
      .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nvec4 rockQ = uTurn[int(aTrack + 0.5)];\nobjectNormal = rockTurn(objectNormal, rockQ);')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed = rockTurn(transformed, rockQ);');
  };
  m.customProgramCacheKey = () => 'placed-rock-turn';
  return m;
}

const BACKEND = {
  makeTurns(sizes) {
    const list = sizes.map(() => new THREE.Vector4(0, 0, 0, 1));
    return { list, handle: { value: list } };
  },
  turning,
};

export function createPlacedRocks(opts) {
  return createPlacedRocksCore(opts, BACKEND);
}
