// What the planet powers' drawings share (bursts.js, rays.js): a soft spot
// for a flash or a glow, GLSL noise, the hot rock a broken world throws (the
// house stone, lib/three/stone.js's, lit from its star and glowing where it's
// hot, an instance's heat its own), and a ribbon: a strip that always faces
// the camera, for a beam's arc, a payload's trail. On the map's own renderer
// (classic WebGL), so GLSL; colours past 1 bloom. From mid up the rock is
// Meshy's, three shapes of a broken world, its own colour and relief from
// their maps, its cracks glowing first as it heats; the stone is what the
// low tier draws, and what's drawn till they're in.
//
//   spotTexture() → a CanvasTexture, white in the middle, nothing at the edge (made once)
//   NOISE_GLSL: hash3, noise3 (value noise), fbm3 (four octaves)
//   SURF_VERT: a shell's vertex shader (vP: its own position; vN, vV: its normal and the way to the eye)
//   ROCK_SHAPES: the shapes Meshy made of it (scripts/meshy-universe.mjs: a great chunk, a shard, a
//     slab of crust; public/models/universe/props/<name>.glb)
//   createRocks(count, { tier, shapes, load, now }) → { mesh, material, set(i, matrix, heat), commit(), dispose() }:
//     `count` rocks, dealt round the shapes (rock i is shape i mod their number), each shape one
//     instanced draw in `mesh` (a group); set(i, …) places rock i and its heat (0…1), commit() sends
//     what was set and, from mid up, puts each shape's model in place once it's in (the stone till
//     then, and for good where it failed: `load`/`now` are meshyProps' loadProp/propNow unless a test's);
//     material.uniforms uSun (world, unit), uRock (its colour), one for every shape
//   warmRocks({ tier, load }) → Promise: the shapes fetched (nothing on the low tier, which draws the stone)
//   rockMaterial({ tier }), rockGeometry(tier) → the stone's parts (a unit across, 500 faces low, 1,280 above)
//   createRibbon(count, material) → { mesh, set(points: [x, y, z][], widths(i) → w, eye: Vector3) }

import * as THREE from 'three';
import { stone } from '../../../lib/three/stone';
import { sharpen } from '../../../lib/three/textures';
import { loadProp, propNow } from '../meshyProps';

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

// The hot rock a broken world throws: Meshy's shapes (MAPS: their colour and
// relief from their own maps, the heat first in their cracks and fine
// fractures), or the house stone (lib/three/stone.js's, its corners shared
// so the light runs round it, never in facets, a finer relief on it from the
// pixels: a noise height, its slope read off the screen); lit from its star
// with a lit edge where the star's behind it; a heat its own glowing first
// along the veins and then all over, white-hot to orange to a dull red as it
// cools, a haze of it round its edge.
const ROCK_VERT = `
attribute float aHeat;
attribute float aSeed;
#ifdef MAPS
varying vec2 vUv;
#else
attribute vec3 aGrain;
#endif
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
#ifdef MAPS
  vUv = uv;
  vGrain = 0.0;
#else
  vGrain = aGrain.r;
#endif
  gl_Position = projectionMatrix * viewMatrix * w;
}`;
const ROCK_FRAG = `
uniform vec3 uSun;
uniform vec3 uRock;
uniform float uBump;
#ifdef MAPS
uniform sampler2D uMap;
uniform float uMean;
varying vec2 vUv;
#endif
#ifdef NORMAL_MAP
uniform sampler2D uNormalMap;
uniform vec2 uNormalScale;
#endif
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
  vec3 dpx = dFdx(vW);
  vec3 dpy = dFdy(vW);
  vec3 nb = n;
#ifdef MAPS
  // (Meshy's: its colour, greyed toward the world's own, a little of its own hue kept, and its
  // cracks, the darkest of its map, glowing first as it heats)
  vec3 albedo = texture2D(uMap, vUv).rgb;
  float lum = dot(albedo, vec3(0.2126, 0.7152, 0.0722)) / uMean;
  // (its light and dark kept, squeezed: a pale band of strata is pale rock, not white marble)
  float tone = lum / (0.55 + 0.45 * lum);
  vec3 rockCol = uRock * mix(vec3(tone), tone * albedo / max(dot(albedo, vec3(0.2126, 0.7152, 0.0722)), 1e-4), 0.3) * 0.9;
  float crack = 1.0 - smoothstep(0.1, 0.3, lum);
#ifdef NORMAL_MAP
  // (its relief, the normal map, through the frame its uvs make across the screen)
  vec2 st0 = dFdx(vUv);
  vec2 st1 = dFdy(vUv);
  vec3 q1p = cross(dpy, n);
  vec3 q0p = cross(n, dpx);
  vec3 T = q1p * st0.x + q0p * st1.x;
  vec3 B = q1p * st0.y + q0p * st1.y;
  float tb = max(dot(T, T), dot(B, B));
  vec3 mn = texture2D(uNormalMap, vUv).xyz * 2.0 - 1.0;
  mn.xy *= uNormalScale;
  if (tb > 0.0) nb = normalize((T * mn.x + B * mn.y) * inversesqrt(tb) + n * mn.z);
#endif
#else
  // (the stone's: the finer relief, the height's slope across the screen bending the normal)
  float amp = uBump * vScale;
  float dhx = dFdx(hgt) * amp;
  float dhy = dFdy(hgt) * amp;
  vec3 r1 = cross(dpy, n);
  vec3 r2 = cross(n, dpx);
  float det = dot(dpx, r1);
  if (abs(det) > 1e-12) nb = normalize(abs(det) * n - sign(det) * (dhx * r1 + dhy * r2));
  vec3 rockCol = uRock * (0.62 + 0.5 * vGrain + 0.25 * (hgt - 0.5));
  float crack = 0.0;
#endif
  float l = dot(nb, uSun);
  float lit = max(l, 0.0) * 0.92 + max((l + 0.35) / 1.35, 0.0) * 0.08;
  vec3 base = rockCol * (0.03 + lit);
  float rim = pow(1.0 - max(dot(n, eye), 0.0), 3.0);
  base += uRock * rim * max(dot(-eye, uSun), 0.0) * 0.7;
  // (hot: the veins first, then the whole face, white to orange to red)
  float h = vHeat;
#ifdef MAPS
  // (its cracks first, then fine fractures through it, broken off here and there: never one loop round a face)
  float fr = fbm3(vO * 9.0 + vec3(vSeed * 13.0));
  float vein = (1.0 - smoothstep(0.0, 0.02 + 0.07 * h, abs(fr - 0.5))) * smoothstep(0.38, 0.62, noise3(vO * 3.0 + vec3(vSeed * 5.0)));
  vein = max(vein, crack);
#else
  float vn = noise3(vO * 5.5 + vec3(vSeed * 13.0));
  float vein = 1.0 - smoothstep(0.0, 0.04 + 0.12 * h, abs(vn - 0.5));
#endif
  float g = vein * smoothstep(0.02, 0.45, h) + smoothstep(0.55, 1.0, h) * (0.45 + 0.55 * hgt);
  vec3 hot = mix(vec3(0.75, 0.06, 0.01), vec3(3.4, 1.55, 0.45), smoothstep(0.2, 0.75, h));
  hot = mix(hot, vec3(4.0, 3.4, 2.6), smoothstep(0.82, 1.0, h));
  vec3 col = base * (1.0 - smoothstep(0.5, 1.0, h) * 0.8) + hot * g * (0.6 + 0.8 * h) + hot * rim * h * h;
  gl_FragColor = vec4(col, 1.0);
}`;
// (the uniforms every shape of one set of rocks shares: its star and its colour; and its own maps)
const shared = (tier) => ({ uSun: { value: new THREE.Vector3(0, 1, 0) }, uRock: { value: new THREE.Color(0.42, 0.37, 0.33) }, uBump: { value: tier === 'low' ? 0 : 0.07 } });
const own = (common) => ({ ...common, uMap: { value: null }, uMean: { value: 0.2 }, uNormalMap: { value: null }, uNormalScale: { value: new THREE.Vector2(1, 1) } });
export function rockMaterial({ tier = 'mid', uniforms = own(shared(tier)) } = {}) {
  return new THREE.ShaderMaterial({ uniforms, vertexShader: ROCK_VERT, fragmentShader: ROCK_FRAG });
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

export const ROCK_SHAPES = ['chunk', 'shard', 'slab'];
export function warmRocks({ tier = 'mid', load = loadProp } = {}) {
  return tier === 'low' ? Promise.resolve([]) : Promise.all(ROCK_SHAPES.map((name) => load(name)));
}

// (a map's mean light, linear, from a 16 × 16 copy of it: the tone the shader takes as the rock's own)
const means = new WeakMap();
function meanOf(texture) {
  const img = texture?.image;
  if (!img) return 0.2;
  if (!means.has(img)) {
    let mean = 0.2;
    try {
      const c = document.createElement('canvas');
      c.width = c.height = 16;
      const g = c.getContext('2d');
      g.drawImage(img, 0, 0, 16, 16);
      const d = g.getImageData(0, 0, 16, 16).data;
      const lin = (b) => ((b / 255 + 0.055) / 1.055) ** 2.4;
      let sum = 0;
      for (let i = 0; i < d.length; i += 4) sum += 0.2126 * lin(d[i]) + 0.7152 * lin(d[i + 1]) + 0.0722 * lin(d[i + 2]);
      mean = Math.max(0.02, sum / (d.length / 4));
    } catch {
      // (no page to draw it on, or a picture it won't read: a rock's usual)
    }
    means.set(img, mean);
  }
  return means.get(img);
}

// A Meshy shape fitted to stand where the stone did: its middle at the
// origin, as big as the stone through its bulk (the cube root of its box's
// sides, the stone's about 0.85), its longest side never past 1.6, so a slab
// or a shard is a rock's size and not a sliver of one.
export function shapeGeometry(geometry) {
  geometry.boundingBox ?? geometry.computeBoundingBox();
  const size = geometry.boundingBox.getSize(new THREE.Vector3());
  const mid = geometry.boundingBox.getCenter(new THREE.Vector3());
  const bulk = Math.cbrt(Math.max(size.x * size.y * size.z, 1e-9));
  const k = Math.min(0.85 / bulk, 1.6 / Math.max(size.x, size.y, size.z, 1e-6));
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', geometry.getAttribute('position').clone().applyMatrix4(new THREE.Matrix4().makeScale(k, k, k).multiply(new THREE.Matrix4().makeTranslation(-mid.x, -mid.y, -mid.z))));
  for (const name of ['normal', 'uv']) if (geometry.getAttribute(name)) g.setAttribute(name, geometry.getAttribute(name));
  if (geometry.index) g.setIndex(geometry.index);
  g.computeBoundingSphere();
  return g;
}

// `count` rocks, dealt round the shapes, each with its own heat (0…1) and a
// seed of its own for its veins; all hidden till placed.
export function createRocks(count, { tier = 'mid', shapes = tier === 'low' ? [] : ROCK_SHAPES, load = loadProp, now = propNow } = {}) {
  const group = new THREE.Group();
  const common = shared(tier);
  const kinds = shapes.length ? shapes : [null];
  const zero = new THREE.Matrix4().makeScale(0, 0, 0);
  const parts = kinds.map((name, k) => {
    const n = Math.max(1, Math.ceil((count - k) / kinds.length));
    const heat = new THREE.InstancedBufferAttribute(new Float32Array(n), 1).setUsage(THREE.DynamicDrawUsage);
    const seed = new THREE.InstancedBufferAttribute(Float32Array.from({ length: n }, () => Math.random() * 10), 1);
    const geo = rockGeometry(tier).clone();
    geo.setAttribute('aHeat', heat);
    geo.setAttribute('aSeed', seed);
    const material = rockMaterial({ tier, uniforms: own(common) });
    const mesh = new THREE.InstancedMesh(geo, material, n);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.frustumCulled = false;
    for (let i = 0; i < n; i++) mesh.setMatrixAt(i, zero);
    group.add(mesh);
    return { name, mesh, heat, seed, material, asked: false, done: name === null };
  });
  // (the shape's model in the stone's place: its own geometry, the heat and seeds kept, its maps on)
  const take = (part, model) => {
    const map = model?.material?.map;
    if (!map || !model.geometry.getAttribute('uv')) return;
    const geo = shapeGeometry(model.geometry);
    geo.setAttribute('aHeat', part.heat);
    geo.setAttribute('aSeed', part.seed);
    part.mesh.geometry.dispose();
    part.mesh.geometry = geo;
    const u = part.material.uniforms;
    const normal = model.material.normalMap;
    u.uMap.value = map;
    u.uMean.value = meanOf(map);
    u.uNormalMap.value = normal ?? null;
    if (model.material.normalScale) u.uNormalScale.value.copy(model.material.normalScale);
    part.material.defines = normal ? { MAPS: 1, NORMAL_MAP: 1 } : { MAPS: 1 };
    part.material.needsUpdate = true;
    part.shape = true;
  };
  return {
    mesh: group,
    material: parts[0].material,
    parts,
    set(i, matrix, heat = 0) {
      const part = parts[i % parts.length];
      const j = Math.floor(i / parts.length);
      part.mesh.setMatrixAt(j, matrix);
      part.heat.array[j] = heat;
    },
    commit() {
      for (const part of parts) {
        part.mesh.instanceMatrix.needsUpdate = true;
        part.heat.needsUpdate = true;
        if (part.done) continue;
        // (its model asked for the first time it's drawn, if nothing warmed it; put in once it's come)
        const model = now(part.name);
        if (model === undefined) {
          if (!part.asked) load(part.name);
          part.asked = true;
          continue;
        }
        part.done = true;
        take(part, model);
      }
    },
    dispose() {
      group.removeFromParent();
      for (const part of parts) {
        part.mesh.geometry.dispose();
        part.material.dispose();
      }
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
