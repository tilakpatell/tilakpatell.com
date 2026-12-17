// The ground's face: what every ground hands the character (the lane's
// design, #3001 7801707919), checked, and the test grounds the rules are
// proved on (a flat, a slope, a stair, a crest). Pure: no three.js.
//
//   heightAt(x, z, near)        the ground's height at (x, z), m; `near` is the
//                               height of the feet, for a ground with floors over floors
//   normalAt(x, z, near, out)   the unit normal there, written to out [x, y, z]
//   underfoot(x, z)             { kind, sink, grip }: what it is ('sand', 'rock', 'deck' ...),
//                               how far a foot sinks (m) and its grip: the tangent of the
//                               steepest slope a body is held on (sand's repose, 32°, is 0.62)
//   solids.near(x, z, r, out)   the solids (shapes.js) within r of (x, z), written to out; how many
//   doors                       [{ at: [x, y, z], facing, width, height, open }]

import { closestOn } from './shapes.js'

/** What is wrong with `g` as the ground's face, a line each; empty when it is one. */
export function checkGround(g) {
  if (!g || typeof g !== 'object') return ['ground: an object']
  const wrong = []
  const fn = (k, sig) => {
    if (typeof g[k] !== 'function') wrong.push(`${k}${sig}: a function`)
  }
  fn('heightAt', '(x, z, near)')
  fn('normalAt', '(x, z, near, out)')
  fn('underfoot', '(x, z)')
  if (!g.solids || typeof g.solids.near !== 'function') wrong.push('solids.near(x, z, r, out): a function')
  if (!Array.isArray(g.doors)) wrong.push('doors: an array')
  if (wrong.length) return wrong
  const h = g.heightAt(0, 0, 0)
  if (typeof h !== 'number' || !Number.isFinite(h)) wrong.push('heightAt: a finite number')
  const n = g.normalAt(0, 0, h, [0, 0, 0])
  if (!Array.isArray(n) || n.length !== 3 || Math.abs(Math.hypot(n[0], n[1], n[2]) - 1) > 1e-6 || n[1] <= 0) wrong.push('normalAt: a unit normal facing up')
  const u = g.underfoot(0, 0)
  if (!u || typeof u.kind !== 'string' || typeof u.sink !== 'number' || typeof u.grip !== 'number') wrong.push('underfoot(x, z): { kind, sink, grip } with sink and grip numbers')
  return wrong
}

/** A `solids` face over a list of shapes: each one near (x, z) within r. */
export function solidsOf(rows = []) {
  const p = [0, 0]
  return {
    rows,
    near(x, z, r, out) {
      let n = 0
      for (const s of rows) if (closestOn(s, x, z, p) <= r) out[n++] = s
      out.length = n
      return n
    },
  }
}

const ROCK = Object.freeze({ kind: 'rock', sink: 0, grip: 1 })

const up = (out) => {
  out[0] = 0
  out[1] = 1
  out[2] = 0
  return out
}

/** A flat ground at height `y`. */
export function flatGround({ y = 0, under = ROCK, solids = [], doors = [] } = {}) {
  return {
    heightAt: () => y,
    normalAt: (x, z, near, out = [0, 0, 0]) => up(out),
    underfoot: () => under,
    solids: solidsOf(solids),
    doors,
  }
}

/** A slope rising along +z at `angle` from z = `from`, flat before it. */
export function slopeGround({ angle = Math.PI / 6, from = -Infinity, under = ROCK, solids = [], doors = [] } = {}) {
  const t = Math.tan(angle)
  return {
    heightAt: (x, z) => (z > from ? (z - (Number.isFinite(from) ? from : 0)) * t : 0),
    normalAt: (x, z, near, out = [0, 0, 0]) => {
      if (z <= from) return up(out)
      out[0] = 0
      out[1] = Math.cos(angle)
      out[2] = -Math.sin(angle)
      return out
    },
    underfoot: () => under,
    solids: solidsOf(solids),
    doors,
  }
}

/** A stair climbing along +z from z = `from`: treads `run` deep, each `rise` up, `steps` of them. */
export function stairGround({ rise = 0.2, run = 0.3, from = 1, steps = 20, under = ROCK, solids = [], doors = [] } = {}) {
  return {
    heightAt: (x, z) => (z < from ? 0 : Math.min(steps, Math.floor((z - from) / run) + 1) * rise),
    normalAt: (x, z, near, out = [0, 0, 0]) => up(out),
    underfoot: () => under,
    solids: solidsOf(solids),
    doors,
  }
}

/** A ridge across x at z = 0, `height` high, falling away to both sides over `half` m (a raised cosine). */
export function crestGround({ height = 3, half = 6, under = ROCK, solids = [], doors = [] } = {}) {
  const h = (z) => (Math.abs(z) >= half ? 0 : (height / 2) * (1 + Math.cos((Math.PI * z) / half)))
  const dh = (z) => (Math.abs(z) >= half ? 0 : (-height / 2) * Math.sin((Math.PI * z) / half) * (Math.PI / half))
  return {
    heightAt: (x, z) => h(z),
    normalAt: (x, z, near, out = [0, 0, 0]) => {
      const g = dh(z), k = 1 / Math.hypot(g, 1)
      out[0] = 0
      out[1] = k
      out[2] = -g * k
      return out
    },
    underfoot: () => under,
    solids: solidsOf(solids),
    doors,
  }
}
