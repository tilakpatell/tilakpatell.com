// The ecology's meshes, built in code: stratified sandstone, scrub, bone,
// vaporators and the town's small things. Rocks are one metre wide, centred,
// and ROCK_ASPECT tall; the standing things have their base at y = 0 and are
// in metres (the ribcage is one metre long). All are smooth-normalled.

import * as THREE from 'three'
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js'
import { hash2 } from '../land/noise.js'
import { ROCK_ASPECT } from './desertGeology.js'

const TAU = Math.PI * 2
const lerp = (a, b, t) => a + (b - a) * t
const ease = (t) => t * t * (3 - 2 * t)

function noise3(x, y, z, seed) {
  const ix = Math.floor(x), iy = Math.floor(y), iz = Math.floor(z)
  const u = ease(x - ix), v = ease(y - iy), w = ease(z - iz)
  const h = (dx, dy, dz) => hash2(ix + dx, iz + dz, seed + (iy + dy) * 7919)
  const face = (dy) => lerp(lerp(h(0, dy, 0), h(1, dy, 0), u), lerp(h(0, dy, 1), h(1, dy, 1), u), w)
  return lerp(face(0), face(1), v) * 2 - 1
}

const octaves = (p, freq, seed) =>
  noise3(p.x * freq, p.y * freq, p.z * freq, seed) * 0.62 +
  noise3(p.x * freq * 2.1, p.y * freq * 2.1, p.z * freq * 2.1, seed + 17) * 0.26 +
  noise3(p.x * freq * 4.3, p.y * freq * 4.3, p.z * freq * 4.3, seed + 31) * 0.12

// An icosphere welded into an indexed mesh, so its normals come out smooth.
function weldedSphere(detail) {
  const g = new THREE.IcosahedronGeometry(1, detail)
  g.deleteAttribute('normal')
  g.deleteAttribute('uv')
  const welded = mergeVertices(g)
  g.dispose()
  return welded
}

// Displace a welded sphere into a rock, bake cavity shade into its colours and
// fit it to one metre wide and `aspect` tall.
function sculptRock({ detail, seed, rough, cleave = 0, strata = 0, layers = 6, profile, aspect }) {
  const g = weldedSphere(detail)
  const pos = g.attributes.position
  const colors = new Float32Array(pos.count * 3)
  const p = new THREE.Vector3()
  const planes = Array.from({ length: cleave ? 6 : 0 }, (_, i) =>
    new THREE.Vector3(hash2(i, 1, seed) - 0.5, (hash2(i, 2, seed) - 0.5) * 0.7, hash2(i, 3, seed) - 0.5).normalize())
  for (let i = 0; i < pos.count; i++) {
    p.fromBufferAttribute(pos, i)
    const t = (p.y + 1) / 2
    const bump = octaves(p, 1.6, seed)
    let r = 1 + bump * rough
    // sedimentary beds: hard layers stand proud, soft ones cut back
    const bed = Math.sin(t * layers * TAU + noise3(p.x, p.y, p.z, seed + 5) * 1.4)
    r *= 1 + strata * Math.tanh(bed * 2.5)
    p.multiplyScalar(r)
    // cleavage faces: pull what lies past a plane most of the way back onto it
    for (let k = 0; k < planes.length; k++) {
      const over = p.dot(planes[k]) - (0.74 + 0.16 * hash2(k, 4, seed))
      if (over > 0) p.addScaledVector(planes[k], -over * cleave)
    }
    if (profile) {
      const w = profile(t)
      p.x *= w
      p.z *= w
    }
    pos.setXYZ(i, p.x, p.y, p.z)
    const shade = Math.min(1, Math.max(0.45, 0.82 + bump * 0.3 + bed * strata * 0.9 - (1 - t) * 0.18 + t * 0.1))
    colors.set([shade, shade * 0.97, shade * 0.93], i * 3)
  }
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3))
  g.computeBoundingBox()
  const size = g.boundingBox.getSize(new THREE.Vector3())
  const centre = g.boundingBox.getCenter(new THREE.Vector3())
  const wide = 1 / Math.max(size.x, size.z)
  g.translate(-centre.x, -centre.y, -centre.z)
  g.scale(wide, aspect / size.y, wide)
  g.computeVertexNormals()
  g.computeBoundingBox()
  g.computeBoundingSphere()
  return g
}

export const createStratifiedBoulderGeometry = (seed = 1) =>
  sculptRock({ detail: 3, seed, rough: 0.24, cleave: 0.8, strata: 0.07, layers: 4, aspect: ROCK_ASPECT.boulder })

export const createTalusScreeGeometry = (seed = 2) =>
  sculptRock({ detail: 2, seed, rough: 0.3, cleave: 0.92, strata: 0.04, layers: 3, aspect: ROCK_ASPECT.scree })

// A wind-cut pillar: broad foot, scoured waist, hard caprock over it.
const hoodooProfile = (t) => 1 - 0.46 * Math.exp(-(((t - 0.54) / 0.17) ** 2)) + 0.34 * Math.exp(-(((t - 0.8) / 0.07) ** 2)) + 0.22 * (1 - t)

export const createHoodooOutcropGeometry = (seed = 3) =>
  sculptRock({ detail: 6, seed, rough: 0.13, strata: 0.09, layers: 6, profile: hoodooProfile, aspect: ROCK_ASPECT.hoodoo })

export const createWadiCobbleGeometry = (seed = 4) =>
  sculptRock({ detail: 2, seed, rough: 0.09, aspect: ROCK_ASPECT.cobble })

// Give a part one flat vertex colour (and any extra per-vertex number), so
// parts of different make can be merged.
function paint(g, hex, extra = {}) {
  const c = new THREE.Color(hex)
  const n = g.attributes.position.count
  const colors = new Float32Array(n * 3)
  for (let i = 0; i < n; i++) colors.set([c.r, c.g, c.b], i * 3)
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3))
  for (const [name, value] of Object.entries(extra)) g.setAttribute(name, new THREE.BufferAttribute(new Float32Array(n).fill(value), 1))
  return g
}

function merge(parts) {
  const g = mergeGeometries(parts)
  for (const part of parts) part.dispose()
  g.computeBoundingBox()
  g.computeBoundingSphere()
  return g
}

const UP = new THREE.Vector3(0, 1, 0)

// a tapered round bar from a to b
function bar(a, b, r0, r1, hex, sides = 5, extra) {
  const dir = new THREE.Vector3().subVectors(b, a)
  const g = new THREE.CylinderGeometry(r1, r0, dir.length(), sides, 1)
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, dir.clone().normalize()))
  g.translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2)
  return paint(g, hex, extra)
}

const V = (x, y, z) => new THREE.Vector3(x, y, z)

export function createDesertScrubGeometry(seed = 5) {
  const parts = []
  for (let i = 0; i < 11; i++) {
    const a = (i / 11) * TAU + hash2(i, 1, seed)
    const lean = 0.2 + hash2(i, 2, seed) * 0.45
    const knee = V(Math.cos(a) * lean * 0.5, 0.25 + hash2(i, 3, seed) * 0.3, Math.sin(a) * lean * 0.5)
    const tip = V(Math.cos(a + 0.5) * lean, knee.y + 0.15 + hash2(i, 4, seed) * 0.35, Math.sin(a + 0.5) * lean)
    parts.push(bar(V(0, 0, 0), knee, 0.045, 0.022, 0x6b5136), bar(knee, tip, 0.022, 0.006, 0x8a7350))
    for (let k = 0; k < 2; k++) {
      const twig = V(
        knee.x + (hash2(i, 10 + k, seed) - 0.5) * 0.35,
        knee.y + hash2(i, 12 + k, seed) * 0.28,
        knee.z + (hash2(i, 14 + k, seed) - 0.5) * 0.35)
      parts.push(bar(knee.clone().lerp(tip, k * 0.4), twig, 0.012, 0.002, 0x9b8763, 3))
    }
  }
  return merge(parts)
}

export function createRibcageGeometry() {
  const BONE = 0xe6dcc4
  const spine = new THREE.CatmullRomCurve3([V(-0.5, 0.05, 0), V(-0.2, 0.2, 0.02), V(0.1, 0.22, 0), V(0.34, 0.14, -0.02), V(0.5, 0.04, 0)])
  const parts = [paint(new THREE.TubeGeometry(spine, 28, 0.016, 7), BONE)]
  for (let i = 0; i < 9; i++) {
    const t = 0.14 + i * 0.08
    const root = spine.getPointAt(t)
    const span = 0.07 + Math.sin((i / 8) * Math.PI) * 0.1
    for (const side of [-1, 1]) {
      const rib = new THREE.CatmullRomCurve3([
        root,
        V(root.x - 0.01, root.y + 0.015, side * span * 0.7),
        V(root.x - 0.025, root.y * 0.55, side * span),
        V(root.x - 0.035, -0.015, side * span * 0.78),
      ])
      parts.push(paint(new THREE.TubeGeometry(rib, 12, 0.008, 5), BONE))
    }
    parts.push(paint(new THREE.SphereGeometry(0.024, 7, 5).translate(root.x, root.y, root.z), BONE))
  }
  const skull = new THREE.SphereGeometry(0.075, 14, 10).scale(1.45, 0.75, 0.9).translate(0.55, 0.05, 0)
  parts.push(paint(skull, BONE))
  for (const side of [-1, 1]) parts.push(bar(V(0.56, 0.08, side * 0.05), V(0.48, 0.19, side * 0.13), 0.02, 0.003, 0xcdbf9e))
  return merge(parts)
}

export function createMoistureVaporatorGeometry() {
  const METAL = 0xb9ad98, DARK = 0x6f665a
  const parts = [
    paint(new THREE.CylinderGeometry(0.42, 0.55, 0.4, 12).translate(0, 0.2, 0), DARK),
    paint(new THREE.CylinderGeometry(0.16, 0.24, 3.4, 12).translate(0, 2.1, 0), METAL),
    paint(new THREE.CylinderGeometry(0.02, 0.05, 1.1, 8).translate(0, 4.35, 0), DARK),
  ]
  for (const [y, r] of [[1.35, 0.4], [2.75, 0.34], [3.6, 0.3]]) {
    parts.push(paint(new THREE.CylinderGeometry(r, r, 0.14, 16).translate(0, y, 0), METAL))
  }
  for (let i = 0; i < 12; i++) {
    // condenser vanes, standing off the mast between the two lower dishes
    const vane = new THREE.BoxGeometry(0.025, 1.05, 0.22).translate(0, 2.05, 0.27).rotateY((i / 12) * TAU)
    parts.push(paint(vane, i % 2 ? METAL : DARK))
  }
  for (let i = 0; i < 4; i++) {
    const fin = new THREE.BoxGeometry(0.035, 0.34, 0.5).translate(0, 3.2, 0.38).rotateY((i / 4) * TAU + 0.4)
    parts.push(paint(fin, DARK))
  }
  return merge(parts)
}

/** A stall: four poles and a sagging cloth. aWindPin is 0 at the poles. */
export function createMarketAwningGeometry() {
  const W = 3.6, D = 2.6, HIGH = 2.45
  const cloth = new THREE.PlaneGeometry(W, D, 16, 12)
  cloth.rotateX(-Math.PI / 2)
  const pos = cloth.attributes.position, uvs = cloth.attributes.uv
  const pin = new Float32Array(pos.count)
  const colors = new Float32Array(pos.count * 3)
  for (let i = 0; i < pos.count; i++) {
    const u = uvs.getX(i), v = uvs.getY(i)
    pin[i] = Math.min(1, Math.hypot(Math.min(u, 1 - u), Math.min(v, 1 - v)) / Math.SQRT1_2)
    pos.setY(i, HIGH - 0.3 * pin[i] + 0.12 * (v - 0.5))
    const stripe = Math.floor(u * 8) % 2 ? 0.78 : 1
    colors.set([stripe, stripe, stripe], i * 3)
  }
  cloth.computeVertexNormals()
  cloth.setAttribute('color', new THREE.BufferAttribute(colors, 3))
  cloth.setAttribute('aWindPin', new THREE.BufferAttribute(pin, 1))
  cloth.setAttribute('aCloth', new THREE.BufferAttribute(new Float32Array(pos.count).fill(1), 1))
  const parts = [cloth]
  for (const x of [-W / 2, W / 2]) {
    for (const z of [-D / 2, D / 2]) {
      // the v axis runs toward -z, so the -z edge is the higher one
      const top = HIGH + (z < 0 ? 0.06 : -0.06)
      parts.push(bar(V(x, 0, z), V(x, top, z), 0.07, 0.055, 0x7a5a3a, 8, { aWindPin: 0, aCloth: 0 }))
    }
  }
  return merge(parts)
}

export function createCargoCrateGeometry() {
  const body = new THREE.CylinderGeometry(0.45, 0.45, 0.9, 48, 1)
  const pos = body.attributes.position
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i)
    const flute = 1 - 0.07 * Math.max(0, Math.cos(Math.atan2(z, x) * 12))
    pos.setXYZ(i, x * flute, pos.getY(i), z * flute)
  }
  body.computeVertexNormals()
  body.translate(0, 0.45, 0)
  const parts = [paint(body, 0x9a8260)]
  for (const y of [0.05, 0.45, 0.88]) parts.push(paint(new THREE.TorusGeometry(0.46, 0.035, 6, 32).rotateX(Math.PI / 2).translate(0, y, 0), 0x57493a))
  return merge(parts)
}

/** An iron brazier: its bowl, the embers in it, and the heat rising over it. */
export function createBrazierGeometry() {
  const profile = [[0.06, 0.62], [0.22, 0.66], [0.36, 0.78], [0.42, 0.94], [0.37, 0.95], [0.3, 0.82], [0.02, 0.74]]
  const parts = [paint(new THREE.LatheGeometry(profile.map(([x, y]) => new THREE.Vector2(x, y)), 24), 0x2f2a26)]
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * TAU
    parts.push(bar(V(Math.cos(a) * 0.38, 0, Math.sin(a) * 0.38), V(Math.cos(a) * 0.14, 0.68, Math.sin(a) * 0.14), 0.035, 0.025, 0x2f2a26, 6))
  }
  const ember = weldedSphere(3)
  const pos = ember.attributes.position
  const p = new THREE.Vector3()
  for (let i = 0; i < pos.count; i++) {
    p.fromBufferAttribute(pos, i).multiplyScalar(1 + 0.3 * noise3(p.x * 4, p.y * 4, p.z * 4, 9))
    pos.setXYZ(i, p.x * 0.29, p.y * 0.08 + 0.85, p.z * 0.29)
  }
  ember.computeVertexNormals()
  const plume = new THREE.CylinderGeometry(0.5, 0.22, 1.9, 20, 8, true).translate(0, 1.85, 0)
  return { bowl: merge(parts), ember, plume }
}
