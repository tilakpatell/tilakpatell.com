// A forest's distant crowns have to hold up in a dive as well as from
// across a valley. Give each species a branching silhouette with the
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
  return (sample >>> 0) / 4294967296 < (cell & 16384 ? 0.41 : 0.17);
}

// A seeded branch spray with a broken outer edge and sunlit leaf tips.
// RGB is the local illumination within one spray. Vertex colours tint it
// for each planet. All the sprays for a species share this single map.
function foliageMap(pine, rnd) {
  const n = 384;
  const data = new Uint8Array(n * n * 4);
  // Keep the colour through transparent gaps when filtering the far mips.
  for (let i = 0; i < data.length; i += 4) data[i] = data[i + 1] = data[i + 2] = 166;
  const leaf = (x, y, rx, ry, value) => {
    for (let j = Math.max(0, Math.ceil(y - ry)); j <= Math.min(n - 1, y + ry); j++) {
      const dx = rx * Math.sqrt(1 - ((j - y) / ry) ** 2);
      for (let k = Math.max(0, Math.ceil(x - dx)); k <= Math.min(n - 1, x + dx); k++) {
        const i = (j * n + k) * 4;
        data[i] = value;
        data[i + 1] = value * 0.94;
        data[i + 2] = value * 0.89;
        data[i + 3] = 255;
      }
    }
  };
  for (let i = 0; i < 82; i++) {
    const a = i * 2.4;
    const d = 0.364 * Math.sqrt(rnd());
    const x = 0.5 + d * Math.cos(a);
    const y = 0.5 + d * Math.sin(a) * (pine ? 0.78 : 1);
    const local = 91 + 65 * rnd() + y * 70;
    const length = 19 + rnd() * 27;
    for (let j = 0; j < 76; j++) {
      const s = rnd() * Math.PI * 2;
      const t = Math.sqrt(rnd()) * length;
      const k = t * Math.cos(s);
      const l = t * Math.sin(s);
      const value = Math.min(255, local + l * 0.6 + 78 * (rnd() - 0.5));
      leaf(x * n + k, y * n + l * (pine ? 0.72 : 1), 2 + rnd() * (pine ? 8 : 5), 2 + rnd() * 4, value);
    }
  }
  // A tiny solid area for the bark in the same draw.
  leaf(8, 8, 9, 9, 255);
  const map = new THREE.DataTexture(data, n, n);
  map.generateMipmaps = true;
  map.minFilter = THREE.LinearMipmapLinearFilter;
  map.magFilter = THREE.LinearFilter;
  map.needsUpdate = true;
  return map;
}

export function canopyOf(model, name, tones, seed) {
  const { radius: r, height: h } = model;
  const rnd = seeded(seed);
  const pine = name.includes('Pine');
  const positions = [], colors = [], normals = [], uv = [], faces = [];
  const point = (x, y, z, rgb, nx, ny, nz, u = 0.021, v = 0.021) => {
    positions.push(x, y, z);
    colors.push(...rgb);
    normals.push(nx, ny, nz);
    uv.push(u, v);
    return colors.length / 3 - 1;
  };
  const bark = [0.105, 0.068, 0.042];
  const core = Math.min(model.trunk || 0.04 * r, 0.13 * r);
  for (let i = 0; i < 5; i++) {
    const a = Math.PI * i * 0.4, x = Math.cos(a), z = Math.sin(a);
    point(x * core, 0, z * core, bark, x, 0, z);
    point(x * core * 0.28, h * 0.9, z * core * 0.28, bark, x, 0, z);
    const b = 2 * i, c = (b + 2) % 10;
    faces.push(b, b + 1, c, c, b + 1, c + 1);
  }
  // A spiral of boughs. Successive branches fork out from different
  // heights around the trunk. The outer leaves get more light.
  const count = 35;
  const skirt = pine ? 0.2 : Math.max(0.27, 1 - 2.3 * r / h);
  for (let i = 0; i < count; i++) {
    const t = i / (count - 1);
    const a = 2.39996 * i + rnd() * 0.58;
    const dx = Math.cos(a), dz = Math.sin(a);
    const envelope = pine ? 1 - 0.72 * t : Math.sqrt(1 - (t * 1.62 - 0.72) ** 2);
    const width = r * (0.33 + 0.24 * rnd()) * (0.28 + 0.72 * envelope);
    const depth = i === count - 1 ? 0 : r * envelope * (0.3 + 0.53 * rnd());
    const x = dx * depth, z = dz * depth;
    const height = Math.min(width * (pine ? 0.73 : 1.07), h * 0.154);
    const y = h * (skirt + (1 - skirt) * t) + height * (1 - t * 2);
    const base = y - (0.08 + 0.13 * rnd()) * h;
    const b = point(-dz * core * 0.42, base, dx * core * 0.42, bark, dx, 0.4, dz);
    point(dz * core * 0.42, base, -dx * core * 0.42, bark, dx, 0.4, dz);
    point(x, y, z, bark, dx, 0.4, dz);
    faces.push(b, b + 1, b + 2);
    const light = (0.41 + t * 0.54 + 0.4 * rnd()) * (pine ? 0.87 : 1);
    const center = tones[1].map((v) => (0.87 * v + 0.13 * tones[1][1]) * light);
    const tilt = (rnd() - 0.5) * 1.55;
    const angle = a + rnd() * 1.75;
    const c = Math.cos(angle), s = Math.sin(angle);
    const side = (u, v) => {
      const rgb = center.map((k) => k * (v > 0 ? 1.3 : 0.83));
      return point(x + width * (c * u - tilt * s * v), y + height * v, z + width * (s * u + tilt * c * v),
        rgb, dx * 0.64 + u * c * 0.42, 0.69 + v * 0.31, dz * 0.64 + u * s * 0.42, u * 0.46 + 0.5, v * 0.46 + 0.5);
    };
    const q = side(-1, -1);
    side(1, -1);
    side(-1, 1);
    side(1, 1);
    faces.push(q, q + 1, q + 2, q + 1, q + 3, q + 2);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geometry.setIndex(faces);
  geometry.normalizeNormals();
  const material = new THREE.MeshLambertMaterial({
    vertexColors: true, map: foliageMap(pine, rnd), alphaTest: 0.34, alphaToCoverage: true, side: THREE.DoubleSide,
  });
  // The generic kit turns its distant cards to the camera. Undo that
  // rotation and face each branch system a fixed way in the landscape.
  // These normals describe the volume of the bough, so the backs of
  // individual leaves share its light instead of alternating to black.
  material.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
        #ifdef USE_INSTANCING
          vec2 facing = normalize(instanceMatrix[0].xz);
          float azimuth = 6.2831853 * fract(dot(instanceMatrix[3].xz, vec2(0.07197, 0.1183)));
          float ca = cos(azimuth), sa = sin(azimuth);
          mat2 crownTurn = mat2(facing.x, -facing.y, facing.y, facing.x) * mat2(ca, sa, -sa, ca);
          objectNormal.xz = crownTurn * objectNormal.xz;
        #endif`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        #ifdef USE_INSTANCING
          transformed.xz = crownTurn * transformed.xz;
        #endif`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_begin>', `#include <normal_fragment_begin>
      #ifdef DOUBLE_SIDED
        normal *= faceDirection;
      #endif`);
  };
  return { geometry, material };
}
