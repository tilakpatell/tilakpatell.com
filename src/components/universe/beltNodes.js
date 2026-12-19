// belt.js on the node renderer: the asteroid belt and the dust, the same
// draws from the same seeded dice. The belt’s rocks are rockNodes.js’s
// (lib/three/rock’s twin), so their pits are nodes; beltRocks and the
// belt’s instancing are belt.js’s, copied (belt.js holds the dust’s GLSL
// beside them, and importing them would bring it into a 'nodes' world).
//
// What differs on the node renderer: the dust was a cloud of points sized
// by gl_PointSize, and the node renderer draws a point one pixel wide, so a
// speck is a sprite instanced once a point (three’s PointsNodeMaterial on a
// Sprite with a count, its place an instance attribute), its sizeNode the
// GLSL’s gl_PointSize and its fragment the GLSL’s, line for line. `points`
// is that Sprite. The uniforms keep their names, as uniform nodes on
// `points.material.uniforms`, so update writes `.value` as before. A
// speck whose middle is off the picture was dropped whole on WebGL; a
// sprite’s quad is clipped instead, so one at the edge shows its half.
//
// createBelt({ small, band, seed, tones, scale, spin, count, tier }) → { group, rocks, hide(i), show(i), update(t, viewProjection?, focalPixels?), dispose() }
// beltRocks({ small, band, seed, scale, count }) → where each of its rocks is (pure), none through another (beltSow.js)
// rock(seed, { craters }) → a lumpy rock’s geometry, about a unit across
// createDust({ small }) → { points, update(cameraInParent, amount, dpr) }

import * as THREE from 'three';
import { PointsNodeMaterial } from 'three/webgpu';
import { clamp, context, dot, floor, highpModelViewMatrix, instancedBufferAttribute, length, max, positionView, screenDPR, smoothstep, sqrt, uniform, uv, vec3 } from 'three/tsl';
import { drawBelt } from './beltCells';
import { beltSurfaces } from './beltDetail';
import { DUST_BOX, flightDust } from './flightDust';
import { HOME_BAND } from './layout';
import { apart } from './beltSow';
import { rng, rock as shape, rockMaterial } from '../../lib/three/rockNodes';
import { smoothRock } from '../../lib/three/stone';
import { PHASE } from '../../lib/three/phase';
import { upgradeInstancedRocks } from '../../astra/planets/asteroidArchetypes';

export const rock = (seed, options) => smoothRock(shape(seed, options));

// one rock in this many is a boulder: twice the size, cratered
const BOULDER = 40;

// The kinds a belt's middle holds, each at its measured colour and albedo (the Bus–DeMeo mean spectra through the
// eye's curves, at the type's geometric albedo: docs/superpowers/specs/2026-12-14-asteroids-design.md): two stony (S,
// Sq), two carbon-dark (C, Ch), a metal-bearing X and a K. An asteroid is nearly grey, and the dark kinds are a
// quarter as bright as the stony: the orange-browns these were are no rock's colour.
export const TONES = ['#898277', '#454443', '#969084', '#434342', '#514f4d', '#726e67'];

// Where each rock of a ring is, as plain numbers, so the belt's mesh and the
// ship's collider (rockHits.js) read the same rocks. `band`: where it goes
// ({ inner, outer, height, grow }: the home belt, layout.js's HOME_BAND, unless another
// ring is wanted: the rim at the edge of the map, RIM; `grow` how much bigger its
// rocks are against the ship, scale.js's ROCK_SCALE, and `count` / grow² of them); `scale`: how many
// times bigger than the belt's rocks (the rim's are seen from thousands of
// units off). The draws from the seeded random are in the order they always
// were, so the belt looks as it did.
// → [{ x, y, z, sx, sy, sz, rx, ry, rz, shape, tone, tint, r }]: r, how near
// the ship's way must come to it (a little inside its biggest side: the
// rocks are lumpy)
export function beltRocks({ small = false, band = HOME_BAND, seed = 1977, scale = 1, count = 3200, tones = TONES.length } = {}) {
  const rand = rng(seed);
  // (a band whose rocks have grown, the home belt's, sows the square of it
  // fewer: the sky they cover and how often a way across meets one as before)
  const grow = band.grow ?? 1;
  const N = Math.round((small ? count * 0.375 : count) / (grow * grow));
  const counts = [Math.ceil(N * 0.4), Math.ceil(N * 0.35), Math.floor(N * 0.25)];
  const rocks = [];
  counts.forEach((n, shape) => {
    for (let i = 0; i < n; i++) {
      // across the band: most in the middle, a few toward its edges
      const across = (rand() + rand() + rand()) / 3 - 0.5;
      const r = (band.inner + band.outer) / 2 + across * (band.outer - band.inner);
      const a = rand() * Math.PI * 2;
      const y = (rand() - 0.5) * band.height * (1 - Math.abs(across) * 1.4);
      // mostly small, now and then a big one
      const size = (0.15 + rand() ** 4 * 1.9) * scale * grow;
      const sx = size;
      const sy = size * (0.7 + rand() * 0.6);
      const sz = size * (0.8 + rand() * 0.4);
      const rx = rand() * 6.3;
      const ry = rand() * 6.3;
      const rz = rand() * 6.3;
      const tone = Math.floor(rand() * tones);
      const tint = 0.75 + rand() * 0.45;
      rocks.push({ x: Math.cos(a) * r, y, z: Math.sin(a) * r, sx, sy, sz, rx, ry, rz, shape, tone, tint, r: Math.max(sx, sy, sz) * 0.9 });
    }
  });
  // one in each forty a boulder, picked by a draw of its own (so every other
  // rock is where it always was)
  const pick = rng(seed ^ 0xb01d);
  for (let b = 0; b + BOULDER <= rocks.length; b += BOULDER) {
    const o = rocks[b + Math.floor(pick() * BOULDER)];
    o.shape = 3;
    o.sx *= 2;
    o.sy *= 2;
    o.sz *= 2;
    o.r = Math.max(o.sx, o.sy, o.sz) * 0.9;
  }
  // and none through another (beltSow.js)
  return apart(rocks, { band });
}

// `tones`: its rocks' colours; `spin`: radians a second round the sun.
// hide(i) and show(i) take one of `rocks` out of the ring and put it back
// (one the ship has smashed)
// (belt.js's: one hard sun on an airless rock, no sky fill)
export const BELT_ENV = 0;

export function createBelt({ small = false, band = HOME_BAND, seed = 1977, tones = TONES, scale = 1, spin = 0.006, count = 3200, tier = 'high' } = {}) {
  const rocks = beltRocks({ small, band, seed, scale, count, tones: tones.length });
  const mat = rockMaterial({ tier });
  mat.envMapIntensity = BELT_ENV;
  mat.flatShading = false;
  mat.vertexColors = true;
  const { coarse, fine } = beltSurfaces(rock, seed);
  const belt = drawBelt(rocks, coarse, fine, mat, tones, spin, small || tier === 'low' ? 16 : 24);
  let gone = false;
  // (each shape's far batch and its close batch the same baked rock, as belt.js's)
  const entries = belt.group.children.filter((c) => c.isInstancedMesh).flatMap((mesh, i) => [
    { mesh, variant: i, coarse: tier === 'low' || small, vertexColors: true },
    ...mesh.children.filter((c) => c.isInstancedMesh && c.name.startsWith('close belt rock')).map((close) => ({ mesh: close, variant: i, coarse: false, vertexColors: true })),
  ]);
  upgradeInstancedRocks(entries, { isDisposed: () => gone });
  const baseDispose = belt.dispose;
  belt.dispose = () => { gone = true; baseDispose(); };
  return belt;
}

// GLSL’s mod (floored, for the negatives too)
const mod = (a, b) => a.sub(b.mul(floor(a.div(b))));
// (GLSL’s smoothstep with its edges reversed, as nodes: WGSL’s is undefined there)
const fall = (a, b, x) => smoothstep(b, a, x).oneMinus();
// PHASE_GLSL's phaseLift, as nodes (g a number, weight a node)
const lift = (c, g, weight) => {
  const k = c.mul(-2 * g).add(1 + g * g);
  return weight.mul(k.mul(sqrt(k)).reciprocal().mul(1 - g * g).sub(1)).add(1);
};

// DUST_VERT and DUST_FRAG, as nodes: `position` the speck’s place, an instance attribute
function dustMaterial(u, position, aSize) {
  const material = new PointsNodeMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, sizeAttenuation: false, forceSinglePass: true });
  // each speck’s place in a box round the camera, wrapping as it moves
  const half = vec3(u.uBox.mul(0.5));
  const p = mod(position.sub(u.uCam).add(half), vec3(u.uBox)).sub(half);
  const vFade = smoothstep(u.uBox.mul(0.28), u.uBox.mul(0.5), length(p)).oneMinus().toVarying('vFade');
  const vDir = p.toVarying('vDir');
  material.positionNode = p;
  // Form the camera-relative matrix on the CPU before the translation is rounded.
  material.contextNode = context({ modelViewMatrix: highpModelViewMatrix });
  // gl_PointSize, in the drawing buffer’s pixels (three’s sprite multiplies by the DPR again)
  material.sizeNode = clamp(aSize.mul(u.uDpr).mul(positionView.z.negate().reciprocal().mul(6)), 1, u.uDpr.mul(3)).div(screenDPR);
  const d = length(uv().sub(0.5));
  // (towards the key star brighter, lib/three/phase.js's phaseLift: uSun the way to it, as long as its light is strong (to 1), or nothing for none)
  const c = dot(vDir.div(max(length(vDir), 1e-4)), u.uSun);
  const a = fall(0.5, 0.15, d).mul(vFade).mul(u.uAmount).mul(lift(c, PHASE.dust.g, length(u.uSun).mul(PHASE.dust.weight)));
  material.colorNode = vec3(0.75, 0.82, 1.0).mul(a).mul(0.6);
  material.uniforms = u;
  return material;
}

export function createDust({ small = false } = {}) {
  const rand = rng(42);
  const N = small ? 320 : 800;
  const pos = new Float32Array(N * 3);
  const size = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    pos.set([(rand() - 0.5) * DUST_BOX, (rand() - 0.5) * DUST_BOX * 0.6, (rand() - 0.5) * DUST_BOX], i * 3);
    size[i] = 0.6 + rand() * 1.4;
  }
  const u = { uCam: uniform(new THREE.Vector3()), uBox: uniform(DUST_BOX), uDpr: uniform(1), uAmount: uniform(0), uSun: uniform(new THREE.Vector3()) };
  const mat = dustMaterial(u, instancedBufferAttribute(new THREE.InstancedBufferAttribute(pos, 3)), instancedBufferAttribute(new THREE.InstancedBufferAttribute(size, 1)));
  const points = new THREE.Sprite(mat);
  points.count = N;
  return flightDust(points);
}
