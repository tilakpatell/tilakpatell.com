#!/usr/bin/env node
// A look at a baked world's big shapes from the air, beside today's ground,
// drawn on the CPU (a ray marched over the height, lit by a low sun, hazed
// with distance). It is the bake's own preview, not the site's picture: no
// runtime detail, no materials, no sky but a gradient. Both halves read only
// the big shapes: today's `terrainHeight` with no switches, and the bake.
//
//   node scripts/bake-view.mjs --at u1:mw:0:2 --bake lab/bake/u1-mw-0-2-bake-512.f32 --n 512 --km 10 [--out <dir>]
//
// The eye stands --km above the ground, back from the world's highest
// baked ground and looking at it, the sun low behind the eye's shoulder.
import { readFileSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import sharp from 'sharp'
import { worldOf } from '../src/lib/space/world.js'
import { terrainHeight } from '../src/astra/terrain.js'
import { sampler } from '../src/astra/bake/baked.js'

const arg = (name, fallback) => { const i = process.argv.indexOf('--' + name); return i > 0 ? process.argv[i + 1] : fallback }
const at = arg('at', 'u1:mw:0:2'), N = +arg('n', 512), km = +arg('km', 10), out = arg('out', 'lab/bake')
const W = +arg('w', 960), H = +arg('h', 540)
const o = worldOf(at)
const R = o.r * 1000
const heights = new Float32Array(readFileSync(arg('bake')).buffer.slice(0))
const baked = sampler(N, heights)
const today = (x, y, z) => terrainHeight({ x, y, z }, o.k, o.seed, o.r, false) * R

// Each ground is looked at over its own highest land (of 40,000 points
// spread evenly over the sphere), from the same height and distance.
const norm = v => { const l = Math.hypot(...v); return v.map(c => c / l) }
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
function highest(height) {
  let best = -Infinity, T = null
  for (let k = 0; k < 40000; k++) {
    const y = 1 - 2 * (k + 0.5) / 40000, r = Math.sqrt(1 - y * y), a = k * 2.399963229728653
    const h = height(r * Math.cos(a), y, r * Math.sin(a))
    if (h > best) { best = h; T = [r * Math.cos(a), y, r * Math.sin(a)] }
  }
  return T
}
// The slope is measured over a bake texel (the bake has nothing finer).
const texel = (Math.PI / 2) * R / N
function draw(height, label) {
  const T = highest(height)
  const east = norm(cross([0, 1, 0], T)), north = cross(T, east)
  // Back off along the ground by about twelve times the height.
  const back = Math.min(0.03, (km * 12) / o.r)
  const foot = norm([T[0] - back * north[0], T[1] - back * north[1], T[2] - back * north[2]])
  const ground = Math.max(0, height(...foot))
  const eye = foot.map(c => c * (R + ground + km * 1000))
  const up = foot, fwd0 = norm(T.map((c, i) => c * (R + Math.max(0, height(...T))) - eye[i]))
  const right = norm(cross(fwd0, up)), camUp = cross(right, fwd0)
  // A low sun from the side, 14 degrees up, so the relief casts its light.
  const sun = norm([0, 1, 2].map(c => up[c] * 0.25 + right[c] * 0.85 + fwd0[c] * 0.2))
  const px = Buffer.alloc(W * H * 3), fov = Math.tan((55 * Math.PI) / 360)
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const sx = ((2 * (i + 0.5)) / W - 1) * fov, sy = (1 - (2 * (j + 0.5)) / H) * fov * (H / W)
    const d = norm([0, 1, 2].map(c => fwd0[c] + sx * right[c] + sy * camUp[c]))
    let t = 0, hit = false, p = eye, hp = 0
    for (let s = 0; s < 600 && t < 900e3; s++) {
      p = [eye[0] + d[0] * t, eye[1] + d[1] * t, eye[2] + d[2] * t]
      const r = Math.hypot(...p), n = p.map(c => c / r)
      hp = Math.max(0, height(...n))
      const above = r - (R + hp)
      if (above < 1) { hit = true; break }
      t += Math.max(15, above * 0.45)
    }
    let c
    const sky = [150 + 60 * (1 - Math.max(0, sy)), 180 + 40 * (1 - Math.max(0, sy)), 225]
    if (!hit) c = sky
    else {
      const r = Math.hypot(...p), n = p.map(v => v / r)
      const step = texel, e = step / R
      const t1 = norm(cross(n, [0, 1, 0])), t2 = cross(n, t1)
      const h1 = Math.max(0, height(...norm(n.map((v, k) => v + e * t1[k])))), h2 = Math.max(0, height(...norm(n.map((v, k) => v + e * t2[k]))))
      const nrm = norm([0, 1, 2].map(k => n[k] - (h1 - hp) / step * t1[k] - (h2 - hp) / step * t2[k]))
      const slope = 1 - dot(nrm, n)
      let base = hp <= 0 ? [40, 70, 95] : hp > 4200 && slope < 0.03 ? [235, 238, 242] : slope > 0.01 ? [118, 108, 98] : hp < 1200 ? [88, 108, 64] : [126, 116, 90]
      const lit = hp <= 0 ? 0.8 : 0.28 + 0.95 * Math.max(0, dot(nrm, sun))
      const haze = 1 - Math.exp(-t / 260e3)
      c = base.map((v, k) => v * lit * (1 - haze) + sky[k] * haze)
    }
    for (let k = 0; k < 3; k++) px[(j * W + i) * 3 + k] = Math.max(0, Math.min(255, c[k]))
  }
  console.log(label, 'drawn')
  return px
}
mkdirSync(out, { recursive: true })
const a = draw(today, 'today'), b = draw(baked, 'baked')
const file = join(out, `${o.id.replace(/[^a-z0-9]+/gi, '-')}-view-${km}km.png`)
await sharp(Buffer.concat([a, b]), { raw: { width: W, height: 2 * H, channels: 3 } }).png().toFile(file)
console.log('wrote', file)
