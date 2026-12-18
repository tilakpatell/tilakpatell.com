// The ground's level of detail: a quadtree of square patches, each one grid
// drawn at its own scale (CDLOD). A patch at level l is LEAF·2^l metres
// across and is drawn while the camera is within RANGE·2^l of it; its
// vertices morph onto its parent's grid as they near that range, so a patch
// meets a coarser neighbour on the same edge with no crack and no pop. Pure.

export const LEAF = 16 // metres across a level-0 patch
export const RANGE = 48 // metres: level 0's reach
export const MORPH_START = 0.7 // a level morphs over the last 30% of its reach

export function lodLevels(rootSize) {
  return Math.round(Math.log2(rootSize / LEAF))
}

export const reach = (l) => RANGE * 2 ** l

// distance from the camera to a patch's box, its heights in [lo, hi]
function boxDistance(cx, cy, cz, x, z, size, lo, hi) {
  const dx = Math.max(x - cx, 0, cx - (x + size))
  const dz = Math.max(z - cz, 0, cz - (z + size))
  const dy = Math.max(lo - cy, 0, cy - hi)
  return Math.hypot(dx, dy, dz)
}

/**
 * The patches to draw: [x, z, size, level] for each, x and z their
 * south-west corner. `camera` is [x, y, z]; the root is centred on the
 * origin; `heights` [lo, hi] bounds the ground.
 */
export function selectPatches(camera, rootSize, heights, out = []) {
  out.length = 0
  const [cx, cy, cz] = camera
  const top = lodLevels(rootSize)
  const visit = (x, z, size, l) => {
    if (boxDistance(cx, cy, cz, x, z, size, heights[0], heights[1]) > reach(l)) return false
    if (l === 0 || boxDistance(cx, cy, cz, x, z, size, heights[0], heights[1]) > reach(l - 1)) {
      out.push([x, z, size, l])
      return true
    }
    const h = size / 2
    for (const [ox, oz] of [[0, 0], [h, 0], [0, h], [h, h]]) {
      if (!visit(x + ox, z + oz, h, l - 1)) out.push([x + ox, z + oz, h, l])
    }
    return true
  }
  if (!visit(-rootSize / 2, -rootSize / 2, rootSize, top)) out.push([-rootSize / 2, -rootSize / 2, rootSize, top])
  return out
}

/** A level's morph: 0 inside MORPH_START of its reach, 1 at its reach. */
export function morphOf(distance, l) {
  const end = reach(l), start = MORPH_START * end
  return Math.min(1, Math.max(0, (distance - start) / (end - start)))
}
