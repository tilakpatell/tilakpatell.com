// Rocks in space: Geonosis' asteroid ring, the Hoth asteroid field, what's
// left of Alderaan. Shared geometry/layout/instancing core in ./rocksCore.js;
// GLSL vertex spin here.

import * as THREE from 'three';
import { grain } from '../../lib/three/grain';
import { createPlacedRocks } from './rocksPlaced';
import { createRocksCore } from './rocksCore';

const SPIN = `
attribute vec3 aSpinAxis;
attribute vec2 aSpin;
uniform float uTime;
vec3 rockSpin(vec3 v, vec3 k, float a) {
  float c = cos(a);
  float s = sin(a);
  return v * c + cross(k, v) * s + k * dot(k, v) * (1.0 - c);
}`;

function spinning(material, time) {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = time;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>${SPIN}`)
      .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nfloat rockAngle = aSpin.x + uTime * aSpin.y;\nobjectNormal = rockSpin(objectNormal, aSpinAxis, rockAngle);')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed = rockSpin(transformed, aSpinAxis, rockAngle);');
  };
  // (its own program, whatever other materials' compile hooks look like)
  material.customProgramCacheKey = () => 'rock-spin';
  return material;
}

const BACKEND = {
  createPlacedRocks,
  makeTimeUniform: () => ({ value: 0 }),
  makeMaterials(timeUniform, small) {
    return {
      rockMat: spinning(grain(new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.94, metalness: 0.04 }), 'stone', { tier: small ? 'low' : 'high' }), timeUniform),
      hotMat: spinning(new THREE.MeshStandardMaterial({ color: '#2a1a12', roughness: 0.8, metalness: 0, emissive: new THREE.Color('#ff9a3a'), emissiveIntensity: 3 }), timeUniform),
    };
  },
};

export function createRocks(opts) {
  return createRocksCore(opts, BACKEND);
}
