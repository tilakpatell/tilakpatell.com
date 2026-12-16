// The bake's erosion: a landscape worn by its rivers while it is lifted,
// dh/dt = U - K A^m S^n with m = 1/2 and n = 1 (Cordonnier et al. 2016, CGF
// 35(2); m/n = 1/2 as in nature), solved implicitly in O(n) a step (Braun and
// Willett 2013, Geomorphology 180), so a step may be as long as the bake
// likes without blowing up. Each step:
//  1. fill the depressions from the sea (Priority-Flood with a small rise a
//     texel, Barnes et al. 2014): a basin with no outlet fills to its rim and
//     spills, so every land texel drains to the sea;
//  2. send each texel to its steepest neighbour on the filled surface;
//  3. sum each texel's drained area down the tree (the sum over its basin
//     that no shader can make one point at a time);
//  4. lift and wear each texel, from the sea up, against its receiver's new
//     height: h = (h + U dt + F h_r) / (1 + F), F = K dt sqrt(A) / d;
//  5. hold no slope above the angle loose rock rests at (thermal erosion,
//     Musgrave et al. 1989): a cliff steeper than that falls to it.
// m = 1/2 makes A^m a square root, so the bake uses + - * / and sqrt alone
// and every engine bakes the same bytes.

// tan(30 degrees): the angle of repose of loose rock.
export const TALUS = 0.5773502691896257
// The fill's rise a metre of distance across a flat, so a filled basin
// still drains (Priority-Flood + epsilon).
const RISE = 1e-6

// A landscape on a grid (grid.js) of a world radiusM metres round.
export function createLandscape(grid, radiusM) {
  const { n, nbr, count, pos, area } = grid
  const dist = new Float64Array(n * 8)
  for (let k = 0; k < n; k++) for (let t = 0; t < count[k]; t++) {
    const q = nbr[k * 8 + t]
    const dx = pos[k * 3] - pos[q * 3], dy = pos[k * 3 + 1] - pos[q * 3 + 1], dz = pos[k * 3 + 2] - pos[q * 3 + 2]
    dist[k * 8 + t] = radiusM * Math.sqrt(dx * dx + dy * dy + dz * dz)
  }
  const cell = new Float64Array(n)
  for (let k = 0; k < n; k++) cell[k] = area[k] * radiusM * radiusM
  return {
    grid, radiusM, dist, cell,
    h: new Float64Array(n), fill: new Float64Array(n), A: new Float64Array(n),
    rec: new Int32Array(n), d: new Float64Array(n), stack: new Int32Array(n),
    heap: new Int32Array(n), done: new Uint8Array(n),
    donors: new Int32Array(n), first: new Int32Array(n + 1),
    // fixed: texels held at their height and drained across (a tile's rim); null for a whole world.
    fixed: null,
    // hard: each texel's erodibility as a share of K (a caprock less than 1); null for one rock everywhere.
    hard: null,
  }
}

// The sea texel a land texel drains to (or -1 if the tree has a loop).
export function outletOf(L, k) {
  for (let i = 0; i <= L.grid.n; i++) {
    if (L.rec[k] === k) return k
    k = L.rec[k]
  }
  return -1
}

// A binary min-heap of texels by (fill, index): ties broken by index, so the
// order is the same on every machine.
function less(f, a, b) { return f[a] < f[b] || (f[a] === f[b] && a < b) }
function push(L, size, k) {
  const { heap, fill } = L
  let i = size
  heap[i] = k
  while (i > 0) {
    const p = (i - 1) >> 1
    if (!less(fill, heap[i], heap[p])) break
    const t = heap[i]; heap[i] = heap[p]; heap[p] = t; i = p
  }
  return size + 1
}
function pop(L, size) {
  const { heap, fill } = L
  const top = heap[0]
  heap[0] = heap[--size]
  let i = 0
  for (;;) {
    const a = 2 * i + 1, b = a + 1
    let m = i
    if (a < size && less(fill, heap[a], heap[m])) m = a
    if (b < size && less(fill, heap[b], heap[m])) m = b
    if (m === i) break
    const t = heap[i]; heap[i] = heap[m]; heap[m] = t; i = m
  }
  return top
}

// 1. Depressions filled from the sea: every sea texel is an outlet at sea
// level; land is reached lowest first, each texel standing at least a small
// rise above the one it was reached from.
function fillFrom(L, sea) {
  const { grid: { n, nbr, count }, h, fill, done, dist } = L
  done.fill(0)
  let size = 0
  const fixed = L.fixed
  for (let k = 0; k < n; k++) {
    // Outlets: the sea, and a tile's held rim (a region refined inside a
    // coarser bake drains across its edge at the coarser ground's height).
    if (h[k] <= sea) { fill[k] = sea; done[k] = 1; size = push(L, size, k) }
    else if (fixed && fixed[k]) { fill[k] = h[k]; done[k] = 1; size = push(L, size, k) }
  }
  while (size > 0) {
    const c = pop(L, size); size--
    for (let t = 0; t < count[c]; t++) {
      const q = nbr[c * 8 + t]
      if (done[q]) continue
      done[q] = 1
      const floor = fill[c] + RISE * dist[c * 8 + t]
      fill[q] = h[q] > floor ? h[q] : floor
      size = push(L, size, q)
    }
  }
}

// 2. Steepest descent on the filled surface; sea texels are their own.
function route(L, sea) {
  const { grid: { n, nbr, count }, h, fill, rec, d, dist } = L
  for (let k = 0; k < n; k++) {
    rec[k] = k; d[k] = 1
    if (h[k] <= sea || (L.fixed && L.fixed[k])) continue
    let best = 0
    for (let t = 0; t < count[k]; t++) {
      const q = nbr[k * 8 + t], s = (fill[k] - fill[q]) / dist[k * 8 + t]
      if (s > best) { best = s; rec[k] = q; d[k] = dist[k * 8 + t] }
    }
  }
}

// 3. The stack, outlets first then each texel after its receiver (donor lists
// in index order), and the drained area summed from the top of it down.
function order(L) {
  const { grid: { n }, rec, donors, first, stack, A, cell } = L
  first.fill(0)
  for (let k = 0; k < n; k++) if (rec[k] !== k) first[rec[k] + 1]++
  for (let k = 0; k < n; k++) first[k + 1] += first[k]
  const at = L.heap // free between fills: the next slot of each donor list
  for (let k = 0; k < n; k++) at[k] = first[k]
  for (let k = 0; k < n; k++) if (rec[k] !== k) donors[at[rec[k]]++] = k
  let top = 0
  for (let k = 0; k < n; k++) {
    if (rec[k] !== k) continue
    stack[top++] = k
    for (let i = top - 1; i < top; i++) {
      const c = stack[i]
      for (let j = first[c]; j < first[c + 1]; j++) stack[top++] = donors[j]
    }
  }
  for (let k = 0; k < n; k++) A[k] = cell[k]
  for (let i = n - 1; i >= 0; i--) { const k = stack[i]; if (rec[k] !== k) A[rec[k]] += A[k] }
}

// One step of dt years. U: uplift, metres a year a texel. K: erodibility, a
// year (m^(1-2m) with m = 1/2). sea: the sea's level, metres.
export function step(L, U, { K, dt, sea = 0 }) {
  const { grid: { n }, h, fill, rec, d, stack, A } = L
  fillFrom(L, sea)
  // A filled basin is a basin filled: its floor stands at the spill height
  // (the bake's lakes are found again from fill against h before it fills).
  for (let k = 0; k < n; k++) if (h[k] > sea) h[k] = fill[k]
  route(L, sea)
  order(L)
  for (let i = 0; i < n; i++) {
    const k = stack[i], r = rec[k]
    // The sea floor is lifted but not worn by rivers: an island arc rises
    // out of it and is worn from the step it stands above the sea.
    if (r === k) { if (U[k] > 0 && !(L.fixed && L.fixed[k])) h[k] += U[k] * dt; continue }
    const base = h[r] > sea ? h[r] : sea
    const F = (L.hard ? K * L.hard[k] : K) * dt * Math.sqrt(A[k]) / d[k]
    let next = (h[k] + U[k] * dt + F * base) / (1 + F)
    const top = base + TALUS * d[k]
    if (next > top) next = top
    h[k] = next
  }
}

// After the last step: fill what the crust's rebound left as pits, and say
// how deep each filled basin's water stands (its lake), metres.
export function settle(L, sea = 0) {
  const { grid: { n }, h, fill } = L
  fillFrom(L, sea)
  const lake = new Float32Array(n)
  for (let k = 0; k < n; k++) if (h[k] > sea) { lake[k] = fill[k] - h[k] > 0.5 ? fill[k] - h[k] : 0; h[k] = fill[k] }
  route(L, sea)
  order(L)
  return lake
}
