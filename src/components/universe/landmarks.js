// The named suns on the sky. The map keeps every landmark for aim and
// travel. Only stars contribute light at a distance, with the same image
// as the generated systems. The Maw’s disc, shadow and jets are local
// meshes, faded on approach in deepspace.js. kOf still tracks its range.
// Each stands upright in the world (quadAxes: its up is the map's, never
// the screen's), so it rolls with the stars when the ship rolls.
//
// The Veil and the Cradle are rows here still (aim.js aims and jumps at
// them, farStars.js keeps them off the far stars, scene.js names them by
// kOf), but they are no longer drawn here: every nebula is a place, drawn
// fixed in the world by ./nebula/ (NEBULAE is what it is handed). Their
// rows are last, outside the draw.
//
// One depth-tested draw after the far stars. A point adds its light, a
// resolved disc also masks the sky behind it.
//
// createLandmarks(parent, { skyFar })
//   → { mesh, update(camera, t, { sector, groups, orbitT }), kOf(id) → 0 (real) … 1 (landmark) | null, dispose() }
// `groups(id)` is the real thing's group (deep.js's wonder, or the home
// sun's), or null; `t` the scene's clock, and `orbitT` the worlds' the Twins go
// round on (deep.js's binaryAt: the clock that moves their solids), `t` without it.

import * as THREE from 'three';
import { WONDERS, binaryAt, reachOf } from './deep';
import { SUN } from './layout';
import { TRACE } from './holeTrace';
import { APPARENT_GLSL, pxPerRadian, skyRadius } from '../../lib/space/apparent';
import { ASTRA_SKY_LIGHT, STAR_PROFILE } from '../../lib/three/starLook';
import { solarRadius, starImage, SUN_IMAGE, SUN_SIZE } from './stellarImage';

const deg = (d) => (d * Math.PI) / 180;
const LEAST = { hole: 0, nebula: deg(14), star: 0, pulsar: 0 };
// how many pixels across an angle is, on a screen `height` pixels high through a lens whose
// projection's [1][1] is `p11` (1 / tan(half the field of view))
export const pxAcross = (angle, p11, height) => Math.tan(angle / 2) * p11 * height;
const STAR_REAL = 40; // a star is real within this many of its radii
const PULSAR_REAL = 20; // the Lantern within this many of its reach
const FADE = 0.2; // the crossfade, a fifth either side of real

// the angle across it's drawn at: its true size, or the least, whichever's bigger
export const drawnAngle = (r, dist, least) => Math.max(least, 2 * Math.atan(r / Math.max(dist, 1e-6)));
// 0 inside 0.8 of real (the real thing), 1 past 1.2 (the landmark)
export function landK(dist, real) {
  const t = Math.min(1, Math.max(0, (dist - real * (1 - FADE)) / (real * 2 * FADE)));
  return t * t * (3 - 2 * t);
}
// where the true size meets the least (nowhere, with no least: the hand-over is then the other bound's)
const meets = (r, least) => (least > 0 ? r / Math.tan(least / 2) : Infinity);
// Hand the Sun to its sky disc before the camera’s 45,000-unit far plane.
const SUN_REAL = 34000;

const wonder = (id) => WONDERS.find((w) => w.id === id);
const star = (w) => ({ id: w.id, kind: 'star', group: w.id, r: w.r, least: LEAST.star, real: w.r * STAR_REAL, colors: [w.color], sector: w.sector ?? 'main' });
const twins = wonder('twins');
const maw = wonder('maw');
const lantern = wonder('lantern');
export const LANDMARKS = [
  ...['ember', 'halcyon', 'curvesun', 'vesper', 'chorus', 'schism'].map((id) => star(wonder(id))),
  { id: 'sun', kind: 'star', group: 'sun', r: SUN.r, least: LEAST.star, real: SUN_REAL, colors: ['#ffffff'], sector: 'main' },
  { id: 'twins', kind: 'star', group: 'twins', part: 0, r: twins.r, least: LEAST.star, real: twins.r * STAR_REAL, colors: [twins.color], sector: 'main' },
  { id: 'twins', kind: 'star', group: 'twins', part: 1, r: twins.pair.r, least: LEAST.star, real: twins.r * STAR_REAL, colors: [twins.pair.color], sector: 'main' },
  { id: 'lantern', kind: 'pulsar', group: 'lantern', r: lantern.r, least: LEAST.pulsar, real: reachOf(lantern) * PULSAR_REAL, colors: [lantern.color], sector: 'main' },
  // Non-stellar rows last, outside the draw. The Maw stays whole through
  // the entire lens trace, then fades out over the next thirty shadows.
  { id: 'maw', kind: 'hole', group: 'maw', r: maw.disk, least: LEAST.hole, real: TRACE.far * maw.r / (1 - FADE), sector: 'main' },
  ...['veil', 'cradle'].map((id) => {
    const w = wonder(id);
    return { id, kind: 'nebula', group: id, r: w.r, least: LEAST.nebula, real: meets(w.r, LEAST.nebula), colors: w.colors, sector: 'main' };
  }),
];
const DRAWN = LANDMARKS.findIndex((l) => l.kind === 'hole');
// what the nebula renderer is handed for them: the Veil a remnant's broken
// shell, the Cradle a nursery with a hot heart
const FORM = { veil: 'shell', cradle: 'nursery' };
export const NEBULAE = ['veil', 'cradle'].map((id) => {
  const w = wonder(id);
  return { id, at: [...w.at], r: w.cloud ?? w.r, colors: w.colors, seed: id, form: FORM[id] }; // (its gas: deep.js's cloud)
});
export const LANDMARK_IDS = new Set(LANDMARKS.map((l) => l.id));

// where each is now (the Twins go round each other)
function centreOf(l, t) {
  if (l.group !== 'twins') return l.id === 'sun' ? SUN.at : wonder(l.id).at;
  const { a, b } = binaryAt(twins, t);
  return l.part === 0 ? a : b;
}
// A landmark's square, upright in the world: right and up across the line
// of sight `dir` (a unit vector, the map's axes), up toward the map's +y
// (or, looking straight up or down, its +x), so it rolls with the stars,
// not the screen. The vertex shader below is the same, line for line.
export function quadAxes(dir) {
  const ref = Math.abs(dir[1]) < 0.999 ? [0, 1, 0] : [1, 0, 0];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const norm = (a) => {
    const l = Math.hypot(...a);
    return a.map((v) => v / l);
  };
  const right = norm(cross(dir, ref));
  const up = cross(right, dir);
  return { right, up: up[1] < 0 ? up.map((v) => -v) : up };
}

const VERT = /* glsl */ `
attribute vec3 aCenter;
attribute vec3 aImage;
attribute vec3 aCol0;
attribute float aK;
uniform float uFar;
uniform float uHeight;
uniform vec3 uCam;
varying vec2 vUv;
varying vec3 vImage;
varying vec3 vCol0;
varying float vK;
${SUN_SIZE}
void main() {
  vUv = position.xy;
  vImage = aImage;
  vCol0 = aCol0;
  vK = aK;
  // upright in the world (quadAxes): its up the map's, never the screen's
  vec3 f = normalize(aCenter - uCam);
  vec3 ref = abs(f.y) < 0.999 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0);
  vec3 right = normalize(cross(f, ref));
  vec3 up = cross(right, f);
  if (up.y < 0.0) up = -up;
  float extent = uFar * sunAcross(aImage) / (projectionMatrix[1][1] * uHeight);
  vec3 corner = aCenter + (right * position.x + up * position.y) * extent;
  gl_Position = aK > 0.0 ? projectionMatrix * modelViewMatrix * vec4(corner, 1.0) : vec4(2.0, 2.0, 2.0, 1.0);
  // (never cut by the far plane: on foot it's at the landing's sky,
  // footScene's far(), which the landmarks are well past)
  if (aK > 0.0) gl_Position.z = min(gl_Position.z, gl_Position.w * 0.999999);
}`;

const FRAG = /* glsl */ `
varying vec2 vUv;
varying vec3 vImage;
varying vec3 vCol0;
varying float vK;
${APPARENT_GLSL}
${ASTRA_SKY_LIGHT}
${STAR_PROFILE}
${SUN_SIZE}
${SUN_IMAGE}
void main() {
  if (length(vUv) > 1.0) discard;
  gl_FragColor = sunImage(vUv, vImage, vCol0) * vK;
}`;

export function createLandmarks(parent, { skyFar }) {
  const n = LANDMARKS.length;
  const quad = new THREE.PlaneGeometry(2, 2);
  const geo = new THREE.InstancedBufferGeometry();
  geo.index = quad.index;
  geo.setAttribute('position', quad.attributes.position);
  geo.instanceCount = DRAWN; // (the nebula rows after them are written, never drawn)
  const inst = (size) => new THREE.InstancedBufferAttribute(new Float32Array(n * size), size).setUsage(THREE.DynamicDrawUsage);
  const A = { aCenter: inst(3), aImage: inst(3), aCol0: inst(3), aK: inst(1) };
  for (const [k, a] of Object.entries(A)) geo.setAttribute(k, a);
  for (let i = 0; i < DRAWN; i++) {
    const col = new THREE.Color(LANDMARKS[i].colors[0]);
    A.aCol0.setXYZ(i, col.r, col.g, col.b);
  }

  const mat = new THREE.ShaderMaterial({
    vertexShader: VERT,
    fragmentShader: FRAG,
    uniforms: { uFar: { value: skyFar }, uHeight: { value: 1080 }, uCam: { value: new THREE.Vector3() } },
    // premultiplied: light adds, the disc covers what's behind
    blending: THREE.CustomBlending,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneMinusSrcAlphaFactor,
    transparent: false,
    depthTest: true, // (behind anything solid in front of it)
    depthWrite: false,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'landmarks';
  mesh.renderOrder = -8;
  mesh.frustumCulled = false;
  parent.add(mesh);

  const hidden = new Map(); // group → whether this hid it (only its own undone)
  const ks = LANDMARKS.map(() => 1);
  const camAt = new THREE.Vector3();
  // (the draw skipped when none of its squares is in view: a call saved)
  const frustum = new THREE.Frustum();
  const viewProj = new THREE.Matrix4();
  const sphere = new THREE.Sphere();
  return {
    mesh,
    update(camera, t = 0, { sector = 'main', groups = () => null, orbitT = t, sunResolved = false, height = globalThis.innerHeight || 1080 } = {}) {
      const perRadian = pxPerRadian(camera.projectionMatrix.elements[5], height);
      mat.uniforms.uHeight.value = height;
      parent.updateWorldMatrix(true, false);
      parent.worldToLocal(camera.getWorldPosition(camAt));
      mat.uniforms.uCam.value.copy(camAt);
      const hideGroup = new Map();
      camera.updateMatrixWorld();
      viewProj.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
      frustum.setFromProjectionMatrix(viewProj, camera.coordinateSystem);
      let seen = false;
      LANDMARKS.forEach((l, i) => {
        const at = centreOf(l, orbitT);
        const dx = at[0] - camAt.x;
        const dy = at[1] - camAt.y;
        const dz = at[2] - camAt.z;
        const dist = Math.hypot(dx, dy, dz);
        const here = l.sector === sector;
        // The detailed solar mesh reaches past the far plane. Use this
        // sky image only once that mesh is smaller than a pixel.
        const k = here && !(sunResolved && l.id === 'sun') ? landK(dist, l.real) : 0;
        ks[i] = here ? k : 1;
        // a nebula: its row only (its name reads kOf); never drawn, its group never hidden
        if (l.kind === 'nebula') {
          A.aK.setX(i, 0);
          return;
        }
        if (i < DRAWN) {
          const s = dist > 1e-6 ? skyFar / dist : 0;
          A.aCenter.setXYZ(i, camAt.x + dx * s, camAt.y + dy * s, camAt.z + dz * s);
          const r = l.id === 'sun' ? solarRadius(dist) : skyRadius(l.r, dist, l.real * (1 + FADE));
          const image = starImage(r, dist, perRadian);
          A.aImage.setXYZ(i, image.px, image.across, image.point);
          A.aK.setX(i, image.shown ? k : 0);
          if (k > 0 && image.shown && !seen) {
            sphere.center.set(camAt.x + dx * s, camAt.y + dy * s, camAt.z + dz * s).applyMatrix4(parent.matrixWorld);
            sphere.radius = skyFar * Math.max(image.px, image.across) / (2 * perRadian) * Math.SQRT2;
            seen = frustum.intersectsSphere(sphere);
          }
        }
        // the real thing: hidden while it's all landmark, or in another sector
        const hide = !here || k >= 1;
        hideGroup.set(l.group, (hideGroup.get(l.group) ?? true) && hide);
      });
      for (const [id, hide] of hideGroup) {
        const g = groups(id);
        if (!g) continue;
        if (hide !== (hidden.get(g) ?? false)) g.visible = !hide;
        hidden.set(g, hide);
      }
      mesh.visible = seen;
      A.aCenter.needsUpdate = A.aImage.needsUpdate = A.aK.needsUpdate = true;
    },
    // how much of a landmark it is now (the nearest part, for the Twins)
    kOf(id) {
      let best = null;
      LANDMARKS.forEach((l, i) => {
        if (l.id === id) best = best === null ? ks[i] : Math.min(best, ks[i]);
      });
      return best;
    },
    dispose() {
      for (const [g, was] of hidden) if (was) g.visible = true;
      parent.remove(mesh);
      geo.dispose();
      quad.dispose();
      mat.dispose();
    },
  };
}
