// A cube drawn a face at a time by one fragment shader: what the sky's
// shapes (./fields.js) and the regions' gas (./gasPass.js) are both made
// with. Each face is one triangle over the whole of it (./shaders.js's
// FACE_VERT), so a face is one draw and the making can be spread a face a
// frame; the renderer is left as it was found.
//
// createCubeDraw({ name, size, fragmentShader, uniforms, defines, type, colorSpace })
//   → { target, texture, material, scene, camera, face(renderer, i, into = target) (i 0 … 5), dispose() }
// cubeTarget(size, { type, colorSpace }) → a cube to draw into (a second one for a draw
//   that keeps the last while it makes the next: `into`)
// keep(renderer, draw) → draw run with the renderer set for a bake (clearing,
//   no tone mapping, no headset), its target and settings put back after

import * as THREE from 'three';
import { FACES, FACE_VERT, skyMaterial } from './shaders';

export function keep(renderer, draw) {
  const was = {
    target: renderer.getRenderTarget(),
    face: renderer.getActiveCubeFace(),
    level: renderer.getActiveMipmapLevel(),
    autoClear: renderer.autoClear,
    toneMapping: renderer.toneMapping,
    xr: renderer.xr?.enabled,
  };
  renderer.autoClear = true;
  renderer.toneMapping = THREE.NoToneMapping;
  if (renderer.xr) renderer.xr.enabled = false;
  try {
    draw();
  } finally {
    renderer.setRenderTarget(was.target, was.face, was.level);
    renderer.autoClear = was.autoClear;
    renderer.toneMapping = was.toneMapping;
    if (renderer.xr) renderer.xr.enabled = was.xr;
  }
}

// (one triangle past the face's corners: no seam down a diagonal)
let triangle = null;
const whole = () => {
  if (!triangle) {
    triangle = new THREE.BufferGeometry();
    triangle.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
  }
  return triangle;
};

// (no mipmaps: the sky's only ever magnified; no depth: one triangle a face)
export const cubeTarget = (size, { type = THREE.UnsignedByteType, colorSpace = THREE.NoColorSpace } = {}) =>
  new THREE.WebGLCubeRenderTarget(size, { type, colorSpace, generateMipmaps: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false });

export function createCubeDraw({ name = '', size, fragmentShader, uniforms = {}, defines = {}, type, colorSpace }) {
  const target = cubeTarget(size, { type, colorSpace });
  const material = skyMaterial({ name, vertexShader: FACE_VERT, fragmentShader, uniforms: { ...uniforms, uFace: { value: new THREE.Matrix3() } }, defines, blending: THREE.NoBlending });
  const mesh = new THREE.Mesh(whole(), material);
  mesh.frustumCulled = false;
  const scene = new THREE.Scene();
  scene.add(mesh);
  const camera = new THREE.Camera();
  let gone = false;
  return {
    target,
    texture: target.texture,
    material,
    scene,
    camera,
    face(renderer, i, into = target) {
      if (gone || !renderer) return;
      keep(renderer, () => {
        material.uniforms.uFace.value.copy(FACES[i]);
        renderer.setRenderTarget(into, i);
        renderer.render(scene, camera);
      });
    },
    dispose() {
      gone = true;
      material.dispose();
      target.dispose();
    },
  };
}
