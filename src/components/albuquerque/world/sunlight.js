// Albuquerque's light from the sky and the sun's shadows (the high-definition
// audit's lane, docs/research/2026-12-13-high-definition-audit.md).
//
// The sky: the town's own dome (./sky.js, its variant without the sun's disc,
// whose light the sun already gives) baked into the environment every lit
// material reflects and takes its ambient from (lib/three/skyEnv), in place
// of a studio room's, and baked again as the hour turns: throttled to a
// step of the day and a wait between, at once after a jump to a time asked
// for. Under the horizon, the ground's colour, so the light from below is
// the sand's.
//
// The sun's shadows: High and Ultra only (lib/device's row: a 2,048 or
// 4,096 map), never by touch. One map that follows the view: a square in
// the sun's own frame, `span` metres from its middle each way, centred
// where the view meets the ground (never further than its reach), its
// centre snapped to a whole texel of the map in that frame, so the edges of
// the shadows stand still as the camera moves instead of crawling. Soft at
// the edge (PCF's five taps over a few texels). While they draw, the
// floor's baked sun shadows and the blobs under what moves stand down
// (scene.js asks `shadows`), so nothing is shadowed twice; on Mid and Low,
// or once shed, those are the shadows, as before.
//
// Shed before resolution: frames over SHED_MS on average across a couple of
// seconds stop the map being drawn and clear it (no material re-links), a
// step before the stage's own watch (30 ms over three seconds) takes
// sharpness. The stage's later step, which turns the renderer's shadow maps
// off, is followed the same way.
//
//   createSunlight({ renderer, scene, sun, sky, fit, coarse }) → {
//     shadows (whether real shadows are drawn now), cast(root, { receive }),
//     receive(root), light(L, tod, { jump }), follow(camera, groundY),
//     watch(ms), shed(), info(), dispose() }
//   shadowsFor(fit, coarse) → { size, span } | null, snapTo(v, texel),
//   texelOf(span, size), shadowFocus(camera, dir, groundY, reach): pure

import * as THREE from 'three';
import { createSkyEnv } from '../../../lib/three/skyEnv';

// metres each way from the map's middle, by its size: a 2,048 map's texel
// is 6 cm, a 4,096's 4.4 (the street at the car's feet is what's looked at)
export const SHADOW_SPAN = { 2048: 64, 4096: 90 };
// frames this long on average stop the shadows (the stage takes sharpness at 30)
export const SHED_MS = 26;
// the environment's light against the studio room's it replaced: the sky is
// dimmer than a room of softboxes, and this keeps the town's brightness
const ENV_GAIN = 1.9;

export function shadowsFor(fit, coarse) {
  if (coarse || !fit?.shadows || !(fit.shadowMap >= 2048)) return null;
  const size = fit.shadowMap >= 4096 ? 4096 : 2048;
  return { size, span: SHADOW_SPAN[size] };
}

export const snapTo = (v, texel) => Math.round(v / texel) * texel;
export const texelOf = (span, size) => (2 * span) / size;

// Where the shadows are wanted: where the view meets the ground, no further
// than `reach` along it; looking level or up, half the reach ahead.
export function shadowFocus(cam, dir, groundY, reach) {
  const flat = Math.hypot(dir.x, dir.z) || 1;
  let dist = reach / 2;
  if (dir.y < -1e-3) dist = Math.min(reach, ((cam.y - groundY) / -dir.y) * flat);
  return { x: cam.x + (dir.x / flat) * dist, z: cam.z + (dir.z / flat) * dist };
}

export function createSunlight({ renderer, scene, sun, sky, fit, coarse = false }) {
  const env = createSkyEnv(renderer, { size: fit.tier === 'low' ? 64 : 128, near: 1, far: 4000, step: 0.004, period: 1, minMs: 1500, big: 0.04 });
  const under = new THREE.Color();
  const plan = shadowsFor(fit, coarse);
  let on = Boolean(plan);
  const D = 260; // the sun's distance back from what it shadows: the tallest tower's shadow, end to end
  if (plan) {
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    sun.castShadow = true;
    sun.shadow.mapSize.set(plan.size, plan.size);
    const c = sun.shadow.camera;
    c.left = c.bottom = -plan.span;
    c.right = c.top = plan.span;
    c.near = 1;
    c.far = D * 2;
    c.updateProjectionMatrix();
    sun.shadow.bias = -0.0004;
    sun.shadow.normalBias = 0.035;
    sun.shadow.radius = plan.size >= 4096 ? 4 : 3;
  } else renderer.shadowMap.enabled = false;

  // the light's frame, as three turns its shadow camera (looking from the
  // light at its target, up the world's up)
  const frame = new THREE.Matrix4();
  const right = new THREE.Vector3();
  const up = new THREE.Vector3();
  const key = new THREE.Vector3(0, 1, 0);
  const look = new THREE.Vector3();
  const centre = new THREE.Vector3();
  const ZERO = new THREE.Vector3();
  const UP = new THREE.Vector3(0, 1, 0);

  const lit = (m) => m && !m.isMeshBasicMaterial && !m.isShaderMaterial && !m.isPointsMaterial && !m.isSpriteMaterial && !m.isLineBasicMaterial;
  const each = (root, fn) => root.traverse((o) => (o.isMesh || o.isInstancedMesh) && [].concat(o.material).every(lit) && fn(o));

  let acc = 0;
  let n = 0;
  const api = {
    get shadows() {
      return on && renderer.shadowMap.enabled;
    },
    // what stands and is opaque casts and takes the sun's shadow
    cast(root, { receive = true } = {}) {
      if (!plan) return;
      each(root, (o) => {
        if ([].concat(o.material).some((m) => m.transparent && !m.alphaTest)) return;
        o.castShadow = true;
        o.receiveShadow = receive;
      });
    },
    // a floor takes shadows and casts none
    receive(root) {
      if (!plan) return;
      each(root, (o) => {
        o.receiveShadow = true;
        o.castShadow = false;
      });
    },
    // the hour's light: the sky baked again when it's moved enough
    light(L, tod, { jump = false } = {}) {
      const now = performance.now();
      if (env.due(tod, now, { force: jump })) {
        under.copy(L.hemiGround).multiplyScalar(0.06 + 0.5 * L.day);
        scene.environment = env.bake(sky.envMaterial, { ground: under, value: tod, now });
      }
      scene.environmentIntensity = L.env * ENV_GAIN;
      key.copy(L.key);
    },
    // the map's square, fitted round the view and snapped to its texels
    follow(camera, groundY = 0) {
      if (!api.shadows) return;
      camera.getWorldDirection(look);
      const f = shadowFocus(camera.position, look, groundY, plan.span * 0.8);
      centre.set(f.x, groundY, f.z);
      frame.lookAt(key, ZERO, UP);
      right.setFromMatrixColumn(frame, 0);
      up.setFromMatrixColumn(frame, 1);
      const texel = texelOf(plan.span, plan.size);
      const u = snapTo(centre.dot(right), texel);
      const v = snapTo(centre.dot(up), texel);
      const w = centre.dot(key);
      centre.copy(right).multiplyScalar(u).addScaledVector(up, v).addScaledVector(key, w);
      sun.target.position.copy(centre);
      sun.position.copy(centre).addScaledVector(key, D);
    },
    // frames running long: the shadows go first
    watch(ms) {
      if (!on) return;
      acc += ms;
      n += 1;
      if (acc < 2000 || n < 8) return;
      const avg = acc / n;
      acc = 0;
      n = 0;
      if (avg >= SHED_MS) api.shed();
    },
    shed() {
      if (!on) return;
      on = false;
      renderer.shadowMap.autoUpdate = false;
      const map = sun.shadow.map;
      if (map) {
        const was = renderer.getRenderTarget();
        renderer.setRenderTarget(map);
        renderer.clear();
        renderer.setRenderTarget(was);
      }
    },
    info: () => ({ shadows: api.shadows, map: plan?.size ?? 0, span: plan?.span ?? 0 }),
    dispose() {
      env.dispose();
    },
  };
  return api;
}
