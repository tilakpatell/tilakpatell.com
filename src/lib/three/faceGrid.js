// How far a shape's face stands from its middle along a way, read off its triangles fast: a ray in from outside
// along the way, tested only against the triangles filed under that way. Each geometry's triangles are filed once by
// the directions they span (a grid of latitude and longitude: each under every cell the cap round its corners
// reaches, a cell's padding round it, every column where the cap holds a pole), so a look tests a handful, not
// every triangle. The same sums as three's raycaster, both sides of a face. In the
// geometry's own frame and units: the caller turns the way into it (a lone rock's turn, a meteor's instance).
//
// faceGridOf(geometry) → { outer, face(x, y, z), faces(x, y, z) }, made once a geometry (a WeakMap):
//   outer: its furthest corner from its middle
//   face(x, y, z): the outermost face along the way (x, y, z) from the middle (any length, not 0), or 0 where the
//     way meets none
//   faces(x, y, z): every face along that way, outermost first (a shape with one face a way has one)

const ROWS = 32;
const COLS = 64;
const grids = new WeakMap();

const cellOf = (x, y, z) => {
  const row = Math.min(ROWS - 1, Math.floor((Math.acos(Math.max(-1, Math.min(1, y))) / Math.PI) * ROWS));
  const col = Math.floor(((Math.atan2(z, x) + Math.PI) / (2 * Math.PI)) * COLS) % COLS;
  return [row, col];
};

// (the cells a triangle can be seen through from the middle: the cap round its corners' mean direction, out to the
// widest of them, holds the whole triangle (a triangle seen from the middle is the arcs between its corners, inside
// any cap holding them while the cap is under a half sphere); every row the cap reaches, and in each row the
// columns it spans there, wider toward a pole, a cell's padding round all; a cap round a pole, every column)
const ROW_ANGLE = Math.PI / ROWS;
const COL_ANGLE = (2 * Math.PI) / COLS;
function cellsOf(tri, o, file) {
  const dirs = [0, 3, 6].map((k) => {
    const x = tri[o + k];
    const y = tri[o + k + 1];
    const z = tri[o + k + 2];
    const l = Math.hypot(x, y, z) || 1;
    return [x / l, y / l, z / l];
  });
  let cx = dirs[0][0] + dirs[1][0] + dirs[2][0];
  let cy = dirs[0][1] + dirs[1][1] + dirs[2][1];
  let cz = dirs[0][2] + dirs[1][2] + dirs[2][2];
  const cl = Math.hypot(cx, cy, cz);
  let r = Math.PI;
  if (cl > 1e-9) {
    cx /= cl;
    cy /= cl;
    cz /= cl;
    r = 0;
    for (const [x, y, z] of dirs) r = Math.max(r, Math.acos(Math.max(-1, Math.min(1, x * cx + y * cy + z * cz))));
  }
  // (past a quarter turn the cap no longer surely holds the arcs between its corners: every cell)
  if (r >= Math.PI / 2) {
    for (let cell = 0; cell < ROWS * COLS; cell++) file(cell);
    return;
  }
  const pad = r + Math.max(ROW_ANGLE, COL_ANGLE);
  const th = Math.acos(Math.max(-1, Math.min(1, cy)));
  const ph = Math.atan2(cz, cx) + Math.PI;
  const row0 = Math.max(0, Math.floor((th - pad) / ROW_ANGLE));
  const row1 = Math.min(ROWS - 1, Math.floor((th + pad) / ROW_ANGLE));
  for (let row = row0; row <= row1; row++) {
    // (the narrowest the row gets within the cap, where its columns are widest; a cap over a pole takes them all)
    const a = Math.max(row * ROW_ANGLE, th - pad);
    const b = Math.min((row + 1) * ROW_ANGLE, th + pad);
    const least = a <= 0 || b >= Math.PI ? 0 : Math.min(Math.sin(a), Math.sin(b));
    const wide = least <= Math.sin(pad) ? Math.PI : Math.asin(Math.sin(pad) / least);
    if (wide >= Math.PI - COL_ANGLE) {
      for (let col = 0; col < COLS; col++) file(row * COLS + col);
      continue;
    }
    const c0 = Math.floor((ph - wide) / COL_ANGLE) - 1;
    const c1 = Math.floor((ph + wide) / COL_ANGLE) + 1;
    for (let c = c0; c <= c1; c++) file(row * COLS + (((c % COLS) + COLS) % COLS));
  }
}

function build(geo) {
  const pos = geo.attributes.position;
  const index = geo.index;
  const count = index ? index.count / 3 : pos.count / 3;
  const tri = new Float64Array(count * 9);
  const cells = Array.from({ length: ROWS * COLS }, () => []);
  let outer = 0;
  for (let i = 0; i < count; i++) {
    for (let k = 0; k < 3; k++) {
      const v = index ? index.getX(i * 3 + k) : i * 3 + k;
      const x = pos.getX(v);
      const y = pos.getY(v);
      const z = pos.getZ(v);
      tri.set([x, y, z], i * 9 + k * 3);
      outer = Math.max(outer, Math.hypot(x, y, z));
    }
    let last = -1;
    cellsOf(tri, i * 9, (cell) => {
      // (a cell once: the columns of a row come in order, and wrap at most once)
      if (cell === last || cells[cell][cells[cell].length - 1] === i) return;
      last = cell;
      cells[cell].push(i);
    });
  }
  return { tri, cells, outer };
}

// (every face the line in from outside meets, as a distance from the middle; `one`: the outermost alone)
function along({ tri, cells, outer }, x, y, z, one) {
  const l = Math.hypot(x, y, z);
  const dx = x / l;
  const dy = y / l;
  const dz = z / l;
  const [row, col] = cellOf(dx, dy, dz);
  const far = outer * 2 + 1e-6;
  const ox = dx * far;
  const oy = dy * far;
  const oz = dz * far;
  const rx = -dx;
  const ry = -dy;
  const rz = -dz;
  const out = [];
  let near = Infinity;
  for (const i of cells[row * COLS + col]) {
    // (Möller–Trumbore, either side)
    const o = i * 9;
    const e1x = tri[o + 3] - tri[o];
    const e1y = tri[o + 4] - tri[o + 1];
    const e1z = tri[o + 5] - tri[o + 2];
    const e2x = tri[o + 6] - tri[o];
    const e2y = tri[o + 7] - tri[o + 1];
    const e2z = tri[o + 8] - tri[o + 2];
    const px = ry * e2z - rz * e2y;
    const py = rz * e2x - rx * e2z;
    const pz = rx * e2y - ry * e2x;
    const det = e1x * px + e1y * py + e1z * pz;
    if (Math.abs(det) < 1e-12) continue;
    const inv = 1 / det;
    const sx = ox - tri[o];
    const sy = oy - tri[o + 1];
    const sz = oz - tri[o + 2];
    const u = (sx * px + sy * py + sz * pz) * inv;
    if (u < 0 || u > 1) continue;
    const qx = sy * e1z - sz * e1y;
    const qy = sz * e1x - sx * e1z;
    const qz = sx * e1y - sy * e1x;
    const v = (rx * qx + ry * qy + rz * qz) * inv;
    if (v < 0 || u + v > 1) continue;
    const dist = (e2x * qx + e2y * qy + e2z * qz) * inv;
    if (!(dist >= 0 && dist <= far)) continue;
    if (one) near = Math.min(near, dist);
    else out.push(far - dist);
  }
  if (one) return near < Infinity ? far - near : 0;
  return out.sort((a, b) => b - a);
}

export function faceGridOf(geometry) {
  let g = grids.get(geometry);
  if (g) return g;
  const filed = build(geometry);
  g = {
    outer: filed.outer,
    face: (x, y, z) => along(filed, x, y, z, true),
    faces: (x, y, z) => along(filed, x, y, z, false),
  };
  grids.set(geometry, g);
  return g;
}
