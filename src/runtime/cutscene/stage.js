// The entry cutscene’s stage: what the worker draws each frame of act 2 with, on the OffscreenCanvas
// the page handed it (docs/architecture/cutscenes.md). Two things are drawn:
//   - the film, behind everything: each decoded frame copied out of its VideoFrame (copyTo, its
//     visible part, so the decoder’s padding is left out) into one buffer, sent up as one-channel
//     pictures (Y, U, V; NV12’s two, or RGBA for a frame in any other format) and turned to colour
//     in a small shader by the frame’s own matrix and range (./backdrop.js). Not a VideoFrameTexture:
//     a VideoFrame sent up from a worker waits on a busy main thread (phase 0: p95 19 → 283 ms),
//     and a copy does not. Not tone mapped, and covering the screen as `object-fit: cover` does;
//   - the visitor’s ship over it, in the camera’s own frame (lib/cutscene/shot.js’s shipInCamera),
//     lit by the clip’s light and tone mapping, its paint reflecting the clip’s sky, with a soft
//     shadow on the ground under it when a clip gives the ground and the ship is within CONTACT of it.
//     The shadow is as long and wide as the hull that shows, measured at the first draw after
//     setShip: the worker draws nothing till the hull is settled, its model on or not to come.
// The film is cropped to the screen’s shape (backdrop.js’s cover) and the camera’s lens narrowed by
// the same share of it (coverFov), so the ship stays where the film’s camera put it. The renderer’s
// pixel ratio is the page’s, by the device’s tier: the stage never watches its own frame times.
// The world’s own frame (y up, metres) is `world`, a group the camera’s inverse carries: the sun,
// the shadow and whatever trails behind the ship in the world (its plumes) hang there.
//
// Exports:
//   CONTACT = 6 (m)
//   createStage(canvas, { ratio, tier, onLost }) → stage
//     the renderer lib/three/renderer.js’s createRenderer makes; tier: the device’s ('low' | 'mid' |
//     'high'), whose budget says whether it antialiases; onLost(): the drawing context was lost
//   stage.world: the group in the world’s frame; stage.camera: the camera, at the origin
//   stage.setSize(width, height, ratio)
//   stage.setLight(light, sky) → Promise
//     light: a clip index’s { sun: { dir, colour, intensity }, ambient: { colour, intensity },
//     toneMapping, exposure } (dir from the ground to the sun; colours '#rrggbb'); sky: an
//     ImageBitmap, a cube’s six faces in a row (+x −x +y −y +z −z), its reflections; each sky is
//     made into an environment once, so setting one again costs nothing
//   stage.setShip(group, tick?) the ship, posed at each draw; tick(camera, px) after it is posed and
//     before it is drawn (its plumes’ step; px: the drawing’s height in pixels); its size for the
//     shadow taken at the next draw
//   stage.prepare(root = everything) → Promise: root’s pictures sent and its shaders made, in this light
//   stage.draw(frame, pose, fade, burn) → Promise, once it is drawn
//     frame: a VideoFrame, closed once copied; null draws the last one again
//     pose: { position, quaternion } (shipInCamera), camera: { at, look, fov } (cameraAt), and
//     ground: the world’s y under the ship, or null; fade: the ship 1 … 0 (shipFade); burn: 0 … 1
//     (burnAt), not drawn yet: no clip of the dive burns, and the crash’s fire is the universe’s
//     crashBits.js, for the crash’s own clips
//   stage.dispose()

import * as THREE from 'three';
import { BUDGETS } from '../../lib/device';
import { createRenderer, precompile, uploadTextures } from '../../lib/three/renderer';
import { cover, coverFov, yuvToRgb } from './backdrop';

export const CONTACT = 6;

// the formats the shader reads (anything else is turned to RGBA by copyTo)
const MODE = { I420: 0, NV12: 1, RGBA: 2 };

const BACKDROP_VERT = /* glsl */ `
uniform vec2 uCover;
varying vec2 vUv;
void main() {
  // (a frame’s rows run from its top, the quad’s uv from its foot)
  vUv = vec2(0.5) + (vec2(uv.x, 1.0 - uv.y) - vec2(0.5)) * uCover;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}`;

const BACKDROP_FRAG = /* glsl */ `
uniform sampler2D uY;
uniform sampler2D uU;
uniform sampler2D uV;
uniform int uMode;
uniform mat3 uRgb;
uniform vec3 uOffset;
uniform vec3 uScale;
uniform float uOpacity;
varying vec2 vUv;
void main() {
  vec3 colour;
  if (uMode == 2) colour = texture2D(uY, vUv).rgb;
  else {
    vec2 c = uMode == 1 ? texture2D(uU, vUv).rg : vec2(texture2D(uU, vUv).r, texture2D(uV, vUv).r);
    colour = uRgb * ((vec3(texture2D(uY, vUv).r, c) - uOffset) * uScale);
  }
  // (the film’s own sRGB values, as they are: no tone mapping and no encoding)
  gl_FragColor = vec4(clamp(colour, 0.0, 1.0), uOpacity);
}`;

const SHADOW_VERT = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

const SHADOW_FRAG = /* glsl */ `
uniform float uOpacity;
varying vec2 vUv;
void main() {
  float k = 1.0 - smoothstep(0.0, 1.0, length(vUv * 2.0 - 1.0));
  gl_FragColor = vec4(0.0, 0.0, 0.0, uOpacity * k * k);
}`;

const UP = new THREE.Vector3(0, 1, 0);
const clamp01 = (k) => Math.min(1, Math.max(0, k));

export function createStage(canvas, { ratio = 1, tier = 'high', onLost } = {}) {
  const gl = createRenderer(canvas, { antialias: BUDGETS[tier]?.antialias ?? true, ratio, toneMapping: THREE.NeutralToneMapping, onLost });
  const { renderer } = gl;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(50, 16 / 9, 0.05, 3000);
  const world = new THREE.Group();
  world.name = 'world';
  scene.add(world);

  // the film, and the same again over the ship as it fades (the ship blended into what is behind it)
  const uniforms = {
    uY: { value: null },
    uU: { value: null },
    uV: { value: null },
    uMode: { value: MODE.I420 },
    uRgb: { value: new THREE.Matrix3() },
    uOffset: { value: new THREE.Vector3() },
    uScale: { value: new THREE.Vector3(1, 1, 1) },
    uCover: { value: new THREE.Vector2(1, 1) },
  };
  const backdropMaterial = (opacity, transparent) =>
    new THREE.ShaderMaterial({ vertexShader: BACKDROP_VERT, fragmentShader: BACKDROP_FRAG, uniforms: { ...uniforms, uOpacity: { value: opacity } }, depthTest: false, depthWrite: false, toneMapped: false, transparent });
  const quad = new THREE.PlaneGeometry(2, 2);
  const backdrop = new THREE.Mesh(quad, backdropMaterial(1, false));
  const veil = new THREE.Mesh(quad, backdropMaterial(0, true));
  for (const [mesh, order] of [[backdrop, -1e6], [veil, 1e6]]) {
    mesh.frustumCulled = false;
    mesh.renderOrder = order;
    mesh.visible = false;
    scene.add(mesh);
  }

  const sun = new THREE.DirectionalLight(0xffffff, 0);
  const sunDir = new THREE.Vector3(0, 1, 0);
  world.add(sun, sun.target);
  const ambient = new THREE.AmbientLight(0xffffff, 0);
  scene.add(ambient);
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envs = new Map();

  // the contact shadow: a soft dark oval on the ground, along the ship
  const shadow = new THREE.Group();
  const shadowMaterial = new THREE.ShaderMaterial({ vertexShader: SHADOW_VERT, fragmentShader: SHADOW_FRAG, uniforms: { uOpacity: { value: 0 } }, transparent: true, depthWrite: false, toneMapped: false });
  const blot = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), shadowMaterial);
  blot.rotation.x = -Math.PI / 2;
  blot.renderOrder = -1; // (under whatever else is see-through: it is on the ground)
  shadow.add(blot);
  shadow.visible = false;
  world.add(shadow);

  let ship = null;
  let tick = null;
  let sized = false;
  const shipSize = new THREE.Vector3(1, 1, 1);
  const box = new THREE.Box3();
  const part = new THREE.Box3();
  const size = { w: 1, h: 1 };
  const film = { width: 16, height: 9 };
  let buffer = null;
  let shown = false; // (a frame has been sent up: there is a backdrop to draw)
  let disposed = false;

  const camQ = new THREE.Quaternion();
  const invQ = new THREE.Quaternion();
  const shipQ = new THREE.Quaternion();
  const m4 = new THREE.Matrix4();
  const at = new THREE.Vector3();
  const look = new THREE.Vector3();
  const shipAt = new THREE.Vector3();
  const nose = new THREE.Vector3();

  // a plane of the copied frame sent up as its own picture, the one already made if it fits
  function plane(name, offset, w, h, format, channels) {
    const data = buffer.subarray(offset, offset + w * h * channels);
    let t = uniforms[name].value;
    if (!t || t.image.width !== w || t.image.height !== h || t.format !== format) {
      t?.dispose();
      t = new THREE.DataTexture(data, w, h, format, THREE.UnsignedByteType);
      t.minFilter = t.magFilter = THREE.LinearFilter;
      t.generateMipmaps = false;
      t.unpackAlignment = 1;
      t.colorSpace = THREE.NoColorSpace;
      uniforms[name].value = t;
    } else t.image.data = data;
    t.needsUpdate = true;
  }

  async function take(frame) {
    try {
      const rect = frame.visibleRect;
      const mode = MODE[frame.format] ?? MODE.RGBA;
      const options = mode === MODE.RGBA ? { rect, format: 'RGBA' } : { rect };
      const bytes = frame.allocationSize(options);
      if (!buffer || buffer.byteLength < bytes) buffer = new Uint8Array(bytes);
      const layout = await frame.copyTo(buffer, options);
      if (disposed) return;
      const { width: w, height: h } = rect;
      const [cw, ch] = [Math.ceil(w / 2), Math.ceil(h / 2)];
      if (mode === MODE.RGBA) plane('uY', layout[0].offset, w, h, THREE.RGBAFormat, 4);
      else {
        plane('uY', layout[0].offset, w, h, THREE.RedFormat, 1);
        if (mode === MODE.NV12) plane('uU', layout[1].offset, cw, ch, THREE.RGFormat, 2);
        else {
          plane('uU', layout[1].offset, cw, ch, THREE.RedFormat, 1);
          plane('uV', layout[2].offset, cw, ch, THREE.RedFormat, 1);
        }
        const { rows, offset, scale } = yuvToRgb(frame.colorSpace);
        uniforms.uRgb.value.set(...rows.flat());
        uniforms.uOffset.value.fromArray(offset);
        uniforms.uScale.value.fromArray(scale);
      }
      uniforms.uMode.value = mode;
      film.width = w;
      film.height = h;
      shown = true;
    } finally {
      frame.close();
    }
  }

  async function environmentOf(sky) {
    let env = envs.get(sky);
    if (!env) {
      const side = sky.height;
      const faces = await Promise.all([0, 1, 2, 3, 4, 5].map((i) => createImageBitmap(sky, i * side, 0, side, side)));
      const cube = new THREE.CubeTexture(faces);
      cube.colorSpace = THREE.SRGBColorSpace;
      cube.needsUpdate = true;
      env = pmrem.fromCubemap(cube);
      cube.dispose();
      for (const f of faces) f.close();
      envs.set(sky, env);
    }
    return env.texture;
  }

  // the hull’s size in its own frame, for its shadow: what shows of it (not the stand-in its model
  // has hidden, which stays in the tree), and not its plumes or glow, which are see-through
  function measure() {
    sized = true;
    ship.position.set(0, 0, 0);
    ship.quaternion.identity();
    ship.updateMatrixWorld(true);
    box.makeEmpty();
    ship.traverseVisible((o) => {
      if (!o.isMesh || !o.geometry?.attributes?.position || [o.material].flat().some((m) => m?.transparent)) return;
      if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
      box.union(part.copy(o.geometry.boundingBox).applyMatrix4(o.matrixWorld));
    });
    if (box.isEmpty()) shipSize.set(1, 1, 1);
    else box.getSize(shipSize);
  }

  // the camera’s place in the world, the world carried by its inverse, and the ship in the camera’s frame
  function place(pose, fade) {
    at.fromArray(pose.camera.at);
    look.fromArray(pose.camera.look);
    camQ.setFromRotationMatrix(m4.lookAt(at, look, UP));
    invQ.copy(camQ).invert();
    world.quaternion.copy(invQ);
    world.position.copy(at).negate().applyQuaternion(invQ);
    scene.environmentRotation.setFromQuaternion(invQ);

    // (the film cropped to the screen’s shape, and the lens narrowed to the part of it shown)
    const [sx, sy] = cover(film, { width: size.w, height: size.h });
    uniforms.uCover.value.set(sx, sy);
    camera.fov = coverFov(pose.camera.fov, sy);
    camera.aspect = size.w / size.h;
    camera.updateProjectionMatrix();

    shipAt.fromArray(pose.position).applyQuaternion(camQ).add(at); // (in the world)
    shipQ.fromArray(pose.quaternion);
    if (ship && !sized) measure();
    if (ship) {
      ship.position.fromArray(pose.position);
      ship.quaternion.copy(shipQ);
      ship.visible = fade > 0;
    }
    sun.position.copy(shipAt).addScaledVector(sunDir, 50);
    sun.target.position.copy(shipAt);

    const k = pose.ground == null || !ship || fade <= 0 ? 0 : clamp01(1 - (shipAt.y - pose.ground) / CONTACT);
    shadow.visible = k > 0;
    if (k > 0) {
      nose.set(0, 0, -1).applyQuaternion(shipQ).applyQuaternion(camQ);
      shadow.position.set(shipAt.x, pose.ground + 0.02, shipAt.z);
      shadow.rotation.y = Math.atan2(-nose.x, -nose.z);
      // (wider and fainter as the ship rises off it)
      const spread = 1 + 0.4 * (1 - k);
      blot.scale.set(shipSize.x * 0.9 * spread, shipSize.z * spread, 1);
      shadowMaterial.uniforms.uOpacity.value = 0.55 * k * k;
    }

    veil.visible = fade > 0 && fade < 1;
    veil.material.uniforms.uOpacity.value = 1 - fade;
  }

  return {
    world,
    camera,
    setSize(w, h, nextRatio) {
      size.w = Math.max(1, w);
      size.h = Math.max(1, h);
      gl.setSize(size.w, size.h);
      if (nextRatio) gl.setRatio(nextRatio);
    },
    async setLight(light, sky) {
      sun.color.set(light?.sun?.colour ?? '#ffffff');
      sun.intensity = light?.sun?.intensity ?? 0;
      sunDir.fromArray(light?.sun?.dir ?? [0, 1, 0]).normalize();
      ambient.color.set(light?.ambient?.colour ?? '#ffffff');
      ambient.intensity = light?.ambient?.intensity ?? 0;
      renderer.toneMapping = Number.isInteger(light?.toneMapping) ? light.toneMapping : THREE.NeutralToneMapping;
      renderer.toneMappingExposure = light?.exposure ?? 1;
      scene.environment = sky ? await environmentOf(sky) : null;
    },
    setShip(group, nextTick = null) {
      if (ship) scene.remove(ship);
      ship = group;
      tick = nextTick;
      sized = false;
      if (!ship) return;
      ship.position.set(0, 0, 0);
      ship.quaternion.identity();
      scene.add(ship);
    },
    prepare(root = scene) {
      uploadTextures(renderer, root);
      return precompile(renderer, root, camera, scene);
    },
    async draw(frame, pose, fade = 1, burn = 0) {
      void burn; // (taken, and not drawn yet: see the header)
      if (frame) await take(frame);
      if (!shown || disposed || gl.lost) return;
      backdrop.visible = true;
      place(pose, fade);
      scene.updateMatrixWorld();
      camera.updateMatrixWorld();
      tick?.(camera, size.h * gl.ratio);
      renderer.render(scene, camera);
    },
    dispose() {
      disposed = true;
      for (const name of ['uY', 'uU', 'uV']) uniforms[name].value?.dispose();
      backdrop.material.dispose();
      veil.material.dispose();
      quad.dispose();
      blot.geometry.dispose();
      shadowMaterial.dispose();
      for (const env of envs.values()) env.dispose();
      envs.clear();
      pmrem.dispose();
      gl.dispose();
    },
  };
}
