// matcap.js on the node renderer: sphere drawn into a RenderTarget and flipped
// for matcap v-orientation; node hooks carried over. Shared cache, key and
// sphere setup live in ./matcapCore.js (free of GLSL).

import * as THREE from 'three';
import { MeshBasicNodeMaterial, MeshMatcapNodeMaterial, MeshStandardNodeMaterial, QuadMesh } from 'three/webgpu';
import { texture, uv, vec2 } from 'three/tsl';
import { bakeMatcapWith, disposeMatcaps, matcapForWith, matcapKey } from './matcapCore';

export { disposeMatcaps, matcapKey };

const BAKE_DEPS = {
  makeTarget: (size) => new THREE.RenderTarget(size, size, { type: THREE.HalfFloatType, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: true, depthBuffer: true }),
  makeSphereMaterial: (opts) => new MeshStandardNodeMaterial(opts),
  renderTo(renderer, target, scene, camera, size) {
    const raw = new THREE.RenderTarget(size, size, { type: THREE.HalfFloatType, depthBuffer: true });
    renderer.setRenderTarget(raw);
    renderer.render(scene, camera);
    const copy = new MeshBasicNodeMaterial({ fog: false });
    copy.colorNode = texture(raw.texture, vec2(uv().x, uv().y.oneMinus()));
    const quad = new QuadMesh(copy);
    renderer.setRenderTarget(target);
    quad.render(renderer);
    copy.dispose();
    raw.dispose();
  },
};

export function bakeMatcap(renderer, surface, lights) {
  return bakeMatcapWith(BAKE_DEPS, renderer, surface, lights);
}

const HOOKED = ['setupPosition', 'setupDiffuseColor', 'setupNormal', 'setupLightingModel', 'setupLighting', 'setupFog', 'setupVariants', 'setupPositionView', 'customProgramCacheKey'];

const MAT_DEPS = {
  bakeMatcap,
  makeMatcapMaterial: (opts) => new MeshMatcapNodeMaterial(opts),
  copyHooks(material, out) {
    for (const k of HOOKED) if (Object.hasOwn(material, k)) out[k] = material[k];
  },
};

export function matcapFor(material, renderer, lights) {
  return matcapForWith(MAT_DEPS, material, renderer, lights);
}
