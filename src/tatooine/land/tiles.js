// The ground's tiles: one quadtree over the whole planet's chart, in the
// stage's frame (x east, z = −north, metres, the origin at the region's
// anchor). Pure: runs in Node and in a worker.
//
// The grid. A square of GRID metres centred on the anchor holds the chart out
// past the antipode (πR). Data level d cuts it into 2^d tiles a side, each
// CELLS cells (CELLS + 1 samples, the last row and column shared with the
// neighbour, so two tiles agree on a seam to the bit). Tile (d, i, j)'s
// sample (c, r) sits at x = −GRID/2 + (i·CELLS + c)·step, z likewise with j
// and r: row 0 is the tile's north edge, since z runs south.
//
// The land's export (web-port's land_tiles.py: manifest.json, root_m,
// tile_cells, tiles "L/tx_ty" with ty counted from the north) is the same
// grid at a smaller root: its level L is data level L + log2(GRID / root_m),
// and its tile (tx, ty) is (i, j) shifted by the root's corner. Past the land,
// tiles are made from Astra's planet map (./planetTiles.js).
//
// The mesh. Node n of the mesh quadtree spans GRID/2^n metres and draws a
// grid of `cells` cells. It reads data level n − log2(CELLS / cells), whose
// samples are its vertices, and morphs onto its parent's grid as it nears its
// parent's reach (CDLOD, Strugar 2010). A node is split while the eye is
// within RHO of its size, so a split node's children each meet a coarser
// neighbour at least that far out, where the child is fully morphed and the
// neighbour not yet started: no crack, no pop (the tests hold the bounds).

export const GRID = 2 ** 25
export const CELLS = 256
export const SAMPLES = CELLS + 1
// a node is split while the eye is within RHO node sizes of it
export const RHO = 2.5
// a node of size S morphs onto its parent's grid from MORPH_A·S to MORPH_B·S;
// MORPH_A ≥ RHO + √2 (its farthest edge shared with a finer node), MORPH_B ≤ 2·RHO
export const MORPH_A = 4
export const MORPH_B = 5

export const nodeSize = (n) => GRID / 2 ** n
export const dataStep = (d) => GRID / (2 ** d * CELLS)
export const tileKey = (d, i, j) => `${d}/${i}_${j}`

/** The data level a node of level n reads, when its grid has `cells` cells. */
export const dataLevelOf = (n, cells) => n - Math.log2(CELLS / cells)

/** A tile's square: west and north edges (world x, z) and its side. */
export function tileRect(d, i, j) {
  const size = GRID / 2 ** d
  return { x0: -GRID / 2 + i * size, z0: -GRID / 2 + j * size, size, step: size / CELLS }
}

/** The tile of level d holding (x, z); points on a seam go to the east/south tile. */
export function tileAt(d, x, z) {
  const size = GRID / 2 ** d
  const n = 2 ** d
  const i = Math.min(n - 1, Math.max(0, Math.floor((x + GRID / 2) / size)))
  const j = Math.min(n - 1, Math.max(0, Math.floor((z + GRID / 2) / size)))
  return [i, j]
}

/**
 * The land's export as tiles of this grid. `manifest` is land_tiles.py's
 * manifest.json. Returns { has(d, i, j), range(d, i, j) → [lo, hi] | null,
 * file(d, i, j) → 'L/tx_ty' (the export's own name) | null, finest, coarsest,
 * window (the region's square in world x, z), mouth }.
 */
export function landIndex(manifest) {
  const root = manifest.root_m
  if (manifest.tile_cells !== CELLS) throw new Error(`the land's tiles are ${manifest.tile_cells} cells, not ${CELLS}`)
  const shift = Math.log2(GRID / root)
  if (!Number.isInteger(shift)) throw new Error(`the land's root ${root} m is not GRID / 2^k`)
  const tiles = new Map()
  let finest = -Infinity, coarsest = Infinity
  for (const [name, r] of Object.entries(manifest.tiles)) {
    const [L, rest] = name.split('/')
    const [tx, ty] = rest.split('_').map(Number)
    const l = Number(L)
    const off = (2 ** l * (GRID / root - 1)) / 2
    if (!Number.isInteger(off)) continue // the land's level 0 straddles this grid's tiles: its level 1 stands in
    const d = l + shift
    tiles.set(tileKey(d, tx + off, ty + off), { file: name, lo: r[0], hi: r[1] })
    finest = Math.max(finest, d)
    coarsest = Math.min(coarsest, d)
  }
  const box = (w, size) => w && { x0: w.x0, z0: -(w.z0 + (size ?? w.sizeZ ?? w.size)), x1: w.x0 + (w.sizeX ?? w.size), z1: -w.z0 }
  return {
    shift,
    finest,
    coarsest,
    window: box(manifest.region?.window),
    mouth: box(manifest.mouth?.window),
    has: (d, i, j) => tiles.has(tileKey(d, i, j)),
    get: (d, i, j) => tiles.get(tileKey(d, i, j)) ?? null,
    range: (d, i, j) => {
      const t = tiles.get(tileKey(d, i, j))
      return t ? [t.lo, t.hi] : null
    },
    file: (d, i, j) => tiles.get(tileKey(d, i, j))?.file ?? null,
    size: tiles.size,
  }
}

/** Decodes a land tile (257² little-endian uint16) to metres. */
export function decodeHeights(buffer, lo, hi) {
  const v = new Uint16Array(buffer)
  if (v.length !== SAMPLES * SAMPLES) throw new Error(`a height tile holds ${v.length} samples, not ${SAMPLES}²`)
  const out = new Float32Array(v.length)
  const k = (hi - lo) / 65535
  for (let n = 0; n < v.length; n++) out[n] = lo + v[n] * k
  return out
}

// Catmull-Rom weights at fraction t
function crWeights(t, w) {
  const t2 = t * t, t3 = t2 * t
  w[0] = -0.5 * t3 + t2 - 0.5 * t
  w[1] = 1.5 * t3 - 2.5 * t2 + 1
  w[2] = -1.5 * t3 + 2 * t2 + 0.5 * t
  w[3] = 0.5 * t3 - 0.5 * t2
  return w
}
const WX = [0, 0, 0, 0], WZ = [0, 0, 0, 0]

/**
 * The height inside one tile's samples at fractional sample (u, v), read as
 * the ground's vertices are: Catmull-Rom, clamped to the tile. Exact on the
 * samples, so two tiles agree along their shared edge.
 */
export function sampleTile(h, u, v) {
  const c = Math.min(CELLS, Math.max(0, u)), r = Math.min(CELLS, Math.max(0, v))
  const c0 = Math.min(CELLS - 1, Math.floor(c)), r0 = Math.min(CELLS - 1, Math.floor(r))
  crWeights(c - c0, WX)
  crWeights(r - r0, WZ)
  let sum = 0
  for (let b = 0; b < 4; b++) {
    const rr = Math.min(CELLS, Math.max(0, r0 - 1 + b)) * SAMPLES
    let row = 0
    for (let a = 0; a < 4; a++) row += WX[a] * h[rr + Math.min(CELLS, Math.max(0, c0 - 1 + a))]
    sum += WZ[b] * row
  }
  return sum
}

/**
 * The ground's height at (x, z) from the tiles in `cache` (a Map of
 * tileKey → Float32Array of 257² metres): the finest tile there at or under
 * level `maxLevel`. Returns NaN when no tile holds the point.
 */
export function heightFrom(cache, x, z, maxLevel = 40) {
  for (let d = maxLevel; d >= 0; d--) {
    const [i, j] = tileAt(d, x, z)
    const h = cache.get(tileKey(d, i, j))
    if (!h) continue
    const t = tileRect(d, i, j)
    return sampleTile(h, (x - t.x0) / t.step, (z - t.z0) / t.step)
  }
  return NaN
}

/** The ground's normal [nx, ny, nz] at (x, z), by central differences of heightFrom over `e` metres. */
export function normalFrom(cache, x, z, e = 0.25, maxLevel = 40) {
  const gx = (heightFrom(cache, x + e, z, maxLevel) - heightFrom(cache, x - e, z, maxLevel)) / (2 * e)
  const gz = (heightFrom(cache, x, z + e, maxLevel) - heightFrom(cache, x, z - e, maxLevel)) / (2 * e)
  const l = Math.hypot(gx, 1, gz)
  return [-gx / l, 1 / l, -gz / l]
}

/** The morph of a vertex `dist` metres from the eye in a node of size `size`: 0 its own grid, 1 its parent's. */
export function morphOf(dist, size) {
  return Math.min(1, Math.max(0, (dist - MORPH_A * size) / ((MORPH_B - MORPH_A) * size)))
}

function boxDistance(eye, x0, z0, size, lo, hi) {
  const dx = Math.max(x0 - eye[0], 0, eye[0] - (x0 + size))
  const dz = Math.max(z0 - eye[2], 0, eye[2] - (z0 + size))
  const dy = Math.max(lo - eye[1], 0, eye[1] - hi)
  return Math.hypot(dx, dy, dz)
}

/**
 * The mesh nodes to draw: { n, i, j, x0, z0, size, dist } each.
 *
 *   eye          [x, y, z] in the stage frame (y metres above the datum)
 *   finest       the finest node level to split to
 *   bounds(n, i, j) → [lo, hi]   heights the node's ground stays within
 *   canSplit(n, i, j) → bool     false while the children's data is not in
 *   radius       nodes wholly farther than this from the anchor are left out (the chart's edge)
 *   visible(node) → bool         a frustum test; an invisible node is still split as if seen, only not drawn
 */
export function selectNodes({ eye, finest, bounds, canSplit = () => true, radius = Infinity, visible = () => true, out = [] }) {
  out.length = 0
  const visit = (n, i, j) => {
    const size = nodeSize(n)
    const x0 = -GRID / 2 + i * size, z0 = -GRID / 2 + j * size
    const nx = Math.max(x0, Math.min(0, x0 + size)), nz = Math.max(z0, Math.min(0, z0 + size))
    if (Math.hypot(nx, nz) > radius) return
    const [lo, hi] = bounds(n, i, j)
    const dist = boxDistance(eye, x0, z0, size, lo, hi)
    if (n < finest && dist < RHO * size && canSplit(n, i, j)) {
      for (let b = 0; b < 2; b++) for (let a = 0; a < 2; a++) visit(n + 1, 2 * i + a, 2 * j + b)
      return
    }
    const node = { n, i, j, x0, z0, size, dist, lo, hi }
    if (visible(node)) out.push(node)
  }
  visit(0, 0, 0)
  return out
}
