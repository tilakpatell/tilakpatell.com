// The flight's light (the high-definition audit's lane,
// docs/research/2026-12-13-high-definition-audit.md): the meter that keeps
// snow from clipping, the sun's shadows round the ship, and the sky as the
// light. The numbers are ./lightRules.js's; the ground's own shade from the
// sun is baked in the terrain worker (./horizon.js) and drawn by
// ./flightShade.js.
//
// The meter, on every tier (it costs nothing): the exposure the house look
// set, lowered where the ground is bright enough to clip (lightRules.js's
// exposureFor). Dark ground keeps the exposure it had.
//
// The rest on High and Ultra only, never by touch (the device's row:
// lightRules.js's shadowPlan); Mid and Low are drawn as they were.
//
// The sun's shadows: one map, a square `span` metres each way in the sun's
// own frame, centred a little ahead of the ship (the ship's shadow lands
// where the ship is in that frame, however high it flies), snapped to a
// whole texel so the shadows' edges stand still as it moves, and reaching
// down the sun's ray as far as the ground under the ship (shadowReach). The
// ship, the planet's landmarks, its wonders and the ground's clutter cast;
// the ground takes it, fading out over the square's last 8%. The ground does
// not cast: its shade from the sun is the worker's bake, over kilometres.
//
// The sky: the planet's own dome (a generated planet's sky without its
// sun's disc, ./sky.js's envMaterial; the fifty's gradient, ./dome.js)
// baked into the environment every lit material reflects and takes its
// ambient from (lib/three/skyEnv), in place of the sky light: its strength
// is measured off the dome (16 × 16 pixels looking straight up, read back
// once a bake) so a face turned up takes what the sky light gave it, up to
// a gain of 2; past that (a near-black dome, Mustafar's) the sky light
// keeps the rest (lightRules.js's envShare), and under the horizon the bake's ground is the sky
// light's ground colour. The sky is baked once, and again when its colours
// change: an occurrence tints it, or a generated planet's day turns it
// (`relight`, as ./module.js asks the sky again); checked once a second,
// at most once every three.
//
// Shed before sharpness: a ladder (lib/three/stageLadder's watchdog, two
// rungs) stops the shadow map being drawn and clears it when the frames
// run long, before the runtime's pace (which takes sharpness) would, and
// draws it again after clean windows; the pace's own first step holds it
// off as well. No material re-links either way.
//
//   createFlightLight({ renderer, view, plan, tier }) → {
//     on (whether High's light is here), cast(root), receive(root), teach(material),
//     relight() (the hour has moved: the shadow map's frame to the sun, the sky light's share kept),
//     follow(ship, dt, ground) (`ground`: the height under the ship), level(n), info(),
//     pin(on) (the checks: the shadows drawn whatever the frames, software GL being slow), dispose() }
//   meterOf({ renderer, view, palette }) → the exposure it set

import * as THREE from 'three';
import { heroSphere } from '../../../lib/three/light/heroShadow';
import { createSkyEnv } from '../../../lib/three/skyEnv';
import { createLadder } from '../../../lib/three/stageLadder';
import { albedoOf, envShare, exposureFor, faceLight, lumaOf, shadowReach, snapTo, texelOf, skyOf, zenithMean } from './lightRules';
import { teachShade } from './flightShade';
import { device } from '../../../lib/device';

// (what the device says of itself: a software renderer's floor, lightRules' skyOf)
const deviceWhy = () => {
  try {
    return device()?.why ?? [];
  } catch {
    return [];
  }
};

const lum = (c) => lumaOf([c.r, c.g, c.b]);
// the measure of the dome: pixels a side, and the lens's half-width (75° from the zenith)
const MEASURE = { size: 16, fov: 150 };
// metres the light stands back from the ship along its ray: over the tallest thing near it
const BACK = 600;

export function meterOf({ renderer, view, palette }) {
  const sunEl = Math.asin(Math.max(-1, Math.min(1, view.sunDir.y)));
  const light = faceLight({ sun: lum(view.sun.color) * view.sun.intensity, sunEl, sky: lum(view.hemi.color) * view.hemi.intensity });
  renderer.toneMappingExposure = exposureFor({ base: renderer.toneMappingExposure, albedo: albedoOf(palette), light });
  return renderer.toneMappingExposure;
}

// the dome's light on a face turned up: its material drawn round a lens looking straight up
function measureSky(renderer, material) {
  const target = new THREE.WebGLRenderTarget(MEASURE.size, MEASURE.size, { type: THREE.UnsignedByteType, depthBuffer: false });
  const scene = new THREE.Scene();
  const geo = new THREE.SphereGeometry(10, 32, 16);
  const dome = new THREE.Mesh(geo, material);
  dome.frustumCulled = false;
  scene.add(dome);
  const camera = new THREE.PerspectiveCamera(MEASURE.fov, 1, 0.1, 100);
  camera.up.set(0, 0, 1);
  camera.lookAt(0, 1, 0);
  const px = new Uint8Array(MEASURE.size * MEASURE.size * 4);
  const was = renderer.getRenderTarget();
  try {
    renderer.setRenderTarget(target);
    renderer.render(scene, camera);
    renderer.readRenderTargetPixels(target, 0, 0, MEASURE.size, MEASURE.size, px);
  } finally {
    renderer.setRenderTarget(was);
    target.dispose();
    geo.dispose();
  }
  return zenithMean(px, MEASURE.size, Math.tan(((MEASURE.fov / 2) * Math.PI) / 180));
}

// The sky as the scene's light: the dome baked into a cube (lib/three/skyEnv) at the size and pace
// `skyPlan` gives the level, its share of the sky light taken from the hemisphere's, rebaked as the
// dome's colours move. Every level and touch screen wears it, whether or not the sun casts shadows.
//   skyLight({ renderer, view, plan: { size, minMs } }) → { follow(dt), relight(), info(), dispose() }
export function skyLight({ renderer, view, plan }) {
  const { scene, hemi } = view;
  const env = createSkyEnv(renderer, { size: plan.size, near: 1, far: 4000, step: 0.01, minMs: plan.minMs });
  let hemiI = hemi.intensity;
  let hemiUp = lum(hemi.color) * hemiI;
  let kept = 1; // the share of the sky light the last bake left it
  const under = new THREE.Color();
  const tintOf = () => {
    const u = view.envSky?.uniforms;
    return u?.uLow && u?.uHigh ? lum(u.uLow.value) + 2 * lum(u.uHigh.value) : 0;
  };
  let envOn = false;
  const previous = { texture: scene.environment, intensity: scene.environmentIntensity };
  const restore = () => {
    if (!envOn) return;
    scene.environment = previous.texture;
    scene.environmentIntensity = previous.intensity;
    hemi.intensity = hemiI;
    kept = 1;
    envOn = false;
  };
  const bake = (force = false) => {
    const now = performance.now();
    const value = tintOf();
    if (!view.envSky) return restore();
    if (!env.due(value, now, { force: force || !envOn })) return;
    try {
      const skyUp = lumaOf(measureSky(renderer, view.envSky));
      const { gain, rest } = envShare({ hemiUp, skyUp });
      if (!(gain > 0)) return restore();
      under.copy(hemi.groundColor).multiplyScalar(((1 - rest) * hemiI) / Math.PI / gain);
      scene.environment = env.bake(view.envSky, { ground: under, value, now });
      scene.environmentIntensity = gain;
      hemi.intensity = hemiI * rest;
      kept = rest;
      envOn = true;
    } catch {
      // A failed read must not leave the earlier sky lighting the ship.
      restore();
    }
  };
  bake(true);
  let since = 0;
  return {
    follow(dt) {
      since += dt;
      if (since >= 1) {
        since = 0;
        bake();
      }
    },
    relight() {
      hemiI = hemi.intensity;
      hemiUp = lum(hemi.color) * hemiI;
      if (envOn) hemi.intensity = hemiI * kept;
    },
    info: () => ({ env: envOn, gain: scene.environmentIntensity, size: plan.size }),
    dispose() {
      restore();
      env.dispose();
    },
  };
}

export function createFlightLight({ renderer, view, plan, tier, sky: skyAt = null }) {
  const on = Boolean(plan);
  const nothing = () => {};
  // (the sky's plan: as given, else the level's own)
  const sky = skyLight({ renderer, view, plan: skyAt ?? skyOf(tier, deviceWhy()) });
  if (!on) return { on, cast: nothing, receive: nothing, teach: nothing, follow: (ship, dt) => sky.follow(dt), relight: () => sky.relight(), level: nothing, pin: nothing, info: () => ({ shadows: false, ...sky.info() }), dispose: () => sky.dispose() };
  const { sun } = view;

  // ── the sun's shadows ──
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.shadowMap.autoUpdate = true;
  sun.castShadow = true;
  sun.shadow.mapSize.set(plan.size, plan.size);
  const cam = sun.shadow.camera;
  cam.left = cam.bottom = -plan.span;
  cam.right = cam.top = plan.span;
  cam.near = 1;
  cam.far = BACK + shadowReach({ up: 0, sinEl: 1 });
  cam.updateProjectionMatrix();
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.05;
  sun.shadow.radius = plan.size >= 4096 ? 4 : 3;
  // the light's own frame, by the way to the sun (again as the day turns it: relight)
  const key = new THREE.Vector3(), right = new THREE.Vector3(), up = new THREE.Vector3();
  const lastSun = new THREE.Vector3();
  const frame = new THREE.Matrix4(), ORIGIN = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
  const aim = () => {
    lastSun.copy(view.sunDir);
    key.copy(view.sunDir).normalize();
    frame.lookAt(key, ORIGIN, UP);
    right.setFromMatrixColumn(frame, 0);
    up.setFromMatrixColumn(frame, 1);
  };
  aim();
  const centre = new THREE.Vector3();
  let large = null;
  let drawn = true;
  const ladder = createLadder({ rungs: [{ name: 'full', shadows: true }, { name: 'shadows', shadows: false }], slow: 20, room: 15 });
  const draw = (yes) => {
    if (yes === drawn) return;
    drawn = yes;
    renderer.shadowMap.autoUpdate = yes;
    // (shed: the map cleared to far, so everything reads as lit; no material re-links)
    const map = sun.shadow.map;
    if (!yes && map) {
      const was = renderer.getRenderTarget();
      renderer.setRenderTarget(map);
      renderer.clear();
      renderer.setRenderTarget(was);
    }
  };

  const taught = new WeakSet();
  const teach = (m, opts) => {
    if (!m || taught.has(m)) return;
    taught.add(m);
    teachShade(m, opts);
  };
  const lit = (m) => m && !m.isShaderMaterial && !m.isMeshBasicMaterial && !m.isPointsMaterial && !m.isSpriteMaterial && !m.isLineBasicMaterial && !(m.transparent && !m.alphaTest);
  const each = (root, fn) => root?.traverse((o) => (o.isMesh || o.isInstancedMesh) && [].concat(o.material).every(lit) && fn(o));

  // ── the sky ── (its own part, skyLight: baked on every level, shadows or none)

  let level = 0;
  let pinned = false;
  const casting = new WeakSet();
  let casters = 0;
  return {
    on,
    // what stands casts the sun's shadow, and takes it, faded at the square's edge
    cast(root) {
      each(root, (o) => {
        if (casting.has(o)) return;
        casting.add(o);
        o.castShadow = true;
        o.receiveShadow = true;
        [].concat(o.material).forEach((m) => teach(m));
        casters++;
      });
      // Measure the visible hull in its own frame as it arrives. Its bounds
      // stay stable as it banks. A held carrier has a separate scene root.
      if (root === view.ship || root?.name === 'flight-carrier') {
        const bounds = heroSphere(root, { at: new THREE.Vector3() }, (o) => o.castShadow);
        if (bounds.reach > plan.span * 0.45) large = { root, ...bounds };
        else if (large?.root === root) large = null;
      }
    },
    // the ground takes it and casts none
    receive(root) {
      each(root, (o) => {
        o.receiveShadow = true;
        o.castShadow = false;
      });
    },
    // a material taught before its first draw (the ground's, with its own shade: `horizon`)
    teach,
    // each frame, after the scene is placed: the square round the ship, the ladder, the sky
    follow(ship, dt, ground) {
      const ms = dt * 1000;
      const step = ladder.frame(ms);
      if (step && !pinned) draw(level === 0 && ladder.rung.shadows);
      if (drawn) {
        // Astra moves its star independently of the local sky's day cycle.
        if (!lastSun.equals(view.sunDir)) aim();
        const p = view.ship.position;
        // Frame the whole hull inside flightShade's 8% edge fade. Once a
        // launched fighter clears it, give the pilot the fine map back.
        if (large && large.root !== view.ship && !large.root.parent) large = null;
        const wide = large && (large.root === view.ship || large.root.position.distanceTo(p) < large.reach);
        const span = wide ? Math.max(plan.span, large.reach * 1.2) : plan.span;
        const back = Math.max(BACK, span);
        const texel = texelOf(span, plan.size);
        if (wide) large.root.localToWorld(centre.copy(large.at));
        else {
          const yaw = ship.yaw ?? 0;
          centre.set(p.x - Math.sin(yaw) * span * 0.35, p.y, p.z - Math.cos(yaw) * span * 0.35);
        }
        const u = snapTo(centre.dot(right), texel);
        const v = snapTo(centre.dot(up), texel);
        const w = centre.dot(key);
        centre.copy(right).multiplyScalar(u).addScaledVector(up, v).addScaledVector(key, w);
        sun.target.position.copy(centre);
        sun.position.copy(centre).addScaledVector(key, back);
        const reach = shadowReach({ up: Number.isFinite(ground) ? ship.y - ground : 300, sinEl: key.y });
        const far = back + Math.max(span, reach);
        if (cam.right !== span || Math.abs(cam.far - far) > 50) {
          cam.left = cam.bottom = -span;
          cam.right = cam.top = span;
          cam.far = far;
          cam.updateProjectionMatrix();
        }
      }
      sky.follow(dt);
    },
    // the hour has moved (./scene.js's relook has just set the sun's way and the sky light as the
    // hour has them): the shadow map's frame turns to the sun, the sky light keeps the share the
    // last bake left it, and the dome is baked again when it is next due
    relight() {
      aim();
      sky.relight();
    },
    // the runtime's pace: from its first step on, no shadows; back at 0, the ladder's say
    level(n) {
      level = n;
      if (!pinned) draw(level === 0 && ladder.rung.shadows);
    },
    pin(yes) {
      pinned = Boolean(yes);
      draw(pinned || (level === 0 && ladder.rung.shadows));
    },
    info: () => ({ shadows: drawn, map: plan.size, span: cam.right, ...sky.info(), casters, rung: ladder.rung.name }),
    dispose() {
      sky.dispose();
      sun.castShadow = false;
      sun.shadow.map?.dispose();
    },
  };
}
