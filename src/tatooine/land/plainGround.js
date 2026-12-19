// The ground's stand-in look until site-materials' groundMaterial(ctx) lands
// (src/tatooine/materials/ground.js): each mask's measured albedo, mixed by
// the masks, darkened where the rock is varnished, with the baked occlusion.
// Only so the land can be seen and judged; the real look is the materials
// lane's.

import { float, vec3 } from 'three/tsl'

// linear albedos (the surfaces lane's measured means, notes/pbr-audit.md's ranges)
const ALBEDO = {
  rock: [0.42, 0.3, 0.2],
  talus: [0.44, 0.33, 0.23],
  gravel: [0.38, 0.29, 0.21],
  sand: [0.5, 0.37, 0.24],
  silt: [0.55, 0.46, 0.36],
  pavement: [0.33, 0.25, 0.18],
  salt: [0.72, 0.69, 0.63],
}
const BASE = [0.47, 0.37, 0.27] // hardpan, where no mask speaks

export function plainGround(ctx) {
  const m = ctx.masks
  let sum = float(0)
  let col = vec3(0)
  for (const [name, a] of Object.entries(ALBEDO)) {
    if (!m[name]) continue
    sum = sum.add(m[name])
    col = col.add(vec3(...a).mul(m[name]))
  }
  const rest = float(1).sub(sum).max(0)
  col = col.add(vec3(...BASE).mul(rest)).div(sum.add(rest).max(1e-4))
  if (m.varnish) col = col.mul(vec3(1).sub(vec3(0.54, 0.61, 0.67).mul(m.varnish).mul(0.6)))
  return {
    colorNode: col,
    roughnessNode: float(0.92),
    metalnessNode: float(0),
  }
}
