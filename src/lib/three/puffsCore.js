// Shared shader-free puff-crown core for ./puffs.js (classic GLSL) and
// ./puffsNodes.js (node renderer). Holds no GLSL and no three/tsl.

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { seeded } from '../seeded';

const TRUNK = 5; // his tree collider is a cylinder 2.5 half-high
const CROWN = 1.9; // the crown's radius at scale 1
const STEM = 0.3; // a far puff's trunk at most this share of its crown's sphere

export function buildCrownGeometry(spherifyNormals, { cards = 80, size = 0.8, seed = 1 } = {}) {
  const rand = seeded(seed);
  const pos = new Float32Array(cards * 18);
  const uv = new Float32Array(cards * 12);
  const nrm = new Float32Array(cards * 18);
  const h = size / 2;
  const corners = [[-h, -h, 0, 0], [h, -h, 1, 0], [h, h, 1, 1], [-h, -h, 0, 0], [h, h, 1, 1], [-h, h, 0, 1]];
  for (let c = 0; c < cards; c++) {
    const u = rand() * 2 - 1;
    const a = rand() * Math.PI * 2;
    const r = 1 - rand() ** 3;
    const s = Math.sqrt(1 - u * u);
    const cx = Math.cos(a) * s * r;
    const cy = u * r;
    const cz = Math.sin(a) * s * r;
    const roll = rand() * Math.PI * 2;
    const cr = Math.cos(roll);
    const sr = Math.sin(roll);
    corners.forEach(([x, y, ux, uy], k) => {
      const o = (c * 6 + k) * 3;
      pos[o] = cx + x * cr - y * sr;
      pos[o + 1] = cy + x * sr + y * cr;
      pos[o + 2] = cz;
      nrm[o + 2] = 1;
      uv[(c * 6 + k) * 2] = ux;
      uv[(c * 6 + k) * 2 + 1] = uy;
    });
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(nrm, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return spherifyNormals(g, { centre: new THREE.Vector3(), radii: new THREE.Vector3(1, 1, 1), keep: 0.15 });
}

export function blob(size = 64) {
  const px = new Uint8Array(size * size);
  for (let j = 0; j < size; j++)
    for (let i = 0; i < size; i++) {
      const d = Math.hypot((i + 0.5) / size - 0.5, (j + 0.5) / size - 0.5) * 2;
      px[j * size + i] = Math.round(Math.max(0, Math.min(1, 1 - d)) * 255);
    }
  const t = new THREE.DataTexture(px, size, size, THREE.RedFormat, THREE.UnsignedByteType);
  t.minFilter = t.magFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
}

// Linear-filtered 1x1 white map: satisfies WebGPU WGSLNodeBuilder sampler filtering too.
export function whiteMap() {
  const white = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);
  white.minFilter = white.magFilter = THREE.LinearFilter;
  white.needsUpdate = true;
  return white;
}

let maps = null;
export const sharedPuffMaps = () => {
  if (!maps) maps = { blob: blob(), white: whiteMap() };
  return maps;
};

const flagged = (g, v) => g.setAttribute('puffTrunk', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count).fill(v), 1));

export function buildPuffForGeometry(spherifyNormals, { radius, height, trunk = 0, seed = 1 }) {
  const crown = buildCrownGeometry(spherifyNormals, { seed });
  crown.computeBoundingBox();
  const { min, max } = crown.boundingBox;
  const p = crown.attributes.position;
  let reach = 0;
  for (let i = 0; i < p.count; i++) reach = Math.max(reach, Math.hypot(p.getX(i), p.getZ(i)));
  const r = Math.min(radius / reach, height / (max.y - min.y));
  const centre = height - r * max.y;
  crown.scale(r, r, r).translate(0, centre, 0);
  const thick = Math.min(trunk, STEM * r);
  const stem = new THREE.CylinderGeometry(thick, thick, centre, 6, 1, true).translate(0, centre / 2, 0).toNonIndexed();
  const geometry = mergeGeometries([flagged(crown, 0), flagged(stem, 1)]);
  crown.dispose();
  stem.dispose();
  geometry.name = 'puff';
  return geometry;
}

export function createPuffsBase({ spherifyNormals, makeCrownMaterial, makeTrunkMaterial }, { species, count = 256, wind, facing = [1, 1, 1], sun = [0.4, 1, 0.3], seed = 1 } = {}) {
  const texture = blob();
  const white = whiteMap();
  const geometry = buildCrownGeometry(spherifyNormals, { seed });
  const { material, uniforms } = makeCrownMaterial({ texture, white, species, wind, sun });
  const crowns = new THREE.InstancedMesh(geometry, material, count);
  crowns.name = 'tree crowns';
  crowns.castShadow = true;
  const trunkGeometry = new THREE.CylinderGeometry(0.12, 0.18, TRUNK, 6);
  trunkGeometry.translate(0, TRUNK / 2, 0);
  const trunkMaterial = makeTrunkMaterial(species.bark);
  const trunks = new THREE.InstancedMesh(trunkGeometry, trunkMaterial, count);
  trunks.name = 'tree trunks';
  trunks.castShadow = true;
  const face = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), new THREE.Vector3(...facing).normalize());
  const zero = new THREE.Matrix4().makeScale(0, 0, 0);
  const free = [];
  for (let i = count - 1; i >= 0; i--) {
    free.push(i);
    crowns.setMatrixAt(i, zero);
    trunks.setMatrixAt(i, zero);
  }
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const p = new THREE.Vector3();
  const s = new THREE.Vector3();
  const up = new THREE.Vector3(0, 1, 0);
  return {
    crowns,
    trunks,
    uniforms,
    take() {
      return free.length ? free.pop() : -1;
    },
    set(i, x, y, z, scale = 1, yaw = 0) {
      trunks.setMatrixAt(i, m.compose(p.set(x, y, z), q.setFromAxisAngle(up, yaw), s.setScalar(scale)));
      crowns.setMatrixAt(i, m.compose(p.set(x, y + (TRUNK - 0.6) * scale, z), face, s.setScalar(CROWN * scale)));
      trunks.instanceMatrix.needsUpdate = true;
      crowns.instanceMatrix.needsUpdate = true;
    },
    free(i) {
      crowns.setMatrixAt(i, zero);
      trunks.setMatrixAt(i, zero);
      crowns.instanceMatrix.needsUpdate = true;
      trunks.instanceMatrix.needsUpdate = true;
      free.push(i);
    },
    update() {},
    dispose() {
      geometry.dispose();
      trunkGeometry.dispose();
      material.dispose();
      trunkMaterial.dispose();
      texture.dispose();
      white.dispose();
    },
  };
}
