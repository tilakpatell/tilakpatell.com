// The Houdini world's ground on the page: the land export (web/land), its
// baked light (web/land-light), the planet past it (web/planet), dressed by
// site-materials' groundMaterial(ctx) with the land's masks and the wear.
// What world.js wires in (a few lines): add `mesh` to the root, call
// `update(camera)` each frame before the frame is drawn, and read the ground
// through `sample` / `heightAt`.
//
//   createPortGround({ renderer, quality }) → Promise<null | {
//     mesh, update(camera), heightAt(x, z), sample(x, z, out) → [h, nx, ny, nz],
//     prime(x, z) → Promise (the finest tiles under a point are in), stats, dispose() }>
//   null when the port has no land (the page then draws its baked land as before).

import { bytes, json, part, url } from '../port/source.js'
import { groundMaterial } from '../materials/ground.js'
import { loadGroundAssets } from '../materials/groundAssets.js'
import { LAND_CHANNELS, WEAR_CHANNELS, layeredMasks } from '../materials/masks.js'
import { min, normalize, smoothstep, uniformArray, vec3 } from 'three/tsl'
import { curveEye } from './curve.js'
import { decodePNG } from './png.js'
import { groundRelief, reliefDepths } from './relief.js'
import { gridMasksLoad, packedTexture } from './texelReads.js'
import { planetStream } from './planetStream.js'
import { PLANET_SETS } from './planetSurface.js'
import { primeDepth } from './planetView.js'
import { createTerrain } from './terrain.js'
import { createTileStore } from './tileStore.js'
import { landIndex, tileAt, tileKey } from './tiles.js'

// the relief march's steps by quality (Low draws the ground flat)
const RELIEF_STEPS = { ultra: 24, high: 16, mid: 8, low: 0 }

const has = (name) => part(name).then(() => true, () => false)

// a PNG's bytes as written (a canvas would premultiply the alpha the packing uses)
async function pngBytes(href) {
  const r = await fetch(href)
  return r.ok ? decodePNG(await r.arrayBuffer()) : null
}
const lightBytes = async (file) => (await pngBytes(await url('land-light', file)))?.data ?? null
const maskBytes = async (file) => (await pngBytes(await url('land', file)))?.data ?? null
async function packedPNG(href) {
  const p = await pngBytes(href)
  return p ? packedTexture(p.data, p.width, p.height) : null
}

export async function createPortGround({ renderer, quality = 'high' }) {
  if (!(await has('land'))) return null
  const landMan = await json('land', 'manifest.json')
  const index = landIndex(landMan)
  const [light, withPlanet, withSurfaces] = await Promise.all([part('land-light').catch(() => null), has('planet'), has('surfaces')])
  const lightMan = light?.for === (await part('land')).path ? await json('land-light', 'manifest.json').catch(() => null) : null
  const lit = new Set(lightMan?.land_id === landMan.id ? lightMan?.tiles : [])
  const planet = withPlanet ? await planetStream() : null
  const store = createTileStore({
    index,
    landBytes: (f) => bytes('land', f),
    lightBytes: async (file) => lit.has(file.slice(2, -4)) ? lightBytes(file) : null,
    maskBytes: landMan.mask_tiles ? maskBytes : async () => null,
    planet,
  })

  // the land's masks, as groundMaterial reads them: in its tiles (mask_tiles), else its mosaics (the near window's
  // 0.25 m over the mouth's 1 m over the region's 8 m); the wear's grids over either
  const maskTiles = landMan.mask_tiles ? { sets: landMan.mask_tiles.sets.map((k) => landMan.masks[k]) } : planet?.surfaces ? { sets: PLANET_SETS } : null
  const grids = []
  const mos = landMan.mask_tiles ? {} : landMan.mask_mosaics ?? {}
  for (const place of ['near', 'mouth', 'region']) {
    const m = mos[place]
    if (!m) continue
    const textures = {}
    await Promise.all(Object.keys(LAND_CHANNELS).map(async (k) => (textures[k] = await packedPNG(await url('land', `m/${place}_${k}.png`)).catch(() => null))))
    grids.push({ place, textures, channels: LAND_CHANNELS, frame: { x0: m.x0, north1: m.z1, step: m.step_m, texels: m.texels } })
  }
  let material = null
  if (withSurfaces) {
    const sbase = (await url('surfaces', '')).replace(/\/$/, '')
    const assets = await loadGroundAssets({ renderer, base: sbase, quality }).catch((e) => {
      console.warn('tatooine ground: surfaces', e.message)
      return null
    })
    for (const [name, frame] of Object.entries(assets?.wearGrids ?? {})) {
      const w = await packedPNG(`${sbase}/wear/${name}.png`).catch(() => null)
      if (w) grids.unshift({ textures: { w }, channels: { w: WEAR_CHANNELS }, frame })
    }
    const steps = RELIEF_STEPS[quality] ?? 16
    const relief = (ctx) =>
      steps
        ? groundRelief({
            normal: ctx.normalFlat,
            view: normalize(vec3(curveEye).sub(ctx.positionWorld)),
            distance: ctx.distance,
            depth: uniformArray(reliefDepths(assets.land.layers)),
            steps,
          })
        : undefined
    if (assets) material = (ctx) => groundMaterial({ ...ctx, ao: ctx.ao.mul(ctx.skyVisibility), relief: relief(ctx) }, assets)
  }
  const masks = {
    // by textureLoad: the material's sets need the stage's samplers
    nodes: (position, tiles) => {
      const layers = grids.map((grid) => {
        const layer = gridMasksLoad(grid, position.x, position.z)
        if (planet?.surfaces && grid.place === 'region') {
          const { x0, x1, z0, z1 } = index.window
          const east = min(position.x.sub(x0), position.x.negate().add(x1))
          const south = min(position.z.sub(z0), position.z.negate().add(z1))
          layer.inside = smoothstep(0, 600, min(east, south))
        }
        return layer
      })
      if (tiles) layers.push(tiles)
      return layeredMasks(layers)
    },
  }
  const terrain = createTerrain({ renderer, store, quality, masks, maskTiles, material })

  const sample = (x, z, out = [0, 0, 0, 0]) => {
    out[0] = terrain.heightAt(x, z)
    const n = terrain.normalAt(x, z)
    out[1] = n[0]; out[2] = n[1]; out[3] = n[2]
    return out
  }

  // the finest tiles under (x, z) in, and their way down from the root, before the first frame stands on them
  async function prime(x, z, height) {
    const depth = primeDepth(height, index.finest)
    for (let d = 0; d <= depth; d++) {
      const [i, j] = tileAt(d, x, z)
      const r = store.resolve(d, i, j)
      if (!r) continue
      const k = tileKey(r.d, r.i, r.j)
      if (store.tiles.has(k)) continue
      store.want(r.d, r.i, r.j, -1e12)
      store.pump()
      while (!store.tiles.has(k) && store.loading.size) await Promise.race([...store.loading.values()])
    }
  }

  function dispose() {
    planet?.dispose?.()
    terrain.dispose()
  }
  return { mesh: terrain.mesh, update: terrain.update, heightAt: terrain.heightAt, sample, prime, stats: terrain.stats, dispose }
}
