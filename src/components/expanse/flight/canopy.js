// A forest's distant crowns have to hold up in a dive as well as from
// across a valley. Give each species a small solid silhouette with the
// kit's height and spread. Its vertex colours carry the shelter of the
// lower branches. Sun, fog and shadows come from the scene.
import * as THREE from 'three';
import { seeded } from '../../../lib/seeded';
import { FLORA_TRUNKS } from '../../../lib/land/flight/landmarkTables';

// A second species from a different family in the same pack. A mix of
// conifers and broadleaf, the original species always the commoner.
export function understoryOf(name, seed) {
  const pine = name.includes('Pine');
  const options = FLORA_TRUNKS.filter((row) => row.name.includes('Pine') !== pine);
  return options[(seed >>> 0) % options.length];
}

// One choice for the draw and the camera's clearance. The second species
// is commoner in local pockets and scarce between them.
export function secondTree(x, z, seed) {
  const cell = Math.imul(Math.floor(x / 173), 0x5e2d58d1) ^ Math.imul(Math.floor(z / 173), 0x27d4eb2f) ^ seed;
  const sample = Math.imul(Math.floor(x * 23), 0x4bec4725) ^ Math.imul(Math.floor(z * 23), 0x6c8e9cf5) ^ cell;
  return (sample >>> 0) / 4294967296 < (cell & 1 ? 0.41 : 0.17);
}

export function canopyOf(model, name, tones, seed) {
  const { radius: r, height: h } = model;
  const rnd = seeded(seed);
  const pine = name.includes('Pine');
  const positions = [], colors = [], faces = [];
  const vertex = (x, y, z, rgb) => {
    positions.push(x, y, z);
    colors.push(...rgb);
    return colors.length / 3 - 1;
  };
  const shade = (light) => tones[0].map((c, i) => c + light * (tones[1][i] - c));
  const bark = [0.095, 0.058, 0.032];
  const core = Math.min(model.trunk || 0.04 * r, 0.3 * r);
  for (let i = 0; i < 4; i++) {
    const a = Math.PI * i / 2, x = Math.cos(a) * core, z = Math.sin(a) * core;
    vertex(x, 0, z, bark);
    vertex(x * 0.55, h * 0.78, z * 0.55, bark);
    const b = 2 * i, c = (b + 2) % 8;
    faces.push(b, b + 1, c, c, b + 1, c + 1);
  }
  const clump = (x, z, spread, base, top, light) => {
    const pivot = rnd() * Math.PI * 2;
    const foot = vertex(x, base, z, shade(-0.31));
    const tip = vertex(x + spread * 0.09, top, z, shade(light));
    for (let i = 0; i < 5; i++) {
      const a = pivot + Math.PI * 0.4 * (i + rnd() * 0.3);
      const width = spread * (0.81 + rnd() * 0.19);
      const dx = width * Math.cos(a), dz = width * Math.sin(a);
      const yr = (pine ? 0.14 : 0.28) + 0.12 * rnd();
      const upper = pine ? 0.49 : 0.83;
      const b = vertex(x + dx, base + yr * (top - base), z + dz, shade(rnd() * 0.32));
      vertex(x + dx * upper, base + (0.61 + rnd() * 0.14) * (top - base), z + dz * upper, shade(light * (0.6 + rnd() * 0.26)));
      const c = i === 4 ? foot + 2 : b + 2;
      faces.push(foot, b, c, b, b + 1, c, c, b + 1, c + 1, b + 1, tip, c + 1);
    }
  };
  if (pine) {
    clump(0, 0, r, h * 0.19, h * 0.66, 0.48);
    clump(0, 0, 0.85 * r, h * 0.39, h * 0.83, 0.75);
    clump(0, 0, 0.66 * r, h * 0.59, h, 1.12);
  } else {
    const base = Math.max(h * 0.28, h - 2.1 * r);
    clump(0, 0, 0.81 * r, base + 0.09 * h, h, 1.05);
    clump(-0.43 * r, -0.16 * r, 0.54 * r, base, h * 0.83, 0.72);
    clump(0.44 * r, 0.09 * r, 0.55 * r, base + 0.04 * h, h * 0.91, 0.93);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.setIndex(faces);
  geometry.computeVertexNormals();
  const material = new THREE.MeshLambertMaterial({ vertexColors: true });
  return { geometry, material };
}
