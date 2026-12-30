// What the galaxy’s battles are made of (../fx.js) on the node renderer:
// shared pool/simulation core in ../fxCore.js; TSL flash material and node
// bolt material here.

import * as THREE from 'three';
import { MeshBasicNodeMaterial } from 'three/webgpu';
import { attribute, dot, exp, float, length, mix, modelViewMatrix, positionGeometry, select, smoothstep, sqrt, texture, uniform, uv, vec2, vec3, vec4 } from 'three/tsl';
import { instanceMatrixOf, wrap } from '../../../lib/three/hookNodes';
import { LASER, createBoltsCore, createFlashesCore } from '../fxCore';

export { LASER };

export function createBolts(parent, opts) {
  return createBoltsCore(parent, opts, MeshBasicNodeMaterial);
}

const NONE = (() => {
  const t = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1);
  t.needsUpdate = true;
  return t;
})();

// a texture node that takes a picture or null as the GLSL’s sampler did
const picture = () => {
  const node = texture(NONE);
  let held = null;
  return {
    node,
    get value() {
      return held;
    },
    set value(t) {
      held = t ?? null;
      node.value = t ?? NONE;
    },
  };
};

function flashMaterial() {
  const map = picture();
  const ramp = picture();
  const uniforms = { uMap: map, uRamp: ramp, uHasMap: uniform(0), uHasRamp: uniform(0), uRampV: uniform(0.5), uChan: uniform(new THREE.Vector4(0, 1, 0, 0)) };
  const mat = new MeshBasicNodeMaterial({ transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, fog: false });
  const flash = attribute('aFlash', 'vec4'); // age 0…1, size, brightness, unused
  const tint = attribute('aTint', 'vec3');
  // a sprite: facing the camera, swelling as it goes
  wrap(
    mat,
    'setupPositionView',
    (pv, builder) => {
      const im = instanceMatrixOf(builder);
      if (!im) return pv;
      const size = flash.y.mul(sqrt(flash.x).mul(0.9).add(0.35));
      return modelViewMatrix.mul(im.mul(vec4(0, 0, 0, 1))).xyz.add(vec3(positionGeometry.xy.mul(size), 0));
    },
    'galaxy:flash',
  );
  const vUv = uv().mul(2).sub(1);
  const r = length(vUv);
  const k = flash.x.oneMinus();
  const core = exp(r.mul(r).mul(-9)).mul(k).mul(k);
  // (cooling as k², so the dull tail doesn’t hang as a brown disc)
  const plain = exp(r.mul(r).mul(-3)).mul(k).mul(k);
  // white hot, cooling through the tint to a dull red; out to nothing at
  // the sprite’s rim, not cut off there (a hard edge read as a solid disc)
  // (the game’s burst: its rays through the body, kept to the same brightness overall)
  const body = select(uniforms.uHasMap.greaterThan(0.5), plain.mul(dot(map.node.sample(vUv.mul(0.5).add(0.5)), uniforms.uChan).mul(1.3).add(0.35)), plain);
  const cold = select(uniforms.uHasRamp.greaterThan(0.5), ramp.node.sample(vec2(k.mul(0.5).add(0.02), uniforms.uRampV)).rgb.mul(1.4), vec3(1.4, 0.25, 0.05));
  const col = vec3(4, 3.6, 3.1).mul(core).add(mix(cold, tint, k).mul(body).mul(1.8)).mul(smoothstep(0.65, 1, r).oneMinus());
  mat.colorNode = col.mul(flash.z);
  mat.opacityNode = float(1);
  mat.uniforms = uniforms;
  return mat;
}

export function createFlashes(parent, opts) {
  return createFlashesCore(parent, opts, flashMaterial);
}
