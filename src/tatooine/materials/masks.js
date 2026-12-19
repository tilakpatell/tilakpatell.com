// The land's masks and the weathering lane's wear as the ground material
// reads them: packed four to a texture, on grids in the land's own frame (row
// 0 north, texel k centred on sample k), finer grids laid over coarser ones.
// TSL; mosaicUV's sum is pure arithmetic and tested in masks.test.js.

import * as THREE from 'three'
import { float, smoothstep, texture, vec2 } from 'three/tsl'

// The land export's packing (web-port's land_tiles.py MASKS) and the wear's (binding.mjs).
export const LAND_CHANNELS = Object.freeze({
  s0: ['rock', 'pavement', 'gravel', 'sand'],
  s1: ['silt', 'talus', 'ledge', 'varnish'],
  d: ['deposit', 'fresh', 'shelter', 'bed'],
})
export const WEAR_CHANNELS = Object.freeze(['dust', 'wearVarnish', 'streak', 'drift'])

/**
 * Where (x, z) of the stage frame falls on a grid: frame { x0, north1, step,
 * texels } (north1 the north edge; north = -z). Works on numbers and on TSL
 * nodes alike (`ops` the arithmetic), so the test holds the shader's sum.
 */
export function mosaicUV(frame, x, z) {
  const n = frame.texels
  if (typeof x === 'number') return [((x - frame.x0) / frame.step + 0.5) / n, ((frame.north1 + z) / frame.step + 0.5) / n]
  return vec2(x.sub(frame.x0).div(frame.step).add(0.5).div(n), z.add(frame.north1).div(frame.step).add(0.5).div(n))
}

/** 1 well inside the grid, easing to 0 over `feather` texels at its edge. */
export function insideGrid(uv, frame, feather = 8) {
  const e = feather / frame.texels
  const ax = smoothstep(0, e, uv.x).mul(smoothstep(0, e, uv.x.oneMinus()))
  const ay = smoothstep(0, e, uv.y).mul(smoothstep(0, e, uv.y.oneMinus()))
  return ax.mul(ay)
}

/**
 * Named mask nodes from packed textures on one grid: `textures` { key:
 * Texture }, `channels` { key: [four names] }, `frame`; at world (x, z).
 * Returns { masks: { name: float node }, inside }.
 */
export function gridMasks({ textures, channels, frame }, x, z) {
  const uv = mosaicUV(frame, x, z)
  const masks = {}
  for (const [key, names] of Object.entries(channels)) {
    const tex = textures[key]
    if (!tex) continue
    const v = texture(tex, uv)
    names.forEach((name, i) => {
      if (name) masks[name] = v['xyzw'[i]]
    })
  }
  return { masks, inside: insideGrid(uv, frame) }
}

/** Grids fine to coarse, each taking over from the next where it has the ground: one node a mask name. */
export function layeredMasks(grids) {
  const names = new Set(grids.flatMap((g) => Object.keys(g.masks)))
  const out = {}
  for (const name of names) {
    let v = float(0)
    for (let i = grids.length - 1; i >= 0; i--) {
      const g = grids[i]
      if (g.masks[name]) v = g.masks[name].mul(g.inside).add(v.mul(g.inside.oneMinus()))
    }
    out[name] = v
  }
  return out
}

/** A mask PNG loaded as data, row 0 at v = 0 (no flip), mipmapped. */
export async function loadMaskTexture(url) {
  const r = await fetch(url)
  if (!r.ok) throw new Error(`Tatooine's masks: ${url} ${r.status}`)
  const bitmap = await createImageBitmap(await r.blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none', imageOrientation: 'none' })
  const t = new THREE.Texture(bitmap)
  t.flipY = false
  t.colorSpace = THREE.NoColorSpace
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping
  t.minFilter = THREE.LinearMipmapLinearFilter
  t.magFilter = THREE.LinearFilter
  t.generateMipmaps = true
  t.needsUpdate = true
  return t
}
