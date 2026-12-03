// A figure’s skin with its cliffs worn down. The cast’s bones were bound by
// heat (scripts/rig/skin.mjs), and on a long coat the heat leaks: one corner
// of a triangle hangs from a shoulder and the next from a thigh. Standing,
// nothing shows; sat down, the thigh turns a quarter and the coat’s back is
// pulled into spikes (the seated figures as torn cloth, whatever their
// normals). On one figure 756 of 23,919 edges had half the weight or more
// change from one end to the other; a figure of the Road’s cast has 30.
// Here a place whose weights jump further than `step` from a neighbour’s is
// moved toward its neighbours’ mean, again and again, until no edge jumps
// that far: a cliff becomes a slope, and skin that was even is not touched.
// Pure: arrays in, arrays changed.
//
//   even(position, index, joints, weights, { bones, step, passes }) → how many places were moved
//     position: flat x, y, z a vertex; index: the triangles’ corners
//     joints, weights: four a vertex (weights summing to one), changed in place:
//       a place’s vertices all leave with the same four, the heaviest
//     bones: how many the skeleton has; step: the furthest two neighbours’
//       weights may differ (half the summed difference, bone by bone; 0.12: at 0.3
//       the seated coat was still gashed, at 0.12 it is whole on the middle cut)

import { placesOf } from './normals';

export function even(position, index, joints, weights, { bones, step = 0.12, passes = 80 } = {}) {
  const { at, count } = placesOf(position);
  const n = at.length;
  // each place’s weights, a row of `bones` (a seam’s vertices already agree: the first met speaks)
  let w = new Float32Array(count * bones);
  const seen = new Uint8Array(count);
  for (let i = 0; i < n; i++) {
    const p = at[i];
    if (seen[p]) continue;
    seen[p] = 1;
    for (let k = 0; k < 4; k++) if (weights[i * 4 + k] > 0 && joints[i * 4 + k] < bones) w[p * bones + joints[i * 4 + k]] += weights[i * 4 + k];
  }
  // each place’s neighbours along the triangles’ edges, once each
  const pairs = new Set();
  for (let t = 0; t + 2 < index.length; t += 3)
    for (let j = 0; j < 3; j++) {
      const a = at[index[t + j]];
      const b = at[index[t + ((j + 1) % 3)]];
      if (a !== b) pairs.add(a < b ? a * count + b : b * count + a);
    }
  const start = new Uint32Array(count + 1);
  for (const k of pairs) {
    start[Math.floor(k / count) + 1] += 1;
    start[(k % count) + 1] += 1;
  }
  for (let p = 0; p < count; p++) start[p + 1] += start[p];
  const fill = start.slice(0, count);
  const next = new Uint32Array(pairs.size * 2);
  for (const k of pairs) {
    const a = Math.floor(k / count);
    const b = k % count;
    next[fill[a]++] = b;
    next[fill[b]++] = a;
  }
  const apart = (a, b) => {
    let d = 0;
    for (let k = 0; k < bones; k++) d += Math.abs(w[a * bones + k] - w[b * bones + k]);
    return d / 2;
  };
  const moved = new Uint8Array(count);
  for (let pass = 0; pass < passes; pass++) {
    const rough = [];
    for (let p = 0; p < count; p++) {
      let far = false;
      for (let e = start[p]; e < start[p + 1] && !far; e++) far = apart(p, next[e]) > step;
      if (far) rough.push(p);
    }
    if (!rough.length) break;
    const to = w.slice();
    for (const p of rough) {
      const deg = start[p + 1] - start[p];
      for (let k = 0; k < bones; k++) {
        let s = 0;
        for (let e = start[p]; e < start[p + 1]; e++) s += w[next[e] * bones + k];
        to[p * bones + k] = 0.5 * w[p * bones + k] + (0.5 * s) / deg;
      }
      moved[p] = 1;
    }
    w = to;
  }
  // back to four a vertex: a moved place’s heaviest four, made to sum to one
  const best = [0, 0, 0, 0];
  for (let i = 0; i < n; i++) {
    const p = at[i];
    if (!moved[p]) continue;
    best.fill(-1);
    for (let k = 0; k < bones; k++) {
      const v = w[p * bones + k];
      if (!(v > 0)) continue;
      let slot = 3;
      if (best[3] >= 0 && w[p * bones + best[3]] >= v) continue;
      while (slot > 0 && (best[slot - 1] < 0 || w[p * bones + best[slot - 1]] < v)) {
        best[slot] = best[slot - 1];
        slot -= 1;
      }
      best[slot] = k;
    }
    let sum = 0;
    for (let k = 0; k < 4; k++) if (best[k] >= 0) sum += w[p * bones + best[k]];
    for (let k = 0; k < 4; k++) {
      joints[i * 4 + k] = best[k] >= 0 ? best[k] : 0;
      weights[i * 4 + k] = best[k] >= 0 && sum > 0 ? w[p * bones + best[k]] / sum : 0;
    }
  }
  let places = 0;
  for (let p = 0; p < count; p++) places += moved[p];
  return places;
}
