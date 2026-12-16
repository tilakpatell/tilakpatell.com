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

function edged(material, edge) {
  const m = material.clone();
  m.side = THREE.DoubleSide; // (a cut shell is open: its inside shows)
  m.userData.heat = { value: 0 };
  m.userData.heatColour = { value: new THREE.Color() };
  const at = { value: new THREE.Vector3(...edge.at) };
  const normal = { value: new THREE.Vector3(...edge.normal) };
  const width = { value: edge.width };
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { uHeat: m.userData.heat, uHeatColour: m.userData.heatColour, uEdgeAt: at, uEdgeNormal: normal, uEdgeWidth: width });
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vCut;').replace('#include <begin_vertex>', '#include <begin_vertex>\n\tvCut = position;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vCut;\nuniform float uHeat;\nuniform vec3 uHeatColour;\nuniform vec3 uEdgeAt;\nuniform vec3 uEdgeNormal;\nuniform float uEdgeWidth;')
      .replace(
        '#include <emissivemap_fragment>',
        [
          '#include <emissivemap_fragment>',
          '\tif (uHeat > 0.0) {',
          '\t\tfloat d = abs(dot(vCut - uEdgeAt, uEdgeNormal)) / uEdgeWidth;',
          // (ragged: the edge's reach wanders with a cheap hash of the place)
          '\t\tfloat n = fract(sin(dot(floor(vCut / uEdgeWidth * 3.0), vec3(12.9898, 78.233, 37.719))) * 43758.5453);',
          '\t\tfloat g = smoothstep(0.6 + 0.6 * n, 0.0, d);',
          '\t\tdiffuseColor.rgb *= mix(1.0, 0.15, smoothstep(1.6, 0.3, d));',
          '\t\ttotalEmissiveRadiance += uHeatColour * uHeat * g * g;',
          '\t}',
        ].join('\n'),
      );
  };
  m.customProgramCacheKey = () => 'own-part-edge';
  return m;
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
          const e = edged(mat, edge);
          materials.push(e);
          return e;
        };
        const mesh = new THREE.Mesh(pg, Array.isArray(m.o.material) ? m.o.material.map(one) : one(m.o.material));
        mesh.matrixAutoUpdate = false;
        mesh.matrix.copy(m.own);
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        piece.add(mesh);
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
