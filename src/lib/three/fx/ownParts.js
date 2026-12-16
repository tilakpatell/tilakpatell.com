// A ship's own parts, cut from its own drawn model when they break off: the
// triangles of each mesh that lie in a part's box (lib/combat/shipParts.js's,
// by ./ownPartsPlan.js) leave the ship and become the piece, in the ship's
// own maps and paint; the ship keeps the rest, so a lost foil is gone from
// it. The piece's torn edge (the plane through the part's root, square to
// its seam) glows white-orange and cools as ./wreckage.js heats it.
//
// The ship's geometry is copied once a mesh before it is first cut (a model
// loaded once is shared by every ship that flies it: lib/three/gltf.js), so
// cutting one ship never takes a foil off another.
//
// createCutter(model, toUnit, { length }) → {
//   cut(box, { root, seam, at }) → the piece: a group in the model's own
//     frame, its origin at `at` (the collider's middle, unit frame), holding
//     the cut meshes; userData.materials its heated materials; null when no
//     triangle lies in the box
//   left() → how many triangles the ship still draws }
// `toUnit` is the matrix (THREE.Matrix4) taking the model's own frame to the
// unit frame; `length` the ship's length in the model's own units (for the
// edge's width).

import * as THREE from 'three';
import { cornersOf, edgeOf, splitTriangles } from './ownPartsPlan';

const EDGE = 0.035; // the torn edge's width, a share of the ship's length

// the torn edge, with no shader of its own (a GLSL site the WebGPU port would
// remove): the piece's triangles near the cut, copied as two thin layers over
// it, a soot layer and a glow layer, each corner's strength a vertex colour by
// its distance from the cut, broken up by a hash of its place
const SOOT = 1.0; // the soot's reach, in edge widths
const GLOW_REACH = 0.9; // the glow's
const hashOf = (x, y, z) => {
  const v = Math.sin(x * 12.9898 + y * 78.233 + z * 37.719) * 43758.5453;
  return v - Math.floor(v);
};
const fall = (d, reach) => {
  const t = Math.min(1, Math.max(0, 1 - d / reach));
  return t * t * (3 - 2 * t);
};

function edgeLayers(geometry, corners, edge) {
  const pos = geometry.attributes.position;
  const [ax, ay, az] = edge.at;
  const [nx, ny, nz] = edge.normal;
  const near = [];
  const dist = (i) => Math.abs((pos.getX(i) - ax) * nx + (pos.getY(i) - ay) * ny + (pos.getZ(i) - az) * nz) / edge.width;
  for (let t = 0; t < corners.length; t += 3) {
    if (Math.min(dist(corners[t]), dist(corners[t + 1]), dist(corners[t + 2])) < SOOT) near.push(corners[t], corners[t + 1], corners[t + 2]);
  }
  if (!near.length) return null;
  const n = near.length;
  const at = new Float32Array(n * 3);
  const soot = new Float32Array(n * 4);
  const glow = new Float32Array(n * 3);
  near.forEach((i, k) => {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    at.set([x, y, z], k * 3);
    const ragged = 0.6 + 0.8 * hashOf(Math.floor(x / edge.width * 3), Math.floor(y / edge.width * 3), Math.floor(z / edge.width * 3));
    const d = dist(i) / ragged;
    soot.set([0.02, 0.018, 0.015, 0.4 * fall(d, SOOT)], k * 4);
    const g = fall(d, GLOW_REACH);
    glow.set([g * g, g * g, g * g], k * 3);
  });
  const make = (colour, size) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(at, 3));
    g.setAttribute('color', new THREE.BufferAttribute(colour, size));
    return g;
  };
  const sootMat = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 });
  const glowMat = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4, color: 0x000000 });
  // (./wreckage.js's heat: the glow layer's colour, as bright as it is hot)
  glowMat.userData.setHeat = (heat, colour) => glowMat.color.copy(colour).multiplyScalar(heat);
  const s = new THREE.Mesh(make(soot, 4), sootMat);
  const g = new THREE.Mesh(make(glow, 3), glowMat);
  s.renderOrder = 4;
  g.renderOrder = 5;
  return { meshes: [s, g], materials: [sootMat, glowMat] };
}

export function createCutter(model, toUnit, { length = 1 } = {}) {
  const meshes = [];
  model.updateWorldMatrix(true, true);
  const rootInv = new THREE.Matrix4().copy(model.matrixWorld).invert();
  model.traverse((o) => {
    if (!o.isMesh || o.isSkinnedMesh || !o.geometry?.attributes?.position) return;
    const own = new THREE.Matrix4().multiplyMatrices(rootInv, o.matrixWorld); // mesh → model
    const unit = new THREE.Matrix4().multiplyMatrices(toUnit, own); // mesh → unit
    meshes.push({ o, own, unit, keep: null, copied: false, index: o.geometry.index ? o.geometry.index.array.slice() : null, count: o.geometry.attributes.position.count });
  });
  const flat = (a) => {
    // (a quantised or interleaved attribute, read as plain floats)
    const out = new Float32Array(a.count * 3);
    for (let i = 0; i < a.count; i++) {
      out[i * 3] = a.getX(i);
      out[i * 3 + 1] = a.getY(i);
      out[i * 3 + 2] = a.getZ(i);
    }
    return out;
  };
  return {
    cut(box, { root, seam, at }) {
      const piece = new THREE.Group();
      const materials = [];
      const toUnitInv = new THREE.Matrix4();
      for (const m of meshes) {
        const g = m.o.geometry;
        const pos = (m.flat ??= flat(g.attributes.position));
        const index = m.index; // (the model's own: `keep` numbers its triangles)
        const { inside, outside } = splitTriangles(pos, index, m.unit.elements, box, { keep: m.keep });
        if (!inside.length) continue;
        if (!m.copied) {
          m.o.geometry = g.clone(); // (the shared model is never cut)
          m.copied = true;
        }
        m.keep = outside;
        m.o.geometry.setIndex(new THREE.BufferAttribute(cornersOf(index, outside, m.count), 1));
        const pg = g.clone();
        pg.setIndex(new THREE.BufferAttribute(cornersOf(index, inside, m.count), 1));
        const edge = edgeOf(root, seam, toUnitInv.copy(m.unit).invert().elements, EDGE);
        const one = (mat) => {
          const e = mat.clone();
          e.side = THREE.DoubleSide; // (a cut shell is open: its inside shows)
          materials.push(e);
          return e;
        };
        const mesh = new THREE.Mesh(pg, Array.isArray(m.o.material) ? m.o.material.map(one) : one(m.o.material));
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        const layers = edgeLayers(pg, pg.index.array, edge);
        const holder = new THREE.Group();
        holder.matrixAutoUpdate = false;
        holder.matrix.copy(m.own);
        holder.add(mesh);
        if (layers) {
          holder.add(...layers.meshes);
          materials.push(...layers.materials);
        }
        piece.add(holder);
      }
      if (!piece.children.length) return null;
      // the piece's origin at the collider's middle: its meshes moved back by it
      const mid = new THREE.Vector3(...at).applyMatrix4(new THREE.Matrix4().copy(toUnit).invert());
      for (const c of piece.children) c.matrix.premultiply(new THREE.Matrix4().makeTranslation(-mid.x, -mid.y, -mid.z));
      piece.userData.materials = materials;
      piece.userData.length = length;
      return piece;
    },
    left() {
      return meshes.reduce((n, m) => n + (m.keep ? m.keep.length : (m.index ? m.index.length : m.count) / 3), 0);
    },
  };
}
