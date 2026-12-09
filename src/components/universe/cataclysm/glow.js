// What the planet powers' drawings share (bursts.js, rays.js): a soft spot
// for a flash or a glow, GLSL noise, the hot rock a broken world throws (the
// house stone, lib/three/stone.js's, lit from its star and glowing where it's
// hot, an instance's heat its own), and a ribbon: a strip that always faces
// the camera, for a beam's arc, a payload's trail. On the map's own renderer
// (classic WebGL), so GLSL; colours past 1 bloom.
//
//   spotTexture() → a CanvasTexture, white in the middle, nothing at the edge (made once)
//   NOISE_GLSL: hash3, noise3 (value noise), fbm3 (four octaves)
//   SURF_VERT: a shell's vertex shader (vP: its own position; vN, vV: its normal and the way to the eye)
//   createRocks(count, { tier }) → { mesh, heat, material, dispose() }: an InstancedMesh of the rock, `heat.array[i]` 0…1;
//     material.uniforms uSun (world, unit), uRock (its colour)
//   rockMaterial({ tier }), rockGeometry(tier) → its parts (the stone a unit across, 500 faces low, 1,280 above)
//   createRibbon(count, material) → { mesh, set(points: [x, y, z][], widths(i) → w, eye: Vector3) }

import * as THREE from 'three';
import { stone } from '../../../lib/three/stone';
import { sharpen } from '../../../lib/three/textures';

let spot = null;
export function spotTexture() {
  if (spot) return spot;
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.2, 'rgba(255,255,255,0.6)');
  grad.addColorStop(0.55, 'rgba(255,255,255,0.14)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 128, 128);
  spot = new THREE.CanvasTexture(c);
  sharpen(spot);
  spot.colorSpace = THREE.SRGBColorSpace;
  return spot;
}

export const NOISE_GLSL = `
float hash3(vec3 p) {
  p = fract(p * 0.3183099 + vec3(0.1, 0.2, 0.3));
  p *= 17.0;
  return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
}
float noise3(vec3 x) {
  vec3 i = floor(x);
  vec3 f = fract(x);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(hash3(i), hash3(i + vec3(1.0, 0.0, 0.0)), f.x), mix(hash3(i + vec3(0.0, 1.0, 0.0)), hash3(i + vec3(1.0, 1.0, 0.0)), f.x), f.y),
             mix(mix(hash3(i + vec3(0.0, 0.0, 1.0)), hash3(i + vec3(1.0, 0.0, 1.0)), f.x), mix(hash3(i + vec3(0.0, 1.0, 1.0)), hash3(i + vec3(1.0, 1.0, 1.0)), f.x), f.y), f.z);
}
float fbm3(vec3 p) {
  float s = 0.0;
  float a = 0.5;
  for (int i = 0; i < 4; i++) {
    s += a * noise3(p);
    p = p * 2.03 + vec3(1.7, 9.2, 4.1);
    a *= 0.5;
  }
  return s;
}`;

export const SURF_VERT = `
varying vec3 vP;
varying vec3 vN;
varying vec3 vV;
void main() {
  vP = position;
  vN = normalize(normalMatrix * normal);
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  vV = normalize(-mv.xyz);
  gl_Position = projectionMatrix * mv;
}`;

// The hot rock a broken world throws: the house stone (lib/three/stone.js's,
// its corners shared so the light runs round it, never in facets), a finer
// relief on it from the pixels (a noise height, its slope read off the
// screen), lit from its star with a lit edge where the star's behind it; a
// heat its own glowing first along the veins and then all over, white-hot to
// orange to a dull red as it cools, a haze of it round its edge.
const ROCK_VERT = `
attribute float aHeat;
attribute float aSeed;
attribute vec3 aGrain;
varying float vHeat;
varying float vSeed;
varying float vGrain;
varying float vScale;
varying vec3 vN;
varying vec3 vW;
varying vec3 vO;
void main() {
  vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.0);
  // (its normal through its own stretch: the inverse of the scale squared along each axis)
  vec3 s2 = vec3(dot(instanceMatrix[0].xyz, instanceMatrix[0].xyz), dot(instanceMatrix[1].xyz, instanceMatrix[1].xyz), dot(instanceMatrix[2].xyz, instanceMatrix[2].xyz));
  vN = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * (normal / max(s2, vec3(1e-8))));
  vScale = sqrt(max(s2.x, max(s2.y, s2.z)));
  vW = w.xyz;
  vO = position;
  vHeat = aHeat;
  vSeed = aSeed;
  vGrain = aGrain.r;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;
const ROCK_FRAG = `
uniform vec3 uSun;
uniform vec3 uRock;
uniform float uBump;
varying float vHeat;
varying float vSeed;
varying float vGrain;
varying float vScale;
varying vec3 vN;
varying vec3 vW;
varying vec3 vO;
${NOISE_GLSL}
void main() {
  vec3 n = normalize(vN);
  vec3 eye = normalize(cameraPosition - vW);
  if (dot(n, eye) < 0.0) n = -n;
  vec3 q = vO * 3.4 + vec3(vSeed * 7.1, vSeed * 3.3, vSeed * 5.7);
  float hgt = fbm3(q);
  // (the finer relief: the height's slope across the screen bends the normal)
  vec3 dpx = dFdx(vW);
  vec3 dpy = dFdy(vW);
  float amp = uBump * vScale;
  float dhx = dFdx(hgt) * amp;
  float dhy = dFdy(hgt) * amp;
  vec3 r1 = cross(dpy, n);
  vec3 r2 = cross(n, dpx);
  float det = dot(dpx, r1);
  vec3 nb = abs(det) > 1e-12 ? normalize(abs(det) * n - sign(det) * (dhx * r1 + dhy * r2)) : n;
  float l = dot(nb, uSun);
  float lit = max(l, 0.0) * 0.92 + max((l + 0.35) / 1.35, 0.0) * 0.08;
  float tone = 0.62 + 0.5 * vGrain + 0.25 * (hgt - 0.5);
  vec3 base = uRock * tone * (0.03 + lit);
  float rim = pow(1.0 - max(dot(n, eye), 0.0), 3.0);
  base += uRock * rim * max(dot(-eye, uSun), 0.0) * 0.7;
  // (hot: the veins first, then the whole face, white to orange to red)
  float h = vHeat;
  float vn = noise3(vO * 5.5 + vec3(vSeed * 13.0));
  float vein = 1.0 - smoothstep(0.0, 0.04 + 0.12 * h, abs(vn - 0.5));
  float g = vein * smoothstep(0.02, 0.45, h) + smoothstep(0.55, 1.0, h) * (0.45 + 0.55 * hgt);
  vec3 hot = mix(vec3(0.75, 0.06, 0.01), vec3(3.4, 1.55, 0.45), smoothstep(0.2, 0.75, h));
  hot = mix(hot, vec3(4.0, 3.4, 2.6), smoothstep(0.82, 1.0, h));
  vec3 col = base * (1.0 - smoothstep(0.5, 1.0, h) * 0.8) + hot * g * (0.6 + 0.8 * h) + hot * rim * h * h;
  gl_FragColor = vec4(col, 1.0);
}`;
export function rockMaterial({ tier = 'mid' } = {}) {
  return new THREE.ShaderMaterial({
    uniforms: { uSun: { value: new THREE.Vector3(0, 1, 0) }, uRock: { value: new THREE.Color(0.42, 0.37, 0.33) }, uBump: { value: tier === 'low' ? 0 : 0.07 } },
    vertexShader: ROCK_VERT,
    fragmentShader: ROCK_FRAG,
  });
}
const rocks = new Map();
export function rockGeometry(tier = 'mid') {
  const detail = tier === 'low' ? 4 : 7;
  let g = rocks.get(detail);
  if (!g) {
    // (a shard of a world, not a pebble: 500 faces on the low tier, 1,280 above, its grain on its corners)
    g = stone(11, { detail, smooth: true }).scale(0.5, 0.5, 0.5);
    g.setAttribute('aGrain', g.getAttribute('color'));
    g.deleteAttribute('color');
    g.computeBoundingSphere();
    rocks.set(detail, g);
  }
  return g;
}
// `count` rocks in one draw, each with its own heat (0…1, `heat.array[i]`)
// and a seed of its own for its relief and veins; all hidden till placed.
export function createRocks(count, { tier = 'mid' } = {}) {
  const geo = rockGeometry(tier).clone();
  const heat = new THREE.InstancedBufferAttribute(new Float32Array(count), 1).setUsage(THREE.DynamicDrawUsage);
  const seed = new THREE.InstancedBufferAttribute(Float32Array.from({ length: count }, () => Math.random() * 10), 1);
  geo.setAttribute('aHeat', heat);
  geo.setAttribute('aSeed', seed);
  const material = rockMaterial({ tier });
  const mesh = new THREE.InstancedMesh(geo, material, count);
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.frustumCulled = false;
  const zero = new THREE.Matrix4().makeScale(0, 0, 0);
  for (let i = 0; i < count; i++) mesh.setMatrixAt(i, zero);
  return {
    mesh,
    heat,
    material,
    dispose() {
      mesh.removeFromParent();
      geo.dispose();
      material.dispose();
    },
  };
}

// A strip of `count` points, two corners a point, turned to the eye each
// time it's set: a beam, an arc, a trail. Its material reads `aSide` (-1 to
// 1 across) and `aAlong` (0 to 1 along).
export function createRibbon(count, material) {
  const pos = new Float32Array(count * 2 * 3);
  const side = new Float32Array(count * 2);
  const along = new Float32Array(count * 2);
  const index = [];
  for (let i = 0; i < count; i++) {
    side[i * 2] = -1;
    side[i * 2 + 1] = 1;
    along[i * 2] = along[i * 2 + 1] = i / Math.max(1, count - 1);
    if (i < count - 1) {
      const a = i * 2;
      index.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('aSide', new THREE.BufferAttribute(side, 1));
  geo.setAttribute('aAlong', new THREE.BufferAttribute(along, 1));
  geo.setIndex(index);
  const mesh = new THREE.Mesh(geo, material);
  mesh.frustumCulled = false;
  const t = new THREE.Vector3();
  const v = new THREE.Vector3();
  const o = new THREE.Vector3();
  const p = new THREE.Vector3();
  return {
    mesh,
    // points in the mesh's parent's space; eye too
    set(points, width, eye) {
      const n = Math.min(count, points.length);
      for (let i = 0; i < count; i++) {
        const k = Math.min(i, n - 1);
        const a = points[Math.max(0, k - 1)];
        const b = points[Math.min(n - 1, k + 1)];
        t.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize();
        p.set(points[k][0], points[k][1], points[k][2]);
        v.copy(eye).sub(p).normalize();
        o.crossVectors(t, v);
        if (o.lengthSq() < 1e-8) o.set(0, 1, 0);
        o.normalize().multiplyScalar(width(k));
        pos.set([p.x - o.x, p.y - o.y, p.z - o.z, p.x + o.x, p.y + o.y, p.z + o.z], i * 6);
      }
      geo.attributes.position.needsUpdate = true;
    },
    dispose() {
      geo.dispose();
    },
  };
}
