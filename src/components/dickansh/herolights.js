// The lights a house wears for a wedding in Hyderabad, on the mansion at
// Granby Ct: serial sets hung down its front from the eaves, strand beside
// strand, every strand a waterfall of bulbs running down (warm white and
// gold, and a coloured strand here and there, as the electrician strings
// them); colour washed up its white walls from the lawn between the
// windows, magenta and gold and violet; and on the grass, the pool of light
// each lamp throws (under the stalls, along the carpet, round the gazebo,
// the mandap and the heart). None of it lights anything: it glows, so it
// costs a draw a kind and no light at all, and the world's bloom does the rest.
//
// partyLights(scene, { detail }) → { update(dt, t), setView(px), dispose }
//   (px: pixels for a metre at a metre away, as ./herofx.js's)

import * as THREE from 'three';
import { glowMap } from '../../lib/three/glowMaps';
import { HOUSE, LEVEL } from './granbyplan';

// (the house's soft round glow, for the light on the grass: made once)
let roundGlow = null;

const STRAND_VS = /* glsl */ `
attribute float aPhase;
attribute vec3 aColor;
uniform float time;
uniform float px;
uniform float size;
varying vec3 vColor;
varying float vOn;
void main() {
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mv;
  gl_PointSize = clamp(size * px / max(0.1, -mv.z), 1.5, 48.0);
  float run = 0.5 + 0.5 * sin(aPhase + time * 4.0);
  vOn = 0.3 + 0.7 * run * run * run;
  vColor = aColor;
}`;
const STRAND_FS = /* glsl */ `
varying vec3 vColor;
varying float vOn;
void main() {
  float d = length(gl_PointCoord - 0.5) * 2.0;
  if (d > 1.0) discard;
  float core = smoothstep(0.42, 0.05, d);
  float halo = (1.0 - d) * (1.0 - d) * 0.45;
  gl_FragColor = vec4(vColor * vOn * (core * 2.6 + halo), 1.0);
}`;

const WARM = ['#ffd890', '#ffe8b8', '#ffb347'];
const BRIGHT = ['#ff5aa8', '#5ad0ff', '#7aff6a'];

// the strands down a front: x0…x1 every `gap`, from the eaves at `top` down to
// `bottom`, a bulb every `drop`, `z` just out from the wall
export function strands({ x0, x1, z, top, bottom, gap, drop = 0.42 }) {
  const out = [];
  const n = Math.round((x1 - x0) / gap);
  for (let i = 0; i <= n; i++) {
    const x = x0 + (i * (x1 - x0)) / n;
    const hex = i % 5 === 2 ? BRIGHT[Math.floor(i / 5) % BRIGHT.length] : WARM[i % WARM.length];
    for (let y = top; y >= bottom; y -= drop) out.push({ x, y, z, hex, phase: y * 2.2 + i * 0.37 });
  }
  // and a row along the eaves, over them all
  for (let x = x0; x <= x1 + 1e-6; x += gap / 2) out.push({ x, y: top + 0.18, z, hex: WARM[0], phase: x * 0.5 });
  return out;
}

// a picture of light: a wash from the bottom up
function washMap() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  const grad = g.createLinearGradient(0, 128, 0, 0);
  grad.addColorStop(0, 'rgba(255, 255, 255, 1)');
  grad.addColorStop(0.25, 'rgba(255, 255, 255, 0.55)');
  grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 128, 128);
  // (soft at its sides too: an uplight's cone, not a stripe)
  g.globalCompositeOperation = 'destination-in';
  const side = g.createLinearGradient(0, 0, 128, 0);
  side.addColorStop(0, 'rgba(0, 0, 0, 0)');
  side.addColorStop(0.5, 'rgba(0, 0, 0, 1)');
  side.addColorStop(1, 'rgba(0, 0, 0, 0)');
  g.fillStyle = side;
  g.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
}

// glowing flat pictures, many at once: one draw, each its own place and colour
function glows(map, items, flat) {
  const geo = new THREE.PlaneGeometry(1, 1);
  if (flat) geo.rotateX(-Math.PI / 2);
  const mat = new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, fog: false });
  const mesh = new THREE.InstancedMesh(geo, mat, items.length);
  const m = new THREE.Matrix4();
  const c = new THREE.Color();
  items.forEach(({ p, s, hex, k }, i) => {
    mesh.setMatrixAt(i, m.makeScale(s[0], s[1], s[2] ?? 1).setPosition(p[0], p[1], p[2]));
    mesh.setColorAt(i, c.set(hex).multiplyScalar(k));
  });
  mesh.frustumCulled = false;
  return { mesh, geo, mat };
}

export function partyLights(scene, { detail = 'high' } = {}) {
  const low = detail === 'low';
  const gap = low ? 1.6 : 0.8;
  const F = HOUSE.front;
  const W = HOUSE.wingFront;
  const bulbs = [
    ...strands({ x0: -HOUSE.mid + 0.4, x1: HOUSE.mid - 0.4, z: F + 0.34, top: LEVEL.eaves - 0.25, bottom: LEVEL.ground + 0.7, gap }),
    ...strands({ x0: -HOUSE.wing + 0.5, x1: -HOUSE.mid - 0.6, z: W + 0.34, top: LEVEL.second - 0.25, bottom: LEVEL.ground + 0.7, gap }),
    ...strands({ x0: HOUSE.mid + 0.6, x1: HOUSE.wing - 0.5, z: W + 0.34, top: LEVEL.second - 0.25, bottom: LEVEL.ground + 0.7, gap }),
  ];
  const geo = new THREE.BufferGeometry();
  const pos = new Float32Array(bulbs.length * 3);
  const col = new Float32Array(bulbs.length * 3);
  const phase = new Float32Array(bulbs.length);
  const c = new THREE.Color();
  bulbs.forEach((b, i) => {
    pos.set([b.x, b.y, b.z], i * 3);
    col.set(c.set(b.hex).toArray(), i * 3);
    phase[i] = b.phase;
  });
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('aColor', new THREE.BufferAttribute(col, 3));
  geo.setAttribute('aPhase', new THREE.BufferAttribute(phase, 1));
  const uniforms = { time: { value: 0 }, px: { value: 600 }, size: { value: 0.55 } };
  const mat = new THREE.ShaderMaterial({ vertexShader: STRAND_VS, fragmentShader: STRAND_FS, uniforms, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
  const serial = new THREE.Points(geo, mat);
  serial.frustumCulled = false;
  scene.add(serial);

  // the walls washed with colour from the lawn, between the windows
  const WASH = [0xff2f9a, 0xffa23a, 0x8a5aff];
  const washes = [];
  [-8, -4, 0, 4, 8].forEach((x, i) => washes.push({ p: [x, LEVEL.ground + 4.6, F + 0.2], s: [3.6, 9.2], hex: WASH[i % 3], k: 0.75 }));
  for (const s of [-1, 1]) [13, 16.5, 20].forEach((x, i) => washes.push({ p: [s * x, LEVEL.ground + 3.6, W + 0.2], s: [3.2, 7.2], hex: WASH[(i + 1) % 3], k: 0.7 }));
  const washTex = washMap();
  const wash = glows(washTex, washes, false);
  scene.add(wash.mesh);

  // and the light each lamp throws on the grass: the size of the lamp's
  // own reach and faint, bright under it with a long soft tail (the house's
  // glow), so it reads as light on the lawn and not a disc laid on it
  const pools = [
    { p: [-29.4, 0.1, 24], s: [4.5, 1, 4.5], hex: 0xffb060, k: 0.21 }, // the dosa
    { p: [-29.5, 0.1, 31.5], s: [3.3, 1, 3.3], hex: 0xffb060, k: 0.18 }, // the coffee
    { p: [-29.6, 0.1, 16.5], s: [3, 1, 3], hex: 0xffc070, k: 0.15 }, // the coconuts
    { p: [30, 0.1, -8], s: [7.5, 1, 7.5], hex: 0xffa040, k: 0.15 }, // the gazebo
    { p: [38, 0.1, 10], s: [6, 1, 6], hex: 0xffc070, k: 0.15 }, // the mandap
    { p: [24, 0.1, 22], s: [4.5, 1, 4.5], hex: 0xff3a7a, k: 0.17 }, // the heart
    { p: [-16.6, 0.1, 8], s: [5, 1, 9], hex: 0xff3fd0, k: 0.13 }, // the stage's front
  ];
  for (let z = 20; z < 44; z += 3.6) for (const s of [-1, 1]) pools.push({ p: [s * 3.6, 0.1, z], s: [2.1, 1, 2.1], hex: 0xffd890, k: 0.11 }); // the carpet's arches
  roundGlow ??= glowMap();
  const pool = glows(roundGlow, pools, true);
  scene.add(pool.mesh);

  return {
    update(dt, t) {
      uniforms.time.value = t;
    },
    setView(px) {
      uniforms.px.value = px;
    },
    dispose() {
      scene.remove(serial, wash.mesh, pool.mesh);
      for (const x of [geo, mat, wash.geo, wash.mat, washTex, pool.geo, pool.mat]) x.dispose();
      wash.mesh.dispose();
      pool.mesh.dispose();
    },
  };
}
