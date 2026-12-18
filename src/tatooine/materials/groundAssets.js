// Everything the ground material reads, fetched from the surfaces export
// (web/surfaces/<version>/: the KTX2 sets and index.json, binding/ and wear/,
// scripts/tatooine/port/surfaces/): the land's sets as texture arrays, the
// binding's rock column and recipe, the wear's masks and colours.
//
//   loadGroundAssets({ renderer, base, quality, layers }) -> Promise<assets>
//
// `base` is the version's URL (http://localhost:5178/surfaces/v001 in
// development). The assets become groundMaterial's default.

import { NEAR, setGroundAssets } from './ground.js'
import { WEAR_CHANNELS, loadMaskTexture } from './masks.js'
import { LAND_LAYERS, recipeFrom } from './recipe.js'
import { columnTextures, ktx2For, loadLandArrays, setupTexture } from './textures.js'

const getJson = async (url) => {
  const r = await fetch(url)
  if (!r.ok) throw new Error(`Tatooine's surfaces: ${url} ${r.status}`)
  return r.json()
}
const getFloats = async (url) => {
  const r = await fetch(url)
  if (!r.ok) throw new Error(`Tatooine's surfaces: ${url} ${r.status}`)
  return new Float32Array(await r.arrayBuffer())
}

export async function loadGroundAssets({ renderer, base, quality = 'high', layers = LAND_LAYERS }) {
  base = base.replace(/\/+$/, '')
  const index = await getJson(`${base}/index.json`)
  const have = layers.filter((s) => index.sets?.[s])
  // Houdini's close-patch tiles for the ground near the eye (library.mjs) and Mos Eisley's street scans
  // (street_src.py) ride in the same three arrays as the land's sets: a fragment stage has 16 samplers on
  // many chips (WebGL 2 and WebGPU's default), and the ground shares them with the light's shadows
  const libs = quality === 'low' ? [] : NEAR.tiles.map((t) => t.set).filter((s) => index.sets?.[s])
  const streetJson = await getJson(`${base}/street/street.json`).catch(() => null)
  const wantScans = Object.keys(streetJson?.scans ?? {})
  const scans = wantScans.every((s) => index.sets?.[s]) ? wantScans : []
  const all = [...have, ...libs, ...scans]
  const [land, binding] = await Promise.all([
    loadLandArrays({ renderer, base, index, layers: all, quality }),
    getJson(`${base}/binding/binding.json`).catch(() => null),
  ])
  let column = null
  if (binding) {
    const [c, l] = await Promise.all([getFloats(`${base}/binding/column.bin`), getFloats(`${base}/binding/laminae.bin`)])
    const t = columnTextures(c, l)
    column = { datumM: binding.datumM, columnBottomM: binding.columnBottomM, columnCellM: binding.columnCellM, texels: t.texels, textures: t }
  }
  // the near tiles' layers are found by name in the land's arrays; each keeps its height range in metres
  const near = libs.length
    ? {
        textures: land.textures,
        layers: land.layers,
        stats: land.stats.map((s) => ({ ...s, minM: index.sets[s.set].height?.minM ?? -0.02, maxM: index.sets[s.set].height?.maxM ?? 0.02 })),
      }
    : null
  const street = scans.length
    ? {
        textures: land.textures,
        layers: scans,
        layerIndex: scans.map((s) => land.layers.indexOf(s)),
        stats: scans.map((s) => land.stats[land.layers.indexOf(s)]),
        json: streetJson,
        maskTexture: await loadMaskTexture(`${base}/${streetJson.grid.file}`),
      }
    : null
  const wearJson = await getJson(`${base}/wear/wear.json`).catch(() => null)
  // the binding's aerial scans for colour at tens of metres (macro.mjs)
  const macroJson = await getJson(`${base}/macro/macro.json`).catch(() => null)
  let macro = null
  if (macroJson) {
    const size = quality === 'low' ? '1k' : '2k'
    const texture = setupTexture(await ktx2For(renderer).loadAsync(`${base}/macro/${macroJson.files[size]}`), 'macro')
    macro = { texture, channels: macroJson.channels, third: macroJson.third, strength: macroJson.strength }
  }
  const assets = {
    quality,
    land,
    binding: column,
    macro,
    near,
    street,
    recipe: recipeFrom(binding),
    wear: wearJson?.suggest ? { dustColour: wearJson.suggest.dustColour, varnishMultiply: wearJson.suggest.varnishMultiply, streakMultiply: wearJson.suggest.streakMultiply } : {},
    wearGrids: wearJson?.grids ?? {},
    base,
  }
  setGroundAssets(assets)
  return assets
}

/** The wear's grids as gridMasks' input: { name: { textures: { w }, channels: { w: WEAR_CHANNELS }, frame } }. */
export async function loadWearGrids(base, grids) {
  const out = {}
  for (const [name, frame] of Object.entries(grids)) {
    out[name] = { textures: { w: await loadMaskTexture(`${base.replace(/\/+$/, '')}/wear/${name}.png`) }, channels: { w: WEAR_CHANNELS }, frame }
  }
  return out
}
