// The asteroid and the hall's rock, made by rule (the design, §4.4 and §4.6,
// rule 1: "ground and rock made by rule are displaced meshes under scanned
// PBR sets, never a flat plane"). Two materials only, as the set had: the
// black rock, one scanned set (the kit's `rock`, lib/three/coreNodes) laid
// triplanar over a near-black base, and the gold vein, a mask in the same
// material that lifts gold out of it and pulses slowly.
//
//   rockMaterial({ tier }) → { material, dress(): Promise, uniforms: { time } }
//   buildAsteroid(material) → Mesh   the body: its top under the causeway, the
//     crown risen round the hall, its underside tapering into the cloud
//   buildHall(material) → Mesh       the nave's walls, vault and far end, seen from inside
//   topAt(x, z) → the body's top there (pure, for the tests)

import * as THREE from 'three';
import { MeshStandardNodeMaterial } from 'three/webgpu';
import { abs, color, float, mx_noise_float, positionWorld, sin, smoothstep, uniform } from 'three/tsl';
import { fbm, ridged } from '../../../../lib/noise';
import { loadCore, wear } from '../../../../lib/three/coreNodes';
import { PLAN, RISE, heightOn } from '../rules/plan';

const BLACK = 0x1b1a1e;
const GOLD = new THREE.Color(1.0, 0.72, 0.28);

export function rockMaterial({ tier = 'high' } = {}) {
  const time = uniform(0);
  const material = new MeshStandardNodeMaterial({ color: BLACK, roughness: 0.9, metalness: 0 });
  // the vein: where a noise through the rock crosses zero, a thread of gold a
  // hand or two wide (not a river: seen first in software GL, the old line at
  // 0.045 on a 30 m noise drew bands metres across), and only in patches,
  // where a slower noise lets it through
  const p = positionWorld.mul(0.06);
  const n = mx_noise_float(p).add(mx_noise_float(p.mul(3.1)).mul(0.2));
  const thread = smoothstep(0.012, 0.0, abs(n));
  const patch = smoothstep(0.15, 0.45, mx_noise_float(positionWorld.mul(0.012).add(17.3)));
  const pulse = sin(time.mul(0.6).add(positionWorld.z.mul(0.02))).mul(0.3).add(0.7);
  material.emissiveNode = color(GOLD).mul(thread).mul(patch).mul(pulse).mul(float(tier === 'low' ? 0.8 : 1.1));
  return {
    material,
    uniforms: { time },
    // the scanned rock laid over it, once its maps are in (the material
    // stands black until then): metres a repeat, the relief strong
    async dress() {
      const scan = await loadCore('rock').catch(() => null);
      if (scan) wear(material, scan, { metres: 7, strength: 0.65, normal: 0.9, scatter: tier !== 'low' });
      material.needsUpdate = true;
      return Boolean(scan);
    },
  };
}

// ── the body ──
// A field over plan, its top kept three metres under every walkable piece
// (the causeway's models stand on it), rising into the crown round the hall
// and falling away at its rim; its underside a long taper down into the cloud.
const BODY = { x: [-140, 140], z: [-300, -14], step: 2.5, crown: 68 };
const CENTRE = { x: 0, z: -157 };
const RADII = { x: 140, z: 143 };

// how far out toward the rim, 0 in the middle, 1 at the rim (with a ragged edge)
const rimOf = (x, z) => {
  const r = Math.hypot((x - CENTRE.x) / RADII.x, (z - CENTRE.z) / RADII.z);
  return r + (fbm(x * 0.03, z * 0.03, { octaves: 3, seed: 7 }) - 0.5) * 0.18;
};

// the path's height along z: the causeway's climb, then the terrace's level
const pathAt = (z) => {
  if (z >= PLAN.shelf.z[0]) return 0;
  if (z <= PLAN.terrace.z[1]) return RISE;
  for (const p of [...PLAN.flights, ...PLAN.landings]) if (z >= p.z[0] && z <= p.z[1]) return heightOn(p, z);
  return RISE;
};

export function topAt(x, z) {
  const rim = rimOf(x, z);
  const walk = pathAt(z) - 3;
  // away from the path the ground climbs in crags
  const away = Math.min(1, Math.max(0, (Math.abs(x) - 10) / 40));
  const crag = ridged(x * 0.018, z * 0.018, { octaves: 4, seed: 3 }) * 26 * away;
  let y = walk + crag + (fbm(x * 0.08, z * 0.08, { octaves: 3, seed: 11 }) - 0.5) * 2.5;
  // the crown: north of the front the rock stands to the crown's height,
  // except over the terrace and in the hall's own footprint (its vault is
  // the hall's, buildHall)
  const north = Math.min(1, Math.max(0, (PLAN.doors.z + 2 - z) / 6));
  if (north > 0) y = Math.max(y, RISE - 3 + (BODY.crown - RISE) * north + crag * 0.4);
  const inHall = Math.abs(x) < PLAN.hall.x[1] + 0.5 && z < PLAN.doors.z + 1 && z > PLAN.hall.z[0] - 0.5;
  // (the hall's floor and the terrace are walked: level with the walk, worn only a little)
  const worn = (fbm(x * 0.4, z * 0.4, { octaves: 2, seed: 13 }) - 0.5) * 0.08;
  if (inHall) return RISE - 0.04 + worn;
  // the terrace: a level court before the front
  const court = Math.max(0, Math.abs(x) - PLAN.terrace.x[1]) + Math.max(0, z - PLAN.terrace.z[1]);
  if (z >= PLAN.terrace.z[0] && court < 4) y = court <= 0 ? RISE - 0.04 + worn : Math.min(y, RISE - 0.04 - court);
  // falling away at the rim
  const fall = Math.max(0, rim - 0.78) / 0.22;
  return y - fall * fall * 40;
}
const bottomAt = (x, z) => {
  const rim = Math.min(1, rimOf(x, z));
  return -40 - 150 * (1 - rim * rim) + (fbm(x * 0.05, z * 0.05, { octaves: 3, seed: 5 }) - 0.5) * 18;
};

function field(heightOf, down) {
  const nx = Math.round((BODY.x[1] - BODY.x[0]) / BODY.step) + 1;
  const nz = Math.round((BODY.z[1] - BODY.z[0]) / BODY.step) + 1;
  const pos = new Float32Array(nx * nz * 3);
  const keep = new Uint8Array(nx * nz);
  for (let j = 0; j < nz; j++) {
    for (let i = 0; i < nx; i++) {
      const x = BODY.x[0] + i * BODY.step;
      const z = BODY.z[0] + j * BODY.step;
      const k = j * nx + i;
      keep[k] = rimOf(x, z) <= 1 ? 1 : 0;
      pos.set([x, heightOf(x, z), z], k * 3);
    }
  }
  const index = [];
  for (let j = 0; j < nz - 1; j++) {
    for (let i = 0; i < nx - 1; i++) {
      const a = j * nx + i;
      const b = a + 1;
      const c = a + nx;
      const d = c + 1;
      if (!(keep[a] || keep[b] || keep[c] || keep[d])) continue;
      if (down) index.push(a, b, c, b, d, c);
      else index.push(a, c, b, b, c, d);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

export function buildAsteroid(material) {
  const group = new THREE.Group();
  group.name = 'asteroid';
  // (the top and the underside meet where the rim drops them both into the cloud)
  const top = new THREE.Mesh(field(topAt, false), material);
  const under = new THREE.Mesh(field((x, z) => Math.min(topAt(x, z) - 4, bottomAt(x, z)), true), material);
  top.receiveShadow = true;
  top.castShadow = true;
  under.receiveShadow = true;
  group.add(top, under);
  return group;
}

// ── the hall ──
// The nave carved out of the crown: two walls, a pointed vault and the far
// end, its faces turned inward, the rock's own roughness pushed in and out.
const WALL = 17; // m: where the walls turn into the vault
export function hallSection(t) {
  // t: 0 the west foot of the wall, 1 the east foot, round the vault
  const { x, height } = PLAN.hall;
  const half = x[1];
  const wallShare = WALL / (WALL * 2 + Math.PI * half * 0.9);
  if (t <= wallShare) return [-half, RISE + (WALL * t) / wallShare];
  if (t >= 1 - wallShare) return [half, RISE + (WALL * (1 - t)) / wallShare];
  // the vault: two arcs meeting at a point, `height` over the floor
  const k = (t - wallShare) / (1 - 2 * wallShare); // 0 … 1 across
  const side = k < 0.5 ? -1 : 1;
  const a = (k < 0.5 ? k : 1 - k) * 2; // 0 at a wall's top, 1 at the point
  const rise = height - WALL;
  return [side * half * (1 - Math.sin((a * Math.PI) / 2) ** 1.2), RISE + WALL + rise * Math.sin((a * Math.PI) / 2)];
}

export function buildHall(material) {
  const { z } = PLAN.hall;
  const rings = 49;
  const around = 72;
  const pos = [];
  const index = [];
  for (let j = 0; j < rings; j++) {
    const zz = z[1] - ((z[1] - z[0]) * j) / (rings - 1);
    for (let i = 0; i < around; i++) {
      const [x, y] = hallSection(i / (around - 1));
      // pushed out from the nave's axis by the rock's own roughness
      const out = (fbm(x * 0.2 + y * 0.1, zz * 0.2, { octaves: 4, seed: 21 }) - 0.5) * 1.4;
      const cy = RISE + PLAN.hall.height * 0.45;
      const len = Math.hypot(x, y - cy) || 1;
      pos.push(x + (x / len) * out, y + ((y - cy) / len) * out * (y > RISE + 0.5 ? 1 : 0), zz);
    }
  }
  for (let j = 0; j < rings - 1; j++) {
    for (let i = 0; i < around - 1; i++) {
      const a = j * around + i;
      const b = a + 1;
      const c = a + around;
      const d = c + 1;
      // (turned to face into the nave)
      index.push(a, c, b, b, c, d);
    }
  }
  // the far end: a fan from its middle to the last ring
  const end = pos.length / 3;
  pos.push(0, RISE + PLAN.hall.height * 0.4, z[0] - 0.8);
  const last = (rings - 1) * around;
  for (let i = 0; i < around - 1; i++) index.push(end, last + i + 1, last + i);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  const mesh = new THREE.Mesh(g, material);
  mesh.name = 'hall';
  mesh.receiveShadow = true;
  return mesh;
}
