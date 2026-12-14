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

### The gate under the galaxy's light, and the paint put right

The orchestrator's gate: the fighter under the light it flies in, beside the ship it flies with, lit side and shade side, on High and on Low, and a wireframe. A viewer was given the galaxy flight's light from `src/components/galaxy/scene.js`: one white key at 2.2, ambient `#9fb0d8` at 0.32, its `systemEnvironment` for reflections, and Neutral tone mapping. It put the fighter close, with today's Star Destroyer behind it at true scale. `gate-sheet.jpg` shows today's fighter on the left and the new one on the right. Its rows are: lit, shade, close lit (`g-close-before.jpg`, `g-close-after.jpg`), close shade (`g-close-shade-*.jpg`), and Low beside the wireframe.

The first pack failed the light half of the bar. Its maps were not chrome (metalness 0.13 to 0.26), but the author's roughness averaged 0.30. Under the galaxy's dark sky that mirrored black, so the hull and struts went near black on the shade side. The glass was matte black. `scripts/sketchfab-imperial.mjs --rough 0.45,0.9` now remaps roughness to 0.45 + 0.45 × the author's, which averages 0.59 and keeps its wear and metalness. The glass becomes dark, smooth, non-metal glass (`painted` in `scripts/lib/imperial-hull.mjs`, tested). The file is still 117,033 triangles and 4.7 MB.

**After the correction:**

- **Close by, lit and shade:** plainly better than today's, with panel lines, hatches, wear and real paint, and the same grey as the Star Destroyer.
- **At range:** about even. The struts stay dark in shade, as the films' do.
- **One loss:** today's fighter shows a lit cockpit interior behind clear glass. The new glass is dark, with no interior.
- **Low:** Low and Mid draw `tie-fighter.far.glb`, so the Low picture is today's until the fleet lane makes a `.far` and a `.lo` from this mesh.

### The glass, the lamps, and the triangle count

The orchestrator and the fleet lane looked at the corrected pack, and three more things are now put right in the pack step:

- **The glass** was opaque, so the cockpit read as a hole. It is now a dark, smooth, see-through pane at 0.6 alpha and 0.05 roughness. It reflects the sky and shows the frame's inner edge and a dim interior behind it (`g-close-after.jpg`, `g-close-shade-after.jpg`). Today's lit interior was not carried over.
- **The second `hull` material** carries the author's own emissive map, so it is now named `lamps`. The fleet's fill, which lights every `hull` from its colour map, would otherwise overwrite it.
- **Two stray materials** with no colour map are now named `trim`.

The file has 117,033 triangles of unique mesh. Its wings and pylons are instanced, so it draws 174,821. Both are within the 100,000 ship-in-space target counted as unique mesh, but the fleet's budget counts what is drawn.

### Provenance, and where its credit goes

Cristianolop's [Tie Fighter](https://sketchfab.com/3d-models/tie-fighter-722a39247ee84ed892bdc01e22bfbc36) was published on Sketchfab on 2022-07-23. On 2026-12-14 its page licence read "CC Attribution: Author must be credited. Commercial use is allowed." (http://creativecommons.org/licenses/by/4.0/). It is tagged `tiefighter`, `movies`, `scifi`, `starwars` and `spaceship`, and it names no game, so it is taken as the author's own work. The archive is an FBX export (`tieFighter.fbx`) with the author's own material names, `Wings`, `Cockpit`, `WingsSupport` and `Glass`; no game file names or game packaging. Its maps are the author's own 2,048. Nothing was upscaled or invented; only roughness was remapped, as above.

`src/data/modelCredits.test.js` credits only a file the site's code draws. So the credit goes into `src/data/modelCredits.json` and `CREDITS.md` with the fleet lane's wiring pull request, the one that draws it:
`"imperial-hd-tie-fighter": { "title": "Tie Fighter", "author": "Cristianolop", "authorUrl": "https://sketchfab.com/Cristianolop", "license": "CC-BY-4.0", "licenseUrl": "http://creativecommons.org/licenses/by/4.0/", "source": "https://sketchfab.com/3d-models/tie-fighter-722a39247ee84ed892bdc01e22bfbc36", "where": "galaxy", "as": "the TIE fighters", "file": "<its path once wired>" }`.
