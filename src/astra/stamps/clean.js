// A real place's elevation (a DEM window, metres on a square grid of cellM)
// cleaned into a stamp (format.js): the region's tilt taken out, the rim set
// at 0 and the form's relief at 1, filtered down to N x N, with the drained
// area of its own rivers, its roughness below four cells, and a mask that
// follows the form's outline rather than the window's square, so a placed
// stamp ends where its landform does.

// Plane fit z = a + b·x + c·y over the window's outer ring, by least squares.
function ringPlane(d, w, h, ring) {
  let n = 0, sx = 0, sy = 0, sz = 0, sxx = 0, syy = 0, sxy = 0, sxz = 0, syz = 0
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    if (i >= ring && i < w - ring && j >= ring && j < h - ring) continue
    const z = d[j * w + i]
    if (!Number.isFinite(z)) continue
    const x = i / w - 0.5, y = j / h - 0.5
    n++; sx += x; sy += y; sz += z; sxx += x * x; syy += y * y; sxy += x * y; sxz += x * z; syz += y * z
  }
  // Solve the 3x3 normal equations by Cramer's rule.
  const m = [n, sx, sy, sx, sxx, sxy, sy, sxy, syy], r = [sz, sxz, syz]
  const det3 = a => a[0] * (a[4] * a[8] - a[5] * a[7]) - a[1] * (a[3] * a[8] - a[5] * a[6]) + a[2] * (a[3] * a[7] - a[4] * a[6])
  const D = det3(m), col = c => { const a = m.slice(); a[c] = r[0]; a[c + 3] = r[1]; a[c + 6] = r[2]; return det3(a) / D }
  return [col(0), col(1), col(2)]
}

const median = a => { const s = Float64Array.from(a).sort(); return s[s.length >> 1] }

// Area-averaged resample of a w x h grid onto N x N.
function resample(d, w, h, N) {
  const out = new Float32Array(N * N)
  for (let J = 0; J < N; J++) for (let I = 0; I < N; I++) {
    const x0 = I * w / N, x1 = (I + 1) * w / N, y0 = J * h / N, y1 = (J + 1) * h / N
    let s = 0, a = 0
    for (let j = Math.floor(y0); j < Math.ceil(y1); j++) for (let i = Math.floor(x0); i < Math.ceil(x1); i++) {
      const wx = Math.min(i + 1, x1) - Math.max(i, x0), wy = Math.min(j + 1, y1) - Math.max(j, y0)
      s += d[j * w + i] * wx * wy; a += wx * wy
    }
    out[J * N + I] = s / a
  }
  return out
}

function boxBlur(src, N, r) {
  const tmp = new Float32Array(N * N), out = new Float32Array(N * N)
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    let s = 0, c = 0
    for (let k = -r; k <= r; k++) { const x = i + k; if (x >= 0 && x < N) { s += src[j * N + x]; c++ } }
    tmp[j * N + i] = s / c
  }
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    let s = 0, c = 0
    for (let k = -r; k <= r; k++) { const y = j + k; if (y >= 0 && y < N) { s += tmp[y * N + i]; c++ } }
    out[j * N + i] = s / c
  }
  return out
}

// Drained area in cells: priority flood from the edge (Barnes et al. 2014,
// ties broken by index), each cell draining to the neighbour it was reached
// from, then areas summed from the highest down.
export function flowOf(h, N) { return flood(h, N).A }

// The priority flood itself: each cell's receiver, its order from the edge
// in, the drained area, and the surface with every closed hollow filled to
// its spill level.
export function flood(h, N) {
  const n = N * N, rec = new Int32Array(n).fill(-1), seen = new Uint8Array(n), order = new Int32Array(n)
  const heap = [], key = new Float64Array(n)
  const less = (a, b) => key[a] < key[b] || (key[a] === key[b] && a < b)
  const push = k => { heap.push(k); let c = heap.length - 1; while (c > 0) { const p = (c - 1) >> 1; if (!less(heap[c], heap[p])) break; [heap[c], heap[p]] = [heap[p], heap[c]]; c = p } }
  const pop = () => {
    const top = heap[0], last = heap.pop()
    if (heap.length) { heap[0] = last; let p = 0; for (;;) { const l = 2 * p + 1, r = l + 1; let m = p; if (l < heap.length && less(heap[l], heap[m])) m = l; if (r < heap.length && less(heap[r], heap[m])) m = r; if (m === p) break; [heap[m], heap[p]] = [heap[p], heap[m]]; p = m } }
    return top
  }
  for (let k = 0; k < n; k++) { const i = k % N, j = (k / N) | 0; if (i === 0 || j === 0 || i === N - 1 || j === N - 1) { key[k] = h[k]; seen[k] = 1; push(k) } }
  let o = 0
  while (heap.length) {
    const k = pop(); order[o++] = k
    const i = k % N, j = (k / N) | 0
    for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
      const x = i + di, y = j + dj
      if ((!di && !dj) || x < 0 || y < 0 || x >= N || y >= N) continue
      const q = y * N + x
      if (seen[q]) continue
      seen[q] = 1; rec[q] = k; key[q] = Math.max(h[q], key[k] + 1e-6); push(q)
    }
  }
  const A = new Float64Array(n).fill(1)
  for (let t = n - 1; t >= 0; t--) { const k = order[t]; if (rec[k] >= 0) A[rec[k]] += A[k] }
  return { A, filled: key, rec, order }
}

// The form's long axis: the principal axis of its relief under the mask,
// signed so its larger component is positive.
export function axisOf(height, mask, N) {
  let w = 0, mx = 0, my = 0
  for (let k = 0; k < N * N; k++) { const a = Math.abs(height[k]) * mask[k]; w += a; mx += a * (k % N); my += a * ((k / N) | 0) }
  if (!w) return [1, 0]
  mx /= w; my /= w
  let sxx = 0, syy = 0, sxy = 0
  for (let k = 0; k < N * N; k++) {
    const a = Math.abs(height[k]) * mask[k], x = k % N - mx, y = ((k / N) | 0) - my
    sxx += a * x * x; syy += a * y * y; sxy += a * x * y
  }
  const l = (sxx + syy) / 2 + Math.sqrt(((sxx - syy) / 2) ** 2 + sxy * sxy)
  let v = Math.abs(sxy) > 1e-12 * (sxx + syy) ? [sxy, l - sxx] : sxx >= syy ? [1, 0] : [0, 1]
  const n = Math.sqrt(v[0] * v[0] + v[1] * v[1])
  v = [v[0] / n, v[1] / n]
  return Math.abs(v[0]) >= Math.abs(v[1]) ? (v[0] < 0 ? [-v[0], -v[1]] : v) : (v[1] < 0 ? [-v[0], -v[1]] : v)
}

// Ground the form encloses (a caldera's lake, a crater's flat floor) is
// part of it: every cell that cannot reach the window's edge through
// cells outside the form is set full.
function fillEnclosed(form, N) {
  const out = new Uint8Array(N * N), stack = []
  for (let k = 0; k < N * N; k++) { const i = k % N, j = (k / N) | 0; if ((!i || !j || i === N - 1 || j === N - 1) && form[k] < 0.5) { out[k] = 1; stack.push(k) } }
  while (stack.length) {
    const k = stack.pop(), i = k % N, j = (k / N) | 0
    for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const x = i + a, y = j + b, q = y * N + x
      if (x < 0 || y < 0 || x >= N || y >= N || out[q] || form[q] >= 0.5) continue
      out[q] = 1; stack.push(q)
    }
  }
  for (let k = 0; k < N * N; k++) if (!out[k] && form[k] < 0.5) form[k] = 1
}

const smooth = t => t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t)

// Options: `radius` ends an edifice at that share of the half-window;
// `detrend: false` keeps a hand-made source's own base (Houdini's tiles are
// level already); `form`, a w x h field 0..1, is the source's own outline
// of the landform and replaces the one found from the relief.
export function cleanStamp(dem, { N = 256, kind, body, id, source, radius = null, detrend = true, form: given = null }) {
  const { w, h, cellM } = dem
  const d = Float64Array.from(dem.data)
  // Holes take the window's median: few, and filtered away below.
  const finite = d.filter(Number.isFinite), fill = median(finite)
  for (let k = 0; k < d.length; k++) if (!Number.isFinite(d[k])) d[k] = fill
  const ring = Math.max(2, Math.round(0.06 * Math.min(w, h)))
  const [a, b, c] = detrend ? ringPlane(d, w, h, ring) : [0, 0, 0]
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) d[j * w + i] -= a + b * (i / w - 0.5) + c * (j / h - 0.5)
  const g = resample(d, w, h, N)
  // Rim at 0: the median of the outer ring after the tilt is gone.
  const rr = Math.max(1, Math.round(0.06 * N)), rim = []
  for (let k = 0; k < N * N; k++) { const i = k % N, j = (k / N) | 0; if (i < rr || j < rr || i >= N - rr || j >= N - rr) rim.push(g[k]) }
  const base = median(rim)
  let relief = 0
  for (let k = 0; k < N * N; k++) { g[k] -= base; relief = Math.max(relief, Math.abs(g[k])) }
  const height = new Float32Array(N * N)
  for (let k = 0; k < N * N; k++) height[k] = g[k] / relief

  const A = flowOf(height, N), flow = new Uint8Array(N * N)
  for (let k = 0; k < N * N; k++) flow[k] = Math.min(255, Math.round(16 * Math.log2(A[k])))

  const blur = boxBlur(height, N, 2), rough = new Uint8Array(N * N)
  for (let k = 0; k < N * N; k++) rough[k] = Math.min(255, Math.round(Math.abs(height[k] - blur[k]) / 0.05 * 255))

  // The form's outline: where the ground stands off the rim, widened and
  // softened, times a taper to nothing at the window's edge.
  const abs = new Float32Array(N * N)
  for (let k = 0; k < N * N; k++) abs[k] = Math.abs(height[k])
  const wide = boxBlur(abs, N, Math.max(1, Math.round(N / 20)))
  let wmax = 0
  for (const v of wide) wmax = Math.max(wmax, v)
  let form
  if (given) form = resample(Float64Array.from(given), w, h, N)
  else {
    form = new Float32Array(N * N)
    for (let k = 0; k < N * N; k++) form[k] = smooth((wide[k] / wmax - 0.04) / 0.3)
    fillEnclosed(form, N)
  }
  // A closed hollow deeper than 2 to 8% of the relief (a caldera's lake, a
  // crater's floor) is the form's own, however flat.
  const { filled } = flood(height, N)
  if (!given) for (let k = 0; k < N * N; k++) form[k] = Math.max(form[k], smooth((filled[k] - height[k] - 0.02) / 0.06))
  // A form that fills its window fades over its outer half-radius, round, so
  // no window's square shows where it ends.
  const mask = new Uint8Array(N * N), edge = 0.45
  for (let k = 0; k < N * N; k++) {
    const i = k % N, j = (k / N) | 0
    // An edifice or a crater ends at its recipe's radius (a share of the
    // half-window), so a neighbouring range is not part of it.
    const r = Math.hypot(i + 0.5 - N / 2, j + 0.5 - N / 2) / (N / 2)
    const round = radius === null ? 1 : smooth((radius - r) / 0.15 + 0.5)
    mask[k] = Math.round(255 * form[k] * round * smooth((1 - r) / edge))
  }
  return { N, kind, body, id, source, axis: axisOf(height, mask, N), footprintKm: w * cellM / 1000, reliefM: relief, cellM: w * cellM / N, height, flow, rough, mask }
}
