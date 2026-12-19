// The surface sets' bookkeeping, pure: which size each quality loads, the
// layers' measured numbers from the export's index.json, and the mip chain of
// a compressed texture array put together from one texture a layer.

// The brief: 4K on Ultra and High, 2K on Mid, 1K on Low.
const QUALITY_SIZE = Object.freeze({ ultra: '4k', high: '4k', mid: '2k', low: '1k' })
export const qualitySize = (q) => QUALITY_SIZE[q] ?? '2k'

const FALLBACK = Object.freeze({ meanLinear: [0.3, 0.23, 0.16], meanLum: 0.24, ao: 1, roughness: 0.9, metalness: 0, height: { mean: 0.5, sd: 0.05 } })

/**
 * Per layer, in layer order: metres (the set's scanned width), the mean linear
 * colour and luminance, mean occlusion and roughness, the height's mean and
 * spread; a set the index lacks gets neutral numbers (and `missing`).
 */
export function layerStats(index, layers) {
  return layers.map((set) => {
    const row = index?.sets?.[set]
    const s = row?.stats ?? FALLBACK
    return {
      set,
      metres: row?.metres ?? 2,
      mean: s.meanLinear,
      meanLum: s.meanLum,
      ao: s.ao,
      roughness: s.roughness,
      heightMean: s.height?.mean ?? 0.5,
      heightSd: Math.max(0.005, s.height?.sd ?? 0.05),
      missing: !row,
    }
  })
}

/**
 * One mip chain for a texture array from each layer's own chain
 * ([layer][level] = { data, width, height }): level by level, the layers'
 * data one after another. Every layer must have the same size and levels.
 */
export function arrayMipmaps(chains) {
  const levels = chains[0].length
  for (const c of chains) {
    if (c.length !== levels) throw new Error(`texture array: a layer has ${c.length} levels, not ${levels}`)
  }
  const out = []
  for (let l = 0; l < levels; l++) {
    const { width, height } = chains[0][l]
    const bytes = chains.reduce((n, c) => {
      if (c[l].width !== width || c[l].height !== height) throw new Error(`texture array: level ${l} is ${c[l].width}x${c[l].height}, not ${width}x${height}`)
      return n + c[l].data.byteLength
    }, 0)
    const data = new Uint8Array(bytes)
    let at = 0
    for (const c of chains) {
      const d = c[l].data
      data.set(new Uint8Array(d.buffer, d.byteOffset, d.byteLength), at)
      at += d.byteLength
    }
    out.push({ data, width, height })
  }
  return out
}
