// Which of a ship's own triangles a part takes with it when it breaks off,
// as plain numbers: a triangle goes with the part when its middle lies in
// the part's box (lib/combat/shipParts.js's, in the ship's unit frame: nose
// +z, port +x, the ship 1 long). The rest stays on the ship. No three, no
// DOM: ./ownParts.js cuts the meshes by it.
//
//   splitTriangles(positions, index, toUnit, box, { keep }) → { inside, outside }
//     positions: a flat [x, y, z, …] of the mesh's own vertices; index: its
//       triangles' corners (three a triangle), or null for one unindexed;
//       toUnit: a 4×4 matrix in three's order (column major, 16 numbers)
//       taking the mesh's own frame to the unit frame; box: [x0, y0, z0, x1,
//       y1, z1]; keep: the triangles (by number) still on the ship, or null
//       for all of them
//     inside, outside: triangle numbers, ascending
//   cornersOf(index, triangles, count) → the corners of those triangles, for
//     a mesh's index (count: the vertices, for one unindexed)
//   edgeOf(root, seam, toLocal, width) → { at, normal, width }: the torn edge
//     (the plane through the root, square to the seam) in a mesh's own frame,
//     toLocal the unit frame to it; width a share of the ship's length

const apply = (m, x, y, z) => [m[0] * x + m[4] * y + m[8] * z + m[12], m[1] * x + m[5] * y + m[9] * z + m[13], m[2] * x + m[6] * y + m[10] * z + m[14]];

export function splitTriangles(positions, index, toUnit, box, { keep = null } = {}) {
  const count = index ? index.length / 3 : positions.length / 9;
  const corner = (t, k) => (index ? index[t * 3 + k] : t * 3 + k);
  const inside = [];
  const outside = [];
  const tris = keep ?? Array.from({ length: count }, (_, t) => t);
  for (const t of tris) {
    let sx = 0;
    let sy = 0;
    let sz = 0;
    for (let k = 0; k < 3; k++) {
      const v = corner(t, k) * 3;
      sx += positions[v];
      sy += positions[v + 1];
      sz += positions[v + 2];
    }
    const [x, y, z] = apply(toUnit, sx / 3, sy / 3, sz / 3);
    (x >= box[0] && x <= box[3] && y >= box[1] && y <= box[4] && z >= box[2] && z <= box[5] ? inside : outside).push(t);
  }
  return { inside, outside };
}

export function cornersOf(index, triangles, count = 0) {
  const out = new Uint32Array(triangles.length * 3);
  triangles.forEach((t, i) => {
    for (let k = 0; k < 3; k++) out[i * 3 + k] = index ? index[t * 3 + k] : t * 3 + k;
  });
  return count && !index ? out.filter((v) => v < count) : out;
}

export function edgeOf(root, seam, toLocal, width) {
  const at = apply(toLocal, ...root);
  const tip = apply(toLocal, root[0] + seam[0] * width, root[1] + seam[1] * width, root[2] + seam[2] * width);
  const d = tip.map((v, k) => v - at[k]);
  const l = Math.sqrt(d[0] * d[0] + d[1] * d[1] + d[2] * d[2]) || 1;
  return { at, normal: d.map((v) => v / l), width: l };
}
