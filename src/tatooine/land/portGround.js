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

import { base, bytes, configure, json, part, url } from '../port/source.js'
import { portBase } from '../sky/nodeLight.js'
import { CUTOUT_RANGE_M, rasterizeTerrainCutouts } from '../interiors/cutoutMask.js'
import { loadInteriorSites, loadPortalMetadata, stageTerrainCutouts } from '../interiors/sites.js'
import { groundMaterial } from '../materials/ground.js'
import { loadGroundAssets } from '../materials/groundAssets.js'
import { LAND_CHANNELS, WEAR_CHANNELS, layeredMasks } from '../materials/masks.js'
import { min, normalize, smoothstep, uniformArray, vec3 } from 'three/tsl'
import { curveEye } from './curve.js'
import { decodePNG } from './png.js'
import { groundRelief, reliefDepths } from './relief.js'
import { gridMasksLoad, packedTexture } from './texelReads.js'
import { planetStream } from './planetStream.js'
import { MASK_SAMPLES, PLANET_SETS } from './planetSurface.js'
import { primeDepth } from './planetView.js'
import { createTerrain } from './terrain.js'
import { createTileStore } from './tileStore.js'
import { landIndex, tileAt, tileKey } from './tiles.js'

// the relief march's steps by quality (Ultra maxed at 32 steep POM + 4-tap binary refine)
const RELIEF_STEPS = { ultra: 32, high: 16, mid: 8, low: 0 }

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
  const currentBase = base()
  if (currentBase === (import.meta.env?.VITE_TATOOINE_PORT ?? 'http://localhost:5178').replace(/\/+$/, '')) {
    const nextBase = portBase()
    if (nextBase !== currentBase) configure({ base: nextBase })
  }
  if (!(await has('land'))) return null
  const interiorPort = url('interiors', '').then(async (baseUrl) => ({
    baseUrl, metadata: await loadPortalMetadata({ baseUrl }),
  })).catch(() => null)
  const landMan = await json('land', 'manifest.json')
  const index = landIndex(landMan)
  const [light, withPlanet, withSurfaces] = await Promise.all([part('land-light').catch(() => null), has('planet'), has('surfaces')])
  const lightMan = light?.for === (await part('land')).path ? await json('land-light', 'manifest.json').catch(() => null) : null
  const lit = new Set(lightMan?.land_id === landMan.id ? lightMan?.tiles : [])
  const planet = withPlanet ? await planetStream({ renderer, quality }) : null
  const store = createTileStore({
    index,
    landBytes: (f) => bytes('land', f),
    lightBytes: async (file) => lit.has(file.slice(2, -4)) ? lightBytes(file) : null,
    maskBytes: landMan.mask_tiles ? maskBytes : async () => null,
    planet,
    feather: 2400,
  })

  // the land's masks, as groundMaterial reads them: in its tiles (mask_tiles), else its mosaics (the near window's
  // 0.25 m over the mouth's 1 m over the region's 8 m); the wear's grids over either.
  // Packed v003/v4 planet tiles also carry per-tile wear and wind planes (v003Surface.js), appended as sets 4 and 5.
  const V003_EXTRA_SETS = [
    ['dust', 'streak', 'drift', 'wearVarnish'],
    ['windEast', 'windNorth', null, null],
  ]
  const maskTiles = landMan.mask_tiles
    ? { sets: landMan.mask_tiles.sets.map((k) => landMan.masks[k]) }
    : planet?.surfaces
      ? { sets: planet.packed ? [...PLANET_SETS, ...V003_EXTRA_SETS] : PLANET_SETS }
      : null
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
  let land = null
  if (withSurfaces) {
    const sbase = (await url('surfaces', '')).replace(/\/$/, '')
    const ultraFullArrays = Boolean(renderer?.backend?.isWebGPUBackend && quality === 'ultra')
    const assets = await loadGroundAssets({
      renderer,
      base: sbase,
      quality,
      allSets: ultraFullArrays,
      bootSize: ultraFullArrays ? '2k' : '1k',
    }).catch((e) => {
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
    if (assets) {
      land = assets.land
      const sampled = { ...assets, land: { ...land, textures: land.sampleTextures } }
      material = (ctx) => groundMaterial({ ...ctx, ao: ctx.ao.mul(ctx.skyVisibility), relief: relief(ctx) }, sampled)
    }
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
          layer.inside = smoothstep(0, 2400, min(east, south))
        }
        return layer
      })
      if (tiles) layers.push(tiles)
      return layeredMasks(layers)
    },
  }
  const interiors = await interiorPort
  // Keep terrain cutout fragment-discard disabled for a site until its walkable interior GLB is mounted
  // (avoids punching an empty nadir-sky void when running terrain-only without interior geometry).
  const mountedInteriors = new Set()
  const cutoutMask = Object.entries(interiors?.metadata.sites ?? {}).flatMap(([siteId, site]) => {
    const mask = rasterizeTerrainCutouts(stageTerrainCutouts(site))
    if (!mask) return []
    mask.siteId = siteId
    mask.enabled.value = 0
    return [mask]
  })
  const setInteriorMounted = (siteId, mounted = true) => {
    if (mounted) mountedInteriors.add(siteId)
    else mountedInteriors.delete(siteId)
  }
  const terrain = createTerrain({ renderer, store, quality, masks, maskTiles, material, cutoutMask, v003: planet?.cache })
  let nextPromotion = 0

  function biomeAreas(x, y, z) {
    const ground = terrain.heightAt(x, z)
    const vertical = Number.isFinite(ground) ? Math.abs(ground - y) : Math.abs(y)
    if (vertical > 5000) return []
    for (let d = Math.max(index.finest, 10); d >= 0; d--) {
      const [column, row] = tileAt(d, x, z)
      const tile = store.get(d, column, row)
      if (!tile?.categories) continue
      const { rect, categories } = tile
      const m = MASK_SAMPLES - 1
      const s = Math.min(m, Math.max(0, Math.round((x - rect.x0) / (2 * rect.step))))
      const t = Math.min(m, Math.max(0, Math.round((z - rect.z0) / (2 * rect.step))))
      const areaId = categories[t * MASK_SAMPLES + s] >> 4
      if (areaId) return [{ areaId, distanceM: vertical }]
    }
    return []
  }

  function update(camera) {
    const { x, y, z } = camera.position
    for (const mask of cutoutMask) {
      if (!mountedInteriors.has(mask.siteId)) {
        mask.enabled.value = 0
        continue
      }
      const [x0, x1, z0, z1] = mask.bounds
      mask.enabled.value = Number(Math.hypot(Math.max(x0 - x, x - x1, 0), Math.max(z0 - z, z - z1, 0)) <= CUTOUT_RANGE_M)
    }
    terrain.update(camera)
    if (land && performance.now() >= nextPromotion) {
      nextPromotion = performance.now() + 200
      land.streamActiveBiomeMips(planet?.packed ? biomeAreas(x, y, z) : [{ areaId: 1, distanceM: Math.abs(y - (terrain.heightAt(x, z) || 0)) }])
      terrain.stats.ktx2 = land.telemetry
    }
  }

  const loadInteriors = (only, signal) => interiors ? loadInteriorSites({ ...interiors, only, signal }) : Promise.resolve([])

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
    land?.dispose()
    for (const mask of cutoutMask) mask.map.dispose()
    terrain.dispose()
  }
  return { mesh: terrain.mesh, update, heightAt: terrain.heightAt, sample, prime, stats: terrain.stats, loadInteriors, setInteriorMounted, dispose }
}
