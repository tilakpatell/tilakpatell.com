// The land on the sphere: every vertex the world draws, land, walls, models,
// goes through `curved`, so a model stands on the curved land and the ground
// meets the sky at the true horizon (the contract, notes/site-contract.md).
//
// The stage frame is flat (x east, y up, z = −north, the chart of ./chart.js).
// Seen from the eye, a point at a level distance d (θ = d / R) and a height y
// over the datum stands on the sphere of radius R round a centre R under the
// eye's foot:
//
//   level offset  (R + y)·sin θ        = d·(1 + y/R)·(sin θ / θ)
//   height        (R + y)·cos θ − R    = y·cos θ − 2R·sin²(θ/2)
//
// Inside 2 km that is the familiar drop d²/2R to well under a millimetre, and
// it stays exact out to the antipode, so orbit and ground are one surface.
// Written with sin²(θ/2) and a series for sin θ / θ so 32-bit floats keep the
// millimetres near the eye.
//
//   curveEye                 the uniform the world sets to the camera's position each frame (setCurveEye)
//   curved(positionWorld)    TSL: the drawn world position
//   curvedNormal(n, p)       TSL: a normal of the flat frame turned with the ground under p
//   curvePoint(p, eye, R)    the same sums in JavaScript, for the CPU (and the tests)

import { Vector3 } from 'three'
import { Fn, cos, float, length, select, sin, uniform, vec2, vec3 } from 'three/tsl'
import { PLANET_R } from './chart.js'

export { PLANET_R }

export const curveEye = uniform(new Vector3(), 'vec3')
export const curveRadius = uniform(PLANET_R, 'float')

export function setCurveEye(position) {
  curveEye.value.copy(position)
}

// sin θ / θ: its series where θ is small, where 32-bit sin θ / θ loses its digits
const sinc = (t) => {
  const t2 = t.mul(t)
  return select(t.lessThan(0.05), float(1).sub(t2.div(6)).add(t2.mul(t2).div(120)), sin(t).div(t))
}

export const curved = /*@__PURE__*/ Fn(([p]) => {
  const R = curveRadius
  const rel = vec2(p.x.sub(curveEye.x), p.z.sub(curveEye.z))
  const d = length(rel)
  const theta = d.div(R)
  const half = sin(theta.mul(0.5))
  const k = float(1).add(p.y.div(R)).mul(sinc(theta))
  const y = p.y.mul(cos(theta)).sub(R.mul(2).mul(half).mul(half))
  return vec3(curveEye.x.add(rel.x.mul(k)), y, curveEye.z.add(rel.y.mul(k)))
})

// the flat frame's up turned toward the point by θ, about the axis up × (point − eye)
export const curvedNormal = /*@__PURE__*/ Fn(([n, p]) => {
  const rel = vec2(p.x.sub(curveEye.x), p.z.sub(curveEye.z))
  const d = length(rel).max(1e-6)
  const theta = d.div(curveRadius)
  const dir = rel.div(d)
  const c = cos(theta), s = sin(theta)
  // the turn in the vertical plane through dir: level part along dir and up mix by θ
  const along = n.x.mul(dir.x).add(n.z.mul(dir.y))
  const acrossX = n.x.sub(dir.x.mul(along)), acrossZ = n.z.sub(dir.y.mul(along))
  const along2 = along.mul(c).add(n.y.mul(s))
  const up2 = n.y.mul(c).sub(along.mul(s))
  return vec3(acrossX.add(dir.x.mul(along2)), up2, acrossZ.add(dir.y.mul(along2)))
})

/** curved() on the CPU: [x, y, z] drawn for flat point p, seen from eye. */
export function curvePoint(p, eye, R = PLANET_R, out = [0, 0, 0]) {
  const rx = p[0] - eye[0], rz = p[2] - eye[2]
  const d = Math.hypot(rx, rz)
  const theta = d / R
  const sincT = theta < 0.05 ? 1 - (theta * theta) / 6 + theta ** 4 / 120 : Math.sin(theta) / theta
  const k = (1 + p[1] / R) * sincT
  const half = Math.sin(theta / 2)
  out[0] = eye[0] + rx * k
  out[1] = p[1] * Math.cos(theta) - 2 * R * half * half
  out[2] = eye[2] + rz * k
  return out
}
