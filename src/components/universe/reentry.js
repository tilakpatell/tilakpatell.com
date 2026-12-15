// The way down into a planet's air (an entry: footScene.js flies the ship
// down its path, entry.js's fxAt says how far through the show it is): the
// bow shock wrapped round the ship's nose, white-hot at its tip and going
// orange back along it, flickering; streaks of it and sparks shed off its
// rim and streaming away behind; then the cloud deck, soft puffs rushing at
// and past the camera, and the white-out at its thickest, the whole view
// gone to cloud for a moment before it breaks out over the landing.
//
// Come down through a generated planet's own air (entry.js's descentFx), the show also holds in the
// cloud while the ground is made: the murk (`fx.murk`), veils behind the ship that take space and the
// ground past it into the cloud and leave the ship seen.
//
// Everything is in the planet's own frame (footScene adds `group` to its
// root, whose middle is the planet's), made once with the foot scene and
// hidden, so the first entry doesn't make shaders mid-flight. Four draws
// while it plays (the sheath, the streaks, all cloud layers, the white-out),
// none when it's done. With reduced motion the sheath's flicker is held still and
// the clouds don't rush: they fade in and out where they are. On phones,
// fewer streaks and puffs.
//
// createReentry({ small, reduced }) → { group, start({ cloud, glow }),
//   update(dt, { ship, dir, up, size, cam, fx, t }), stop(), dispose() }
// ship: the ship's middle; dir: the way it's going (unit); up: the ground's
// normal under it (unit); size: the ship's length; cam: { pos, look, up };
// fx: { burn, cloud, white, murk? }, 0…1 each; t: seconds since start().

import * as THREE from 'three';
import { createEntryCloud, nearGone } from './landing/entryCloud';

const V = THREE.Vector3;

// Measure the visible meshes once, in the pivot's unbanked frame. Their
// bounding boxes are already kept by the ship's fit. The lengths below
// include the pivot's scale to map units.
export function shockShape(model) {
  const pivot = model?.pivot;
  if (!pivot) return null;
  const hull = new THREE.Box3();
  const part = new THREE.Box3();
  const local = new THREE.Matrix4();
  pivot.updateWorldMatrix(true, true);
  const inverse = pivot.matrixWorld.clone().invert();
  pivot.traverseVisible((mesh) => {
    if (!mesh.isMesh || !mesh.geometry?.attributes.position) return;
    if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox();
    local.multiplyMatrices(inverse, mesh.matrixWorld);
    hull.union(part.copy(mesh.geometry.boundingBox).applyMatrix4(local));
  });
  return hull.isEmpty() ? null : hull.getSize(new V()).multiply(pivot.scale);
}

// the sheath, in ship lengths: its tip a little ahead of the nose, its
// inner shell and a wider, fainter one round it
const TIP = 0.55;
const INNER = { r: 0.45, len: 2.4 };
const OUTER = { r: 0.68, len: 3.1, ahead: 0.08 };

// the cloud deck, in map units: how far ahead the puffs are placed along
// the ground, how far out to either side of the way the ship's going, the
// band of heights they're in (from a little under where the ship was when
// it reached the deck to well over it, so it comes down through them and
// out under them), and how fast they rush at the camera on top of its own
// speed
const DECK = { far: 9, wide: 3, low: -0.5, high: 0.9, rush: 6 };
// The white-out: a sheet just in front of the lens (the camera's near plane
// on foot is 0.004), wide enough to fill any view up to 160 degrees across.
const WHITE_AT = 0.02;
const WHITE_SIZE = 2 * WHITE_AT * Math.tan((80 * Math.PI) / 180);

// The murk: what is past the ship gone into the cloud, while the ship is still seen. Veils stood
// behind the ship, facing the lens, each this many ship lengths past it, tested against depth and
// writing none: the ship and whatever is nearer are drawn clear over them, and what is further goes
// under one veil after another, so the ground under the ship thins away into the cloud rather than
// ending at a wall. Their share of the view together is the show's `murk`.
const MURK = [0.9, 2.2, 5, 11];

// A streak's head, as many times its glow colour: hot enough to glare. The
// universe's bloom (look.js's CHAIN) glares from a luminance of 1.2, its
// threshold less its knee. The default glow (#ff8a3c) is 0.40 in linear
// light, and a head's brightest point (STREAK_FRAG's just behind its tip) is
// 0.78 of it: at 3.2 that peaked at 0.98 and never glared, at 5.5 it's 1.70,
// in the knee, still under a spark's 1.94, the tails under the line.
const HEAD_HOT = 5.5;

// a little value noise, for the plasma's flicker
const NOISE_GLSL = `
float hash3(vec3 p) {
  p = fract(p * 0.3183099 + 0.1);
  p *= 17.0;
  return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
}
float noise3(vec3 x) {
  vec3 i = floor(x);
  vec3 f = fract(x);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(mix(hash3(i), hash3(i + vec3(1.0, 0.0, 0.0)), f.x), mix(hash3(i + vec3(0.0, 1.0, 0.0)), hash3(i + vec3(1.0, 1.0, 0.0)), f.x), f.y),
    mix(mix(hash3(i + vec3(0.0, 0.0, 1.0)), hash3(i + vec3(1.0, 0.0, 1.0)), f.x), mix(hash3(i + vec3(0.0, 1.0, 1.0)), hash3(i + vec3(1.0, 1.0, 1.0)), f.x), f.y),
    f.z);
}`;

// ── The bow shock ──

// Both shells in one geometry (one draw): each a paraboloid round +z, its
// tip at the middle and opening back down −z, in ship lengths. aLayer is 0
// on the inner one and 1 on the outer.
function sheathGeometry() {
  const RINGS = 40;
  const AROUND = 80;
  const pos = [];
  const normals = [];
  const layer = [];
  const index = [];
  for (const [k, shell] of [INNER, OUTER].entries()) {
    const base = pos.length / 3;
    const ahead = shell.ahead ?? 0;
    for (let i = 0; i <= RINGS; i++) {
      // (rings closer together at the tip, where it curves most)
      const s = (i / RINGS) ** 2;
      const r = shell.r * Math.sqrt(s);
      for (let j = 0; j <= AROUND; j++) {
        const a = (j / AROUND) * Math.PI * 2;
        const x = Math.cos(a) * r, y = Math.sin(a) * r;
        pos.push(x, y, ahead - s * shell.len);
        // Gradient of the paraboloid. The coincident tips and seam share
        // the same normal even on close views of the shock front.
        normals.push(2 * shell.len * x, 2 * shell.len * y, shell.r ** 2);
        layer.push(k);
      }
    }
    for (let i = 0; i < RINGS; i++) {
      for (let j = 0; j < AROUND; j++) {
        const a = base + i * (AROUND + 1) + j;
        const b = a + AROUND + 1;
        index.push(a, b, a + 1, a + 1, b, b + 1);
      }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('aLayer', new THREE.Float32BufferAttribute(layer, 1));
  geo.setIndex(index);
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.normalizeNormals();
  return geo;
}

const SHEATH_VERT = `
attribute float aLayer;
uniform float uTime;
uniform float uBurn;
varying vec3 vP;
varying vec3 vN;
varying vec3 vV;
varying float vLayer;
void main() {
  vP = position;
  vLayer = aLayer;
  vec3 p = position;
  // Pressure waves travel away from the smooth stagnation point.
  float phase = p.z * 23.0 + 9.0 * uTime;
  float wake = smoothstep(0.06, 1.45, -p.z);
  p.xy *= 1.0 + wake * uBurn * (0.054 * sin(phase + 13.0 * p.y) + 0.029 * sin(phase * 1.73 - 9.0 * p.x));
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  vN = normalMatrix * normal;
  vV = -mv.xyz;
  gl_Position = projectionMatrix * mv;
}`;

const SHEATH_FRAG = `
uniform float uTime;
uniform float uBurn;
uniform vec3 uGlow;
varying vec3 vP;
varying vec3 vN;
varying vec3 vV;
varying float vLayer;
${NOISE_GLSL}
void main() {
  // 0 at the tip, 1 at the open end
  float len = mix(${INNER.len.toFixed(2)}, ${OUTER.len.toFixed(2)}, vLayer);
  float s = clamp((${OUTER.ahead.toFixed(2)} * vLayer - vP.z) / len, 0.0, 1.0);
  // brightest where it's seen edge on, so it reads as a glow round the
  // ship, not a solid cone (clamped: pow() of anything below zero is NaN)
  float facing = abs(dot(normalize(vN), normalize(vV)));
  float rim = pow(clamp(1.0 - facing, 0.0, 1.0), 2.5);
  // The fast stream stretches the filaments aft. Smaller vortices roll
  // up away from the bow as the cooler gas mixes into the wake.
  vec3 q = vec3(vP.xy * 8.0, vP.z * 1.65 + uTime * 5.1);
  float eddy = noise3(q);
  q.xy += 1.15 * (eddy - 0.5) * smoothstep(0.04, 0.46, s);
  float n = eddy * 0.54 + noise3(q * 2.7 + 3.1) * 0.29 + noise3(q * 7.2) * 0.17;
  float flick = mix(0.87, 0.21 + 2.4 * n * n, smoothstep(0.0, 0.22, s));
  // white-hot at the tip, through yellow, to the glow colour
  vec3 col = mix(vec3(1.0, 0.96, 0.88), vec3(1.0, 0.72, 0.28), smoothstep(0.0, 0.1, s));
  col = mix(col, uGlow, smoothstep(0.08, 0.3, s));
  // above white near the tip, so the bloom catches it there and not all along
  float heat = mix(3.6, 0.7, smoothstep(0.0, 0.3, s));
  // a ragged end, gone well before the open end (nearest the camera)
  float tail = 1.0 - smoothstep(0.15 + 0.25 * n, 0.7, s);
  float filament = smoothstep(0.41, 0.74, n) * smoothstep(0.015, 0.17, s);
  float a = (0.034 + 0.11 * filament + rim) * tail * flick * heat * mix(1.0, 0.29, vLayer);
  gl_FragColor = vec4(col * a * uBurn, 1.0);
}`;

// ── The streaks and sparks ──

// Each a quad from its head (by the ship) back to its tail, turned about
// its own length to face the camera, so it never shows edge on.
const STREAK_VERT = `
attribute vec3 aHead;
attribute vec3 aTail;
attribute vec3 aLook;
varying vec2 vQ;
varying float vLife;
varying float vSpark;
void main() {
  vec3 h = (modelMatrix * vec4(aHead, 1.0)).xyz;
  vec3 t = (modelMatrix * vec4(aTail, 1.0)).xyz;
  vec3 p = mix(h, t, position.y);
  vec3 side = cross(t - h, cameraPosition - p);
  float l = length(side);
  p += (l > 1e-9 ? side / l : vec3(0.0)) * position.x * aLook.y;
  vQ = vec2(position.x * 2.0, position.y);
  // gone before it reaches the camera
  vLife = aLook.x * smoothstep(0.25, 0.6, distance(p, cameraPosition));
  vSpark = aLook.z;
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
}`;

const STREAK_FRAG = `
uniform vec3 uHot;
uniform vec3 uCool;
varying vec2 vQ;
varying float vLife;
varying float vSpark;
void main() {
  float across = clamp(1.0 - abs(vQ.x), 0.0, 1.0);
  float body = across * across * (3.0 - 2.0 * across);
  // brightest just behind its head, thinning away down its length
  float along = smoothstep(0.0, 0.12, vQ.y) * (1.0 - vQ.y) * (1.0 - vQ.y);
  vec3 col = mix(uCool, uHot, vLife * vLife);
  col = mix(col, vec3(3.2, 2.4, 1.4), vSpark);
  gl_FragColor = vec4(col * body * along * vLife, 1.0);
}`;

// ── The cloud deck ──

// one soft puff of cloud: lumpy (a few octaves of value noise), its alpha
// falling to nothing well inside the square, so no edge ever shows
function puffTexture() {
  const S = 128;
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d');
  const img = g.createImageData(S, S);
  const seed = Math.random() * 100;
  const hash = (x, y) => {
    const h = Math.sin(x * 127.1 + y * 311.7 + seed) * 43758.5453;
    return h - Math.floor(h);
  };
  const smooth = (t) => t * t * (3 - 2 * t);
  const value = (x, y) => {
    const ix = Math.floor(x);
    const iy = Math.floor(y);
    const fx = smooth(x - ix);
    const fy = smooth(y - iy);
    const a = hash(ix, iy) + (hash(ix + 1, iy) - hash(ix, iy)) * fx;
    const b = hash(ix, iy + 1) + (hash(ix + 1, iy + 1) - hash(ix, iy + 1)) * fx;
    return a + (b - a) * fy;
  };
  const fbm = (x, y) => value(x * 4, y * 4) * 0.5 + value(x * 8, y * 8) * 0.28 + value(x * 16, y * 16) * 0.14 + value(x * 32, y * 32) * 0.08;
  const step = (a, b, t) => smooth(Math.min(1, Math.max(0, (t - a) / (b - a))));
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const u = (x + 0.5) / S;
      const v = (y + 0.5) / S;
      const r = Math.hypot(u - 0.5, v - 0.5) * 2; // 0 in the middle, 1 at the sides
      // (fbm's mostly between a quarter and three quarters: stretched, so
      // the lumps show)
      const n = Math.min(1, Math.max(0, (fbm(u, v) - 0.3) / 0.45));
      // the lumps push its edge in and out, so it isn't a disc; and nothing
      // at all past 0.9 of the way out, whatever the lumps do
      const a = (1 - step(0.2, 0.95, r + (n - 0.5) * 0.5)) * (1 - step(0.7, 0.92, r)) * (0.2 + 0.8 * n);
      const o = (y * S + x) * 4;
      const shade = 150 + 105 * n;
      img.data[o] = img.data[o + 1] = img.data[o + 2] = shade;
      img.data[o + 3] = Math.round(255 * Math.min(1, a * 1.25));
    }
  }
  g.putImageData(img, 0, 0);
  return new THREE.CanvasTexture(c);
}

export function createReentry({ small = false, reduced = false } = {}) {
  const STREAKS = small ? 40 : 90;
  const PUFFS = small ? 14 : 28;
  const group = new THREE.Group();
  group.name = 'reentry';
  group.visible = false;

  // the bow shock
  const sheathGeo = sheathGeometry();
  const sheathMat = new THREE.ShaderMaterial({
    vertexShader: SHEATH_VERT,
    fragmentShader: SHEATH_FRAG,
    uniforms: { uTime: { value: 0 }, uBurn: { value: 0 }, uGlow: { value: new THREE.Color() } },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    forceSinglePass: true, // (added light: one pass draws the same as two)
  });
  const sheath = new THREE.Mesh(sheathGeo, sheathMat);
  sheath.frustumCulled = false;
  sheath.visible = false;
  sheath.renderOrder = 6; // (over the cloud deck: nearly all of it's further off than the ship)
  group.add(sheath);

  // the streaks and sparks: a pool, each held as an offset from the ship
  // (so they trail it wherever it turns) and shed in turn
  const streakGeo = new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0); // (across, and head to tail)
  const head = new Float32Array(STREAKS * 3);
  const tail = new Float32Array(STREAKS * 3);
  const look = new Float32Array(STREAKS * 3); // life (1 new … 0 gone), width, spark
  streakGeo.setAttribute('aHead', new THREE.InstancedBufferAttribute(head, 3).setUsage(THREE.DynamicDrawUsage));
  streakGeo.setAttribute('aTail', new THREE.InstancedBufferAttribute(tail, 3).setUsage(THREE.DynamicDrawUsage));
  streakGeo.setAttribute('aLook', new THREE.InstancedBufferAttribute(look, 3).setUsage(THREE.DynamicDrawUsage));
  const streakMat = new THREE.ShaderMaterial({
    vertexShader: STREAK_VERT,
    fragmentShader: STREAK_FRAG,
    uniforms: { uHot: { value: new THREE.Color() }, uCool: { value: new THREE.Color(0.55, 0.06, 0.02) } },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    forceSinglePass: true,
  });
  const streaks = new THREE.InstancedMesh(streakGeo, streakMat, STREAKS);
  streaks.frustumCulled = false;
  streaks.visible = false;
  streaks.renderOrder = 6;
  group.add(streaks);
  const streakV = Array.from({ length: STREAKS }, () => ({ off: new V(), v: new V(), age: 1, max: 1, len: 0, width: 0, spark: 0 }));
  let nextStreak = 0;
  let owed = 0;

  // the cloud deck: a pool of puffs, placed ahead and recycled once past
  const puffTex = puffTexture();
  // The same instanced quads draw the depth slices (back to front)
  // and the wisps closer to the eye, in a single draw.
  const slices = (small ? MURK.filter((_, i) => i % 2 === 1) : [...MURK]).reverse();
  const count = slices.length + PUFFS;
  const cloudGeo = new THREE.PlaneGeometry(1, 1);
  const puffAt = new Float32Array(count * 4); // middle, size
  const puffLook = new Float32Array(count * 2); // opacity, turn
  cloudGeo.setAttribute('aPuff', new THREE.InstancedBufferAttribute(puffAt, 4).setUsage(THREE.DynamicDrawUsage));
  cloudGeo.setAttribute('aLook', new THREE.InstancedBufferAttribute(puffLook, 2).setUsage(THREE.DynamicDrawUsage));
  const bank = createEntryCloud(small, puffTex);
  const clouds = new THREE.InstancedMesh(cloudGeo, bank.material, count);
  clouds.onBeforeRender = (renderer, scene, camera) => {
    bank.material.uniforms.uFar.value = camera.far * 0.9;
  };
  clouds.frustumCulled = false;
  clouds.visible = false;
  // before the sheath and streaks (the puffs nearer the camera than the
  // ship are faded out already: NEAR) and the white-out
  clouds.renderOrder = 5;
  group.add(clouds);
  const puffV = Array.from({ length: PUFFS }, () => ({ p: new V(), r: 0, size: 1, age: 0, alive: false, turn: 0 }));
  let seeded = false;
  let deck = 0; // where the deck is: the ship's distance from the planet's middle as it reached it

  // the white-out: over everything
  const whiteGeo = new THREE.PlaneGeometry(1, 1);
  const whiteMat = new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0, depthTest: false, depthWrite: false, fog: false });
  const white = new THREE.Mesh(whiteGeo, whiteMat);
  white.frustumCulled = false;
  white.visible = false;
  white.renderOrder = 1000;
  // placed on the camera as it's drawn (shaken and all, by whatever shakes
  // it), not as it was asked to be, so no shake can carry the lens through it;
  // and in front of its near plane, whatever that is (on foot it's 0.004, so
  // WHITE_AT; flying in the universe it's 0.06 or more, which would cut it off)
  const whiteAt = new THREE.Matrix4();
  const whiteScale = new THREE.Matrix4();
  white.onBeforeRender = (renderer, scene, camera) => {
    const at = Math.max(WHITE_AT, camera.near * 2);
    const k = (WHITE_SIZE / WHITE_AT) * at;
    whiteAt.makeTranslation(0, 0, -at).multiply(whiteScale.makeScale(k, k, 1));
    white.matrixWorld.multiplyMatrices(camera.matrixWorld, whiteAt);
  };
  group.add(white);

  // scratch, so a frame makes nothing
  const side = new V();
  const lift = new V();
  const fwd = new V();
  const level = new V();
  const flank = new V();
  const tmp = new V();
  const m = new THREE.Matrix4();
  const X = new V(1, 0, 0);
  const Y = new V(0, 1, 0);
  const rand = (a, b) => a + Math.random() * (b - a);

  // two directions square to `d` and each other, `d` the third (the first
  // level with the ground where it can be)
  const across = (d, up) => {
    side.crossVectors(d, up);
    if (side.lengthSq() < 1e-8) side.crossVectors(d, Math.abs(d.x) < 0.9 ? X : Y);
    side.normalize();
    lift.crossVectors(side, d);
  };

  const shed = (ship, dir, size, span, depth) => {
    const sv = streakV[nextStreak];
    nextStreak = (nextStreak + 1) % STREAKS;
    // off the sheath's rim, somewhere round it a little behind the tip
    const s = rand(0.06, 0.32);
    const r = INNER.r * Math.sqrt(s) * rand(0.85, 1.05);
    const a = Math.random() * Math.PI * 2;
    const ca = Math.cos(a);
    const sa = Math.sin(a);
    sv.off.copy(dir).multiplyScalar((TIP - s * INNER.len) * size);
    sv.off.addScaledVector(side, ca * r * span).addScaledVector(lift, sa * r * depth);
    // back along the way it's going, drifting out a little
    sv.v.copy(dir).multiplyScalar(-rand(4, 8) * size);
    sv.v.addScaledVector(side, ca * rand(0.2, 1) * size).addScaledVector(lift, sa * rand(0.2, 1) * size);
    sv.spark = Math.random() < 0.3 ? 1 : 0;
    sv.age = 0;
    sv.max = sv.spark ? rand(0.2, 0.45) : rand(0.14, 0.34);
    sv.len = (sv.spark ? rand(0.05, 0.12) : rand(0.35, 1.1)) * size;
    sv.width = (sv.spark ? rand(0.014, 0.024) : rand(0.022, 0.045)) * size;
    if (sv.spark) sv.v.multiplyScalar(0.8).addScaledVector(side, rand(-1, 1) * size).addScaledVector(lift, rand(-1, 1) * size);
  };

  // the way the ship's going along the ground, and square to it, both
  // level with the ground under it
  const flat = (dir, up) => {
    level.copy(dir).addScaledVector(up, -dir.dot(up));
    if (level.lengthSq() < 1e-8) level.copy(side); // (straight down: any way along the ground)
    level.normalize();
    flank.crossVectors(level, up);
  };

  // Borrow the map's already compiled landing lights during the filmed
  // descent. Inverse-square falloff makes the same spill reach the hull
  // at every ship scale when its power grows with length squared.
  let borrowed = null;
  const dark = () => {
    if (borrowed) for (const lamp of borrowed) lamp.intensity = 0;
    borrowed = null;
  };
  const illuminate = (lamps, origin, radius, ship, dir, up, sun, size, fx) => {
    if (lamps !== borrowed) dark();
    if (!lamps?.length || !origin || reduced) return;
    borrowed = lamps;
    const burn = fx.burn;
    const daylight = THREE.MathUtils.smoothstep(up.dot(sun), -0.25, 0.4);
    const scatter = (0.4 * (fx.sky ?? 0) + 0.8 * fx.cloud) * (0.25 + 0.75 * daylight);
    const power = size * size;
    const clearance = radius ? Math.max(0, ship.length() - radius) : Infinity;
    // Over and under the bow, then the sky and the deck reflected from
    // below. On a single slot the bow light fades into the cloud bounce.
    for (let i = 0; i < lamps.length; i++) {
      const lamp = lamps[i];
      const bow = i < 2 && (lamps.length > 1 || burn > 0);
      const sign = i === 1 || i === 3 || lamps.length === 1 ? -1 : 1;
      const reach = bow ? 0.26 : 0.85;
      const offset = sign < 0 ? Math.min(reach, 0.4 * clearance / size) : reach;
      lamp.position.copy(origin).add(ship).addScaledVector(dir, (bow ? 0.54 : -0.2) * size);
      lamp.position.addScaledVector(lift, sign * offset * size);
      lamp.color.copy(bow ? sheathMat.uniforms.uGlow.value : bank.color);
      // On a small planet a carrier's bounced light would otherwise
      // illuminate a patch of the planet directly underneath the ship.
      const gap = radius ? lamp.position.distanceTo(origin) - radius : Infinity;
      lamp.distance = Math.min(size * (bow ? 1.15 : 2), 0.95 * Math.max(0, gap));
      lamp.intensity = gap <= 0 ? 0 : power * (offset / reach) ** 2 * (bow ? 0.55 * burn : scatter);
    }
  };

  // a puff placed ahead of the camera along the ground, somewhere in the
  // deck's band of heights (anywhere along it the first time, then out at
  // the far end)
  const place = (pv, cam, ahead) => {
    pv.p.copy(cam.pos).addScaledVector(level, ahead).addScaledVector(flank, rand(-1, 1) * DECK.wide);
    pv.r = deck + rand(DECK.low, DECK.high);
    pv.p.setLength(pv.r);
    pv.size = rand(0.7, 2.3);
    pv.turn = Math.random() * Math.PI * 2;
    pv.age = 0;
    pv.alive = true;
  };

  const clearPools = () => {
    for (const sv of streakV) sv.age = sv.max;
    for (const pv of puffV) pv.alive = false;
    look.fill(0);
    puffLook.fill(0);
    owed = 0;
    seeded = false;
  };

  const hideAll = () => {
    dark();
    group.visible = false;
    sheath.visible = false;
    streaks.visible = false;
    clouds.visible = false;
    white.visible = false;
  };

  return {
    group,
    releaseLights: dark,

    // cloud: the cloud deck's colour (the landing sky's horizon); glow: the
    // plasma's outer colour
    start({ cloud = '#ffffff', glow = '#ff8a3c' } = {}) {
      dark();
      clearPools();
      whiteMat.color.set(cloud);
      bank.color.set(cloud);
      sheathMat.uniforms.uGlow.value.set(glow);
      streakMat.uniforms.uHot.value.set(glow).multiplyScalar(HEAD_HOT);
      group.visible = true;
    },

    update(dt, { ship, dir, up, size, shape, attitude, cam, fx, t, sun = up, lamps, origin, radius }) {
      const { burn, cloud, white: whiteK } = fx;
      if (attitude) {
        side.set(1, 0, 0).applyQuaternion(attitude);
        lift.set(0, 1, 0).applyQuaternion(attitude);
      } else across(dir, up);
      illuminate(whiteK >= 1 ? null : lamps, origin, radius, ship, dir, up, sun, size, fx);
      // At the middle of the hull the inner paraboloid's diameter is
      // about 0.43 lengths. Fit it to the actual beam and depth, with a
      // small stand-off for thin wings. The sparks follow that same rim.
      const span = shape ? Math.max(0.5 * size, 2.5 * shape.x) : size;
      const depth = shape ? Math.max(0.5 * size, 2.5 * shape.y) : size;
      const bow = shape ? Math.max(0.5 * size, shape.z) : size;

      // the bow shock: round the nose, drawn out a little as it gets hotter
      sheath.visible = burn > 0.001;
      if (sheath.visible) {
        sheath.position.copy(ship).addScaledVector(dir, TIP * bow);
        sheath.quaternion.setFromRotationMatrix(m.makeBasis(side, tmp.crossVectors(dir, side), dir));
        sheath.scale.set(span, depth, bow * (0.75 + 0.3 * burn));
        sheathMat.uniforms.uBurn.value = burn;
        sheathMat.uniforms.uTime.value = reduced ? 0 : t;
      }

      // the streaks: shed in proportion to the burn, each streaming back
      // (held to the pool: a long frame sheds each streak once, not over and over)
      owed = Math.min(STREAKS, owed + burn * (small ? 110 : 240) * dt);
      while (owed >= 1) {
        owed -= 1;
        shed(ship, dir, bow, span, depth);
      }
      let anyStreak = false;
      for (let i = 0; i < STREAKS; i++) {
        const sv = streakV[i];
        const o = i * 3;
        if (sv.age >= sv.max) {
          look[o] = look[o + 1] = 0; // (no width: nothing drawn)
          continue;
        }
        sv.age = Math.min(sv.max, sv.age + dt);
        anyStreak = true;
        sv.off.addScaledVector(sv.v, dt);
        tmp.copy(ship).add(sv.off);
        head[o] = tmp.x;
        head[o + 1] = tmp.y;
        head[o + 2] = tmp.z;
        // drawn out behind its head, along the way it's going
        const grow = Math.min(1, sv.age / 0.05);
        tmp.addScaledVector(fwd.copy(sv.v).normalize(), sv.len * grow);
        tail[o] = tmp.x;
        tail[o + 1] = tmp.y;
        tail[o + 2] = tmp.z;
        look[o] = 1 - sv.age / sv.max;
        look[o + 1] = sv.width * grow; // (a sliver at first, not a block)
        look[o + 2] = sv.spark;
      }
      streaks.visible = anyStreak;
      if (anyStreak) {
        streakGeo.attributes.aHead.needsUpdate = true;
        streakGeo.attributes.aTail.needsUpdate = true;
        streakGeo.attributes.aLook.needsUpdate = true;
      }

      // the cloud deck
      if (cloud > 0.001) {
        if (!seeded) deck = ship.length();
        flat(dir, up);
        fwd.subVectors(cam.look, cam.pos).normalize();
        for (let i = 0; i < PUFFS; i++) {
          const pv = puffV[i];
          if (!pv.alive) place(pv, cam, (seeded ? rand(0.7, 1) : rand(0.05, 1)) * DECK.far);
          // rushing at the camera along the ground, over and above its own
          // speed, keeping its height (not with reduced motion: there they
          // sit where they are)
          if (!reduced) pv.p.addScaledVector(level, -DECK.rush * dt).setLength(pv.r);
          pv.age += dt;
          tmp.subVectors(pv.p, cam.pos);
          // faded right out at the lens (so its slot goes back ahead rather
          // than waiting to pass), or left out to the side where the way has
          // turned
          if (tmp.dot(fwd) < nearGone(pv.size) || Math.abs(tmp.dot(flank)) > DECK.wide * 1.6 || tmp.dot(level) > DECK.far * 1.4) {
            place(pv, cam, rand(0.7, 1) * DECK.far);
            tmp.subVectors(pv.p, cam.pos);
          }
          const index = i + slices.length;
          const o = index * 4;
          puffAt[o] = pv.p.x;
          puffAt[o + 1] = pv.p.y;
          puffAt[o + 2] = pv.p.z;
          puffAt[o + 3] = pv.size;
          // faded in as it's placed, and in from the far end
          const far = 1 - THREE.MathUtils.smoothstep(tmp.dot(level), DECK.far * 0.8, DECK.far * 1.1);
          puffLook[index * 2] = Math.min(1, pv.age / 0.4) * far;
          puffLook[index * 2 + 1] = pv.turn;
        }
        seeded = true;
        cloudGeo.attributes.aLook.needsUpdate = true;
      } else if (seeded) {
        // the deck's behind: the next one starts again round the camera
        for (const pv of puffV) pv.alive = false;
        seeded = false;
      }

      // the white-out: a sheet just in front of the lens, facing it (placed as it's drawn: above)
      white.visible = whiteK > 0.001;
      if (white.visible) whiteMat.opacity = Math.min(1, whiteK);

      const murk = Math.min(1, fx.murk ?? 0);
      clouds.visible = seeded || murk > 0.001;
      if (clouds.visible) {
        clouds.count = seeded ? count : slices.length;
        for (let i = 0; i < slices.length; i++) {
          ship.toArray(puffAt, i * 4);
          puffAt[i * 4 + 3] = -slices[i];
        }
        cloudGeo.attributes.aPuff.needsUpdate = true;
        bank.update({ ship, dir, size, up, cam, sun, t: reduced ? 0 : t, cloud, murk, slices: slices.length });
      }
      group.visible = sheath.visible || streaks.visible || clouds.visible || white.visible;
    },

    // everything gone at once
    stop() {
      clearPools();
      hideAll();
    },

    dispose() {
      hideAll();
      group.removeFromParent();
      streaks.dispose();
      clouds.dispose();
      for (const thing of [sheathGeo, sheathMat, streakGeo, streakMat, cloudGeo, bank.material, puffTex, whiteGeo, whiteMat]) thing.dispose();
    },
  };
}
