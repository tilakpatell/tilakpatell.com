// The Imperial Interdictor (../interdictor.js) on the node renderer: shared
// state/timing core in ../interdictorCore.js; TSL gravity-well shell and node
// sprite material here.

import * as THREE from 'three';
import { MeshBasicNodeMaterial, SpriteNodeMaterial } from 'three/webgpu';
import { Fn, abs, asin, atan, clamp, dot, float, max, normalViewGeometry, normalize, positionLocal, positionViewDirection, pow, sin, uniform } from 'three/tsl';
import { createInterdictorCore } from '../interdictorCore';

function wellMaterial() {
  const u = { uTime: uniform(0), uAmount: uniform(0), uColor: uniform(new THREE.Color(0.55, 0.32, 1.25)) };
  const shell = Fn(() => {
    const rim = pow(max(abs(dot(normalize(normalViewGeometry), positionViewDirection)).oneMinus(), 0), 2.6); // (no pow of a negative at the rim)
    const lat = asin(clamp(positionLocal.y, -1, 1));
    const lon = atan(positionLocal.z, positionLocal.x);
    const bands = sin(lat.mul(16).add(u.uTime.mul(1.4))).mul(sin(lon.mul(5).sub(u.uTime.mul(0.6)))).mul(0.5).add(0.5);
    const a = rim.mul(0.85).add(bands.mul(0.07)).mul(u.uAmount);
    return u.uColor.mul(a);
  }, 'vec3');
  const mat = new MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, toneMapped: false, fog: false });
  mat.colorNode = shell();
  mat.opacityNode = float(1);
  mat.uniforms = u;
  return mat;
}

const BACKEND = {
  SpriteMat: SpriteNodeMaterial,
  makeWellMat: wellMaterial,
};

export function createInterdictor(parent, opts) {
  return createInterdictorCore(parent, opts, BACKEND);
}
