// What a Cybertronian street has at eye height, for Iacon and Kaon alike:
// the deck with a trench cut down each side of the main road, grated over,
// energon running in the bottom; pipes from tower to tower over the alleys;
// arches over the road and a halo over a landmark; girders and torn plate
// where the war has been; and light lying on the ground under every lamp
// and scorch where something burned. All of it is geometry for the city's
// one merged draw (or the ground's), bar the light and the scorch, which
// are one instanced draw each. Nothing here is solid: what stands in the
// way is in the area's data, so everything here is overhead, underfoot,
// against a wall or small enough to step over.

import * as THREE from 'three';
import { hash, seedGeometry, slab, tube, wedge } from './common';

// An arch (or a whole ring) standing across the x axis at (x, z): a torus
// of radius R, r thick, `sides` round its section (4: a blade's)
export function hoop(x, z, R, r, { y = 0, arc = Math.PI, sides = 6, segs = 28, tilt = 0, yaw = 0, seed = 0 } = {}) {
  const g = new THREE.TorusGeometry(R, r, sides, segs, arc);
  if (tilt) g.rotateX(tilt);
  if (yaw) g.rotateY(yaw);
  g.translate(x, y, z);
  return seedGeometry(g, seed);
}

// The deck: the ground as slabs, a slot left down each side of the main
// road (x = ±road) along each of `runs` ([[z0, z1], …], in order, apart),
// its bottom `depth` down, a pipe in it, bars across it every `step` metres
// and a spine along it. → the ground's parts
export function deck(B, { road, runs, slot = 3, depth = 0.9, step = 2.5, pad = 600, seed = 0.5 } = {}) {
  const X = Math.max(B.maxX, -B.minX) + pad;
  const Z0 = B.minZ - pad;
  const Z1 = B.maxZ + pad;
  const h = slot / 2;
  const lap = 0.02; // (slabs lapped a hair: no crack where three meet)
  const strip = (xa, xb, za, zb) => slab((xa + xb) / 2, (za + zb) / 2, (xb - xa) / 2 + lap, (zb - za) / 2 + lap, -1, 0, 0, seed);
  const parts = [strip(-X, -road - h, Z0, Z1), strip(-road + h, road - h, Z0, Z1), strip(road + h, X, Z0, Z1)];
  for (const side of [-1, 1]) {
    const x = side * road;
    // the deck between the runs, and past their ends
    let z = Z0;
    for (const [z0, z1] of runs) {
      parts.push(strip(x - h, x + h, z, z0));
      z = z1;
      // the trench's bottom, a pipe along it, the bars and the spine
      parts.push(slab(x, (z0 + z1) / 2, h + 0.1, (z1 - z0) / 2, -depth - 0.4, -depth, 0, 0.12));
      parts.push(tube([x + side * h * 0.55, -depth + 0.32, z0], [x + side * h * 0.55, -depth + 0.32, z1], 0.3, 5, 0.31));
      parts.push(slab(x, (z0 + z1) / 2, 0.16, (z1 - z0) / 2, -0.16, -0.02, 0, 0.23));
      for (let b = z0 + step / 2; b < z1; b += step) parts.push(slab(x, b, h, 0.13, -0.14, -0.01, 0, 0.23));
    }
    parts.push(strip(x - h, x + h, z, Z1));
  }
  return parts;
}

// The same slots as lines of light: what makeStrips takes, lying in the
// trenches' bottoms
export const trenchLights = ({ road, runs, depth = 0.9 }) => runs.flatMap(([z0, z1]) => [-1, 1].map((side) => [side * road - side * 0.45, z0, side * road - side * 0.45, z1, -depth, 0.55, 0.06]));

// Pipes from tower to tower over the alleys: for one tower in `share`, its
// nearest neighbour across a gap of 8 to `reach` metres, two or three pipes
// between their walls at different heights, a lamp hung under one
export function crossings(towers, parts, strips, { share = 0.5, reach = 34, low = false } = {}) {
  for (const [k, a] of towers.entries()) {
    if (hash(k * 2.9 + 0.4) > share) continue;
    let best = null;
    let bestGap = Infinity;
    let alongX = false;
    for (const b of towers) {
      if (b === a) continue;
      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const gapX = Math.abs(dx) - a.hw - b.hw;
      const gapZ = Math.abs(dz) - a.hd - b.hd;
      const overZ = Math.min(a.z + a.hd, b.z + b.hd) - Math.max(a.z - a.hd, b.z - b.hd);
      const overX = Math.min(a.x + a.hw, b.x + b.hw) - Math.max(a.x - a.hw, b.x - b.hw);
      if (gapX > 8 && gapX < reach && overZ > 12 && gapX < bestGap) {
        bestGap = gapX;
        best = b;
        alongX = true;
      } else if (gapZ > 8 && gapZ < reach && overX > 12 && gapZ < bestGap) {
        bestGap = gapZ;
        best = b;
        alongX = false;
      }
    }
    if (!best) continue;
    const b = best;
    const n = low ? 1 : 2 + (hash(k * 5.1) > 0.6 ? 1 : 0);
    for (let p = 0; p < n; p++) {
      const y = 13 + hash(k * 3.7 + p) * 16 + p * 5;
      const r = 0.45 + hash(k + p * 1.3) * 0.5;
      // (run into each wall a few metres: the walls stand back from the lot's edge)
      let from;
      let to;
      if (alongX) {
        const z0 = Math.max(a.z - a.hd, b.z - b.hd) + 6;
        const z1 = Math.min(a.z + a.hd, b.z + b.hd) - 6;
        const z = z0 + (z1 - z0) * hash(k * 7.3 + p * 2.1);
        const s = Math.sign(b.x - a.x);
        from = [a.x + s * (a.hw - 4), y, z];
        to = [b.x - s * (b.hw - 4), y, z];
      } else {
        const x0 = Math.max(a.x - a.hw, b.x - b.hw) + 6;
        const x1 = Math.min(a.x + a.hw, b.x + b.hw) - 6;
        const x = x0 + (x1 - x0) * hash(k * 7.3 + p * 2.1);
        const s = Math.sign(b.z - a.z);
        from = [x, y, a.z + s * (a.hd - 4)];
        to = [x, y, b.z - s * (b.hd - 4)];
      }
      parts.push(tube(from, to, r, low ? 5 : 7, 0.42 + p * 0.07));
      if (p === 0 && !low) {
        // a collar at the middle and a light under it
        const mx = (from[0] + to[0]) / 2;
        const mz = (from[2] + to[2]) / 2;
        parts.push(slab(mx, mz, r + 0.5, r + 0.5, y - r - 0.5, y + r + 0.5, 0, 0.47));
        strips.push(alongX ? [mx - 1.2, mz, mx + 1.2, mz, y - r - 0.75, 0.5, 0.2] : [mx, mz - 1.2, mx, mz + 1.2, y - r - 0.75, 0.5, 0.2]);
      }
    }
  }
}

// What the war leaves in a street: a girder torn out and dropped, a plate
// tipped on its edge, a heap of broken panel. k picks which and how it
// lies; all of it low enough to step over. → its parts
export function wreck(k, x, z) {
  const parts = [];
  const kind = hash(k * 6.1 + 0.2);
  const turn = hash(k * 1.3) * Math.PI * 2;
  const put = (g, tip = 0, roll = 0, y = 0) => {
    if (tip) g.rotateX(tip);
    if (roll) g.rotateZ(roll);
    g.rotateY(turn);
    g.translate(x, y, z);
    parts.push(g);
  };
  if (kind < 0.4) {
    // a girder: two flanges and the web between them, one end on the deck
    const len = 5 + hash(k * 2.2) * 7;
    const tip = (hash(k * 8.8) - 0.3) * 0.22;
    for (const [hw, y0, y1] of [
      [0.55, 0, 0.16],
      [0.09, 0.16, 0.9],
      [0.55, 0.9, 1.06],
    ])
      put(slab(0, 0, hw, len / 2, y0, y1, 0, 0.58), tip, 0, Math.abs(Math.sin(tip)) * len * 0.5);
  } else if (kind < 0.75) {
    // a plate torn off a wall, lying where it fell, one edge a little up
    const w = 1.4 + hash(k * 7.7) * 2.4;
    put(slab(0, 0, w, 0.09, 0, w * (0.7 + hash(k) * 0.6), 0, 0.63), Math.PI / 2 - 0.03 - hash(k * 3.1) * 0.1, 0, 0.1);
  } else {
    // broken panel in a heap
    for (let j = 0; j < 3; j++) {
      const s = 0.5 + hash(k + j * 4.3) * 1.1;
      const g = slab((hash(k * 2 + j) - 0.5) * 2.4, (hash(k * 3 + j) - 0.5) * 2.4, s, s * 0.7, -0.2, s * 0.9, hash(k + j) * 3, 0.6 + j * 0.03);
      put(g, (hash(k * 9 + j) - 0.5) * 0.7, (hash(k * 4 + j) - 0.5) * 0.5);
    }
  }
  return parts;
}

// A blade standing on an arch's crown, pointing up and out (Kaon's)
export function crest(x, z, R, n, h, seed = 0.66) {
  const parts = [];
  for (let k = 0; k < n; k++) {
    const a = ((k + 0.5) / n) * Math.PI;
    const cx = x + Math.cos(a) * R;
    const cy = Math.sin(a) * R;
    const g = wedge(-1.6, 0, 1.6, 0, h * (0.6 + 0.4 * Math.sin(a)), 1.2, seed);
    g.rotateZ(a - Math.PI / 2);
    g.translate(cx, cy, z);
    parts.push(g);
  }
  return parts;
}

// ── light and scorch on the ground ──

const POOL_VERT = /* glsl */ `
  attribute vec4 aAt; // x, z, radius, strength
  attribute vec3 aTint;
  varying vec2 vQ;
  varying vec4 vTint;
  #include <fog_pars_vertex>
  void main() {
    vQ = position.xz * 2.0;
    vTint = vec4(aTint, aAt.w);
    vec4 mvPosition = viewMatrix * vec4(aAt.x + position.x * aAt.z * 2.0, uY, aAt.y + position.z * aAt.z * 2.0, 1.0);
    gl_Position = projectionMatrix * mvPosition;
    #include <fog_vertex>
  }`;
const POOL_FRAG = /* glsl */ `
  varying vec2 vQ;
  varying vec4 vTint;
  uniform float uDark;
  #include <fog_pars_fragment>
  void main() {
    float r = length(vQ);
    float a = pow(clamp(1.0 - r, 0.0, 1.0), 1.7) * vTint.a;
    // (light is added to the ground; scorch is laid over it)
    gl_FragColor = mix(vec4(vTint.rgb * a, a), vec4(vTint.rgb, a), uDark);
    #ifdef USE_FOG
    float fogFactor = smoothstep(fogNear, fogFar, vFogDepth);
    gl_FragColor *= mix(1.0, 1.0 - fogFactor, 1.0 - uDark);
    gl_FragColor.rgb = mix(gl_FragColor.rgb, mix(gl_FragColor.rgb, fogColor, fogFactor), uDark);
    #endif
  }`;

// Soft discs lying on the ground, one draw: `dark` false, light added under
// lamps ([x, z, radius, colour, strength]); true, scorch laid where
// something burned. → { mesh, dispose }
export function makePools(list, { dark = false, y = 0.06 } = {}) {
  if (!list.length) return null;
  const quad = new THREE.PlaneGeometry(1, 1);
  quad.rotateX(-Math.PI / 2);
  const g = new THREE.InstancedBufferGeometry();
  g.index = quad.index;
  g.setAttribute('position', quad.attributes.position);
  const at = new Float32Array(list.length * 4);
  const tint = new Float32Array(list.length * 3);
  const c = new THREE.Color();
  list.forEach(([x, z, r, colour, k = 1], i) => {
    at.set([x, z, r, k], i * 4);
    c.set(colour);
    tint.set([c.r, c.g, c.b], i * 3);
  });
  g.setAttribute('aAt', new THREE.InstancedBufferAttribute(at, 4));
  g.setAttribute('aTint', new THREE.InstancedBufferAttribute(tint, 3));
  g.instanceCount = list.length;
  const mat = new THREE.ShaderMaterial({
    uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), uY: { value: y }, uDark: { value: dark ? 1 : 0 } },
    vertexShader: `uniform float uY;\n${POOL_VERT}`,
    fragmentShader: POOL_FRAG,
    transparent: true,
    depthWrite: false,
    fog: true,
    blending: dark ? THREE.NormalBlending : THREE.CustomBlending,
    ...(dark ? {} : { blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendEquation: THREE.AddEquation }),
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  const mesh = new THREE.Mesh(g, mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = dark ? 1 : 2;
  return {
    mesh,
    dispose() {
      g.dispose();
      quad.dispose();
      mat.dispose();
    },
  };
}
