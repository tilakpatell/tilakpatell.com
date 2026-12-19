import { FACES, faceOf } from '../../astra/planet/cubeface.js'

const dot = (left, right) => left[0] * right[0] + left[1] * right[1] + left[2] * right[2]

function edge(face, axis, along, sign) {
  const neighbor = FACES.findIndex(({ n: normal }) => dot(normal, axis) === sign)
  const { u: horizontal, v: vertical } = FACES[neighbor]
  return {
    neighbor,
    column: dot(face.n, horizontal), row: dot(face.n, vertical),
    across: dot(along, horizontal), down: dot(along, vertical),
  }
}

const edges = FACES.map((face) => [
  edge(face, face.u, face.v, -1), edge(face, face.u, face.v, 1),
  edge(face, face.v, face.u, -1), edge(face, face.v, face.u, 1),
])

function coordinate(fixed, slope, along, last) {
  if (fixed) return fixed > 0 ? last : 0
  return slope > 0 ? along : last - along
}

export function cubeTexel(size, level, face, row, column, out = {}) {
  const last = size * 2 ** level - 1
  const outsideColumn = column < 0 || column > last, outsideRow = row < 0 || row > last
  if (outsideColumn && outsideRow) return null
  if (outsideColumn || outsideRow) {
    const along = outsideColumn ? row : column
    const turn = edges[face][outsideColumn ? Number(column > last) : 2 + Number(row > last)]
    face = turn.neighbor
    column = coordinate(turn.column, turn.across, along, last)
    row = coordinate(turn.row, turn.down, along, last)
  }
  out.face = face
  out.row = Math.floor(row / size)
  out.column = Math.floor(column / size)
  out.x = column % size
  out.y = row % size
  return out
}

export function cubeFootprint(size, getTile) {
  const face = {}
  const tiles = new Array(4), offsets = new Uint32Array(4), weights = new Float64Array(4)
  const texel = {}
  const result = { tiles, offsets, weights, nearest: 0, level: 0 }
  return (direction, start) => {
    faceOf(direction, face)
    for (let level = start; level >= 0; level--) {
      const width = size << level, last = width - 1
      const horizontal = (face.s + 1) * width / 2 - 0.5, vertical = (face.t + 1) * width / 2 - 0.5
      const left = Math.floor(horizontal), top = Math.floor(vertical)
      const east = horizontal - left, north = vertical - top
      result.nearest = Number(left < 0 || (left < last && east >= 0.5)) + 2 * Number(top < 0 || (top < last && north >= 0.5))
      let valid = true, corner = -1
      for (let tap = 0; tap < 4; tap++) {
        weights[tap] = (tap & 1 ? east : 1 - east) * (tap & 2 ? north : 1 - north)
        const at = cubeTexel(size, level, face.face, top + (tap >> 1), left + (tap & 1), texel)
        if (!at) {
          corner = tap
          continue
        }
        tiles[tap] = getTile(level, at.face, at.row, at.column)
        if (!tiles[tap]) valid = false
        offsets[tap] = at.y * size + at.x
      }
      if (!valid) continue
      if (corner >= 0) {
        const share = weights[corner] / 3
        for (let tap = 0; tap < 4; tap++) weights[tap] += share
        weights[corner] = 0
        tiles[corner] = tiles[result.nearest]
        offsets[corner] = offsets[result.nearest]
      }
      result.level = level
      return result
    }
    return null
  }
}
