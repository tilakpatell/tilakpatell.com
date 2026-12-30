// rocks.js on the node renderer: shared geometry/layout/instancing core in
// ../rocksCore.js; TSL vertex spin and node materials here.

import * as THREE from 'three';
import { MeshStandardNodeMaterial } from 'three/webgpu';
import { attribute, cos, cross, dot, float, normalLocal, sin, uniform } from 'three/tsl';
import { onPosition } from '../../../lib/three/hookNodes';
import { grain } from '../../../lib/three/grain';
import { createPlacedRocks } from './rocksPlaced';
import { createRocksCore } from '../rocksCore';

const rockSpin = (v, k, a) => v.mul(cos(a)).add(cross(k, v).mul(sin(a))).add(k.mul(dot(k, v)).mul(float(1.0).sub(cos(a))));

function spinning(material, uTime) {
  material.userData.rock = { uTime };
  return onPosition(
    material,
    (position) => {
      const axis = attribute('aSpinAxis', 'vec3');
      const spin = attribute('aSpin', 'vec2');
      const angle = spin.x.add(uTime.mul(spin.y)).toVar('rockAngle');
      normalLocal.assign(rockSpin(normalLocal, axis, angle));
      return rockSpin(position, axis, angle);
    },
    'rock-spin',
    { uTime },
  );
}

const BACKEND = {
  createPlacedRocks,
  makeTimeUniform: () => uniform(0),
  makeMaterials(uTime, small) {
    return {
      rockMat: spinning(grain(new MeshStandardNodeMaterial({ color: '#ffffff', roughness: 0.94, metalness: 0.04 }), 'stone', { tier: small ? 'low' : 'high' }), uTime),
      hotMat: spinning(new MeshStandardNodeMaterial({ color: '#2a1a12', roughness: 0.8, metalness: 0, emissive: new THREE.Color('#ff9a3a'), emissiveIntensity: 3 }), uTime),
    };
  },
};

export function createRocks(opts) {
  return createRocksCore(opts, BACKEND);
}
