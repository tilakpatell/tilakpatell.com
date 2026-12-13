// A mesh's vertex normals made again from its triangles, on its own arrays.
//
// normalsInPlace(geo): as three's computeVertexNormals (each corner the sum of
// its triangles' cross products, normalised), but with no allocation: that one
// reads each corner through getX/getY/getZ into new vectors, and run every
// frame on the fryer's oil (./closeups.js) it was about 270 KB of garbage a step.
// geo must already have its normal attribute.

export function normalsInPlace(geo) {
  const p = geo.attributes.position.array;
  const n = geo.attributes.normal.array;
  const idx = geo.index?.array;
  const tris = idx ? idx.length / 3 : p.length / 9;
  n.fill(0);
  for (let f = 0; f < tris; f++) {
    const a = (idx ? idx[f * 3] : f * 3) * 3;
    const b = (idx ? idx[f * 3 + 1] : f * 3 + 1) * 3;
    const c = (idx ? idx[f * 3 + 2] : f * 3 + 2) * 3;
    const ux = p[c] - p[b];
    const uy = p[c + 1] - p[b + 1];
    const uz = p[c + 2] - p[b + 2];
    const vx = p[a] - p[b];
    const vy = p[a + 1] - p[b + 1];
    const vz = p[a + 2] - p[b + 2];
    const nx = uy * vz - uz * vy;
    const ny = uz * vx - ux * vz;
    const nz = ux * vy - uy * vx;
    n[a] += nx;
    n[a + 1] += ny;
    n[a + 2] += nz;
    n[b] += nx;
    n[b + 1] += ny;
    n[b + 2] += nz;
    n[c] += nx;
    n[c + 1] += ny;
    n[c + 2] += nz;
  }
  for (let i = 0; i < n.length; i += 3) {
    const l = Math.hypot(n[i], n[i + 1], n[i + 2]) || 1;
    n[i] /= l;
    n[i + 1] /= l;
    n[i + 2] /= l;
  }
  geo.attributes.normal.needsUpdate = true;
}
