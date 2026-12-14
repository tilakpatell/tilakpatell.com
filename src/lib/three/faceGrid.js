// How far a shape's face stands from its middle along a way, read off its triangles fast: a ray in from outside
// along the way, tested only against the triangles filed under that way. Each geometry's triangles are filed once by
// the directions they span (a grid of latitude and longitude, a cell's padding round each, every column at a pole),
// so a look tests a handful, not every triangle. The same sums as three's raycaster, both sides of a face. In the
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

function build(geo) {
  const pos = geo.attributes.position;
  const index = geo.index;
  const count = index ? index.count / 3 : pos.count / 3;
  const tri = new Float64Array(count * 9);
  const cells = Array.from({ length: ROWS * COLS }, () => []);
  let outer = 0;
  for (let i = 0; i < count; i++) {
    let r0 = ROWS;
    let r1 = -1;
    const cols = [];
    for (let k = 0; k < 3; k++) {
      const v = index ? index.getX(i * 3 + k) : i * 3 + k;
      const x = pos.getX(v);
      const y = pos.getY(v);
      const z = pos.getZ(v);
      tri.set([x, y, z], i * 9 + k * 3);
      const l = Math.hypot(x, y, z);
      outer = Math.max(outer, l);
      const [row, col] = cellOf(x / (l || 1), y / (l || 1), z / (l || 1));
      r0 = Math.min(r0, row);
      r1 = Math.max(r1, row);
      cols.push(col);
    }
    r0 = Math.max(0, r0 - 1);
    r1 = Math.min(ROWS - 1, r1 + 1);
    // (the columns it spans, the short way round, and one either side; at a pole, or a face round the middle, every one)
    cols.sort((m, n) => m - n);
    let c0 = cols[0];
    let span = cols[2] - cols[0];
    for (let k = 1; k < 3; k++) {
      const wrap = cols[k - 1] + COLS - cols[k];
      if (wrap < span) [c0, span] = [cols[k], wrap];
    }
    const all = r0 === 0 || r1 === ROWS - 1 || span + 3 >= COLS;
    for (let row = r0; row <= r1; row++) {
      if (all) for (let col = 0; col < COLS; col++) cells[row * COLS + col].push(i);
      else for (let c = -1; c <= span + 1; c++) cells[row * COLS + ((c0 + c + COLS) % COLS)].push(i);
    }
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
