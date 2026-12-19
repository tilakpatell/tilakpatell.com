// A town’s sun and sky as light (the high-definition audit’s second wave,
// docs/research/2026-12-13-high-definition-audit.md): Albuquerque’s pattern
// (components/albuquerque/world/sunlight.js) on the node renderer the towns
// draw on, made through ./grounded.js’s groundTown.
//
// The sun’s shadows, High and Ultra only (lib/device’s row: a 2,048 or 4,096
// map), never by touch: Albuquerque’s map that follows the view, a square in
// the sun’s own frame SHADOW_SPAN metres from its middle each way, centred
// where the view meets the ground (never further than its reach), its centre
// snapped to a whole texel in that frame (snapTo, the rule proved in
// proofs/Proofs/SunShadow.lean), so the edges stand still as the camera
// moves. Soft at the edge (PCF over a few texels). The town’s statics cast
// through one merged proxy of their shapes (shadowProxy) drawn on the light’s
// own layer and never in the view, so the shadow pass is a few draws, not one
// a house; what moves casts as itself. The floor’s baked sun stays: it and
// the map cut the same sun term, so a point in both is in shadow once, and
// past the map’s square the bake is the shadow as before; the blobs under
// what moves are put away while the map draws, the figures’ own shadows in
// their place; no other light casts (as the bake left them). On Mid and Low,
// or once shed, the bake and the blobs are the
// shadows, as before. Shed before resolution, with no material made again:
// frames over SHED_MS on average across two seconds, or the stage’s own
// shadows rung (../nodes/stage.js), stop the map being drawn and take its
// darkness to nought, and the blobs come back.
//
// The sky: the town’s own dome (nodes/shire/sky’s makeSky) drawn into a cube
// (three/webgpu’s CubeRenderTarget; the node renderer prefilters it as an
// environment, as lib/three/light/sky.js’s envTexture is), the ground’s
// colour under the horizon, and set as the scene’s environment from the
// start (so no material is made again when it lands). It takes over most of
// the sky light (the HemisphereLight the moods set): matched on an upward
// face (envShare), so the town is as bright as it was, but lit by its sky’s
// colours from each side, and what shines reflects that sky. Baked again
// when the sky has moved (skyDue: a step and a wait, at once after a cut),
// never every frame, and twice more after the first (a draw whose pipeline is
// not built yet is held back on the node renderer: lib/three/pipelineGuard).
// Indoors (the outdoor zone hidden) the environment gives nothing and the
// sky light is the town’s again.
//
//   createTownLight({ renderer, scene, camera, stage, sun, hemi, sky, ground, outdoors, floor, movers, skip, height, fit, coarse })
//     → { shadows, frame(ms), watch(ms), shed(), restore(), info(), dispose() }
//     (`outdoors` one root, or a chapter's zones: a proxy each, drawn while its zone is)
//   instancedCasters(roots, { skip, floor }) → the instanced statics that cast as they are
//   shadowProxy(roots, { skip, floor }) → a Mesh of the statics' shapes, or null
//   townShadows(fit, { coarse }) → { size, span } | null; snapTo(v, texel), texelOf(span, size),
//   shadowFocus(cam, dir, groundY, reach); skyMoved(a, b), skyDue(last, sig, now, opts),
//   envShare({ hemiLuma, hemi, domeLuma, share, min, max }): pure; envBand(domeLuma) → [min, max] the environment is held to (ENV_BAND)

import * as THREE from 'three';
import { CubeRenderTarget } from 'three/webgpu';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

// metres each way from the map's middle, by its size: a 2,048 map's texel
// is 9.4 cm, a 4,096's 6.3 (Albuquerque's)
export const SHADOW_SPAN = { 2048: 96, 4096: 128 };
// frames this long on average stop the shadows (the runtime's pace takes sharpness later)
export const SHED_MS = 26;
// the sky light's share kept beside the environment (its even fill under eaves)
const SHARE = 0.35;
// the environment's most, against a dome near black (a night's)
const MAX_ENV = 6;
// WebGPU's diffuse IBL reads about pi times brighter than the sky light it stands for, so the town's
// environment is held to a band by how bright its dome is: the sunlit chapters 0.14-0.28, the dark and
// moody ones 0.08-0.16 (the sky light keeps what the band cannot carry, so a town is as bright as it was)
export const ENV_BAND = Object.freeze({ lit: [0.14, 0.28], dark: [0.08, 0.16], from: 0.03, to: 0.15 });
export function envBand(domeLuma, band = ENV_BAND) {
  const k = Math.min(1, Math.max(0, (domeLuma - band.from) / (band.to - band.from)));
  const t = k * k * (3 - 2 * k);
  return [band.dark[0] + (band.lit[0] - band.dark[0]) * t, band.dark[1] + (band.lit[1] - band.dark[1]) * t];
}
// metres back along the sun from what it shadows: the tallest tower's shadow, end to end
const BACK = 300;
const ENV_SIZE = 128;
// the layer the sun's shadow camera draws (the proxy and what moves), never the view's
export const LIGHT_LAYER = 29;

export function townShadows(fit, { coarse = false } = {}) {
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

const LIT = (m) => Boolean(m) && !m.transparent && (m.isMeshStandardMaterial || m.isMeshLambertMaterial || m.isMeshPhongMaterial || m.isMeshToonMaterial || (m.isNodeMaterial && m.lights));
const under = (o, set) => {
  for (let x = o; x; x = x.parent) if (set.has(x)) return true;
  return false;
};

// The statics' shapes in one mesh, in world space, positions alone: what
// stands and is opaque under `roots`, but the floor, what's skipped and what
// is cut out of its picture (a leaf card casts as itself) or too small to
// shade (under 0.3 m across). Drawn by the sun's shadow camera alone.
export function shadowProxy(roots, { skip = [], floor = [] } = {}) {
  const skipSet = new Set(skip.filter(Boolean));
  const floorSet = new Set([].concat(floor).filter(Boolean));
  const parts = [];
  for (const root of roots) {
    root?.updateMatrixWorld?.(true);
    root?.traverse((o) => {
      if (!o.isMesh || o.isInstancedMesh || o.isSkinnedMesh || !o.geometry?.attributes?.position) return;
      if (under(o, skipSet) || under(o, floorSet)) return;
      const mats = [].concat(o.material);
      if (!mats.every(LIT) || mats.some((m) => m.alphaTest > 0 || m.alphaMap || m.positionNode)) return;
      o.geometry.computeBoundingSphere?.();
      if ((o.geometry.boundingSphere?.radius ?? 1) * o.matrixWorld.getMaxScaleOnAxis() < 0.15) return;
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', o.geometry.attributes.position.clone());
      if (o.geometry.index) g.setIndex(o.geometry.index.clone());
      parts.push(g.applyMatrix4(o.matrixWorld));
    });
  }
  if (!parts.length) return null;
  // (one kind each: an indexed and an unindexed geometry do not merge)
  const merged = mergeGeometries(parts.map((g) => (g.index ? g.toNonIndexed() : g)), false);
  parts.forEach((g) => g.dispose());
  if (!merged) return null;
  merged.computeBoundingSphere();
  const mesh = new THREE.Mesh(merged, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
  mesh.name = 'shadowProxy';
  mesh.castShadow = true;
  mesh.receiveShadow = false;
  mesh.frustumCulled = false;
  mesh.matrixAutoUpdate = false;
  mesh.layers.set(LIGHT_LAYER);
  mesh.userData.noBake = true;
  return mesh;
}

// The instanced statics that cast as they are, on the light's own layer: left
// on the GPU's instancing rather than baked, thousands of copies, into the
// proxy. Opaque and lit, not cut out, not swayed in the shader, and their
// largest copy no smaller than the proxy's smallest part.
export function instancedCasters(roots, { skip = [], floor = [] } = {}) {
  const skipSet = new Set(skip.filter(Boolean));
  const floorSet = new Set([].concat(floor).filter(Boolean));
  const out = [];
  const m = new THREE.Matrix4();
  for (const root of roots) {
    root?.updateMatrixWorld?.(true);
    root?.traverse((o) => {
      if (!o.isInstancedMesh || !o.geometry?.attributes?.position) return;
      if (under(o, skipSet) || under(o, floorSet)) return;
      const mats = [].concat(o.material);
      if (!mats.every(LIT) || mats.some((x) => x.alphaTest > 0 || x.alphaMap || x.positionNode)) return;
      o.geometry.computeBoundingSphere();
      let scale = 0;
      for (let i = 0; i < o.count; i++) {
        o.getMatrixAt(i, m);
        scale = Math.max(scale, m.getMaxScaleOnAxis());
      }
      if ((o.geometry.boundingSphere?.radius ?? 1) * scale * o.matrixWorld.getMaxScaleOnAxis() < 0.15) return;
      out.push(o);
    });
  }
  return out;
}

// how far the sky has moved: its largest change, component by component
export function skyMoved(a, b) {
  if (!a || !b || a.length !== b.length) return Infinity;
  let d = 0;
  for (let i = 0; i < a.length; i++) d = Math.max(d, Math.abs(a[i] - b[i]));
  return d;
}

// whether a bake is owed: never baked; moved a step and waited; or a cut
export function skyDue(last, sig, now, { step = 0.02, minMs = 1500, big = 0.25 } = {}) {
  if (!last) return true;
  const d = skyMoved(last.sig, sig);
  if (d >= big) return true;
  return d >= step && now - last.at >= minMs;
}

// The environment's strength and what the sky light keeps: three lights a
// face with albedo · E / π from a sky light and albedo · L from an
// environment, so the share handed over is matched on a face turned up, to
// the dome's light overhead.
// A dome too dark for its share under MAX_ENV (a night's) gives what it can,
// and the sky light keeps the rest.
export function envShare({ hemiLuma, hemi, domeLuma, share = SHARE, min = 0, max = MAX_ENV }) {
  if (!(domeLuma > 0) || !(hemiLuma > 0)) return { hemi, env: 0 };
  const want = ((1 - share) * hemiLuma * hemi) / (Math.PI * domeLuma);
  if (want >= min && want <= max) return { hemi: hemi * share, env: want };
  // (outside the band: held to it, the sky light's face as lit as before where it can)
  const env = Math.min(max, Math.max(min, want));
  return { hemi: Math.max(0, hemi - (env * Math.PI * domeLuma) / hemiLuma), env };
}

const luma = (c) => 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;
const shownIn = (o, scene) => {
  for (let x = o; x; x = x.parent) {
    if (!x.visible) return false;
    if (x === scene) return true;
  }
  return false;
};

export function createTownLight({ renderer, scene, camera, stage, sun, hemi, sky, ground, outdoors, floor = [], movers = [], skip = [], height = null, fit, coarse = false }) {
  const plan = townShadows(fit, { coarse });
  const roots = [].concat(outdoors).filter(Boolean);
  let on = Boolean(plan && stage?.shadows && roots.length);
  const moverRoots = movers.map((m) => m?.object ?? m).filter(Boolean);
  const floorList = [].concat(floor).filter(Boolean);

  // ── the sun's shadows ──
  const proxies = []; // { root, mesh }
  let instanced = [];
  const castInstanced = (cast) => {
    for (const o of instanced) {
      o.castShadow = cast;
      if (cast) o.layers.enable(LIGHT_LAYER);
    }
  };
  // what moves casts as itself, on the view's layer and the light's
  const castMovers = () => {
    for (const r of moverRoots)
      r.traverse((o) => {
        if (!(o.isMesh || o.isSkinnedMesh) || o.userData.townCast) return;
        o.userData.townCast = true;
        if (![].concat(o.material).every(LIT)) return;
        o.castShadow = true;
        o.receiveShadow = true;
        o.layers.enable(LIGHT_LAYER);
      });
  };
  const receive = (root) =>
    root?.traverse((o) => {
      // (opaque and lit: a pane of glass takes no shadow)
      if ((o.isMesh || o.isInstancedMesh) && [].concat(o.material).every((m) => m && !m.isMeshBasicMaterial && !m.transparent)) o.receiveShadow = true;
    });
  if (on) {
    // (the sun alone casts, as the bake left it: groundwork turned every
    // light's shadow off, and keeping the sun's pass must not wake a lamp's)
    scene.traverse((o) => {
      if (o.isLight && o !== sun && o.castShadow) o.castShadow = false;
    });
    const rest = { skip: [...skip, ...moverRoots], floor: floorList };
    for (const root of roots) {
      const mesh = shadowProxy([root], rest);
      if (!mesh) continue;
      scene.add(mesh);
      proxies.push({ root, mesh });
    }
    instanced = instancedCasters(roots, rest);
    castInstanced(true);
    sun.castShadow = true;
    sun.shadow.mapSize.set(plan.size, plan.size);
    const c = sun.shadow.camera;
    c.left = c.bottom = -plan.span;
    c.right = c.top = plan.span;
    c.near = 1;
    c.far = BACK * 2;
    c.layers.set(LIGHT_LAYER);
    c.updateProjectionMatrix();
    sun.shadow.bias = -0.0003;
    sun.shadow.normalBias = 0.06;
    sun.shadow.radius = plan.size >= 4096 ? 3 : 2.5;
    roots.forEach(receive);
    castMovers();
    if (ground?.blobs?.mesh) ground.blobs.mesh.visible = false;
    // (the stage's shadows rung: this shed, not the renderer's maps off)
    stage.onShadows = (enabled) => (enabled ? api.restore() : api.shed());
  }
  // (a proxy stands for its own zone: drawn only while that zone is)
  const showProxies = () => {
    for (const p of proxies) p.mesh.visible = on && shownIn(p.root, scene);
  };
  const frameM = new THREE.Matrix4();
  const key = new THREE.Vector3();
  const right = new THREE.Vector3();
  const up = new THREE.Vector3();
  const look = new THREE.Vector3();
  const centre = new THREE.Vector3();
  const ORIGIN = new THREE.Vector3();
  const UP = new THREE.Vector3(0, 1, 0);
  const texel = plan ? texelOf(plan.span, plan.size) : 0;
  const follow = () => {
    key.subVectors(sun.position, sun.target.position);
    if (key.lengthSq() < 1e-9) key.set(0, 1, 0);
    key.normalize();
    camera.getWorldDirection(look);
    const cp = camera.position;
    const gy = height ? (height(cp.x, cp.z) ?? cp.y - 3) : cp.y - 3;
    const f = shadowFocus(cp, look, Math.min(gy, cp.y - 0.5), plan.span * 0.8);
    centre.set(f.x, gy, f.z);
    frameM.lookAt(key, ORIGIN, UP);
    right.setFromMatrixColumn(frameM, 0);
    up.setFromMatrixColumn(frameM, 1);
    const u = snapTo(centre.dot(right), texel);
    const v = snapTo(centre.dot(up), texel);
    const w = centre.dot(key);
    centre.copy(right).multiplyScalar(u).addScaledVector(up, v).addScaledVector(key, w);
    sun.target.position.copy(centre);
    sun.position.copy(centre).addScaledVector(key, BACK);
    sun.target.updateMatrixWorld();
  };

  // ── the sky ──
  let env = null;
  if (sky?.dome?.material && roots.length) {
    const target = new CubeRenderTarget(ENV_SIZE, { type: THREE.HalfFloatType });
    const cubeCam = new THREE.CubeCamera(1, 4000, target);
    const room = new THREE.Scene();
    const r = 60;
    const domeGeo = new THREE.SphereGeometry(r, 32, 16);
    const dome = new THREE.Mesh(domeGeo, sky.dome.material);
    dome.frustumCulled = false;
    const groundGeo = new THREE.SphereGeometry(r * 0.9, 32, 8, 0, Math.PI * 2, Math.PI / 2 + 0.02, Math.PI / 2 - 0.02);
    const groundMat = new THREE.MeshBasicMaterial({ side: THREE.BackSide, fog: false, toneMapped: false });
    const below = new THREE.Mesh(groundGeo, groundMat);
    below.frustumCulled = false;
    below.renderOrder = 1;
    room.add(dome, below, cubeCam);
    env = { target, cubeCam, room, domeGeo, groundGeo, groundMat, last: null, bakes: 0, since: 0 };
    // (from the start, so every lit material is made with it)
    scene.environment = target.texture;
    scene.environmentIntensity = 0;
  }
  const u = sky?.uniforms;
  const sig = () => {
    const out = [];
    for (const k of ['uTop', 'uHorizon', 'uSunColour', 'uCloudColour']) {
      const c = u?.[k]?.value;
      if (c) out.push(c.r, c.g, c.b);
    }
    const s = u?.uSunDir?.value;
    if (s) out.push(s.x, s.y, s.z);
    out.push(u?.uCloud?.value ?? 0, u?.uStars?.value ?? 0, u?.uMoon?.value ?? 0);
    return out;
  };
  const domeColour = new THREE.Color();
  const bake = (now) => {
    env.groundMat.color.copy(hemi?.groundColor ?? domeColour.set(0x404030)).multiplyScalar(0.35);
    env.cubeCam.update(renderer, env.room);
    env.target.texture.needsPMREMUpdate = true;
    env.last = { sig: sig(), at: now };
    env.bakes += 1;
    env.since = 0;
  };
  let hemiBase = hemi?.intensity ?? 0;
  let hemiSet = null;
  // (the pair this sets each frame, the trimmed sky light and the environment that carries the rest, left on
  // the light for the house look to measure the whole sky by: ../nodes/shire/sky.js's lookLight)
  const townSky = { hemi: null, env: { level: new THREE.Color(), intensity: 0 } };
  if (hemi && env) hemi.userData.townSky = townSky;

  let acc = 0;
  let n = 0;
  const api = {
    get shadows() {
      return on;
    },
    // once a frame, after the town has set its sun, sky and light, before it draws
    frame(ms) {
      if (on && !stage.shadows) api.shed();
      if (ms != null) api.watch(ms);
      const outside = !roots.length || roots.some((r) => shownIn(r, scene));
      showProxies();
      if (on) {
        // (indoors the map isn't drawn, and what reads it there reads no
        // shadow: the outdoors is hidden, the map would be the last one drawn)
        sun.shadow.autoUpdate = outside;
        sun.shadow.intensity = outside ? 1 : 0;
        if (outside) {
          follow();
          // (a figure dressed late, its cast model loaded: it casts too)
          castMovers();
        }
      }
      if (!env) return;
      // (the town may set its sky light each frame or once a mood: what it set is the base)
      if (hemi && hemi.intensity !== hemiSet) hemiBase = hemi.intensity;
      if (!outside) {
        scene.environmentIntensity = 0;
        if (hemi) hemi.intensity = hemiSet = hemiBase;
        townSky.hemi = hemiSet;
        townSky.env.intensity = 0;
        return;
      }
      const now = performance.now();
      env.since += 1;
      if (skyDue(env.last, sig(), now) || (env.bakes < 3 && env.since >= (env.bakes === 1 ? 2 : 30))) bake(now);
      domeColour.copy(u.uTop.value).lerp(u.uHorizon.value, 0.35);
      const dome = luma(domeColour);
      const [min, max] = envBand(dome);
      const s = envShare({ hemiLuma: hemi ? luma(hemi.color) : 0, hemi: hemiBase, domeLuma: dome, min, max });
      scene.environmentIntensity = s.env;
      if (hemi) hemi.intensity = hemiSet = s.hemi;
      townSky.hemi = hemiSet;
      townSky.env.level.copy(domeColour);
      townSky.env.intensity = s.env;
    },
    // frames running long: the shadows go first, before the sharpness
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
    // (no material made again: the pass stops, its darkness goes, the blobs come back)
    shed() {
      if (!on) return;
      on = false;
      sun.shadow.autoUpdate = false;
      sun.shadow.intensity = 0;
      showProxies();
      castInstanced(false);
      if (ground?.blobs?.mesh) ground.blobs.mesh.visible = true;
    },
    // the stage running fast again: the pass back on, as it was
    restore() {
      if (on || !plan || !sun.castShadow) return;
      on = true;
      acc = 0;
      n = 0;
      sun.shadow.autoUpdate = true;
      sun.shadow.intensity = 1;
      showProxies();
      castInstanced(true);
      if (ground?.blobs?.mesh) ground.blobs.mesh.visible = false;
    },
    info: () => ({ shadows: on, map: plan?.size ?? 0, span: plan?.span ?? 0, proxy: proxies.reduce((t, { mesh: { geometry: g } }) => t + (g.index ?? g.attributes.position).count / 3, 0), instanced: instanced.length, env: env ? Math.round(scene.environmentIntensity * 100) / 100 : null, bakes: env?.bakes ?? 0 }),
    dispose() {
      for (const { mesh } of proxies) {
        mesh.removeFromParent();
        mesh.geometry.dispose();
        mesh.material.dispose();
      }
      if (!env) return;
      if (scene.environment === env.target.texture) scene.environment = null;
      env.target.dispose();
      env.domeGeo.dispose();
      env.groundGeo.dispose();
      env.groundMat.dispose();
    },
  };
  return api;
}
