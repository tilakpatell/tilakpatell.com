// What the planet powers' drawings share (bursts.js, rays.js): a soft spot
// for a flash or a glow, GLSL noise, the hot rock a broken world throws (the
// house lump, lib/three/grain.js's, lit from its star and glowing where it's
// hot, an instance's heat its own), and a ribbon: a strip that always faces
// the camera, for a beam's arc, a payload's trail. On the map's own renderer
// (classic WebGL), so GLSL; colours past 1 bloom.
//
//   spotTexture() → a CanvasTexture, white in the middle, nothing at the edge (made once)
//   NOISE_GLSL: hash3, noise3 (value noise), fbm3 (four octaves)
//   SURF_VERT: a shell's vertex shader (vP: its own position; vN, vV: its normal and the way to the eye)
//   rockMaterial() → a ShaderMaterial for an InstancedMesh with an `aHeat` attribute; uniforms uSun (world, unit), uRock
//   rockGeometry(detail) → the lump, a unit across
//   createRibbon(count, material) → { mesh, set(points: [x, y, z][], widths(i) → w, eye: Vector3) }

import * as THREE from 'three';
import { lumpy } from '../../../lib/three/grain';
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

const ROCK_VERT = `
attribute float aHeat;
varying float vHeat;
varying vec3 vN;
void main() {
  vec4 p = instanceMatrix * vec4(position, 1.0);
  vN = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * normal);
  vHeat = aHeat;
  gl_Position = projectionMatrix * viewMatrix * modelMatrix * p;
}`;
const ROCK_FRAG = `
uniform vec3 uSun;
uniform vec3 uRock;
varying float vHeat;
varying vec3 vN;
void main() {
  float l = max(dot(normalize(vN), uSun), 0.0);
  vec3 base = uRock * (0.06 + 0.94 * l);
  // (white-hot, then orange, then a dull red as it cools)
  vec3 glow = mix(vec3(0.7, 0.08, 0.01), vec3(3.2, 1.7, 0.6), vHeat * vHeat) * vHeat * 1.6;
  gl_FragColor = vec4(base * (1.0 - vHeat * 0.7) + glow, 1.0);
}`;
export function rockMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: { uSun: { value: new THREE.Vector3(0, 1, 0) }, uRock: { value: new THREE.Color(0.42, 0.37, 0.33) } },
    vertexShader: ROCK_VERT,
    fragmentShader: ROCK_FRAG,
  });
}
const rocks = new Map();
export function rockGeometry(detail = 2) {
  let g = rocks.get(detail);
  if (!g) {
    // (the house lump, half a unit round, a little flattened: a shard of a world, not a pebble)
    g = lumpy(0.5, { detail, seed: 11, amount: 0.24, squash: [1, 0.72, 0.9] });
    rocks.set(detail, g);
  }
  return g;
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
