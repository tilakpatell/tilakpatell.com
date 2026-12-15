// The air under a room's lamps: light falling from each fixture through the
// haze of a closed deck, and the dust that drifts through it, on the classic
// renderer, knowing no world. A room says where its lamps hang (a beam a
// row of fixtures); this draws the rest.
//
// - The shafts. Each beam is a frustum under its lamp, as wide as the lamp
//   at the top and `spread` wider each side at the floor. Its light is
//   marched through the box that holds it, in the box's own space, at a few
//   jittered steps a pixel, and cut where the scene's depth says a wall or a
//   floor stands, so a shaft ends on the deck and never shows through a
//   bulkhead. What a step adds is the beam's density there (beamDensity):
//   soft at the edges, thinning as it spreads (the lamp's light over a wider
//   area) and as it falls. The march is drawn into a smaller picture (the
//   level's `scale`) and added over the scene before the bloom, so a shaft
//   is tone-mapped with the room and does not blow out.
// - The haze. All the room's air, a faint veil that grows with distance up
//   to `reach` metres (a window's view is through the room's air, not
//   through space's), in the room's own light colour.
// - The dust. Motes placed in the beams (spawnMotes), each as bright as the
//   beam is where it hangs, drifting slowly and glinting as it turns: one
//   draw for the lot, the moving in the vertex shader.
//
// Every level draws all three (docs/health/RULES.md, “Photoreal”, every
// level the same picture): a lower one takes fewer steps, a smaller picture
// and fewer motes (AIR).
//
//   AIR, airFor(level)                    what each level spends
//   beamBox(beam) → { centre, size, top } the box that holds a beam, and its top's half-widths in the box's units  (pure)
//   beamDensity(p, top, fall) → 0…1       the beam's density at a point in its box's units  (pure)
//   rayBox(o, d) → [t0, t1] | null        a ray through the unit box about the origin  (pure)
//   spawnMotes(beams, n, rand) → { positions, light }  motes placed in the beams  (pure)
//   new LampAirPass({ beams, camera, level, haze, reach })   the pass: shafts and haze, added over the read buffer
//   createMotes(beams, { level, size }) → THREE.Points       the dust, for the room's scene

import * as THREE from 'three';
import { FullScreenQuad, Pass } from 'three/examples/jsm/postprocessing/Pass.js';

export const AIR = Object.freeze({
  ultra: Object.freeze({ steps: 16, scale: 0.5, motes: 2400 }),
  high: Object.freeze({ steps: 12, scale: 0.5, motes: 1600 }),
  mid: Object.freeze({ steps: 8, scale: 0.5, motes: 900 }),
  low: Object.freeze({ steps: 6, scale: 0.35, motes: 500 }),
});
export const airFor = (level) => AIR[level] ?? AIR.high;

// How fast a shaft thins as it falls, a share of its light per drop.
export const FALL = 0.7;
// How much of a beam's half-width is a soft edge.
export const SOFT = 0.65;
// The scattering a metre of beam adds, before the beam's own strength.
export const SIGMA = 0.012;

const smooth = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

// A beam: { at: [x, y, z] the middle of the lamp's face, size: [w, d] the
// lamp's width (x) and depth (z), drop: metres to the floor, spread: metres
// each side the light widens by the floor, colour: [r, g, b] linear,
// strength }.
export function beamBox({ at, size: [w, d], drop, spread = 0 }) {
  const sx = w + 2 * spread;
  const sz = d + 2 * spread;
  return {
    centre: [at[0], at[1] - drop / 2, at[2]],
    size: [sx, drop, sz],
    top: [(0.5 * w) / sx, (0.5 * d) / sz],
  };
}

// p in the box's units (each axis −0.5 … 0.5, the lamp at y = +0.5).
export function beamDensity([x, y, z], [tx, tz], fall = FALL) {
  if (Math.abs(x) > 0.5 || Math.abs(y) > 0.5 || Math.abs(z) > 0.5) return 0;
  const h = 0.5 - y; // 0 at the lamp, 1 at the floor
  const hx = tx + (0.5 - tx) * h;
  const hz = tz + (0.5 - tz) * h;
  const edge = (1 - smooth(hx * (1 - SOFT), hx, Math.abs(x))) * (1 - smooth(hz * (1 - SOFT), hz, Math.abs(z)));
  const spreadOut = 0.3 + 0.7 * ((tx * tz) / (hx * hz));
  return edge * spreadOut * Math.exp(-fall * h);
}

export function rayBox(o, d) {
  let t0 = -Infinity;
  let t1 = Infinity;
  for (let i = 0; i < 3; i++) {
    if (Math.abs(d[i]) < 1e-12) {
      if (o[i] < -0.5 || o[i] > 0.5) return null;
      continue;
    }
    const a = (-0.5 - o[i]) / d[i];
    const b = (0.5 - o[i]) / d[i];
    t0 = Math.max(t0, Math.min(a, b));
    t1 = Math.min(t1, Math.max(a, b));
  }
  t0 = Math.max(t0, 0);
  return t1 > t0 ? [t0, t1] : null;
}

// Motes shared over the beams by how much light each holds (its volume
// times its strength), each placed where the beam is, and as bright.
export function spawnMotes(beams, n, rand = Math.random) {
  const boxes = beams.map(beamBox);
  const weights = beams.map((b, i) => boxes[i].size[0] * boxes[i].size[1] * boxes[i].size[2] * (b.strength ?? 1));
  const total = weights.reduce((a, b) => a + b, 0);
  const positions = new Float32Array(n * 3);
  const light = new Float32Array(n * 3);
  if (!(total > 0)) return { positions, light, count: 0 };
  let k = 0;
  for (let i = 0; i < n; i++) {
    let r = rand() * total;
    let b = 0;
    while (b < beams.length - 1 && r > weights[b]) r -= weights[b++];
    const { centre, size, top } = boxes[b];
    // a few tries for a place the beam lights; the dark ones are kept dim
    let p = [0, 0, 0];
    let dens = 0;
    for (let t = 0; t < 4 && dens < 0.15; t++) {
      p = [rand() - 0.5, rand() - 0.5, rand() - 0.5];
      dens = beamDensity(p, top);
    }
    positions.set([centre[0] + p[0] * size[0], centre[1] + p[1] * size[1], centre[2] + p[2] * size[2]], k * 3);
    const c = beams[b].colour ?? [1, 1, 1];
    const s = (beams[b].strength ?? 1) * dens;
    light.set([c[0] * s, c[1] * s, c[2] * s], k * 3);
    k++;
  }
  return { positions, light, count: k };
}

const DENSITY_GLSL = /* glsl */ `
float beamDensity(vec3 p, vec2 top, float fall) {
  vec3 q = abs(p);
  if (max(q.x, max(q.y, q.z)) > 0.5) return 0.0;
  float h = 0.5 - p.y;
  vec2 hw = top + (0.5 - top) * h;
  float edge = (1.0 - smoothstep(hw.x * ${(1 - SOFT).toFixed(3)}, hw.x, q.x)) * (1.0 - smoothstep(hw.y * ${(1 - SOFT).toFixed(3)}, hw.y, q.z));
  float spreadOut = 0.3 + 0.7 * (top.x * top.y) / (hw.x * hw.y);
  return edge * spreadOut * exp(-fall * h);
}`;

const BEAM_VERT = /* glsl */ `
varying vec3 vLocal;
varying vec3 vView;
void main() {
  vLocal = position;
  vec4 view = modelViewMatrix * vec4(position, 1.0);
  vView = view.xyz;
  gl_Position = projectionMatrix * view;
}`;

const BEAM_FRAG = /* glsl */ `
#include <packing>
uniform sampler2D tDepth;
uniform vec2 uResolution;
uniform float uNear;
uniform float uFar;
uniform vec3 uCamLocal;
uniform vec2 uTop;
uniform float uFall;
uniform vec3 uLight;
uniform float uFrame;
varying vec3 vLocal;
varying vec3 vView;
${DENSITY_GLSL}
void main() {
  vec2 uv = gl_FragCoord.xy / uResolution;
  float viewZ = perspectiveDepthToViewZ(texture2D(tDepth, uv).x, uNear, uFar);
  float fragDist = length(vView);
  vec3 dir = vView / fragDist;
  float sceneDist = viewZ / min(dir.z, -1e-4);
  vec3 d = vLocal - uCamLocal;
  d += sign(d) * 1e-6 + vec3(equal(d, vec3(0.0))) * 1e-6;
  vec3 ta = (-0.5 - uCamLocal) / d;
  vec3 tb = (0.5 - uCamLocal) / d;
  vec3 lo = min(ta, tb);
  vec3 hi = max(ta, tb);
  float t0 = max(max(lo.x, lo.y), max(lo.z, 0.0));
  float t1 = min(min(hi.x, hi.y), hi.z);
  t1 = min(t1, sceneDist / fragDist);
  if (t1 <= t0) discard;
  float dt = (t1 - t0) / float(STEPS);
  // (interleaved gradient noise, turned a little each frame, so the steps' bands dissolve)
  float jitter = fract(52.9829189 * fract(dot(gl_FragCoord.xy + uFrame * 5.588238, vec2(0.06711056, 0.00583715))));
  float sum = 0.0;
  for (int i = 0; i < STEPS; i++) sum += beamDensity(uCamLocal + d * (t0 + (float(i) + jitter) * dt), uTop, uFall);
  gl_FragColor = vec4(uLight * sum * fragDist * dt, 1.0);
}`;

const QUAD_VERT = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';

const HAZE_FRAG = /* glsl */ `
#include <packing>
uniform sampler2D tDepth;
uniform float uNear;
uniform float uFar;
uniform mat4 uProjInv;
uniform vec3 uHaze;
uniform float uSigma;
uniform float uReach;
varying vec2 vUv;
void main() {
  float depth = texture2D(tDepth, vUv).x;
  vec4 clip = vec4(vUv * 2.0 - 1.0, depth * 2.0 - 1.0, 1.0);
  vec4 view = uProjInv * clip;
  float d = min(length(view.xyz / view.w), uReach);
  gl_FragColor = vec4(uHaze * (1.0 - exp(-uSigma * d)), 1.0);
}`;

const ADD_FRAG = 'uniform sampler2D tAir; varying vec2 vUv; void main() { gl_FragColor = vec4(texture2D(tAir, vUv).rgb, 1.0); }';

// The room's haze: `haze` its colour (linear) at full, `sigma` per metre.
export class LampAirPass extends Pass {
  constructor({ beams = [], camera, level = 'high', haze = [0.02, 0.025, 0.03], sigma = 0.035, reach = 40 } = {}) {
    super();
    this.needsSwap = false;
    this.camera = camera;
    this.frame = 0;
    const { steps, scale } = airFor(level);
    this.scale = scale;
    this.target = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
    this.shared = {
      tDepth: { value: null },
      uResolution: { value: new THREE.Vector2(1, 1) },
      uNear: { value: camera?.near ?? 0.1 },
      uFar: { value: camera?.far ?? 1000 },
      uFrame: { value: 0 },
    };
    this.air = new THREE.Scene();
    const unit = new THREE.BoxGeometry(1, 1, 1);
    this.unit = unit;
    this.beams = beams.map((beam) => {
      const { centre, size, top } = beamBox(beam);
      const c = beam.colour ?? [1, 1, 1];
      const s = (beam.strength ?? 1) * SIGMA;
      const material = new THREE.ShaderMaterial({
        defines: { STEPS: steps },
        uniforms: {
          ...this.shared,
          uCamLocal: { value: new THREE.Vector3() },
          uTop: { value: new THREE.Vector2(...top) },
          uFall: { value: beam.fall ?? FALL },
          uLight: { value: new THREE.Vector3(c[0] * s, c[1] * s, c[2] * s) },
        },
        vertexShader: BEAM_VERT,
        fragmentShader: BEAM_FRAG,
        side: THREE.BackSide,
        depthTest: false,
        depthWrite: false,
        transparent: true,
        blending: THREE.AdditiveBlending,
      });
      const mesh = new THREE.Mesh(unit, material);
      mesh.position.fromArray(centre);
      mesh.scale.fromArray(size);
      if (beam.yaw) mesh.rotation.y = beam.yaw;
      mesh.frustumCulled = true;
      mesh.updateMatrixWorld();
      this.air.add(mesh);
      return mesh;
    });
    this.hazeMaterial = new THREE.ShaderMaterial({
      uniforms: {
        tDepth: this.shared.tDepth,
        uNear: this.shared.uNear,
        uFar: this.shared.uFar,
        uProjInv: { value: new THREE.Matrix4() },
        uHaze: { value: new THREE.Vector3(...haze) },
        uSigma: { value: sigma },
        uReach: { value: reach },
      },
      vertexShader: QUAD_VERT,
      fragmentShader: HAZE_FRAG,
      depthTest: false,
      depthWrite: false,
    });
    this.addMaterial = new THREE.ShaderMaterial({
      uniforms: { tAir: { value: this.target.texture } },
      vertexShader: QUAD_VERT,
      fragmentShader: ADD_FRAG,
      depthTest: false,
      depthWrite: false,
      transparent: true,
      blending: THREE.AdditiveBlending,
    });
    this.quad = new FullScreenQuad(this.hazeMaterial);
    this.local = new THREE.Vector3();
  }

  setSize(width, height) {
    const w = Math.max(1, Math.round(width * this.scale));
    const h = Math.max(1, Math.round(height * this.scale));
    this.target.setSize(w, h);
    this.shared.uResolution.value.set(w, h);
  }

  render(renderer, writeBuffer, readBuffer) {
    const camera = this.camera;
    const depth = readBuffer.depthTexture;
    if (!camera || !depth) return;
    this.shared.tDepth.value = depth;
    this.shared.uNear.value = camera.near;
    this.shared.uFar.value = camera.far;
    this.shared.uFrame.value = this.frame = (this.frame + 1) % 64;
    this.hazeMaterial.uniforms.uProjInv.value.copy(camera.projectionMatrixInverse);
    for (const mesh of this.beams) mesh.material.uniforms.uCamLocal.value.copy(mesh.worldToLocal(this.local.copy(camera.position)));
    const auto = renderer.autoClear;
    renderer.autoClear = false;
    renderer.setRenderTarget(this.target);
    this.quad.material = this.hazeMaterial;
    this.quad.render(renderer);
    renderer.render(this.air, camera);
    renderer.setRenderTarget(this.renderToScreen ? null : readBuffer);
    this.quad.material = this.addMaterial;
    this.quad.render(renderer);
    renderer.autoClear = auto;
  }

  dispose() {
    this.target.dispose();
    this.unit.dispose();
    for (const mesh of this.beams) mesh.material.dispose();
    this.hazeMaterial.dispose();
    this.addMaterial.dispose();
    this.quad.dispose();
  }
}

const MOTE_VERT = /* glsl */ `
attribute vec3 aLight;
attribute float aSeed;
uniform float uTime;
uniform float uSize;
varying vec3 vLight;
void main() {
  float s = aSeed * 6.2831;
  // a slow wander a few centimetres about where it hangs, and a slower sink
  vec3 p = position + vec3(sin(uTime * 0.21 + s) * 0.09, sin(uTime * 0.13 + s * 1.7) * 0.06 - 0.02 * sin(uTime * 0.05 + s), cos(uTime * 0.17 + s * 2.3) * 0.09);
  vec4 view = modelViewMatrix * vec4(p, 1.0);
  // (a fleck catches the light as it turns)
  float glint = 0.35 + 0.65 * pow(0.5 + 0.5 * sin(uTime * (0.8 + aSeed * 1.6) + s * 3.0), 6.0);
  vLight = aLight * glint;
  gl_PointSize = clamp(uSize / -view.z, 1.0, 6.0);
  gl_Position = projectionMatrix * view;
}`;

const MOTE_FRAG = /* glsl */ `
varying vec3 vLight;
void main() {
  vec2 q = gl_PointCoord * 2.0 - 1.0;
  float a = 1.0 - smoothstep(0.2, 1.0, dot(q, q));
  gl_FragColor = vec4(vLight * a, 1.0);
}`;

// `size`: a mote's width in pixels at a metre, at the canvas's pixel ratio.
export function createMotes(beams, { level = 'high', size = 5, seed = 7, brightness = 0.9 } = {}) {
  let s = seed >>> 0 || 1;
  const rand = () => ((s = Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296;
  const { positions, light, count } = spawnMotes(beams, airFor(level).motes, rand);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions.subarray(0, count * 3), 3));
  geometry.setAttribute('aLight', new THREE.BufferAttribute(light.subarray(0, count * 3).map((v) => v * brightness), 3));
  geometry.setAttribute('aSeed', new THREE.BufferAttribute(Float32Array.from({ length: count }, rand), 1));
  const material = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uSize: { value: size } },
    vertexShader: MOTE_VERT,
    fragmentShader: MOTE_FRAG,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const points = new THREE.Points(geometry, material);
  points.name = 'lamp-air-motes';
  points.frustumCulled = false;
  points.renderOrder = 2;
  points.tick = (seconds) => {
    material.uniforms.uTime.value = seconds;
  };
  points.setPixelRatio = (ratio) => {
    material.uniforms.uSize.value = size * ratio;
  };
  return points;
}
