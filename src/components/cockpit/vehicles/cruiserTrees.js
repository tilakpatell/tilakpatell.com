// The street’s trees under Rick’s cruiser, as the show paints a suburb’s:
// full, round crowns of soft lobes in two dusk greens (the lower and inner
// lobes the deep one, the tops the light one, every lobe darker where it
// turns under), on a bark trunk that tapers from a flare of roots and forks
// into two limbs under the crown. Smooth all over (each part’s normals
// shared round it, no seam), so the show’s one step of shadow and the line
// round them (./cruiserStreet.js’s, for both renderers) fall in curves.
// Built about a unit tall, standing on y = 0, for ./cruiserStreet.js to
// scale and instance: one draw a kind.
//
//   TREE_KINDS: how many shapes there are
//   streetTree(kind) → BufferGeometry (position, normal, color; indexed)

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const LEAF = { deep: new THREE.Color(0x2f6a3e), light: new THREE.Color(0x63a24c) };
const BARK = { deep: new THREE.Color(0x46301f), light: new THREE.Color(0x6e4c33) };
const { smoothstep } = THREE.MathUtils;

// each kind’s crown: [x, y, z, rx, ry, rz, light (0 the deep green, 1 the light)]
const CROWNS = [
  // round and full, a lobe low on each side
  [
    [0, 0.86, 0, 0.34, 0.29, 0.34, 0.35],
    [0.27, 0.78, 0.05, 0.2, 0.18, 0.21, 0.1],
    [-0.24, 0.8, 0.14, 0.21, 0.19, 0.2, 0.1],
    [0.04, 0.77, -0.27, 0.2, 0.18, 0.2, 0.05],
    [-0.13, 0.76, -0.2, 0.18, 0.16, 0.18, 0],
    [0.12, 0.79, 0.25, 0.19, 0.17, 0.19, 0.15],
    [0.14, 1.05, -0.06, 0.22, 0.2, 0.22, 0.85],
    [-0.13, 1.03, 0.08, 0.2, 0.18, 0.2, 0.75],
    [0.02, 1.17, 0.02, 0.14, 0.12, 0.14, 1],
  ],
  // taller, an oval of lobes stacked up the middle
  [
    [0, 0.9, 0, 0.29, 0.33, 0.29, 0.3],
    [0.22, 0.8, -0.08, 0.19, 0.18, 0.19, 0.05],
    [-0.21, 0.82, 0.1, 0.19, 0.18, 0.18, 0.1],
    [0.06, 0.78, 0.23, 0.18, 0.17, 0.18, 0.1],
    [-0.06, 0.8, -0.22, 0.18, 0.17, 0.18, 0],
    [0.1, 1.1, 0.05, 0.21, 0.2, 0.21, 0.8],
    [-0.1, 1.06, -0.08, 0.19, 0.18, 0.19, 0.7],
    [0, 1.25, 0, 0.14, 0.13, 0.14, 1],
  ],
];
export const TREE_KINDS = CROWNS.length;

// A tube round a spine of rings ({ c: centre, r(angle) }), each ring square
// to the spine, its normals shared round it (no seam: the first point is
// the last’s neighbour) and shared between its rings; closed at the top
// by a point. Coloured by `paint(point, normal, i)`.
function loftTube(rings, { around = 14, cap = true, paint }) {
  const pos = [];
  const index = [];
  const up = new THREE.Vector3(0, 1, 0);
  const side = new THREE.Vector3();
  const back = new THREE.Vector3();
  const t = new THREE.Vector3();
  rings.forEach((ring, j) => {
    const a = rings[Math.max(0, j - 1)].c;
    const b = rings[Math.min(rings.length - 1, j + 1)].c;
    t.subVectors(b, a).normalize();
    side.crossVectors(Math.abs(t.y) > 0.99 ? new THREE.Vector3(1, 0, 0) : up, t).normalize();
    back.crossVectors(t, side);
    for (let i = 0; i < around; i++) {
      const ang = (i / around) * Math.PI * 2;
      const r = ring.r(ang);
      pos.push(ring.c.x + (side.x * Math.cos(ang) + back.x * Math.sin(ang)) * r, ring.c.y + (side.y * Math.cos(ang) + back.y * Math.sin(ang)) * r, ring.c.z + (side.z * Math.cos(ang) + back.z * Math.sin(ang)) * r);
    }
  });
  for (let j = 0; j < rings.length - 1; j++) {
    for (let i = 0; i < around; i++) {
      const a = j * around + i;
      const b = j * around + ((i + 1) % around);
      const c = a + around;
      const d = b + around;
      index.push(a, b, c, b, d, c);
    }
  }
  if (cap) {
    const last = rings.at(-1);
    const tip = rings.length * around;
    const dir = new THREE.Vector3().subVectors(last.c, rings.at(-2).c).normalize();
    pos.push(...last.c.clone().addScaledVector(dir, last.r(0) * 0.6).toArray());
    for (let i = 0; i < around; i++) index.push((rings.length - 1) * around + i, (rings.length - 1) * around + ((i + 1) % around), tip);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  return colour(g, paint);
}

function colour(g, paint) {
  const p = g.attributes.position;
  const n = g.attributes.normal;
  const out = new Float32Array(p.count * 3);
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) paint(a.fromBufferAttribute(p, i), b.fromBufferAttribute(n, i), i).toArray(out, i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(out, 3));
  return g;
}

// the trunk: a flare of five roots at the ground, tapering up, its bark
// streaked darker down its length
function trunk(top) {
  const rings = [];
  const N = 12;
  for (let j = 0; j <= N; j++) {
    const y = (j / N) ** 1.5 * top;
    const flare = Math.exp(-y / 0.045);
    rings.push({
      c: new THREE.Vector3(0.006 * Math.sin(y * 9), y, 0.004 * Math.cos(y * 7)),
      r: (ang) => (0.05 - 0.016 * (y / top) + 0.05 * flare) * (1 + 0.32 * flare * Math.max(0, Math.cos(ang * 5)) ** 2),
    });
  }
  const c = new THREE.Color();
  return loftTube(rings, {
    around: 15,
    paint: (p, n) => {
      const streak = 0.5 + 0.5 * Math.sin(Math.atan2(p.z, p.x) * 7 + p.y * 3);
      return c.copy(BARK.deep).lerp(BARK.light, 0.25 + 0.5 * streak * smoothstep(n.y, -0.6, 0.2));
    },
  });
}

// a limb from the trunk’s fork up and out into the crown
function limb(from, to, r0, r1) {
  const rings = [];
  for (let j = 0; j <= 4; j++) {
    const k = j / 4;
    rings.push({ c: new THREE.Vector3().lerpVectors(from, to, k), r: () => r0 + (r1 - r0) * k });
  }
  const c = new THREE.Color();
  return loftTube(rings, { around: 10, paint: () => c.copy(BARK.deep).lerp(BARK.light, 0.3) });
}

// a lobe of leaves: a smooth ball, its colour from the deep green to the
// light one by where it sits, darker on its underside and towards the
// crown’s heart, lighter where it faces the sky
function lobe([x, y0, z, rx, ry, rz, light], heart, main) {
  // (the crown sat a little down on the trunk, its outer lobes a little
  // fuller than as listed, so they run into each other)
  const y = y0 - 0.04;
  const full = main ? 1 : 1.08;
  const g = new THREE.SphereGeometry(1, 16, 10).deleteAttribute('uv');
  // (the poles and the seam welded, so the normals are shared all round)
  const welded = weld(g);
  welded.scale(rx * full, ry * full, rz * full).translate(x, y, z);
  welded.computeVertexNormals();
  const c = new THREE.Color();
  const toHeart = new THREE.Vector3();
  return colour(welded, (p, n) => {
    const sky = smoothstep(n.y, -0.5, 0.75);
    const inward = smoothstep(toHeart.subVectors(heart, p).normalize().dot(n), 0.1, 0.8);
    const k = Math.min(1, Math.max(0, light * 0.65 + sky * 0.45 - inward * 0.35));
    return c.copy(LEAF.deep).lerp(LEAF.light, k).multiplyScalar(0.82 + 0.18 * sky);
  });
}

// one point where SphereGeometry has several (its seam and its poles)
function weld(g) {
  const p = g.attributes.position;
  const key = (i) => `${Math.round(p.getX(i) * 1e5)},${Math.round(p.getY(i) * 1e5)},${Math.round(p.getZ(i) * 1e5)}`;
  const first = new Map();
  const remap = new Uint32Array(p.count);
  const pos = [];
  for (let i = 0; i < p.count; i++) {
    const k = key(i);
    if (!first.has(k)) {
      first.set(k, pos.length / 3);
      pos.push(p.getX(i), p.getY(i), p.getZ(i));
    }
    remap[i] = first.get(k);
  }
  const index = [];
  const src = g.index.array;
  for (let i = 0; i < src.length; i += 3) {
    const a = remap[src[i]];
    const b = remap[src[i + 1]];
    const c = remap[src[i + 2]];
    // (the poles’ triangles fold to slivers once welded: left out)
    if (a !== b && b !== c && a !== c) index.push(a, b, c);
  }
  g.dispose();
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  out.setIndex(index);
  return out;
}

export function streetTree(kind = 0) {
  const crown = CROWNS[kind % CROWNS.length];
  const fork = 0.5;
  const heart = new THREE.Vector3(0, crown[0][1] - 0.04, 0);
  const parts = [
    trunk(fork + 0.08),
    limb(new THREE.Vector3(0, fork - 0.03, 0), new THREE.Vector3(0.14, crown[0][1] - 0.08, 0.05), 0.03, 0.013),
    limb(new THREE.Vector3(0, fork - 0.03, 0), new THREE.Vector3(-0.12, crown[0][1] - 0.06, -0.07), 0.028, 0.012),
    ...crown.map((l, i) => lobe(l, heart, i === 0)),
  ];
  const g = mergeGeometries(parts);
  for (const p of parts) p.dispose();
  g.computeBoundingBox();
  g.translate(0, -g.boundingBox.min.y, 0);
  g.computeBoundingSphere();
  return g;
}
