// Pure GLSL-free and TSL-free core shared by ./placesDraw.js (WebGL/GLSL)
// and ./nodes/placesDraw.js (WebGPU/TSL): merged solid shapes and glow point
// attribute generation for system landmarks.

import * as THREE from 'three';
import { grain, lumpy } from '../../lib/three/grain';

const TAU = Math.PI * 2;

// a seeded random sequence (rocks.js's)
const rng = (seed) => {
  let a = (seed * 2654435761) >>> 0 || 1;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

// one piece of a solid place: a geometry at `at` with a colour
const piece = (parts, geom, at, color, q = null, scale = 1) => {
  // (the icosahedron and octahedron come non-indexed: three warns on asking again)
  const g = geom.index ? geom.toNonIndexed() : geom;
  if (q) g.applyQuaternion(q);
  if (scale !== 1) g.scale(scale, scale, scale);
  g.translate(at[0], at[1], at[2]);
  const n = g.attributes.position.count;
  const c = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) c.set(color, i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(c, 3));
  if (g !== geom) geom.dispose();
  parts.push(g);
};

// a soft lump, one of a few shapes the seed picks (each made once): a rock, a comet's head
const LUMPS = new Map();
const lump = (r, detail, rand, rough = 0.35) => {
  const k = Math.floor(rand() * 6);
  const key = `${detail}:${rough}:${k}`;
  if (!LUMPS.has(key)) LUMPS.set(key, lumpy(1, { detail: detail + 2, seed: 7 + k + detail * 10, amount: rough * 0.8 }));
  return LUMPS.get(key).clone().scale(r, r, r);
};
const tilt = (rand) => new THREE.Quaternion().setFromEuler(new THREE.Euler(rand() * TAU, rand() * TAU, rand() * TAU));
const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];

const HULL = [0.3, 0.3, 0.32];
const SCORCH = [0.14, 0.11, 0.1];
const ROCK = [0.42, 0.38, 0.34];
const ICE = [0.78, 0.84, 0.92];
const STEEL = [0.5, 0.52, 0.56];

// the solid shapes of a place, as parts of the one geometry
const SOLID = {
  wreck(parts, at, rand) {
    const q = tilt(rand);
    const along = new THREE.Vector3(0, 1, 0).applyQuaternion(q).toArray();
    // (a frigate's hull: 4 long, where a Star Destroyer's 16)
    piece(parts, new THREE.CylinderGeometry(0.45, 0.7, 4.2, 10, 1, false), at, HULL, q);
    piece(parts, new THREE.BoxGeometry(1, 0.55, 0.85), add(at, along, 1.6), HULL, q);
    piece(parts, new THREE.BoxGeometry(0.16, 1.7, 0.9), add(at, along, -1), SCORCH, q);
    // what came off it, drifting near
    for (let i = 0; i < 5; i++) piece(parts, lump(0.2 + rand() * 0.25, 0, rand), add(at, [rand() - 0.5, rand() - 0.5, rand() - 0.5], 7), i % 2 ? SCORCH : HULL, tilt(rand));
  },
  comet(parts, at, rand) {
    piece(parts, lump(4, 1, rand, 0.5), at, ICE, tilt(rand));
  },
  rocks(parts, at, rand) {
    for (let i = 0; i < 14; i++) {
      const off = [rand() - 0.5, (rand() - 0.5) * 0.6, rand() - 0.5];
      piece(parts, lump(1 + rand() * 2.6, i < 4 ? 1 : 0, rand), add(at, off, 18), ROCK, tilt(rand));
    }
  },
  beacon(parts, at) {
    // faceted: the beacon's head is a cut diamond, its planes are its shape
    piece(parts, new THREE.OctahedronGeometry(0.6, 0), at, STEEL);
    piece(parts, new THREE.CylinderGeometry(0.06, 0.06, 2.8, 6), at, STEEL);
    piece(parts, new THREE.TorusGeometry(0.45, 0.05, 6, 20), add(at, [0, -1, 0]), STEEL, new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI / 2, 0, 0)));
  },
  outpost(parts, at, rand) {
    const q = tilt(rand);
    const along = new THREE.Vector3(0, 1, 0).applyQuaternion(q).toArray();
    const flat = new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI / 2, 0, 0)).premultiply(q);
    // (a platform the size of a small station: rings 8 across on a spar 10 long)
    piece(parts, new THREE.CylinderGeometry(0.28, 0.28, 10, 8), at, STEEL, q);
    piece(parts, new THREE.TorusGeometry(4, 0.45, 8, 28), add(at, along, 1.6), STEEL, flat);
    piece(parts, new THREE.TorusGeometry(2.8, 0.32, 8, 24), add(at, along, -2.2), HULL, flat);
    piece(parts, new THREE.SphereGeometry(1.1, 10, 8), add(at, along, 4.8), STEEL);
  },
  nebula() {},
};

export function createPlacesCore({ places, sun = [0, 1, 0], small = false, rand = rng(11) } = {}, { StandardMat, makeCloud }) {
  const group = new THREE.Group();
  group.name = 'places';
  // ── the solids, one mesh ──
  const parts = [];
  for (const p of places) SOLID[p.kind]?.(parts, p.at, rand);
  let solid;
  if (parts.length) {
    const n = parts.reduce((s, g) => s + g.attributes.position.count, 0);
    const pos = new Float32Array(n * 3);
    const nor = new Float32Array(n * 3);
    const col = new Float32Array(n * 3);
    const tex = new Float32Array(n * 2);
    let at = 0;
    for (const g of parts) {
      pos.set(g.attributes.position.array, at * 3);
      nor.set(g.attributes.normal.array, at * 3);
      col.set(g.attributes.color.array, at * 3);
      if (g.attributes.uv) tex.set(g.attributes.uv.array, at * 2);
      at += g.attributes.position.count;
      g.dispose();
    }
    solid = new THREE.BufferGeometry();
    solid.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    solid.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    solid.setAttribute('color', new THREE.BufferAttribute(col, 3));
    solid.setAttribute('uv', new THREE.BufferAttribute(tex, 2));
  } else solid = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(0), 3));
  solid.computeBoundingSphere();
  const solidMat = grain(new StandardMat({ vertexColors: true, roughness: 0.85, metalness: 0.2 }), 'metal', { tier: small ? 'low' : 'high' });
  const mesh = new THREE.Mesh(solid, solidMat);
  mesh.name = 'places-solid';
  group.add(mesh);

  // ── the glows, one cloud ──
  const pts = []; // [x, y, z, r, g, b, size, phase, kind]
  const glow = (at, color, size, kind = 0, phase = 0) => pts.push(at[0], at[1], at[2], color[0], color[1], color[2], size, phase, kind);
  const away = new THREE.Vector3(...sun).normalize().multiplyScalar(-1);
  const side = new THREE.Vector3(0, 1, 0).cross(away).normalize();
  const up = away.clone().cross(side).normalize();
  const k = small ? 0.4 : 1;
  for (const p of places) {
    // (no marker over a place to find it by: it is found by approach, the scanner or the map; the owner,
    // 2026-12-15: "If we want to go there we will see the name or open the map")
    if (p.kind === 'beacon') glow(add(p.at, [0, 1.5, 0]), [1.6, 0.25, 0.1], 18, 1, rand() * TAU);
    else if (p.kind === 'comet') {
      const n = Math.round(80 * k);
      for (let i = 0; i < n; i++) {
        const t = i / n;
        const d = 6 + t * t * 240;
        const spread = 1.5 + t * 14;
        const at = add(add(add(p.at, away.toArray(), d), side.toArray(), (rand() - 0.5) * spread), up.toArray(), (rand() - 0.5) * spread);
        glow(at, [0.6 * (1 - t) + 0.2, 0.75 * (1 - t) + 0.3, 1], 10 + t * 26, 0);
      }
    } else if (p.kind === 'nebula') {
      const n = Math.round(140 * k);
      for (let i = 0; i < n; i++) {
        const v = new THREE.Vector3(rand() - 0.5, (rand() - 0.5) * 0.6, rand() - 0.5).normalize().multiplyScalar(Math.pow(rand(), 0.6) * 44);
        const warm = rand();
        glow(add(p.at, v.toArray()), [0.35 + warm * 0.45, 0.2 + (1 - warm) * 0.2, 0.7 + (1 - warm) * 0.3], 26 + rand() * 30, 2, rand() * TAU);
      }
    } else if (p.kind === 'outpost') for (let i = 0; i < 6; i++) glow(add(p.at, [rand() - 0.5, rand() - 0.5, rand() - 0.5], 8), [1.3, 1.1, 0.6], 4, 1, rand() * TAU);
  }
  const m = pts.length / 9;
  const position = new Float32Array(m * 3);
  const aColor = new Float32Array(m * 3);
  const aSize = new Float32Array(m);
  const aPhase = new Float32Array(m);
  const aKind = new Float32Array(m);
  for (let i = 0; i < m; i++) {
    position.set(pts.slice(i * 9, i * 9 + 3), i * 3);
    aColor.set(pts.slice(i * 9 + 3, i * 9 + 6), i * 3);
    aSize[i] = pts[i * 9 + 6];
    aPhase[i] = pts[i * 9 + 7];
    aKind[i] = pts[i * 9 + 8];
  }
  const { cloud, cloudMat, points } = makeCloud({ m, position, aColor, aSize, aPhase, aKind });
  points.name = 'places-glow';
  points.frustumCulled = false; // (one cloud across the whole system: its sphere is most of it anyway)
  // (points are sized in pixels, by the picture's height and the view: read off the renderer each draw)
  const px = new THREE.Vector2();
  points.onBeforeRender = (renderer, _scene, camera) => {
    renderer.getDrawingBufferSize(px);
    cloudMat.uniforms.uScale.value = (px.y / 2) * camera.projectionMatrix.elements[5];
  };
  group.add(points);

  return {
    group,
    update(t) {
      cloudMat.uniforms.uTime.value = t;
    },
    dispose() {
      solid.dispose();
      solidMat.dispose();
      cloud.dispose();
      cloudMat.dispose();
      group.clear();
      group.removeFromParent();
    },
  };
}
