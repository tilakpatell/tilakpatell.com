// Everything the ground material reads, fetched from the surfaces export
// (web/surfaces/<version>/: the KTX2 sets and index.json, binding/ and wear/,
// scripts/tatooine/port/surfaces/): the land's sets as texture arrays, the
// binding's rock column and recipe, the wear's masks and colours.
//
//   loadGroundAssets({ renderer, base, quality, layers }) -> Promise<assets>
//
// `base` is the version's URL (http://localhost:5178/surfaces/v001 in
// development). The assets become groundMaterial's default.

import { setGroundAssets } from './ground.js'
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

export async function loadGroundAssets({ renderer, base, quality = 'high', layers = LAND_LAYERS, allSets = false, bootSize = '1k' }) {
  base = base.replace(/\/+$/, '')
  const index = await getJson(`${base}/index.json`)
  const have = layers.filter((s) => index.sets?.[s])
  const [land, binding] = await Promise.all([
    loadLandArrays({ renderer, base, index, layers: have, quality, allSets, bootSize }),
    getJson(`${base}/binding/binding.json`).catch(() => null),
  ])
  let column = null
  if (binding) {
    const [c, l] = await Promise.all([getFloats(`${base}/binding/column.bin`), getFloats(`${base}/binding/laminae.bin`)])
    const t = columnTextures(c, l)
    column = { datumM: binding.datumM, columnBottomM: binding.columnBottomM, columnCellM: binding.columnCellM, texels: t.texels, textures: t }
  }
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
