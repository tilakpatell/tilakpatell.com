// What stands on the land: the assets lane's models (public/models/tatooine/,
// manifest.json; credited on the page by <ModelCredits where="tatooine">),
// placed from the seed and the baked classes so every player sees the same
// rocks in the same places. Pure.
//
// The files, named here as the credits test reads them:
//   /models/tatooine/sandcrawler.glb   /models/tatooine/vaporator.glb
//   /models/tatooine/espahouse.glb     /models/tatooine/boulder1.glb
//   /models/tatooine/boulder2.glb      /models/tatooine/honeycomb.glb
//   /models/tatooine/talus1.glb        /models/tatooine/talus2.glb
//   /models/tatooine/homestead.glb     /models/tatooine/courtyard.glb

import { hash2 } from './noise.js'

export const MODEL_BASE = '/models/tatooine/'

/** A model's file at a quality: the four cuts (ultra 300k, hq 120k, the plain 60k, lo 20k triangles). */
export const modelFile = (name, quality) => `${MODEL_BASE}${name}${{ ultra: '.ultra', high: '.hq', mid: '', low: '.lo' }[quality] ?? ''}.glb`

// The homestead on the pan, its courtyard beside it and vaporators round it
// (the owner's pictures 1 and 4); a sandcrawler out on the hardpan; a few
// Mos Espa houses at the hardpan's edge (picture 3).
export const SITES = Object.freeze([
  Object.freeze({ model: 'homestead', x: -520, z: 610, turn: 0.4 }),
  Object.freeze({ model: 'courtyard', x: -545, z: 640, turn: 0.4 }),
  Object.freeze({ model: 'sandcrawler', x: 1900, z: -2700, turn: 2.1 }),
  ...[
    [3550, 3150, 0.1],
    [3572, 3168, 1.7],
    [3540, 3190, 3.0],
    [3590, 3140, 4.4],
    [3605, 3185, 5.6],
  ].map(([x, z, turn]) => Object.freeze({ model: 'espahouse', x, z, turn })),
  ...[
    [-500, 580],
    [-560, 590],
    [-490, 655],
    [-600, 660],
    [-470, 610],
    [-610, 615],
  ].map(([x, z], i) => Object.freeze({ model: 'vaporator', x, z, turn: i * 1.1 })),
])

// Scattered by class: the share of a cell that must be the class, and how
// many to a 40 m cell at most.
export const SCATTER = Object.freeze([
  Object.freeze({ model: 'boulder1', on: 'softRock', share: 0.5, per: 0.5 }),
  Object.freeze({ model: 'boulder2', on: 'softRock', share: 0.6, per: 0.25 }),
  Object.freeze({ model: 'honeycomb', on: 'softRock', share: 0.7, per: 0.12 }),
  Object.freeze({ model: 'talus1', on: 'sandstone', share: 0.4, per: 0.35 }),
  Object.freeze({ model: 'talus2', on: 'sandstone', share: 0.4, per: 0.5 }),
])
export const CELL = 40

// Each group's own centre: where it moves to when the land names its site.
export const GROUPS = Object.freeze({
  homestead: Object.freeze({ models: ['homestead', 'courtyard', 'vaporator'], x: -530, z: 625 }),
  town: Object.freeze({ models: ['espahouse'], x: 3570, z: 3165 }),
})

/**
 * Every placement: { model, x, z, turn, scale }. `share(name, x, z)` is the
 * ground's class share; `bounds` the square to scatter in, half its side.
 * `sites` ({ homestead, town }: { x, z } in the land's frame, from the land
 * Houdini made) moves each group, keeping its own layout.
 */
export function placeProps(share, seed, bounds = 12288, sites = {}) {
  const groupOf = (model) => Object.entries(GROUPS).find(([, g]) => g.models.includes(model))?.[0]
  const out = SITES.map((s) => {
    const g = groupOf(s.model)
    const to = g && sites[g]
    return to ? { ...s, x: s.x + to.x - GROUPS[g].x, z: s.z + to.z - GROUPS[g].z, scale: 1 } : { ...s, scale: 1 }
  })
  const cells = Math.floor((2 * bounds) / CELL)
  for (let j = 0; j < cells; j++) {
    for (let i = 0; i < cells; i++) {
      for (let k = 0; k < SCATTER.length; k++) {
        const s = SCATTER[k]
        if (hash2(i, j, seed + 911 * (k + 1)) > s.per) continue
        const x = -bounds + (i + hash2(i, j, seed + 17 + k)) * CELL
        const z = -bounds + (j + hash2(i, j, seed + 29 + k)) * CELL
        if (share(s.on, x, z) < s.share) continue
        out.push({ model: s.model, x, z, turn: 2 * Math.PI * hash2(i, j, seed + 41 + k), scale: 0.7 + 0.6 * hash2(i, j, seed + 53 + k) })
      }
    }
  }
  return out
}
