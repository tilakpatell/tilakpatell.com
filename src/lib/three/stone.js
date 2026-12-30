// A rock to be flown up to and mined (a field's, a lone rock of the lattice, an ice shard): rock.js's
// lumps with finer ones on them, its grain a colour on its corners. No shader in it, so rock.js (GLSL)
// and rockNodes.js (the node twin) both re-export it as theirs; rock.js's header says what it makes.
//
// stone(seed, { detail = 3, ice, smooth }) → a BufferGeometry about a unit across, with a `color`
// smoothRock(geometry) → a rock with shared normals; takes ownership of the supplied geometry
// grained(material) → a smooth-lit material showing stone's vertex colour

import * as THREE from 'three';
import { seeded as rng } from '../seeded';

export { rng };

// one copy of each point, the faces indexed into them
function mergeByPosition(g) {
  const pos = g.attributes.position;
  const keys = new Map();
  const out = [];
  const index = [];
  for (let i = 0; i < pos.count; i++) {
    const key = `${Math.round(pos.getX(i) * 1e5)},${Math.round(pos.getY(i) * 1e5)},${Math.round(pos.getZ(i) * 1e5)}`;
    let k = keys.get(key);
    if (k === undefined) {
      k = out.length / 3;
      keys.set(key, k);
      out.push(pos.getX(i), pos.getY(i), pos.getZ(i));
    }
    index.push(k);
  }
  g.dispose();
  const m = new THREE.BufferGeometry();
  m.setAttribute('position', new THREE.Float32BufferAttribute(out, 3));
  m.setIndex(index);
  return m;
}

// The close belts share the 362 unit directions of a six-segment icosphere.
// Each rock deforms its own copy. The template stays on the CPU.
let fineSphere = null;
export function fineRockSphere() {
  fineSphere ??= mergeByPosition(new THREE.IcosahedronGeometry(1, 5));
  return fineSphere.clone();
}

// a lumpy rock: an icosphere with its points pushed in and out by a few
// waves, squashed a little; a boulder (`craters`) is finer, its points
// shared so it's smooth, with eight craters pressed in, each with a rim
export function rock(seed, { craters = false, detail = craters ? 2 : 1 } = {}) {
  const rand = rng(seed);
  let g = detail === 5 ? fineRockSphere() : new THREE.IcosahedronGeometry(1, detail);
  if (craters && !g.index) {
    g.deleteAttribute('normal');
    g.deleteAttribute('uv');
    g = mergeByPosition(g);
  }
  const pos = g.attributes.position;
  const waves = Array.from({ length: 5 }, () => [new THREE.Vector3(rand() - 0.5, rand() - 0.5, rand() - 0.5).normalize(), 1.5 + rand() * 3.5, rand() * 6, 0.06 + rand() * 0.1]);
  const v = new THREE.Vector3();
  const squash = new THREE.Vector3(1, 0.65 + rand() * 0.3, 0.8 + rand() * 0.25);
  const pits = craters ? Array.from({ length: 8 }, () => [new THREE.Vector3(rand() - 0.5, rand() - 0.5, rand() - 0.5).normalize(), 0.3 + rand() * 0.3, 0.08 + rand() * 0.07]) : [];
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i).normalize();
    let k = 1;
    for (const [dir, f, ph, amp] of waves) k += Math.sin(v.dot(dir) * f + ph) * (craters ? amp * 0.5 : amp);
    if (!craters) k -= Math.max(0, v.dot(waves[0][0]) - 0.6) * 0.5;
    for (const [dir, a, depth] of pits) {
      const d = Math.acos(Math.min(1, Math.max(-1, v.dot(dir))));
      if (d < a) k -= depth * (1 - (d / a) ** 2);
      k += depth * 0.35 * Math.exp(-(((d - a) / (0.3 * a)) ** 2));
    }
    v.multiplyScalar(k).multiply(craters ? squash.set(1, 0.85, 0.92) : squash);
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals();
  return g;
}

// Belt rocks only carry a surface position: welding their corners lets the light cross each seam
// without changing the outline, draw count or triangle budget. Cratered boulders are already welded.
export function smoothRock(geometry) {
  if (geometry.index) return geometry;
  const welded = mergeByPosition(geometry);
  welded.computeVertexNormals();
  return welded;
}

// a value noise from sines, cheap and the same everywhere: −1 … 1
const wave3 = (x, y, z) => (Math.sin(x * 1.7 + Math.sin(y * 2.3)) + Math.sin(y * 1.9 + Math.sin(z * 2.9)) + Math.sin(z * 2.1 + Math.sin(x * 1.3))) / 3;

export function stone(seed, { detail = 3, ice = false, smooth = true } = {}) {
  const rand = rng(seed);
  // Move each shared point once, keeping its grain continuous over the ridges.
  const g = mergeByPosition(new THREE.IcosahedronGeometry(1, detail));
  const pos = g.attributes.position;
  const big = Array.from({ length: 5 }, () => [new THREE.Vector3(rand() - 0.5, rand() - 0.5, rand() - 0.5).normalize(), 1.5 + rand() * 3.5, rand() * 6, 0.06 + rand() * 0.1]);
  const fine = Array.from({ length: 9 }, () => [new THREE.Vector3(rand() - 0.5, rand() - 0.5, rand() - 0.5).normalize(), 6 + rand() * 10, rand() * 6, (ice ? 0.03 : 0.018) + rand() * 0.025]);
  const squash = ice ? new THREE.Vector3(0.8, 1.35, 0.8) : new THREE.Vector3(1, 0.65 + rand() * 0.3, 0.8 + rand() * 0.25);
  const off = [rand() * 50, rand() * 50, rand() * 50];
  const col = new Float32Array(pos.count * 3);
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i).normalize();
    let k = 1;
    for (const [dir, f, ph, amp] of big) k += Math.sin(v.dot(dir) * f + ph) * amp;
    k -= Math.max(0, v.dot(big[0][0]) - 0.6) * 0.5; // (a flat, broken side)
    let rough = 0;
    for (const [dir, f, ph, amp] of fine) rough += (ice ? Math.abs(Math.sin(v.dot(dir) * f + ph)) - 0.5 : Math.sin(v.dot(dir) * f + ph)) * amp;
    k += rough;
    // its grain: a knuckle lighter, a hollow darker, bands through it, flecks
    const bands = wave3(v.x * 4 + off[0], v.y * 7 + off[1], v.z * 4 + off[2]);
    // (its layers, along a tilted axis, a tone each: the same lean rock.js's stone layers take)
    const layer = Math.sin((v.x * 0.24 + v.y * 0.96 + v.z * 0.14) * 9 * (ice ? 0.5 : 1) + wave3(v.x * 2 + off[2], v.y * 2, v.z * 2) * 1.2);
    const fleck = wave3(v.x * 23 + off[1], v.y * 23 + off[2], v.z * 23 + off[0]);
    const lift = Math.max(-1, Math.min(1, rough * 18));
    const c = ice
      ? Math.min(1.25, 0.82 + 0.22 * lift + 0.06 * bands + 0.05 * fleck)
      : Math.max(0.28, Math.min(1.3, 0.86 + 0.3 * lift + 0.12 * bands + 0.2 * layer + 0.14 * fleck - 0.4 * Math.max(0, 1 - k)));
    col.set([c, c * (ice ? 1.02 : 0.99 + 0.02 * bands), c * (ice ? 1.06 : 0.97 - 0.02 * bands)], i * 3);
    v.multiplyScalar(k).multiply(squash);
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  // Keep the shared normals from low to high; the relief shader adds finer detail on higher tiers.
  if (smooth) {
    g.computeVertexNormals();
    return g;
  }
  const flat = g.toNonIndexed();
  g.dispose();
  flat.computeVertexNormals();
  return flat;
}

// Stone's shared normals and vertex grain also carry its surface on the shader-free low tier.
export const grained = (mat) => {
  mat.vertexColors = true;
  mat.flatShading = false;
  return mat;
};

