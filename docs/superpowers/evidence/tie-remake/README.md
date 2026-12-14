# The Imperial TIE hulls made again in high definition

## 2026-12-14: the TIE fighter, first try, not accepted

The owner approved the six hulls at 240 credits (40 each) in the asset census lane's session. `scripts/meshy-imperial.mjs` makes each one through `scripts/lib/meshy-spec.mjs`: Multi-Image to 3D from four views of the hull it replaces (front, left, back and top, rendered from the Imperial fleet's `public/models/imperial/tie-fighter.glb` on #2442's branch), with a texture prompt for matte, painted, weathered metal. The settings sent were `ai_model: 'meshy-7.5'`, `should_remesh: false`, `geometry_resolution: '4k'`, `texture_model: 'meshy-7'`, `texture_resolution: '8k'` and `enable_pbr: true`. The task echoes `geometry_resolution: '4k'`, `texture_resolution: '8k'` and 40 credits consumed; it does not echo the model name. Task `01a27653-821a-752c-aff5-e1cf6831d10b`, in `scripts/meshy-imperial-tasks.json`.

| | before (#2442's) | after (raw) | after (packed) |
| --- | ---: | ---: | ---: |
| triangles | 29,564 | 3,311,118 | 149,998 |
| maps | colour 512 ×2 | colour 8,192, normal, metal-roughness | colour 8,192, normal 4,096, metal-roughness 4,096 |
| size | 6.77 × 7.81 × 6.18 m | | 7.05 × 8.09 × 6.18 m |
| file | 587 kB | 171.5 MB | 14.5 MB |

The pictures are the same pose and light, at 1280 × 720 from SwiftShader: `fighter-lit-before.jpg` and `meshy-fighter-lit-after.jpg`, `fighter-shade-before.jpg` and `meshy-fighter-shade-after.jpg`, the wireframes `fighter-wire-before.jpg` and `meshy-fighter-wire.jpg`, and all six in `meshy-fighter-sheet.jpg` (renamed `meshy-` when the Sketchfab fighter took the plain names).

**Not accepted.** The silhouette and the facing are right, and the cockpit ball, the pylons and the wing hubs carry more shape than before. Two things fail the model bar:

1. **Chrome where paint was asked for.** Meshy's own metal-roughness map averages 0.80 metalness and 0.32 roughness, so the whole hull reads as polished mirror, not matte painted metal. This is in the file Meshy returned, not in the viewer.
2. **Wavy wings.** The wing panels read as crumpled foil, not a flat grid of solar cells. The brief rejects wavy panels on a hard-surface ship.

The packed file is not committed, and the other five have not been made. The choice of how to go on is the owner's.

### The metal-roughness map corrected offline (free)

As a test at no cost, the packed fighter's metal-roughness map was remapped as painted metal: metalness × 0.12, roughness 0.5 + 0.4 × Meshy's, keeping its variation. `meshy-fighter-lit-painted.jpg` is the same pose as `meshy-fighter-lit-after.jpg`. The chrome is gone and the hull reads as painted. But the wings' colour map shows crumpled grey panels where a TIE's solar wings are black cells in a fine grid. A remap cannot fix that: it needs a retexture with a stricter prompt (15 credits at 8K) or the wing surface replaced in code. The hull #2442 has today still reads cleaner than either. Nothing more spent; the owner decides.

## 2026-12-14: the TIE fighter from Sketchfab, accepted at the fighter gate

The owner's bar for this lane, in their own words: "super high quality and good lighting and accurate", and "Things that look visually or artistically different or are inaccurate" are not used. So instead of retexturing the Meshy fighter, CC-BY and CC0 fighters on Sketchfab were searched (`scripts/sketchfab-scout.mjs`) and judged against the films' TIE and against the Imperial Star Destroyer the fleet already flies.

| author | verdict |
| --- | --- |
| Cristianolop, [TIE Fighter](https://sketchfab.com/3d-models/tie-fighter-722a39247ee84ed892bdc01e22bfbc36), CC BY 4.0 | **accepted**: the films' proportions, flat hexagonal wings with the solar-cell grid, painted not chrome, full PBR maps |
| nekiv | rejected: spiked wing edges the films' fighter does not have |
| Kasra | rejected: a crest on the ball and narrow wings |
| abner | rejected: no maps |

`scripts/sketchfab-imperial.mjs` reads the author's glTF archive (full-size maps, not the GLB download's 1,024), renames the materials to the fleet's names (Wings → `solar`, Cockpit and WingsSupport → `hull`, Glass → `viewport`), turns and sizes it with `scripts/lib/imperial-hull.mjs` to the frame #2442's fighter uses, and packs it with `webReady` at 300,000 triangles and 4,096 maps.

| | before (#2442's) | Meshy, rejected | Sketchfab, accepted |
| --- | ---: | ---: | ---: |
| triangles | 29,564 | 149,998 | 117,033 |
| maps | colour 512 ×2 | colour 8,192, normal, metal-roughness | colour, normal, metal-roughness, occlusion, 2,048 each (the author's size) |
| size | 6.77 × 7.81 × 6.18 m | 7.05 × 8.09 × 6.18 m | 6.05 × 7.08 × 6.18 m |
| file | 587 kB | 14.5 MB | 4.7 MB |

It is `public/models/imperial-hd/tie-fighter.glb`, credited in `public/games/credits.json` as `models/imperial-hd/tie-fighter`. The fleet lane wires it and makes its `.far` and `.lo` cuts; this lane does not.

The pictures, same pose and light as the Meshy ones: `fighter-lit-after.jpg`, `fighter-shade-after.jpg`, the wireframe `fighter-wire.jpg`, a close look at the cockpit and wing `fighter-close-before.jpg` and `fighter-close-after.jpg`, all of them in `fighter-sheet.jpg`, and `fleet-lineup.jpg` with the Star Destroyer, to judge that the two look like one fleet.

### The Venator: no candidate passes, today's stays

The same search for a Republic attack cruiser found three CC-BY candidates; none is used.

- ForkyForklift's (402k triangles), `ven-forky.jpg`: dark blue-grey where the films' hull is white and red; inaccurate.
- A308's (uid `5c2d88be90384395a2b4c23c7203e7d6`), `ven-a308.jpg`: accurate and coherent, but 2,048 maps on a 1.1 km hull read soft up close, no better than today's at the distance it is seen. Packed as a test (95,620 triangles, 3.7 MB), not committed.
- s28011's (uid `f779713062c143be9658369e19ea27d9`), `ven-s28-pair.jpg`: built from voxel blocks; a different art style.
