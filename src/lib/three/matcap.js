// Matcaps made from a world's own light: Bruno Simon's folio shading model.
// Shared cache, key and sphere setup live in ./matcapCore.js so matcapNodes.js
// reaches no GLSL.

import * as THREE from 'three';
import { bakeMatcapWith, disposeMatcaps, matcapForWith, matcapKey } from './matcapCore';

export { disposeMatcaps, matcapKey };

const BAKE_DEPS = {
  makeTarget: (size) => new THREE.WebGLRenderTarget(size, size, { type: THREE.HalfFloatType, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: true, depthBuffer: true }),
  makeSphereMaterial: (opts) => new THREE.MeshStandardMaterial(opts),
  renderTo(renderer, target, scene, camera) {
    renderer.setRenderTarget(target);
    renderer.render(scene, camera);
  },
};

export function bakeMatcap(renderer, surface, lights) {
  return bakeMatcapWith(BAKE_DEPS, renderer, surface, lights);
}

const MAT_DEPS = {
  bakeMatcap,
  makeMatcapMaterial: (opts) => new THREE.MeshMatcapMaterial(opts),
  copyHooks(material, out) {
    if (material.onBeforeCompile && material.onBeforeCompile !== THREE.Material.prototype.onBeforeCompile) out.onBeforeCompile = material.onBeforeCompile;
    if (material.customProgramCacheKey !== THREE.Material.prototype.customProgramCacheKey) out.customProgramCacheKey = material.customProgramCacheKey;
  },
};

export function matcapFor(material, renderer, lights) {
  return matcapForWith(MAT_DEPS, material, renderer, lights);
}
