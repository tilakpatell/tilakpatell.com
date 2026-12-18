// The scanned surfaces loaded onto the GPU: each map (colour, normal, ARM,
// height) one WebGL2 texture array, a layer per set, so the ground reads
// every class's scan through four samplers. The WebP files are decoded off
// the main thread (createImageBitmap) and kept at full size on Ultra: the
// owner's call, WebP over KTX2 for the finer picture (#3001, 7776591817).

import * as THREE from 'three'
import { MAPS, SURFACE_PX, surfaceFile, linear } from './surfaces.js'

// The salt crust's scan repeats every 1.5 m; the pan's polygons are 1–3 m across.
const SCALE = Object.freeze({ saltcrust: 5, saltmargin: 3 })

async function pixels(url, px) {
  const r = await fetch(url)
  if (!r.ok) throw new Error(`Tatooine's ground: ${url} ${r.status}`)
  const bitmap = await createImageBitmap(await r.blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none', resizeWidth: px, resizeHeight: px })
  const canvas = new OffscreenCanvas(px, px)
  const g = canvas.getContext('2d', { willReadFrequently: true })
  g.drawImage(bitmap, 0, 0)
  bitmap.close?.()
  return g.getImageData(0, 0, px, px).data
}

/**
 * Load `layers` (set names) from `base` at the quality's size. Resolves to
 * { textures: { color, normal, arm, height }, metres: [per layer], mean: [per
 * layer, linear rgb], occlusion: [per layer, mean AO] }, or rejects if a file cannot be had.
 */
export async function loadSurfaces(base, layers, quality = 'high') {
  const px = SURFACE_PX[quality] ?? 2048
  const index = await (await fetch(`${base}index.json`)).json()
  const textures = {}
  const mean = layers.map(() => [0, 0, 0])
  const occlusion = layers.map(() => 1) // each scan's mean ambient occlusion (ARM's red)
  // a map the bucket holds (index.json's url: the 4K maps) is asked there first,
  // then the site's copy, then for 4K the site's 2K, drawn up to the size (git
  // keeps no 4K map, scripts/tatooine/remote.mjs)
  const urlsOf = (set, map) => {
    const file = surfaceFile(set, map, px)
    const url = index[set]?.files?.find((f) => f.file === file)?.url
    return [...new Set([url, base + file, px > 2048 ? base + surfaceFile(set, map, 2048) : null].filter(Boolean))]
  }
  const pixelsAny = ([first, ...rest]) => pixels(first, px).catch((e) => (rest.length ? pixelsAny(rest) : Promise.reject(e)))
  for (const map of MAPS) {
    const data = new Uint8Array(px * px * 4 * layers.length)
    await Promise.all(
      layers.map(async (set, i) => {
        const p = await pixelsAny(urlsOf(set, map))
        data.set(p, i * px * px * 4)
        if (map === 'color') {
          // the scan's mean colour, linear, from every 64th texel
          let r = 0, g = 0, b = 0, n = 0
          for (let k = 0; k < p.length; k += 4 * 64) (r += linear(p[k])), (g += linear(p[k + 1])), (b += linear(p[k + 2])), n++
          mean[i] = [r / n, g / n, b / n]
        }
        if (map === 'arm') {
          let a = 0, n = 0
          for (let k = 0; k < p.length; k += 4 * 64) (a += p[k] / 255), n++
          occlusion[i] = a / n
        }
      }),
    )
    const t = new THREE.DataArrayTexture(data, px, px, layers.length)
    t.format = THREE.RGBAFormat
    t.type = THREE.UnsignedByteType
    t.wrapS = t.wrapT = THREE.RepeatWrapping
    t.minFilter = THREE.LinearMipmapLinearFilter
    t.magFilter = THREE.LinearFilter
    t.generateMipmaps = true
    t.anisotropy = 16
    // colour is sRGB, the GPU converts it; the others are data
    t.colorSpace = map === 'color' ? THREE.SRGBColorSpace : THREE.NoColorSpace
    t.needsUpdate = true
    textures[map] = t
  }
  const metres = layers.map((set) => (index[set]?.metres ?? 2) * (SCALE[set] ?? 1))
  return { textures, metres, mean, occlusion, layers }
}
