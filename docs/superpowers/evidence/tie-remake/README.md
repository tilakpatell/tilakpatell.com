# The Imperial TIE hulls made again with Meshy

## 2026-12-14: the TIE fighter, first try, not accepted

The owner approved the six hulls at 240 credits (40 each) in the asset census lane's session. `scripts/meshy-imperial.mjs` makes each one through `scripts/lib/meshy-spec.mjs`: Multi-Image to 3D from four views of the hull it replaces (front, left, back and top, rendered from the Imperial fleet's `public/models/imperial/tie-fighter.glb` on #2442's branch), with a texture prompt for matte, painted, weathered metal. The settings sent were `ai_model: 'meshy-7.5'`, `should_remesh: false`, `geometry_resolution: '4k'`, `texture_model: 'meshy-7'`, `texture_resolution: '8k'` and `enable_pbr: true`. The task echoes `geometry_resolution: '4k'`, `texture_resolution: '8k'` and 40 credits consumed; it does not echo the model name. Task `01a27653-821a-752c-aff5-e1cf6831d10b`, in `scripts/meshy-imperial-tasks.json`.

| | before (#2442's) | after (raw) | after (packed) |
| --- | ---: | ---: | ---: |
| triangles | 29,564 | 3,311,118 | 149,998 |
| maps | colour 512 ×2 | colour 8,192, normal, metal-roughness | colour 8,192, normal 4,096, metal-roughness 4,096 |
| size | 6.77 × 7.81 × 6.18 m | | 7.05 × 8.09 × 6.18 m |
| file | 587 kB | 171.5 MB | 14.5 MB |

The pictures are the same pose and light, at 1280 × 720 from SwiftShader: `fighter-lit-before.jpg` and `fighter-lit-after.jpg`, `fighter-shade-before.jpg` and `fighter-shade-after.jpg`, the wireframes `fighter-wire-before.jpg` and `fighter-wire.jpg`, and all six in `fighter-sheet.jpg`.

**Not accepted.** The silhouette and the facing are right, and the cockpit ball, the pylons and the wing hubs carry more shape than before. Two things fail the model bar:

1. **Chrome where paint was asked for.** Meshy's own metal-roughness map averages 0.80 metalness and 0.32 roughness, so the whole hull reads as polished mirror, not matte painted metal. This is in the file Meshy returned, not in the viewer.
2. **Wavy wings.** The wing panels read as crumpled foil, not a flat grid of solar cells. The brief rejects wavy panels on a hard-surface ship.

The packed file is not committed, and the other five have not been made. The choice of how to go on is the owner's.
