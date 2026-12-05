// The ground mesh's arrays from the height grid (terrain.js): lines × lines
// corners, each cell two triangles split from (i, j + 1) to (i + 1, j) (as
// the grid reads them back), where the grid lies. No three.js: ground.js
// makes the geometry of them, and the free roam's worker makes them off the
// frame (ground.worker.js).
//
//   groundArrays(grid) → { step(ms) → done, pos, nor, index }
//     made a few rows at a time: `step(ms)` works till the time's up (true
//     once they're made). The normals are three's computeVertexNormals', a
//     row of cells at a time: each triangle's (c − b) × (a − b) added to its
//     corners, then each corner's made a unit long.

export function groundArrays(grid) {
  const { lines, heights, size: w } = grid;
  const [cx, cz] = grid.centre ?? [0, 0];
  const pos = new Float32Array(w * w * 3);
  const nor = new Float32Array(w * w * 3);
  const index = new Uint32Array((w - 1) * (w - 1) * 6);
  // (the stages, each a row at a time: corners, cells, normals made unit)
  let stage = 0;
  let row = 0;
  const add = (v, x, y, z) => {
    nor[v * 3] += x;
    nor[v * 3 + 1] += y;
    nor[v * 3 + 2] += z;
  };
  // (one triangle's face, its corners a, b, c as the index lists them)
  const face = (a, b, c) => {
    const bx = pos[b * 3];
    const by = pos[b * 3 + 1];
    const bz = pos[b * 3 + 2];
    const cbx = pos[c * 3] - bx;
    const cby = pos[c * 3 + 1] - by;
    const cbz = pos[c * 3 + 2] - bz;
    const abx = pos[a * 3] - bx;
    const aby = pos[a * 3 + 1] - by;
    const abz = pos[a * 3 + 2] - bz;
    const x = cby * abz - cbz * aby;
    const y = cbz * abx - cbx * abz;
    const z = cbx * aby - cby * abx;
    add(a, x, y, z);
    add(b, x, y, z);
    add(c, x, y, z);
  };
  const rows = [
    (j) => {
      for (let i = 0; i < w; i++) {
        const k = (j * w + i) * 3;
        pos[k] = cx + lines[i];
        pos[k + 1] = heights[j * w + i];
        pos[k + 2] = cz + lines[j];
      }
    },
    (j) => {
      if (j >= w - 1) return;
      let t = j * (w - 1) * 6;
      for (let i = 0; i < w - 1; i++) {
        const a = j * w + i; // (i, j)
        const b = a + 1; // (i + 1, j)
        const c = a + w; // (i, j + 1)
        const d = c + 1; // (i + 1, j + 1)
        index[t++] = a;
        index[t++] = c;
        index[t++] = b;
        index[t++] = c;
        index[t++] = d;
        index[t++] = b;
        face(a, c, b);
        face(c, d, b);
      }
    },
    (j) => {
      for (let k = j * w * 3; k < (j + 1) * w * 3; k += 3) {
        const l = Math.hypot(nor[k], nor[k + 1], nor[k + 2]) || 1;
        nor[k] /= l;
        nor[k + 1] /= l;
        nor[k + 2] /= l;
      }
    },
  ];
  return {
    pos,
    nor,
    index,
    step(ms = Infinity) {
      const t0 = performance.now();
      while (stage < rows.length) {
        rows[stage](row++);
        if (row === w) {
          stage++;
          row = 0;
        }
        if (performance.now() - t0 >= ms) break;
      }
      return stage >= rows.length;
    },
  };
}
