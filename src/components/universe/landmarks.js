// The big things as landmarks: the Maw and the big stars (Ember, Halcyon,
// the Twins, the Lantern, the home sun, and in the Rick and Morty sector
// the Curve's sun), drawn on the sky in their true direction at skyFar
// (deepspace.js's SKY_FAR). Each is drawn at its true angle from where the
// camera is, with no least size (LEAST), and one under a pixel across is not
// drawn at all (SHOWN, pxAcross): a far sun is a plain disc a pixel or two
// wide in its own light, never a glare held on the sky. Past where it's
// real (`real`: forty of its radii for a star; twenty of its reach for the
// Lantern; HOLE_REAL_MOST for the Maw) it's all landmark and the real thing
// is hidden; inside, the real thing; over a fifth either side they
// crossfade (landK), so nothing pops.
// Each stands upright in the world (quadAxes: its up is the map's, never
// the screen's), so it rolls with the stars when the ship rolls.
//
// The Veil and the Cradle are rows here still (aim.js aims and jumps at
// them, farStars.js keeps them off the far stars, scene.js names them by
// kOf), but they are no longer drawn here: every nebula is a place, drawn
// fixed in the world by ./nebula/ (NEBULAE is what it is handed). Their
// rows are last, outside the draw.
//
// How each looks: a star as galaxy/sky.js draws a system's sun (a white-hot
// disc in a glare and faint rays, in its colour); the Lantern a blue-white
// point with two beams sweeping round; the Maw a black shadow, its disk
// tipped as maw.js's TILT has it (white-blue hot inside to red outside, the
// side coming toward you brighter, swirling), the far side of it bent up
// over the top and a thin photon ring.
//
// The rules (LANDMARKS, NEBULAE, drawnAngle, landK, quadAxes) are pure and
// tested; createLandmarks draws them all as one instanced quad, one draw
// call, premultiplied (light adds; the Maw's shadow takes away), depth
// tested, in the opaque list just after the far stars (farStars.js) so
// anything solid drawn after covers it.
//
// createLandmarks(parent, { skyFar })
//   → { mesh, update(camera, t, { sector, groups, orbitT }), kOf(id) → 0 (real) … 1 (landmark) | null, dispose() }
// `groups(id)` is the real thing's group (deep.js's wonder, or the home
// sun's), or null; `t` the scene's clock, and `orbitT` the worlds' the Twins go
// round on (deep.js's binaryAt: the clock that moves their solids), `t` without it.

import * as THREE from 'three';
import { WONDERS, binaryAt, reachOf } from './deep';
import { SUN } from './layout';
import { TILT } from './maw';

const deg = (d) => (d * Math.PI) / 180;
// (no least size for a star, the Maw or the Lantern: each is drawn at its true angle, and one under a pixel
// across is not drawn at all. They were held at 4 and 2.5 degrees from anywhere, a glare a hundred pixels
// wide for a sun whose true disc is one or two: the owner, 2026-12-14, "I still don't like how we can see
// the stars/planets glow for our custom planets anywhere"; docs/decisions/2026-12-14-landmarks-at-their-
// true-size.md. A nebula's row keeps its own: it is never drawn here)
const LEAST = { hole: 0, nebula: deg(14), star: 0, pulsar: 0 };
// the least a landmark is across on the screen to be drawn, in pixels, and where its far picture (a plain
// disc of its own light) has wholly given way to its near one (the disc in its glare), in pixels across
export const SHOWN = Object.freeze({ least: 1, plain: 8, whole: 40 });
// how many pixels across an angle is, on a screen `height` pixels high through a lens whose
// projection's [1][1] is `p11` (1 / tan(half the field of view))
export const pxAcross = (angle, p11, height) => Math.tan(angle / 2) * p11 * height;
const KIND = { star: 0, hole: 1, nebula: 2, pulsar: 3 }; // (2: a row, never drawn)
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
// The Maw's disk is so wide that's past the camera's far plane (scene.js's
// 45000): the real thing would be cut off before the landmark took over. It
// hands over nearer, where the landmark's drawn at its true size anyway
// (drawnAngle), so all through the crossfade it's whole and the two agree
const HOLE_REAL_MOST = 34000;

// The Sun stands a whole orbit from home (layout.js's SUN, the system law's 1 AU), past
// the far plane too: it hands over as the Maw does, and it is never drawn wider than home
// sees it (its true size from Earth's orbit, not the 4° a far star is held to: from home
// the Sun is the Sun's size)

const wonder = (id) => WONDERS.find((w) => w.id === id);
const star = (w) => ({ id: w.id, kind: 'star', group: w.id, r: w.r, least: LEAST.star, real: w.r * STAR_REAL, colors: [w.color], sector: w.sector ?? 'main' });
const twins = wonder('twins');
const maw = wonder('maw');
const lantern = wonder('lantern');
export const LANDMARKS = [
  { id: 'maw', kind: 'hole', group: 'maw', r: maw.disk, least: LEAST.hole, real: Math.min(meets(maw.disk, LEAST.hole), HOLE_REAL_MOST), colors: ['#fff3e0', '#ff6a2a'], sector: 'main' },
  ...['ember', 'halcyon', 'curvesun', 'vesper', 'chorus', 'schism'].map((id) => star(wonder(id))),
  { id: 'sun', kind: 'star', group: 'sun', r: SUN.r, least: LEAST.star, real: Math.min(SUN.r * STAR_REAL, HOLE_REAL_MOST), colors: ['#ffcf6a'], sector: 'main' },
  { id: 'twins', kind: 'star', group: 'twins', part: 0, r: twins.r, least: LEAST.star, real: twins.r * STAR_REAL, colors: [twins.color], sector: 'main' },
  { id: 'twins', kind: 'star', group: 'twins', part: 1, r: twins.pair.r, least: LEAST.star, real: twins.r * STAR_REAL, colors: [twins.pair.color], sector: 'main' },
  { id: 'lantern', kind: 'pulsar', group: 'lantern', r: lantern.r, least: LEAST.pulsar, real: reachOf(lantern) * PULSAR_REAL, colors: [lantern.color], sector: 'main' },
  // (the nebulae last, outside the draw: ./nebula/ draws them)
  ...['veil', 'cradle'].map((id) => {
    const w = wonder(id);
    return { id, kind: 'nebula', group: id, r: w.r, least: LEAST.nebula, real: meets(w.r, LEAST.nebula), colors: w.colors, sector: 'main' };
  }),
];
const DRAWN = LANDMARKS.filter((l) => l.kind !== 'nebula').length;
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
// the Maw's disk's normal, in its own (the map's) space
const MAW_AXIS = new THREE.Vector3(0, 1, 0).applyEuler(new THREE.Euler(...TILT));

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
attribute float aSize;
attribute float aKind;
attribute vec3 aCol0;
attribute vec3 aCol1;
attribute float aK;
attribute vec3 aAxis;
uniform float uFar;
uniform float uHeight;
uniform vec3 uCam;
varying float vPx;
varying vec2 vUv;
varying float vKind;
varying vec3 vCol0;
varying vec3 vCol1;
varying float vK;
varying vec3 vAxis;
void main() {
  vUv = position.xy;
  vKind = aKind;
  vCol0 = aCol0;
  vCol1 = aCol1;
  vK = aK;
  // upright in the world (quadAxes): its up the map's, never the screen's
  vec3 f = normalize(aCenter - uCam);
  vec3 ref = abs(f.y) < 0.999 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0);
  vec3 right = normalize(cross(f, ref));
  vec3 up = cross(right, f);
  if (up.y < 0.0) up = -up;
  // the Maw's axis in that square's terms (x across, y up, z toward you)
  vAxis = normalize(vec3(dot(aAxis, right), dot(aAxis, up), -dot(aAxis, f)));
  float extent = uFar * tan(aSize * 0.5);
  // (how many pixels across it is drawn: pxAcross)
  vPx = tan(aSize * 0.5) * projectionMatrix[1][1] * uHeight;
  vec3 corner = aCenter + (right * position.x + up * position.y) * extent;
  gl_Position = aK > 0.0 ? projectionMatrix * modelViewMatrix * vec4(corner, 1.0) : vec4(2.0, 2.0, 2.0, 1.0);
  // (never cut by the far plane: on foot it's at the landing's sky,
  // footScene's far(), which the landmarks are well past)
  if (aK > 0.0) gl_Position.z = min(gl_Position.z, gl_Position.w * 0.999999);
}`;

const FRAG = /* glsl */ `
uniform float uTime;
varying float vPx;
varying vec2 vUv;
varying float vKind;
varying vec3 vCol0;
varying vec3 vCol1;
varying float vK;
varying vec3 vAxis;
// a big sun, from far off (galaxy/sky.js's, made to carry across the map):
// a white-hot disc in a close glare of its colour, with short faint rays
// Far off, where the whole square is a few pixels, it is a plain disc of its own light, its true size, with
// no glare and no rays (far: 1 under SHOWN.plain pixels across, 0 from SHOWN.whole)
vec3 sunOf(vec2 uv, vec3 col) {
  float r = length(uv);
  float far = 1.0 - smoothstep(${SHOWN.plain.toFixed(1)}, ${SHOWN.whole.toFixed(1)}, vPx);
  float disc = smoothstep(mix(0.06, 1.0, far), mix(0.045, 0.7, far), r);
  // (its glare kept close and its rays faint: a sun seen across space, not a lens flare)
  float glow = exp(-r * 7.0) * 0.95 + exp(-r * 2.6) * 0.12;
  float a = atan(uv.y, uv.x);
  float rays = pow(abs(cos(a * 3.0)), 60.0) * exp(-r * 4.0) * 0.18 + pow(abs(cos(a * 2.0 + 0.6)), 90.0) * exp(-r * 4.5) * 0.1;
  return (col * 1.6 * (glow + rays) * (1.0 - far) + mix(vec3(6.0), col * 6.0, far * 0.5) * disc) * mix(smoothstep(1.0, 0.65, r), 1.0, far);
}
void main() {
  vec2 uv = vUv;
  float r = length(uv);
  if (r > 1.0) discard;
  vec4 c = vec4(0.0);
  if (vKind < 0.5) {
    c = vec4(sunOf(uv, vCol0), 0.0);
  } else if (vKind < 1.5) {
    // the Maw: its disk as an ellipse, squashed along the axis as seen
    vec2 ax = length(vAxis.xy) > 1e-3 ? normalize(vAxis.xy) : vec2(0.0, 1.0);
    vec2 major = vec2(ax.y, -ax.x);
    float tilt = max(abs(vAxis.z), 0.08);
    vec2 p = vec2(dot(uv, major), dot(uv, ax) / tilt);
    float rd = length(p);
    float ring = smoothstep(0.28, 0.36, rd) * (1.0 - smoothstep(0.78, 1.0, rd));
    float ang = atan(p.y, p.x);
    float swirl = 0.75 + 0.25 * sin(ang * 5.0 + 9.0 / max(rd, 0.2) - uTime * 0.7) * sin(ang * 3.0 - rd * 14.0);
    vec3 hot = mix(vCol0 * 2.2, vCol1 * 1.1, smoothstep(0.3, 0.95, rd));
    float doppler = 1.0 + 0.55 * (p.x / max(rd, 1e-3));
    // the far half of the disk is behind the shadow; the near half crosses it
    float shadow = 1.0 - smoothstep(0.14, 0.155, r);
    float near = step(dot(uv, ax), 0.0);
    vec3 disk = hot * ring * swirl * doppler * mix(1.0 - shadow, 1.0, near);
    // the far side bent up over the top, hugging the shadow; the photon ring
    float up = dot(r > 1e-3 ? uv / r : vec2(0.0), ax);
    // (squared by a product: GLSL's pow of a negative is undefined, and inside each ring it is negative)
    float ra = (r - 0.24) / 0.05;
    float rp = (r - 0.16) / 0.008;
    float arc = exp(-ra * ra) * smoothstep(-0.3, 0.6, up) * 0.9;
    float photon = exp(-rp * rp) * 0.9;
    vec3 light = disk + hot * arc + vCol0 * photon * 1.6;
    float edge = smoothstep(1.0, 0.85, r);
    c = vec4(light * edge, shadow * (1.0 - near * ring));
  } else {
    // the Lantern: a point in a glare, two beams sweeping round
    float a = uTime * 1.6;
    vec2 dir = vec2(cos(a), sin(a));
    float across = abs(dot(uv, vec2(-dir.y, dir.x)));
    float beam = exp(-across * 38.0) * exp(-r * 1.4) * 0.8;
    vec3 col = vCol0 * (exp(-r * 7.0) + beam) + vec3(5.0) * smoothstep(0.06, 0.03, r);
    c = vec4(col * smoothstep(1.0, 0.8, r), 0.0);
  }
  gl_FragColor = c * vK;
}`;

export function createLandmarks(parent, { skyFar }) {
  const n = LANDMARKS.length;
  const quad = new THREE.PlaneGeometry(2, 2);
  const geo = new THREE.InstancedBufferGeometry();
  geo.index = quad.index;
  geo.setAttribute('position', quad.attributes.position);
  geo.instanceCount = DRAWN; // (the nebula rows after them are written, never drawn)
  const inst = (size) => new THREE.InstancedBufferAttribute(new Float32Array(n * size), size).setUsage(THREE.DynamicDrawUsage);
  const A = { aCenter: inst(3), aSize: inst(1), aKind: inst(1), aCol0: inst(3), aCol1: inst(3), aK: inst(1), aAxis: inst(3) };
  for (const [k, a] of Object.entries(A)) geo.setAttribute(k, a);
  const col = new THREE.Color();
  LANDMARKS.forEach((l, i) => {
    A.aKind.setX(i, KIND[l.kind]);
    col.set(l.colors[0]).convertSRGBToLinear();
    A.aCol0.setXYZ(i, col.r, col.g, col.b);
    col.set(l.colors[1] ?? l.colors[0]).convertSRGBToLinear();
    A.aCol1.setXYZ(i, col.r, col.g, col.b);
    A.aAxis.setXYZ(i, MAW_AXIS.x, MAW_AXIS.y, MAW_AXIS.z);
  });

  const mat = new THREE.ShaderMaterial({
    vertexShader: VERT,
    fragmentShader: FRAG,
    uniforms: { uFar: { value: skyFar }, uHeight: { value: 1080 }, uCam: { value: new THREE.Vector3() }, uTime: { value: 0 } },
    // premultiplied: light adds, the shadow takes away what's behind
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
    update(camera, t = 0, { sector = 'main', groups = () => null, orbitT = t, height = globalThis.innerHeight || 1080 } = {}) {
      mat.uniforms.uTime.value = t;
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
        const k = here ? landK(dist, l.real) : 0;
        ks[i] = here ? k : 1;
        // a nebula: its row only (its name reads kOf); never drawn, its group never hidden
        if (l.kind === 'nebula') {
          A.aK.setX(i, 0);
          return;
        }
        const s = dist > 1e-6 ? skyFar / dist : 0;
        A.aCenter.setXYZ(i, camAt.x + dx * s, camAt.y + dy * s, camAt.z + dz * s);
        A.aSize.setX(i, drawnAngle(l.r, dist, l.least));
        // (under a pixel across it is not drawn: no speck held on the sky for a thing too far to see)
        const shown = pxAcross(drawnAngle(l.r, dist, l.least), camera.projectionMatrix.elements[5], height) >= SHOWN.least;
        A.aK.setX(i, shown ? k : 0);
        if (k > 0 && shown && !seen) {
          sphere.center.set(camAt.x + dx * s, camAt.y + dy * s, camAt.z + dz * s).applyMatrix4(parent.matrixWorld);
          sphere.radius = skyFar * Math.tan(drawnAngle(l.r, dist, l.least) / 2) * Math.SQRT2;
          seen = frustum.intersectsSphere(sphere);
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
      for (const a of Object.values(A)) a.needsUpdate = true;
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
