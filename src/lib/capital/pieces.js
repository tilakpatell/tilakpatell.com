// A mesh that holds several separate things as one (a ship's turrets, modelled together): its
// triangles gathered into the pieces they form, so each can be told apart, measured and turned on
// its own. Pure, no three.js: positions and indices as plain arrays.
//
//   piecesOf(positions, indices, join) → [{ vertices: [i], min, max, centroid }]
//     positions: [x, y, z, …]; indices: the triangles' (or null for every three in order). Vertices
//     at the same place (within join / 4) are one; triangles that share a vertex are one piece; pieces
//     whose boxes come within `join` of each other are one piece. Pieces under MIN_VERTICES are left out.
//   restOf(piece) → [x, 0, z]   the way a gun piece points as modelled, level and unit: from where its
//     vertices crowd (its house) toward the far end of its box (its barrels), along whichever of the
//     two level axes that lean is greater on; [0, 0, 1] where it leans neither way
//   baseOf(piece) → [x, y, z]   where it turns about: the middle of its box, at its foot

export const MIN_VERTICES = 12;

export function piecesOf(positions, indices = null, join = 1) {
  const n = positions.length / 3;
  const cell = join / 4 || 1e-6;
  const id = new Map();
  const of = new Array(n);
  for (let i = 0; i < n; i++) {
    const k = `${Math.round(positions[i * 3] / cell)},${Math.round(positions[i * 3 + 1] / cell)},${Math.round(positions[i * 3 + 2] / cell)}`;
    if (!id.has(k)) id.set(k, id.size);
    of[i] = id.get(k);
  }
  const up = Array.from({ length: id.size }, (_, i) => i);
  const root = (a) => {
    while (up[a] !== a) a = up[a] = up[up[a]];
    return a;
  };
  const count = indices ? indices.length : n;
  const at = (i) => (indices ? indices[i] : i);
  for (let i = 0; i + 2 < count; i += 3) {
    const a = root(of[at(i)]);
    up[root(of[at(i + 1)])] = a;
    up[root(of[at(i + 2)])] = a;
  }
  const groups = new Map();
  for (let i = 0; i < n; i++) {
    const r = root(of[i]);
    let g = groups.get(r);
    if (!g) groups.set(r, (g = { vertices: [], min: [Infinity, Infinity, Infinity], max: [-Infinity, -Infinity, -Infinity], sum: [0, 0, 0] }));
    g.vertices.push(i);
    for (let k = 0; k < 3; k++) {
      const v = positions[i * 3 + k];
      if (v < g.min[k]) g.min[k] = v;
      if (v > g.max[k]) g.max[k] = v;
      g.sum[k] += v;
    }
  }
  let list = [...groups.values()];
  for (let merged = true; merged; ) {
    merged = false;
    outer: for (let i = 0; i < list.length; i++) {
      for (let j = i + 1; j < list.length; j++) {
        const a = list[i], b = list[j];
        if (![0, 1, 2].every((k) => a.min[k] - join <= b.max[k] && b.min[k] - join <= a.max[k])) continue;
        list[i] = { vertices: [...a.vertices, ...b.vertices], min: a.min.map((v, k) => Math.min(v, b.min[k])), max: a.max.map((v, k) => Math.max(v, b.max[k])), sum: a.sum.map((v, k) => v + b.sum[k]) };
        list.splice(j, 1);
        merged = true;
        break outer;
      }
    }
  }
  return list.filter((g) => g.vertices.length >= MIN_VERTICES).map((g) => ({ vertices: g.vertices, min: g.min, max: g.max, centroid: g.sum.map((v) => v / g.vertices.length) }));
}

export function restOf(piece) {
  const lean = [0, 2].map((k) => (piece.min[k] + piece.max[k]) / 2 - piece.centroid[k]);
  if (Math.abs(lean[0]) < 1e-9 && Math.abs(lean[1]) < 1e-9) return [0, 0, 1];
  return Math.abs(lean[0]) > Math.abs(lean[1]) ? [Math.sign(lean[0]), 0, 0] : [0, 0, Math.sign(lean[1])];
}

export const baseOf = (piece) => [(piece.min[0] + piece.max[0]) / 2, piece.min[1], (piece.min[2] + piece.max[2]) / 2];
