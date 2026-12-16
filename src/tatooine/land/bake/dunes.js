// The dune sea, grown, not drawn: Werner's cellular model (Werner 1995,
// "Eolian dunes: computer simulations and attractor interpretation",
// Geology 23). Sand is a stack of slabs on a periodic grid. Each move:
//
// 1. Pick a cell. If it has sand and lies outside the wind shadow, lift a slab.
// 2. Carry it `hop` cells downwind.
// 3. It lands where it falls into a shadow, or with a chance that is higher
//    on sand than on bare ground. Otherwise it hops again.
// 4. Wherever a slab is lifted or laid, the sand slumps until no step is
//    steeper than the angle of repose.
//
// The wind regime alone decides the form:
// - one wind and a thin supply grow barchans, horns pointing downwind;
// - two winds more than 90° apart grow linear (seif) dunes along their
//   resultant;
// - winds from every side grow star dunes.
//
// Pure and seeded: the same regime and seed give the same sea.

// The wind's grid directions: east, north, west, south (+x, -y, -x, +y on
// the grid), then the diagonals north-east, north-west, south-west, south-east.
export const DIRS = Object.freeze([
  [1, 0],
  [0, -1],
  [-1, 0],
  [0, 1],
  [1, -1],
  [-1, -1],
  [-1, 1],
  [1, 1],
])

// A cell's four neighbours, across which sand slumps.
const AXES = DIRS.slice(0, 4)

// In slabs: the steepest step between neighbours (the angle of repose) and
// the shadow's slope behind a crest (15°, Werner's), per cell.
export const REPOSE = 2
export const SHADOW = 0.93

// The regimes. Each is a list of [direction index, share of the wind].
export const REGIMES = Object.freeze({
  barchan: Object.freeze([[0, 1]]),
  linear: Object.freeze([
    [0, 0.5],
    [1, 0.5],
  ]),
  star: Object.freeze([
    [0, 0.2],
    [5, 0.18],
    [3, 0.16],
    [4, 0.16],
    [2, 0.15],
    [6, 0.15],
  ]),
})

/** A seeded generator, mulberry32: the same seed, the same sequence. */
export function rng(seed) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/**
 * A new sea: n×n cells, `supply` slabs a cell on average, laid unevenly
 * so the sea has somewhere to start.
 */
export function createSea(n, supply, seed) {
  const r = rng(seed)
  const h = new Int32Array(n * n)
  for (let i = 0; i < n * n; i++) {
    const v = supply * (0.5 + r())
    h[i] = Math.floor(v) + (r() < v - Math.floor(v) ? 1 : 0)
  }
  const sea = { n, h, r, seed }
  relax(sea)
  return sea
}

/** Slump the whole sea until nowhere is steeper than the angle of repose. */
export function relax(sea) {
  for (let y = 0; y < sea.n; y++) for (let x = 0; x < sea.n; x++) slump(sea, x, y)
  return sea
}

const wrap = (i, n) => ((i % n) + n) % n

/** Whether cell (x, y) lies in the shadow of sand upwind of it, for wind direction d. */
export function inShadow(sea, x, y, d) {
  const { n, h } = sea
  const [dx, dy] = DIRS[d]
  const here = h[y * n + x]
  const top = sea.top ?? (sea.top = h.reduce((m, v) => Math.max(m, v), 0))
  // look upwind until even the tallest crest in the sea could not shade this cell
  const step = SHADOW * Math.hypot(dx, dy) // a diagonal step is √2 cells long
  for (let k = 1; k < n && step * k <= top - here; k++) {
    const up = h[wrap(y - dy * k, n) * n + wrap(x - dx * k, n)]
    if (up - here >= step * k) return true
  }
  return false
}

// Slump: while a step around a cell is steeper than the angle of repose,
// whether the cell stands too high or a neighbour stands too high above it,
// move a slab down the steepest step, and look again around both cells.
function slump(sea, x, y) {
  const { n, h } = sea
  const stack = [x, y]
  let guard = 0
  while (stack.length && guard++ < 1000000) {
    const cy = stack.pop(), cx = stack.pop()
    const i = cy * n + cx
    let from = -1, to = -1, drop = REPOSE
    for (const [dx, dy] of AXES) {
      const j = wrap(cy + dy, n) * n + wrap(cx + dx, n)
      if (h[i] - h[j] > drop) (drop = h[i] - h[j]), (from = i), (to = j)
      if (h[j] - h[i] > drop) (drop = h[j] - h[i]), (from = j), (to = i)
    }
    if (from < 0) continue
    h[from]--
    h[to]++
    for (const c of [from, to]) {
      const ox = c % n, oy = (c / n) | 0
      stack.push(ox, oy)
      for (const [dx, dy] of AXES) stack.push(wrap(ox + dx, n), wrap(oy + dy, n))
    }
  }
}

/** One slab move in wind direction d. Returns whether a slab moved. */
export function step(sea, d, hop = 1, pSand = 0.6, pBare = 0.4) {
  const { n, h, r } = sea
  const x = (r() * n) | 0, y = (r() * n) | 0
  const i = y * n + x
  if (h[i] <= 0 || inShadow(sea, x, y, d)) return false
  h[i]--
  slump(sea, x, y)
  const [dx, dy] = DIRS[d]
  let cx = x, cy = y
  for (let k = 0; k < 4 * n; k++) {
    cx = wrap(cx + dx * hop, n)
    cy = wrap(cy + dy * hop, n)
    const j = cy * n + cx
    if (inShadow(sea, cx, cy, d) || r() < (h[j] > 0 ? pSand : pBare)) {
      h[j]++
      if (h[j] > sea.top) sea.top = h[j]
      slump(sea, cx, cy)
      return true
    }
  }
  h[i]++
  return false
}

/**
 * Grow a sea under a regime for `sweeps` sweeps (a sweep is n² tries). The
 * wind turns between its directions every `spell` sweeps, in shares.
 */
export function grow(sea, regime, sweeps, { hop = 1, spell = 1 } = {}) {
  const tries = sea.n * sea.n
  const total = regime.reduce((s, [, w]) => s + w, 0)
  for (let s = 0; s < sweeps; s += spell) {
    for (const [d, w] of regime) {
      const count = Math.round((tries * spell * w) / total)
      for (let t = 0; t < count; t++) step(sea, d, hop)
    }
  }
  return sea
}

/** The steepest step between neighbours anywhere in the sea, in slabs. */
export function steepest(sea) {
  const { n, h } = sea
  let m = 0
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const i = y * n + x
      m = Math.max(m, Math.abs(h[i] - h[y * n + wrap(x + 1, n)]), Math.abs(h[i] - h[wrap(y + 1, n) * n + x]))
    }
  }
  return m
}

/** The sand in the sea, in slabs: moves keep it. */
export const mass = (sea) => sea.h.reduce((s, v) => s + v, 0)
