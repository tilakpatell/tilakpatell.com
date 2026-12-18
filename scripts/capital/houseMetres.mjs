// Where the mouths of a gun house's barrels are, read from the barrels' own points: the points within `depth` of
// the front (the least z: barrels point along −z) are grouped into a grid of `cols` across and `rows` high, and
// each group's middle, at the front, is a mouth. Pure. scripts/capital-house-metres.mjs names them `Muzzle_n`.
//
//   groups1d(values, k) → the middles of up to k groups of values, lowest first (a one-dimensional k-means from
//     evenly spread starts)
//   muzzlesOf(points, { cols, rows, depth }) → [[x, y, z]] the mouths, the upper row first, each row from port
//     (−x) to starboard, as lib/three/destroyerTurrets.js's muzzleOf numbers its barrels; throws when the
//     front does not fall into that many groups

export function groups1d(values, k) {
  const v = [...values].sort((a, b) => a - b);
  const distinct = [...new Set(v)];
  const n = Math.min(k, distinct.length);
  let mid = Array.from({ length: n }, (_, i) => distinct[Math.round(((i + 0.5) * distinct.length) / n - 0.5)]);
  for (let round = 0; round < 50; round++) {
    const sum = new Array(n).fill(0), count = new Array(n).fill(0);
    for (const x of v) {
      let best = 0;
      for (let i = 1; i < n; i++) if (Math.abs(x - mid[i]) < Math.abs(x - mid[best])) best = i;
      sum[best] += x;
      count[best]++;
    }
    const next = mid.map((m, i) => (count[i] ? sum[i] / count[i] : m));
    if (next.every((m, i) => Math.abs(m - mid[i]) < 1e-12)) break;
    mid = next;
  }
  return mid.sort((a, b) => a - b);
}

export function muzzlesOf(points, { cols, rows, depth }) {
  const front = Math.min(...points.map((p) => p[2]));
  const near = points.filter((p) => p[2] <= front + depth);
  const xs = groups1d(near.map((p) => p[0]), cols);
  const ys = groups1d(near.map((p) => p[1]), rows);
  if (xs.length !== cols || ys.length !== rows) throw new Error(`the barrels' front does not fall into ${cols} × ${rows} mouths`);
  const out = [];
  for (const y of [...ys].reverse()) for (const x of xs) out.push([x, y, front]);
  return out;
}
