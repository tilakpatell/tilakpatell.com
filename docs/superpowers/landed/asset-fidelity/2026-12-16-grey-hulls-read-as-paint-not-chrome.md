# Grey hulls read as paint, not chrome

**Grey hulls read as paint, not chrome** (2026-12-16, `claude/pbr-metal-fix`). The maps that [three SHORT ships were given from their own colour](2026-12-15-three-short-ships-given-maps-baked-from-their-own-colour.md) made the Death Star and the Acclamator read as polished chrome. `scripts/lib/maps-from-colour.mjs`'s `classify` took every unsaturated texel that is not dark for bare metal (0.75 to 0.95), and a plated hull is mostly grey: the Death Star's hull and the Acclamator's `Mat_1` averaged metal 0.85, every texel over 0.5, and its `Mat_2` 0.77.

A grey texel is now grey paint (`metalRoughFromColour`). It is bare metal only where it is clearly brighter than the panel round it, at the function's own local-mean scale: worn through, or polished. Rebaked with `node scripts/ship-maps-bake.mjs` (each file's mesh and colour maps unchanged, byte for byte, as the script checks):

| File, material | Metal before | Metal now | Texels over 0.5 now | Roughness now |
| --- | --- | --- | --- | --- |
| `universe/death-star.hq.pbr.glb` and `.pbr.glb`, `Death_Star` | 0.85 | 0.08 | none | 0.60 |
| the same, `Death_Star_Dish` | 0.24 | 0.16 | 3% | 0.81 |
| `galaxy/acclamator.pbr.glb`, `Mat_1` | 0.85 | 0.08 | none | 0.60 |
| the same, `Mat_2` | 0.77 | 0.09 | 0.4% | 0.63 |

The freighter's file is unchanged: its maps are its own (`ScratchedMetal` and its colours, metal about 0.6 and roughness 1), which the bake keeps. Checked by `scripts/lib/maps-from-colour.test.mjs` (a grey plate is paint; one bright speck on it is metal). The Star Destroyer's hull, which the owner finds flat grey, is not this fault: its `Painted alloy` map averages metal 0.18, none over 0.5, roughness 0.71 (measured for the hull lane).
