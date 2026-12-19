import { dot, float, Fn, floor, fract, max, sin, step, vec3 } from 'three/tsl'

const hashLattice = (point, coefficients) => fract(sin(dot(point, vec3(...coefficients))).mul(43758.5453))

function contribution(cell, delta) {
  const weight = max(0, float(0.6).sub(dot(delta, delta)))
  const direction = vec3(
    hashLattice(cell, [127.1, 311.7, 74.7]),
    hashLattice(cell, [269.5, 183.3, 246.1]),
    hashLattice(cell, [113.5, 271.9, 124.6]),
  ).mul(2).sub(1).normalize()
  return dot(direction, delta).mul(weight.pow(4))
}

/** Classic simplex lattice, with four tetrahedral corners and hashed gradients. */
export const forceSimplex3d = Fn(([point]) => {
  const cell = floor(point.add(dot(point, vec3(1 / 3)))).toVar()
  const local = point.sub(cell).add(dot(cell, vec3(1 / 6))).toVar()
  const rank = step(local.yzx, local.xyz).toVar()
  const first = rank.min(rank.zxy.oneMinus())
  const second = rank.max(rank.zxy.oneMinus())
  const p1 = local.sub(first).add(1 / 6)
  const p2 = local.sub(second).add(1 / 3)
  const p3 = local.sub(0.5)
  return contribution(cell, local).add(contribution(cell.add(first), p1))
    .add(contribution(cell.add(second), p2)).add(contribution(cell.add(1), p3)).mul(32)
})
