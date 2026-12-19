// The land's masks for the ground material: what lies where (rock, sand,
// gravel, pavement, silt, talus, ledges, varnish, washes, fresh scars,
// shelter, the rock bed), from the land export's mosaics (web-port's
// land_tiles.py: m/<place>_<set>.png, four masks a texture, the mouth at 1 m
// over the region at 8 m). The mouth's own wins inside its window, feathered
// over its last 32 m.
//
//   landMasks({ manifest, textures }) → { nodes(positionFlat) → { rock, sand, … } }
//     textures: { '<place>_<set>': Texture } already loaded (ImageBitmapLoader, premultiplyAlpha 'none')

import { LinearFilter, NoColorSpace } from 'three'
import { clamp, float, min, mix, texture, vec2 } from 'three/tsl'

const CH = ['x', 'y', 'z', 'w']

export function landMasks({ manifest, textures }) {
  const sets = manifest.masks // { s0: [names], s1: …, d: … }
  const mos = manifest.mask_mosaics // { mouth: { texels, step_m, x0, z1 }, region: … }
  for (const t of Object.values(textures)) {
    t.colorSpace = NoColorSpace
    t.minFilter = LinearFilter
    t.magFilter = LinearFilter
    t.flipY = false
    t.needsUpdate = true
  }
  const uvOf = (m, p) => {
    // the stage's z is south: chart north z1 is world z −z1
    const span = m.texels * m.step_m
    return vec2(p.x.sub(m.x0).div(span), p.z.add(m.z1).div(span))
  }
  function nodes(p) {
    const out = {}
    const mouth = mos.mouth && textures[`mouth_${Object.keys(sets)[0]}`] ? mos.mouth : null
    let w = float(0)
    if (mouth) {
      const span = mouth.texels * mouth.step_m
      const u = p.x.sub(mouth.x0), v = p.z.add(mouth.z1)
      w = clamp(min(min(u, float(span).sub(u)), min(v, float(span).sub(v))).div(32), 0, 1)
    }
    // the region's own masks fade out over its last 64 m: past it the ground is the planet's
    const R = mos.region
    let inRegion = float(0)
    if (R) {
      const span = R.texels * R.step_m
      const u = p.x.sub(R.x0), v = p.z.add(R.z1)
      inRegion = clamp(min(min(u, float(span).sub(u)), min(v, float(span).sub(v))).div(64), 0, 1)
    }
    for (const [set, names] of Object.entries(sets)) {
      const reg = textures[`region_${set}`] ? texture(textures[`region_${set}`], uvOf(mos.region, p)) : null
      const mth = mouth ? texture(textures[`mouth_${set}`], uvOf(mouth, p)) : null
      names.forEach((name, c) => {
        const r = reg ? reg[CH[c]].mul(inRegion) : float(0)
        out[name] = mth ? mix(r, mth[CH[c]], w) : r
      })
    }
    if (out.bed) out.bed = out.bed.mul(16)
    return out
  }
  return { nodes }
}
