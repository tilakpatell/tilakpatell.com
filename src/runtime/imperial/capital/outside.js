// The flown hull seen from its own stations: the one scene the helm's view, a battery's and the
// fighter's all look into, so what one station does is there from the others. The hull is the
// fleet's own model at its true 1,600 m, lit as ./exterior.js lights it (the hull lane's look:
// lib/three/imperial.js); it sits at the watch's pose in space, under a sun that stays where it is
// as the ship turns, so its own shadow moves down its decks as the helm comes round.
//
//   buildOutside({ renderer, watch }) → Promise<{
//     scene, hull (the ship's frame: add what rides the ship), sun,
//     sync()        the hull at the watch's pose, the sun's shadow kept on it
//     draw(camera)  the frame, through the bloom and the film
//     dispose() }>
//   skyStars(count, seed) → Float32Array [x, y, z, light] × count   pure: the directions and the
//     light of a sky's stars (few bright, many faint)

import * as T from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { device } from '../../../lib/device';
import { BLOOM } from '../../../lib/three/bloom';
import { HouseBloomPass } from '../../../lib/three/bloomPass';
import { cloneScene, loadGLTF } from '../../../lib/three/gltfCache';
import { imperialHull, lightImperial } from '../../../lib/three/imperial';

// the sun's shadow map by detail level: the same shadow, coarser where the chip is small
export const SHADOW_SIDE = Object.freeze({ low: 1024, mid: 2048, high: 4096, ultra: 4096 });
// how far the hull turns before its shadow is drawn again (radians): under a texel at the bow
export const SHADOW_TURN = 0.002;

function mulberry(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function skyStars(count, seed = 7) {
  const rand = mulberry(seed);
  const out = new Float32Array(count * 4);
  for (let i = 0; i < count; i++) {
    const z = rand() * 2 - 1, a = rand() * Math.PI * 2, r = Math.sqrt(1 - z * z);
    // (as many stars again for each magnitude fainter: a power law, the brightest a handful)
    const light = 0.02 * (1 - rand()) ** -0.85;
    out.set([r * Math.cos(a), z, r * Math.sin(a), Math.min(light, 9)], i * 4);
  }
  return out;
}

function sky(count) {
  const stars = skyStars(count);
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(count * 3, 3));
  g.setAttribute('light', new T.Float32BufferAttribute(count, 1));
  for (let i = 0; i < count; i++) {
    g.attributes.position.setXYZ(i, stars[i * 4], stars[i * 4 + 1], stars[i * 4 + 2]);
    g.attributes.light.setX(i, stars[i * 4 + 3]);
  }
  const m = new T.ShaderMaterial({
    uniforms: { ratio: { value: 1 } },
    // (drawn first, with the opaque things, so whatever is nearer covers them: a desk, the hull)
    depthWrite: false, depthTest: false, transparent: false, blending: T.AdditiveBlending,
    // a star is a point: its light spread over a sprite a few pixels wide, never a disc
    vertexShader: `attribute float light; uniform float ratio; varying float vLight;
      void main() { vLight = light; gl_PointSize = 3.2 * ratio;
        vec4 p = viewMatrix * vec4(position, 0.0); gl_Position = projectionMatrix * vec4(p.xyz, 1.0); gl_Position.z = gl_Position.w; }`,
    fragmentShader: `varying float vLight;
      void main() { vec2 d = gl_PointCoord - 0.5; float r2 = dot(d, d) * 4.0;
        gl_FragColor = vec4(vec3(0.86, 0.92, 1.0) * vLight * (exp(-25.0 * r2) + 0.13 * exp(-5.5 * r2)), 1.0); }`,
  });
  const points = new T.Points(g, m);
  points.frustumCulled = false;
  points.renderOrder = -999;
  return points;
}

export async function buildOutside({ renderer, watch }) {
  const level = device().detail;
  const file = await loadGLTF(imperialHull('destroyer').url);
  if (!file) throw new Error('Could not load the Imperial hull');
  const scene = new T.Scene();
  scene.background = new T.Color(0x000000);
  const hull = new T.Group();
  hull.rotation.order = 'YXZ';
  const model = cloneScene(file);
  model.traverse((o) => {
    if (!o.isMesh || o.material.emissiveIntensity > 1) return;
    o.castShadow = o.receiveShadow = true;
  });
  lightImperial('destroyer', model, { studio: true });
  hull.add(model);
  const stars = sky(level === 'low' ? 2500 : 6000);
  // the lamps ./exterior.js lights the hull by, kept in space: the ship turns under them
  const rig = new T.Group();
  const sun = new T.DirectionalLight(0xfff5e8, 5.15);
  sun.position.set(830, 1020, -1190);
  sun.castShadow = true;
  Object.assign(sun.shadow.camera, { left: -1000, right: 1000, top: 1000, bottom: -1000, near: 400, far: 3400 });
  sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.mapSize.setScalar(Math.min(renderer.capabilities.maxTextureSize, SHADOW_SIDE[level] ?? 2048));
  // (a texel of the map is half a metre to two metres of deck: the bias is a texel and a bit, so a
  // coarser map does not stripe the plating)
  sun.shadow.normalBias = (2000 / sun.shadow.mapSize.x) * 1.3;
  sun.shadow.bias = -0.000095;
  sun.shadow.autoUpdate = false;
  sun.shadow.needsUpdate = true;
  const rim = new T.DirectionalLight(0x9ccfff, 1.52);
  rim.position.set(560, 360, 1490);
  const bounce = new T.DirectionalLight(0x98c7ff, 0.64);
  bounce.position.set(-300, -350, 840);
  rig.add(sun, sun.target, rim, rim.target, bounce, bounce.target, new T.HemisphereLight(0xc4d7ff, 0x6689c3, 0.49));
  scene.add(hull, rig, stars);

  const shadows = renderer.shadowMap;
  const original = { enabled: shadows.enabled, type: shadows.type };
  const target = new T.WebGLRenderTarget(1, 1, { type: T.HalfFloatType, samples: Math.min(4, renderer.capabilities.maxSamples ?? 0) });
  const composer = new EffectComposer(renderer, target);
  const pass = new RenderPass(scene, new T.PerspectiveCamera());
  const bloom = new HouseBloomPass(new T.Vector2(256, 256), BLOOM.strength, BLOOM.radius, BLOOM.threshold);
  const output = new OutputPass();
  composer.addPass(pass);
  composer.addPass(bloom);
  composer.addPass(output);
  const size = new T.Vector2();
  let w = 0, h = 0, drawnYaw = NaN, drawnPitch = NaN;

  return {
    scene, hull, sun,
    sync() {
      const { at, yaw, pitch } = watch.pose;
      hull.position.set(at[0], at[1], at[2]);
      hull.rotation.set(pitch, -yaw, 0);
      rig.position.copy(hull.position);
      if (!(Math.abs(yaw - drawnYaw) < SHADOW_TURN && Math.abs(pitch - drawnPitch) < SHADOW_TURN)) {
        drawnYaw = yaw;
        drawnPitch = pitch;
        sun.shadow.needsUpdate = true;
      }
    },
    // (something small moving by the hull, the fighter leaving its bay: its shadow is owed too)
    shade() { sun.shadow.needsUpdate = true; },
    draw(camera) {
      shadows.enabled = true;
      shadows.type = T.PCFShadowMap;
      renderer.toneMapping = T.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1;
      renderer.getDrawingBufferSize(size);
      if (size.x !== w || size.y !== h) {
        w = size.x;
        h = size.y;
        composer.setPixelRatio(1);
        composer.setSize(w, h);
      }
      stars.material.uniforms.ratio.value = Math.max(1, h / 720);
      pass.camera = camera;
      composer.render();
    },
    dispose() {
      Object.assign(shadows, original);
      sun.shadow.dispose();
      stars.geometry.dispose();
      stars.material.dispose();
      bloom.dispose();
      output.dispose();
      composer.dispose();
      target.dispose();
    },
  };
}
