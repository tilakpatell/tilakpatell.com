// Sting on its peg (./study.js): an Elven leaf blade with a fuller, a vine for
// a crossguard, a leather grip wound with silver wire and a tulip pommel. Made
// here, so it is whole from the first frame; where the page can load it, the
// same sword from scripts/middleearth/build_sting_glb.py takes its place (its
// shapes and maps put on these very meshes, so picking is as before). The
// letters up the blade burn cerulean as `uSting` rises, a wave running along.
//
//   createStingBlade({ mats, uSting, keep, parent, load }) →
//     { blade, fittings, grip, ready: Promise }
//   bladeGeometry(), fittingsGeometry(), gripGeometry(), widthAt(t) (metres; t from guard to point)

import * as THREE from 'three';
import { clamp, float, sin, texture, time, uv, vec3 } from 'three/tsl';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { hasCanvas, makeCanvas } from '../../../lib/canvas';
import { rng } from '../../../lib/texture';
import { drawTengwar } from '../nodes/fx/tengwarStrokes';

export const STING_URL = '/models/middleearth/sting.glb';
export const STING_GLOW = 0x3da8ff;
export const STING_PEAK = 6.5;
export const BLADE = 0.42;
const WORDS = 'Maegnas aen estar nin · dagnir in yngyl im';
const PROFILE = [[0, 0.019], [0.08, 0.0172], [0.24, 0.0162], [0.44, 0.0215], [0.62, 0.0265], [0.76, 0.0232], [0.9, 0.0128], [1, 0]];
const THICK = 0.0045;
// across: (x of the half-width, z of the thickness): edge, bevel, ridge, fuller
const CROSS = [[-1, 0], [-0.68, 0.62], [-0.26, 1], [0, 0.52], [0.26, 1], [0.68, 0.62], [1, 0]];

export function widthAt(t) {
  for (let i = 1; i < PROFILE.length; i++) {
    const [a, wa] = PROFILE[i - 1];
    const [b, wb] = PROFILE[i];
    if (t < a || t > b) continue;
    let k = (t - a) / (b - a);
    k = b < 1 ? k * k * (3 - 2 * k) : k ** 1.35;
    return wa + (wb - wa) * k;
  }
  return 0;
}

// front and back apart, so the edges stay keen under smooth normals
export function bladeGeometry(rows = 72) {
  const faces = [1, -1].map((side) => {
    const pos = [];
    const uvs = [];
    const index = [];
    const n = CROSS.length;
    for (let i = 0; i <= rows; i++) {
      const t = i / rows;
      const hw = widthAt(t);
      const fuller = t < 0.72 ? 1 : Math.max(0, (0.92 - t) / 0.2);
      const th = t < 1 ? THICK * (1 - 0.7 * t ** 3) : 0;
      for (const [x, z] of CROSS) {
        pos.push(x * hw, -BLADE / 2 + BLADE * t, side * (x === 0 ? z + (1 - z) * (1 - fuller) : z) * th);
        uvs.push(0.5 + (x * hw) / 0.06, t);
      }
    }
    for (let i = 0; i < rows; i++)
      for (let j = 0; j < n - 1; j++) {
        const a = i * n + j;
        if (side > 0) index.push(a, a + 1, a + n + 1, a, a + n + 1, a + n);
        else index.push(a, a + n + 1, a + 1, a, a + n, a + n + 1);
      }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    g.setIndex(index);
    g.computeVertexNormals();
    return g;
  });
  const out = mergeGeometries(faces);
  faces.forEach((g) => g.dispose());
  return out;
}

const merged = (parts) => {
  const out = mergeGeometries(parts);
  parts.forEach((g) => g.dispose());
  return out;
};
const lathe = (profile, squash) => new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), 24).scale(1, 1, squash);
const tube = (points, radius, segments, sides = 8) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p))), segments, radius, sides);

// the guard (a vine, 0.11 across, a leaf at each end), its collar, the pommel and the wire
export function fittingsGeometry() {
  const parts = [];
  const vine = [-1, -0.66, -0.33, 0, 0.33, 0.66, 1].map((s) => [s * 0.055, -0.214 + 0.02 * s ** 4, 0]);
  parts.push(tube(vine, 0.0038, 32, 10));
  for (const s of [-1, 1]) parts.push(new THREE.SphereGeometry(1, 12, 8).scale(0.0036, 0.011, 0.0028).rotateZ(-s * 0.6).translate(s * 0.058, -0.186, 0));
  parts.push(lathe([[0.006, -0.222], [0.0125, -0.219], [0.0105, -0.213], [0.0128, -0.208], [0.012, -0.203], [0.007, -0.199], [0, -0.198]], 0.62));
  parts.push(lathe([[0, -0.342], [0.004, -0.341], [0.0125, -0.336], [0.0138, -0.329], [0.0095, -0.321], [0.0068, -0.316], [0.0098, -0.312], [0.0075, -0.308]], 0.72));
  for (const phase of [0, Math.PI]) {
    const wire = Array.from({ length: 61 }, (_, i) => {
      const t = i / 60;
      const a = phase + t * Math.PI * 10;
      const r = 0.0086 + 0.0016 * Math.sin(Math.PI * t);
      return [r * Math.cos(a), -0.309 + 0.087 * t, r * 0.78 * Math.sin(a)];
    });
    parts.push(tube(wire, 0.00085, 120, 5));
  }
  return merged(parts);
}

export const gripGeometry = () => lathe(Array.from({ length: 13 }, (_, i) => [0.0082 + 0.0016 * Math.sin((Math.PI * i) / 12), -0.31 + (0.095 * i) / 12]), 0.78);

// folded steel: the layers' grain for the roughness and the micro-normal, and the letters
function maps() {
  if (!hasCanvas()) return null;
  const W = 256;
  const H = 1024;
  const rand = rng(7);
  const wave = Array.from({ length: 6 }, () => [rand() * 14 + 3, rand() * 6.28, rand()]);
  const height = new Float32Array(W * H);
  for (let y = 0; y < H; y++) {
    const v = y / H;
    const warp = wave.reduce((t, [f, p, a]) => t + Math.sin(v * f * 6.28 + p) * a, 0) * 0.5;
    for (let x = 0; x < W; x++) height[y * W + x] = Math.sin(((x / W) * 26 + v * 5 + warp) * Math.PI) * 0.35 + rand() * 0.08;
  }
  const paint = (fill) => {
    const c = makeCanvas(W, H);
    const ctx = c.getContext('2d');
    const img = ctx.createImageData(W, H);
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++) {
        const i = (y * W + x) * 4;
        img.data.set(fill(x, y, (dx, dy) => height[Math.min(H - 1, y + dy) * W + Math.min(W - 1, x + dx)]), i);
        img.data[i + 3] = 255;
      }
    ctx.putImageData(img, 0, 0);
    return new THREE.CanvasTexture(c);
  };
  const normal = paint((x, y, h) => [128 - (h(1, 0) - h(0, 0)) * 200, 128 + (h(0, 1) - h(0, 0)) * 200, 255]);
  const rough = paint((x, y, h) => {
    const r = 56 + h(0, 0) * 24;
    return [r, r, r];
  });
  // the letters, written along the fuller: the canvas turned so they read up the blade
  const c = makeCanvas(W, H);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, W, H);
  ctx.translate(W / 2, H * 0.96);
  ctx.rotate(-Math.PI / 2);
  drawTengwar(ctx, WORDS, { x: 0, y: -W * 0.17, width: H * 0.7, height: W * 0.34, seed: 17 });
  return { normal, rough, rune: new THREE.CanvasTexture(c) };
}

// the letters' light: a wave running up the fuller, at STING_PEAK when uSting is full
function glow(rune, uSting) {
  const wave = sin(uv().y.mul(22).sub(time.mul(5))).mul(0.2).add(0.8);
  const mask = rune ? texture(rune).r : float(0);
  return vec3(...new THREE.Color(STING_GLOW).toArray()).mul(mask.mul(wave).mul(STING_PEAK).add(0.22)).mul(clamp(uSting.div(1.2), 0, 1));
}

export function createStingBlade({ mats, uSting, keep, parent, load = null }) {
  const made = maps();
  const steel = mats.lit({ color: 0xc8d0dc, roughness: 0.22, metalness: 0.95 });
  if (made) {
    steel.normalMap = keep(made.normal);
    steel.normalScale.set(0.35, 0.35);
    steel.roughnessMap = keep(made.rough);
    keep(made.rune);
  }
  steel.emissiveNode = glow(made?.rune, uSting);
  const silver = mats.lit({ color: 0xd8cfae, roughness: 0.28, metalness: 1 });
  const leather = mats.lit({ color: 0x3a2214, roughness: 0.7 });
  const mesh = (name, geometry, material) => {
    const m = new THREE.Mesh(keep(geometry), material);
    m.name = name;
    parent.add(m);
    return m;
  };
  const meshes = {
    blade: mesh('Blade', bladeGeometry(), steel),
    fittings: mesh('Fittings', fittingsGeometry(), silver),
    grip: mesh('Grip', gripGeometry(), leather),
  };
  const take = (gltf) => {
    if (!gltf?.scene) return false;
    gltf.scene.updateMatrixWorld(true);
    for (const m of Object.values(meshes)) {
      const from = gltf.scene.getObjectByName(m.name);
      if (!from?.isMesh) continue;
      // (a packed file's positions are whole numbers under the node's own scale: both taken)
      m.geometry = keep(from.geometry.clone());
      from.matrixWorld.decompose(m.position, m.quaternion, m.scale);
      if (m !== meshes.blade) continue;
      // (a study material again, so the Ring's vision drains it as it does the rest)
      const src = from.material;
      const next = mats.lit({ map: src.map ?? null, color: src.map ? 0xffffff : 0xc8d0dc, roughness: src.roughnessMap ? 1 : 0.22, metalness: 0.95 });
      next.normalMap = src.normalMap ?? null;
      next.roughnessMap = src.roughnessMap ?? null;
      next.emissiveNode = glow(src.emissiveMap ?? made?.rune, uSting);
      m.material = next;
    }
    return true;
  };
  const ready = load ? Promise.resolve(load(STING_URL)).then(take, () => false) : Promise.resolve(false);
  return { ...meshes, ready };
}
