// The polished deck as a mirror: what stands on it and the lights over it,
// seen in it where they are. The scene is drawn once more each frame from
// the camera's reflection in the deck (the method of three's Reflector: the
// eye mirrored in the plane, the projection's near plane laid on the deck so
// nothing under it is drawn), into a target with its mips, and the deck's own
// material reads it in place of the room's cube wherever it looks up: through
// its Fresnel and at its roughness's mip, so a rough tile's reflection is a
// soft one and a grazing view's a strong one, as the cube's would be. Whoever
// walks is in it, and their blade.
//
// It is the deck's material that changes, not a sheet laid over it: its
// colour, normal, roughness and metal maps are as they were, and what its
// normal map tilts, the reflection bends by.
//
// It is taken only when it is seen and would differ (runtime/imperial/reflectorGuard.js, as the tour's own mirror
// floors are): never with the eye under the deck, nor looking up away from it, nor with no deck in the frustum,
// nor for a pass that draws the room in one material (its normals, its depth); and with the eye where it was,
// one draw in MIRROR.idle, so the holograms and the lamps still move in it while it stands still. Its target is
// the picture's at MIRROR.scale, held to MIRROR.max: a blurred, roughness-mipped reflection needs no more.
//
//   MIRROR: { scale: by level (the target's side against the picture's), every: by level (frames between takes),
//     max: [w, h] the target at most, idle: draws between takes while the eye stands still }
//   mirrorMatrix(camera, y, out?) → the virtual camera for a deck at height y (pure three maths; tested)
//   createFloorMirror({ y, level }) → {
//     teach(material)   the deck's material reads the mirror (once; after anything that rewrites its environment's read)
//     watch(mesh)       a deck mesh: the mirror is taken the first time one of them is drawn in a frame
//     hide(list)        what is not drawn in it besides the decks (nothing, as a rule)
//     target, dispose() }

import * as THREE from 'three';
import { surfaceLayer } from '../../../lib/three/light/surfaceLayer';
import { capSize, createPoseCache, isReflectorVisible } from '../../../runtime/imperial/reflectorGuard';

export const MIRROR = Object.freeze({
  scale: Object.freeze({ low: 0.25, mid: 0.35, high: 0.45, ultra: 0.5 }),
  every: Object.freeze({ low: 2, mid: 1, high: 1, ultra: 1 }),
  max: Object.freeze([960, 540]),
  idle: 4,
  lods: 5, // the mip a tile at full roughness reads (the target has more: it is never read past this)
  bend: 0.018, // how far a tilt of the normal map moves the reflection, in the picture's widths
});

const UP = new THREE.Vector3(0, 1, 0);
const _eye = new THREE.Vector3();
const _look = new THREE.Vector3();
const _rot = new THREE.Matrix4();
const _plane = new THREE.Plane();
const _clip = new THREE.Vector4();
const _q = new THREE.Vector4();
const _at = new THREE.Vector3();

// the camera's reflection in the plane y = `y`, looking where the camera's reflection looks, its near plane on the deck
export function mirrorCamera(camera, y, out = new THREE.PerspectiveCamera()) {
  _at.set(0, y, 0);
  _eye.setFromMatrixPosition(camera.matrixWorld);
  _rot.extractRotation(camera.matrixWorld);
  _look.set(0, 0, -1).applyMatrix4(_rot).add(_eye);
  // (a point's reflection in the deck: its height above it, below it)
  out.position.set(_eye.x, 2 * y - _eye.y, _eye.z);
  out.up.set(0, 1, 0).applyMatrix4(_rot).reflect(UP);
  out.lookAt(_look.x, 2 * y - _look.y, _look.z);
  out.far = camera.far;
  out.updateMatrixWorld();
  out.matrixWorldInverse.copy(out.matrixWorld).invert();
  out.projectionMatrix.copy(camera.projectionMatrix);
  // (the near plane laid on the deck: Lengyel's oblique projection, as three's Reflector has it)
  _plane.setFromNormalAndCoplanarPoint(UP, _at).applyMatrix4(out.matrixWorldInverse);
  _clip.set(_plane.normal.x, _plane.normal.y, _plane.normal.z, _plane.constant);
  const p = out.projectionMatrix.elements;
  _q.set((Math.sign(_clip.x) + p[8]) / p[0], (Math.sign(_clip.y) + p[9]) / p[5], -1, (1 + p[10]) / p[14]);
  _clip.multiplyScalar(2 / _clip.dot(_q));
  p[2] = _clip.x;
  p[6] = _clip.y;
  p[10] = _clip.z + 1 - 0.003;
  p[14] = _clip.w;
  return out;
}

const PARS = /* glsl */ `
#ifdef USE_ENVMAP
uniform sampler2D uMirror;
uniform float uMirrorOn;
uniform float uMirrorLods;
uniform float uMirrorBend;
varying vec4 vMirrorUv;
// the room's cube, but where a face looks up at the lights the deck's own mirror, at the roughness's mip
vec3 getIBLRadiance( in vec3 viewDir, in vec3 normal, in float roughness ) {
  vec3 env = getIBLRadianceEnv( viewDir, normal, roughness );
  vec3 n = inverseTransformDirection( normal, viewMatrix );
  float up = smoothstep( 0.6, 0.92, n.y );
  vec2 uv = vMirrorUv.xy / max( vMirrorUv.w, 1e-4 ) + n.xz * uMirrorBend;
  vec3 seen = textureLod( uMirror, uv, roughness * uMirrorLods ).rgb;
  float k = uMirrorOn * up * ( 1.0 - smoothstep( 0.55, 0.95, roughness ) );
  return mix( env, seen, k );
}
#endif
`;

export function createFloorMirror({ y = 0, level = 'high' } = {}) {
  const scale = MIRROR.scale[level] ?? MIRROR.scale.high;
  const every = MIRROR.every[level] ?? 1;
  const target = new THREE.WebGLRenderTarget(64, 64, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, depthBuffer: true });
  target.texture.name = 'deck-mirror';
  const eye = new THREE.PerspectiveCamera();
  const uniforms = { uMirror: { value: target.texture }, uMirrorMatrix: { value: new THREE.Matrix4() }, uMirrorOn: { value: 0 }, uMirrorLods: { value: MIRROR.lods }, uMirrorBend: { value: MIRROR.bend } };
  const decks = [];
  const hidden = [];
  const size = new THREE.Vector2();
  const pose = createPoseCache({ idleEvery: MIRROR.idle });
  let busy = false;
  let stamp = -1;
  let frames = 0;

  const take = (renderer, scene, camera) => {
    // (not from inside itself, not for a cube's face (the room's probe), nor for a pass in one material, and once a
    // frame however many decks are drawn)
    if (busy || camera === eye || camera.parent?.isCubeCamera || !camera.isPerspectiveCamera || scene.overrideMaterial) return;
    if (renderer.info.render.frame === stamp) return;
    stamp = renderer.info.render.frame;
    // (the deck in sight: the eye over it, looking down at some of it, a deck in the frustum)
    if (!isReflectorVisible(decks, camera, y)) return;
    if (frames++ % every) return;
    renderer.getDrawingBufferSize(size);
    const [cw, ch] = capSize(size.x * scale, size.y * scale, MIRROR.max);
    const w = Math.max(64, cw);
    const h = Math.max(64, ch);
    if (target.width !== w || target.height !== h) {
      target.setSize(w, h);
      pose.reset();
    }
    // (the eye where it was: the picture in hand holds, but for one draw in MIRROR.idle)
    if (!pose.due(camera)) return;
    mirrorCamera(camera, y, eye);
    uniforms.uMirrorMatrix.value.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(eye.projectionMatrix).multiply(eye.matrixWorldInverse);
    busy = true;
    const shown = [...decks, ...hidden].map((o) => o.visible);
    for (const o of [...decks, ...hidden]) o.visible = false;
    const was = renderer.getRenderTarget();
    const xr = renderer.xr.enabled;
    const auto = renderer.shadowMap.autoUpdate;
    const clear = renderer.autoClear;
    const sky = scene.background;
    renderer.xr.enabled = false;
    renderer.shadowMap.autoUpdate = false; // (the shadows as the frame has them: not taken again)
    renderer.autoClear = true;
    scene.background = null;
    try {
      renderer.setRenderTarget(target);
      renderer.state.buffers.depth.setMask(true);
      renderer.render(scene, eye);
    } finally {
      scene.background = sky;
      renderer.autoClear = clear;
      renderer.shadowMap.autoUpdate = auto;
      renderer.xr.enabled = xr;
      renderer.setRenderTarget(was);
      [...decks, ...hidden].forEach((o, i) => (o.visible = shown[i]));
      busy = false;
    }
    uniforms.uMirrorOn.value = 1;
    stamp = renderer.info.render.frame;
  };

  return {
    target,
    uniforms,
    teach(material) {
      if (!material || material.userData.deckMirror) return false;
      material.userData.deckMirror = true;
      surfaceLayer(material, 'deckMirror', (shader) => {
        Object.assign(shader.uniforms, uniforms);
        shader.vertexShader = shader.vertexShader
          .replace('#include <common>', '#include <common>\nuniform mat4 uMirrorMatrix;\nvarying vec4 vMirrorUv;')
          .replace('#include <project_vertex>', '#include <project_vertex>\nvMirrorUv = uMirrorMatrix * modelMatrix * vec4( transformed, 1.0 );');
        // (the environment's read, by its own name: whatever read it before, the room's box among them, is what the mirror falls back to)
        let f = shader.fragmentShader;
        if (!f.includes('vec3 getIBLRadiance(')) f = f.replace('#include <envmap_physical_pars_fragment>', THREE.ShaderChunk.envmap_physical_pars_fragment);
        if (f.includes('vec3 getIBLRadiance(')) shader.fragmentShader = f.replace('vec3 getIBLRadiance(', 'vec3 getIBLRadianceEnv(').replace('void main() {', `${PARS}\nvoid main() {`);
      });
      return true;
    },
    watch(mesh) {
      decks.push(mesh);
      const own = mesh.onBeforeRender;
      mesh.onBeforeRender = function (renderer, scene, camera, ...rest) {
        own?.call(this, renderer, scene, camera, ...rest);
        take(renderer, scene, camera);
      };
    },
    hide(list) {
      hidden.push(...list.filter(Boolean));
    },
    dispose() {
      uniforms.uMirrorOn.value = 0;
      target.dispose();
    },
  };
}
