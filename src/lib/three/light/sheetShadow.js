// A ship's open sheets in its own shadow (the galaxy's hull shadow and the
// universe map's hero shadow: lib/three/light/heroShadow.js's framing, on the
// classic renderer). Moved here from src/components/galaxy/hullShadow.js so both
// share it.
//
//   OPEN: the share of a geometry's edges one triangle alone must own for it to count as open
//   openShare(geometry) → that share, its vertices welded by place (cached by geometry)
//   SHEET_DEPTH, sheetDepthMaterial(material) → an open material's own depth material, pushed back by its slope
//   castBothSides(group) → a one-sided material only open casters wear casts from both sides, each such mesh with its depth material
//
import * as THREE from 'three';

// A part modelled as one open sheet (a fin, a wing's skin, a panel) casts
// nothing under three's default, which draws a one-sided material's back faces
// into the map: its front is toward the sun. A 3 m sheet over a slab darkened no
// pixel so (scripts/hull-acne.mjs). So a material only open parts wear (OPEN or
// more of its edges, vertices welded by place, owned by one triangle) casts
// from both sides. Its lit face then goes into the map too and acned on itself,
// up to 88% of it (a 25° sun, 4,096), on the texel's normal offset alone; in a
// depth material of its own pushed back by its slope (SHEET_DEPTH: three keeps
// a custom one's offset and sets only its side) it acned on none, at any sun or
// size. A closed hull keeps the back faces and three's own depth pass, and so
// does a sheet that shares a closed part's material: three takes the shadow's
// side from the material drawn, even over a custom depth material.
export const OPEN = 0.02;
export const SHEET_DEPTH = { factor: 4, units: 4 };
// (one a material: three writes the drawn material's map and cut-out onto a
// custom depth material at each draw but makes its shader once, so a grille
// sharing a plain sheet's would cast solid. A depth material is the mesh's,
// not each of its materials': a mesh with an array of them takes its first
// open one's for every group, so its groups' cut-outs share one shader and its
// closed groups take the offset too, their side still the back faces)
const sheetDepths = new WeakMap();
export function sheetDepthMaterial(material) {
  if (!sheetDepths.has(material)) sheetDepths.set(material, new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, polygonOffset: true, polygonOffsetFactor: SHEET_DEPTH.factor, polygonOffsetUnits: SHEET_DEPTH.units }));
  return sheetDepths.get(material);
}

const nextPow2 = (n) => {
  let p = 16;
  while (p < n) p <<= 1;
  return p;
};
const hash3 = (x, y, z) => {
  let h = (Math.imul(x, 73856093) ^ Math.imul(y, 19349663) ^ Math.imul(z, 83492791)) >>> 0;
  h = Math.imul(h ^ (h >>> 16), 0x45d9f3b) >>> 0;
  return h ^ (h >>> 16);
};
const hash2 = (a, b) => {
  let h = (Math.imul(a, 0x9e3779b1) ^ Math.imul(b, 0x85ebca6b)) >>> 0;
  h = Math.imul(h ^ (h >>> 16), 0x45d9f3b) >>> 0;
  return h ^ (h >>> 16);
};

const shares = new WeakMap();
export function openShare(geometry) {
  if (shares.has(geometry)) return shares.get(geometry);
  const pos = geometry.attributes.position;
  const index = geometry.index;
  const n = index ? index.count : pos.count;
  if (n < 3) {
    shares.set(geometry, 0);
    return 0;
  }

  // Vertex welding table backed by Int32 typed arrays (0 = empty, else vid + 1).
  // Coordinates outside signed 32-bit range fall back to a Map.
  let vCap = nextPow2(Math.ceil((index ? pos.count : pos.count / 2) * 1.5));
  let vMask = vCap - 1;
  let vSlots = new Uint32Array(vCap);
  let vx = new Int32Array(vCap);
  let vy = new Int32Array(vCap);
  let vz = new Int32Array(vCap);
  let vSize = 0;
  let nextVid = 0;
  let overflow = null;
  // Cache welded ids by raw vertex index so indexed meshes hash each vertex once.
  const vertId = index ? new Int32Array(pos.count).fill(-1) : null;

  const growVerts = () => {
    const oldCap = vCap;
    const oldSlots = vSlots;
    const oldX = vx;
    const oldY = vy;
    const oldZ = vz;
    vCap = oldCap * 2;
    vMask = vCap - 1;
    vSlots = new Uint32Array(vCap);
    vx = new Int32Array(vCap);
    vy = new Int32Array(vCap);
    vz = new Int32Array(vCap);
    for (let s = 0; s < oldCap; s++) {
      const stored = oldSlots[s];
      if (stored === 0) continue;
      const qx = oldX[s];
      const qy = oldY[s];
      const qz = oldZ[s];
      let slot = hash3(qx, qy, qz) & vMask;
      while (vSlots[slot] !== 0) slot = (slot + 1) & vMask;
      vSlots[slot] = stored;
      vx[slot] = qx;
      vy[slot] = qy;
      vz[slot] = qz;
    }
  };

  const weld = (i) => {
    if (vertId && vertId[i] !== -1) return vertId[i];
    const qx = Math.round(pos.getX(i) * 1e4);
    const qy = Math.round(pos.getY(i) * 1e4);
    const qz = Math.round(pos.getZ(i) * 1e4);
    let vid;
    if ((qx | 0) === qx && (qy | 0) === qy && (qz | 0) === qz) {
      if (vSize * 10 >= vCap * 7) growVerts();
      const ix = qx | 0;
      const iy = qy | 0;
      const iz = qz | 0;
      let slot = hash3(ix, iy, iz) & vMask;
      while (true) {
        const stored = vSlots[slot];
        if (stored === 0) {
          vid = nextVid++;
          vSlots[slot] = vid + 1;
          vx[slot] = ix;
          vy[slot] = iy;
          vz[slot] = iz;
          vSize++;
          break;
        }
        if (vx[slot] === ix && vy[slot] === iy && vz[slot] === iz) {
          vid = stored - 1;
          break;
        }
        slot = (slot + 1) & vMask;
      }
    } else {
      overflow ??= new Map();
      const k = `${qx},${qy},${qz}`;
      vid = overflow.get(k);
      if (vid === undefined) {
        vid = nextVid++;
        overflow.set(k, vid);
      }
    }
    if (vertId) vertId[i] = vid;
    return vid;
  };

  // Undirected edge table backed by typed arrays; counts clamp at 2 (0 = empty, 1 = open, 2 = shared).
  const triCount = Math.floor(n / 3);
  let eCap = nextPow2(Math.ceil(triCount * 2.5));
  let eMask = eCap - 1;
  let eCount = new Uint8Array(eCap);
  let ea = new Uint32Array(eCap);
  let eb = new Uint32Array(eCap);
  let eSize = 0;
  let alone = 0;

  const growEdges = () => {
    const oldCap = eCap;
    const oldCount = eCount;
    const oldA = ea;
    const oldB = eb;
    eCap = oldCap * 2;
    eMask = eCap - 1;
    eCount = new Uint8Array(eCap);
    ea = new Uint32Array(eCap);
    eb = new Uint32Array(eCap);
    for (let s = 0; s < oldCap; s++) {
      const c = oldCount[s];
      if (c === 0) continue;
      const a = oldA[s];
      const b = oldB[s];
      let slot = hash2(a, b) & eMask;
      while (eCount[slot] !== 0) slot = (slot + 1) & eMask;
      eCount[slot] = c;
      ea[slot] = a;
      eb[slot] = b;
    }
  };

  const addEdge = (a, b) => {
    if (eSize * 10 >= eCap * 7) growEdges();
    const lo = a < b ? a : b;
    const hi = a < b ? b : a;
    let slot = hash2(lo, hi) & eMask;
    while (true) {
      const c = eCount[slot];
      if (c === 0) {
        eCount[slot] = 1;
        ea[slot] = lo;
        eb[slot] = hi;
        eSize++;
        alone++;
        return;
      }
      if (ea[slot] === lo && eb[slot] === hi) {
        if (c === 1) {
          eCount[slot] = 2;
          alone--;
        }
        return;
      }
      slot = (slot + 1) & eMask;
    }
  };

  for (let t = 0; t + 2 < n; t += 3) {
    const v0 = weld(index ? index.getX(t) : t);
    const v1 = weld(index ? index.getX(t + 1) : t + 1);
    const v2 = weld(index ? index.getX(t + 2) : t + 2);
    addEdge(v0, v1);
    addEdge(v1, v2);
    addEdge(v2, v0);
  }
  const share = eSize ? alone / eSize : 0;
  shares.set(geometry, share);
  return share;
}

export function castBothSides(group) {
  const open = new Map();
  group.traverse((o) => {
    if (!o.isMesh || !o.castShadow) return;
    const isOpen = openShare(o.geometry) >= OPEN;
    for (const m of [].concat(o.material)) if (m.side === THREE.FrontSide && (m.shadowSide == null || m.userData.bothSides)) open.set(m, (open.get(m) ?? true) && isOpen);
  });
  for (const [m, only] of open) {
    if (!only) continue;
    m.shadowSide = THREE.DoubleSide;
    m.userData.bothSides = true;
  }
  group.traverse((o) => {
    if (!o.isMesh || !o.castShadow || o.isSkinnedMesh || o.customDepthMaterial !== undefined) return;
    const both = [].concat(o.material).find((m) => m.userData.bothSides);
    if (both) o.customDepthMaterial = sheetDepthMaterial(both);
  });
}
