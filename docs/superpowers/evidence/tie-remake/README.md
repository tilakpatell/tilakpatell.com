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

The first pack failed the light half of the bar. Its maps were not chrome (metalness 0.13 to 0.26), but the author's roughness averaged 0.30. Under the galaxy's dark sky that mirrored black, so the hull and struts went near black on the shade side. The glass was matte black. `scripts/sketchfab-imperial.mjs --rough 0.45,0.9 --lamps` now remaps roughness to 0.45 + 0.45 × the author's, which averages 0.59 and keeps its wear and metalness. The glass becomes dark, smooth, non-metal glass (`painted` in `scripts/lib/imperial-hull.mjs`, tested). The file is still 117,033 triangles and 4.7 MB.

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

## 2026-12-14: the other five TIE classes, found first

The orchestrator agreed the order: found models first, each judged at its class gate under the galaxy's light, beside what it flies with. Meshy is used only where nothing found passes. `scripts/sketchfab-scout.mjs` was run for each class. `classes-found.jpg` shows the best of each, wide and close, under the galaxy's light.

| class | found, judged | verdict |
| --- | --- | --- |
| Advanced x1 | mariusaskvik ("Mimmus"), [Darth Vader's TIE Advanced x1](https://sketchfab.com/3d-models/darth-vaders-tie-advanced-x1-83654f360e1e4c72b716a2a60ed09031), CC BY 4.0, published 2021-05-29, made in Cinema 4D and Substance Painter (its page) | **accepted**, with the paint corrected |
| Advanced x1 | DanielAndersson's (126,891 faces) | accurate, but flat colour and no maps |
| Interceptor | DanielAndersson's (112,133 faces) | accurate, but flat colour and no maps |
| Interceptor | Stym's (60,080 faces, CC BY-NC-SA, maps to 4,096) | **out**: its textures are numbered DDS files (`Tex_0157_2.dds`), the mark of maps pulled from a game |
| Interceptor | SWU's | **out**: "Original Model: Kehlan", someone else's work re-uploaded |
| Interceptor | stefan.lengyel1's | **out**: a whole squadron in one file, no maps |
| Interceptor | blackpantherkali's | **out**: the red Royal Guard variant |
| Bomber, Defender | DanielAndersson's (88,130 and 89,276 faces) | accurate, but flat colour and no maps |
| Striker | Mannerberg's (45,616 faces) | **out**: too simple, no maps |

DanielAndersson's series is the films' shapes, modelled in detail. Each page links an ArtStation entry and a YouTube turnaround, so they are his own work. But each is flat colour with no maps. Close up, under the galaxy's light, they read as clean CG beside the weathered, mapped fighter. As they are, they fail the coherence half of the bar.

The fleet's CC0 painted-metal set (ambientCG PaintedMetal004, as grey) was tried on the Interceptor's own UVs. Those UVs are not laid out for a tiled surface, so it read as pebbles. It was dropped, and nothing of it is kept.

### The Advanced x1, accepted

The Advanced x1 has the films' flattened rear hull, the bent wings and the round window. Today's has a fighter's ball and pylons with bent wings. Its glTF archive holds three map sets (`front1`, `back2`, `wings`) of colour, normal and metal-roughness at 2,048, plus an emissive map on the front. Two faults were in the author's maps, not the viewer:

- **Bare metal:** metalness was 1.0 over the front, where the films have paint.
- **Pale paint:** base colour averaged 0.77 to 0.84, against the fighter's 0.47.

`scripts/sketchfab-imperial.mjs ... --rough 0.45,0.9 --metal 0.2 --grey 0.47` corrects both in the pack step. Roughness is remapped as for the fighter, metalness is multiplied by 0.2 (about the fighter's 0.13 to 0.26), and each colour map is scaled to a mean of 0.47, keeping its variation (`painted` in `scripts/lib/imperial-hull.mjs`, tested). `--lamps` is off for it: its emissive map is on the main front hull, which stays `hull`.

It is `public/models/imperial-hd/tie-advanced.glb`: 82,792 triangles, maps at the author's 2,048, 3.2 MB, 5.79 × 3.37 × 5.16 m in the fleet's frame. Its materials are `hull` (×2) and `solar`. `advanced-sheet.jpg` shows today's and the new one, lit, shade and close, under the galaxy's light. Its paint is matte, in the fighter's and the Star Destroyer's grey. Close by it is cleaner than the fighter, with less wear, but not plain.

Its credit goes in with the fleet lane's wiring: "Darth Vader's TIE Advanced x1" by Mimmus (https://sketchfab.com/mariusaskvik), CC-BY-4.0, https://sketchfab.com/3d-models/darth-vaders-tie-advanced-x1-83654f360e1e4c72b716a2a60ed09031. The archive's own `license.txt` gives the same.

### The Interceptor, Bomber, Defender and Striker: made from the found meshes

Nothing found passes for these four, so the next step is Meshy, at the floor `scripts/lib/meshy-spec.mjs` holds. Generating from pictures is what crumpled the fighter's wings. So the first try is `/retexture` on DanielAndersson's accurate Interceptor mesh instead (15 credits at 8K, Meshy's own UVs). Its style picture is the accepted fighter's close-up, so the paint matches the fleet. That is `node scripts/meshy-imperial.mjs retexture <name> <mesh.glb> <style.jpg>`, and the task is kept in `scripts/meshy-imperial-tasks.json`. `/retexture` takes only `meshy-7` (or `latest`) for 4K and 8K with PBR, so `retextureBody` now sends that as its `ai_model` (docs.meshy.ai, read 2026-12-14). The Bomber and Defender follow only if the Interceptor passes its gate.

## 2026-12-14: the Bomber, Interceptor and Defender, made from found meshes

The orchestrator put the Bomber first: today's on main is worse than what it replaced, fighter wings on two pods. Each of the three is DanielAndersson's accurate, untextured mesh (CC BY 4.0) retextured by Meshy for 15 credits at 8K. Its style picture is the accepted fighter's close-up, so the paint matches the fleet. The pack step then puts it right:

- **Roughness:** remapped as for the fighter (`--rough 0.45,0.9`).
- **Colour cast:** saturation cut to 15% (`--sat 0.15`, `painted` in `scripts/lib/imperial-hull.mjs`, tested). Meshy painted the wings olive, and the films' are black.
- **Glass:** given back from the source (`--glass-from <source.glb> --glass DarkWindow`, `glassFrom`, tested). The retexture returns the source mesh recentred and scaled into a unit box, all in one material. Each of its triangles is matched to the nearest source triangle, and those that were the source's `DarkWindow` become a `viewport` primitive, the fighter's see-through tinted glass. The count matches the source exactly: 94 on the Bomber, 216 on the Interceptor and Defender.

| | today's (main) | made | triangles | maps | file |
| --- | --- | --- | ---: | --- | ---: |
| Bomber | fighter wings on two pods, 35,936 triangles, two 512 | twin pods, bent solid wings | 87,309 | colour 4,096, normal and metal-roughness 2,048 | 3.4 MB |
| Interceptor | a fighter's ball with dagger wings, 29,500, two 512 | the films' Interceptor | 108,834 | the same | 4.3 MB |
| Defender | thin open-framed wings, 36,244, two 512 | three wings on their arms | 88,398 | the same | 4.5 MB |

Meshy echoed 15 credits for each (tasks in `scripts/meshy-imperial-tasks.json`). The pictures, all under the galaxy's light beside the Star Destroyer:

- **`bomber-sheet.jpg`:** lit, shade and close, today's on the left.
- **`interceptor-sheet.jpg`:** the same; the close-up shows the glass given back, with the modelled cockpit behind it.
- **`defender-sheet.jpg`:** lit and close.
- **`bomber-levels.jpg`:** High and Mid (the `.lo`) on top; today's Low and the new Low (the `.far`) below.

All three are plainly better than today's and accurate to the films. Their wear is heavier than the fighter's and the same across the three.

### Cheaper forms for Mid and Low

Low and Mid are the same ship made to run (the owner's rule), so every new hull, the fighter and Advanced x1 included, now has both cuts beside it:

- **`<name>.lo.glb`:** every map at 1,024 or less, by `scripts/lighter-cuts.mjs --only models/imperial-hd`. This lists them in `src/lib/three/lighterCuts.js`, and the shared loader swaps one in on Mid. Sizes: 1.4 to 3.4 MB, against 3.0 to 4.7 MB for the masters.
- **`<name>.far.glb`:** one vertex-coloured mesh with no maps, about 4,000 triangles and 30 kB, made by `scripts/galaxy-lod.mjs imperial-hd/<name>`. This is a new mode, the same as its `space/` one. It matches the form of the fleet's own `.far`, which Low draws close.

The fleet lane wires them. Until then nothing draws any of these files.

## 2026-12-14: the next three, the Lambda shuttle, the universe map's X-wing and the B-wing

The orchestrator asked for the next three rows of the space-first list: the worst-looking among the models a visitor meets early, with one pull request for all three.

- **The Lambda shuttle** (`galaxy/shuttle.glb`) has no maps. It also stands in for the Scimitar, Sentinel and Zeta, and flies in the universe map's battles.
- **The universe map's X-wing traffic** is the first ships a visitor sees, on 256 maps.
- **The B-wing** has no maps.

They meet the same bar as the TIEs: the galaxy's light, beside the Star Destroyer, wide and close; real glass where the model has it; a `.lo` and a `.far`; credits listed for the wiring. `three-gate.jpg` has one row per ship: today's wide, new wide, today's close, new close.

| ship | found, judged | verdict |
| --- | --- | --- |
| Lambda | KasraHomayoniAfshar's (CC BY, 188,722 triangles, 24 maps at 4,096; made for his own parody game, by his page) | **out**: scaled to the 20 m length, its wings span 28.8 m and its fin is 30 m tall, against the films' 16.6 and 21.8 (`tops.jpg` was the check) |
| Lambda | tegnemaskin's | flat colour, and "not totally canon" by its own page |
| Lambda | boittemike1's | CC BY-NC, smudged up close |
| Lambda | DanielAndersson's (CC BY, 35,416) | the films' proportions, 16.8 × 23.7 × 20.0 m. It is the mesh today's file already is, untextured. **Retextured** |
| X-wing | Heataker's (CC BY, 145,764 triangles, colour and metal-roughness at 1,024 to 2,048, painted in Blender, by its page) | **accepted**: the T-65 with Red Squadron's red stripes, crisp, where today's is blurred and orange-striped |
| X-wing | Nullifiedit's | blurred up close |
| B-wing | DrEgguin's (CC BY, 27,721 triangles, "as seen in Return of the Jedi") | accurate, but flat grey: **retextured** |

How each was made:

- **Lambda:** the first retexture took the style of a weathered Lambda picture. It came back dark, mottled grey, where the films' shuttle is near-white, and was not used (15 credits, kept in the task list as `shuttle-re-dark`). The second took a sentence of style instead, now allowed by `meshy-imperial.mjs retexture <name> <mesh> "<style text>"`: clean off-white paint, fine panel lines, light weathering. It passes. It packs at 35,213 triangles with its glass (`ReflectiveGlass`, 2,324 triangles) given back from the source, and is 16.81 × 23.66 × 20.02 m, today's frame. `shuttle-sheet.jpg` shows lit, shade and close; `shuttle-levels.jpg` shows High, Mid and Low.
- **B-wing:** a retexture styled from the accepted X-wing's close-up, so the Rebel ships match. It has 27,461 triangles, with its glass (`BW_transBlack`, 276 triangles) given back, at today's 5.32 m.
- **X-wing:** packed as found, its roughness remapped to matte. It has 145,764 triangles and 1.7 MB in today's unit box. Its canopy is painted into the colour map, with no glass of its own. At the range the universe map's traffic is seen, it reads as glass.

`scripts/sketchfab-imperial.mjs` now takes ships outside the TIE table (`--length <m> --node <top node> --out <dir under public/models>`). `scripts/galaxy-lod.mjs` makes the `.far` for any `models/<world>-hd/` file. The files are `public/models/galaxy-hd/{shuttle,bwing}` and `public/models/universe-hd/xwing-traffic`, each with its `.lo.glb` and `.far.glb`. Their credits go in with the wiring:

- "Star Wars: Lambda Shuttle" by DanielAndersson, https://sketchfab.com/3d-models/star-wars-lambda-shuttle-9d160e16845a4b518a2d30a7c716f20d
- "Star Wars; X-wing Fighter" by Heataker, https://sketchfab.com/3d-models/star-wars-x-wing-fighter-e6b85951f85940c1b26505eda7d73ef9
- "A/SF-01 B-wing starfighter" by DrEgguin, https://sketchfab.com/3d-models/asf-01-b-wing-starfighter-af8de96df4424197aad06e6e0d25e22e

All three are CC-BY-4.0. Spent: 45 credits (B-wing 15, Lambda 15 twice).
### Where the files went

The fleet lane's #2525 wires all five TIEs. It takes the masters from this lane's branch into `public/models/imperial/tie-<class>.glb`, makes their `.lo` and `.far` with its own `scripts/imperial-cuts.mjs`, credits them, and removes `public/models/imperial-hd/`. So the Bomber, Interceptor and Defender masters and the `imperial-hd` cuts above were taken out of this lane's pull request before it landed. Its scripts and this evidence stay.

### The three put in place

Every model under `public/models/` must be credited (`scripts/ai-e2e/assets/credits.test.mjs`), and only a file the site draws may be (`src/data/modelCredits.test.js`). So the three went in place of the files they replace, in the same frames, and not into folders of their own.

- **Lambda:** `public/models/galaxy/shuttle.glb`. Its credit stays DanielAndersson's: the mesh is his, retextured.
- **B-wing:** `public/models/galaxy/bwing.glb`. The credit moves from DanielAndersson's B-wing to DrEgguin's, whose mesh it now is.
- **X-wing traffic:** `public/models/universe/xwing-traffic.glb`. Its first credit is Heataker's, and it leaves `allow-uncredited.json`.

The Lambda and B-wing get their Low cut from `node scripts/galaxy-lod.mjs shuttle bwing` (`public/models/galaxy/lod/`, as every galaxy ship's is). All three get their Mid cut from `scripts/lighter-cuts.mjs` (`<name>.lo.glb`, in `src/lib/three/lighterCuts.js`). No code names their nodes, so nothing else changes.

The X-wing traffic is seen crossing at a distance. At 145,764 triangles its weight was mesh, not maps, so its Mid cut stayed at 1.6 MB. It was repacked at 50,042 triangles (`--tris 50000`). The master is now 1.0 MB and its `.lo` 0.9 MB, against today's 95 kB with 256 maps, and it still plainly beats today's close up (`three-gate.jpg`). The Lambda is 2.5 MB at High and 0.74 MB at Mid; the B-wing 1.1 MB and 0.49 MB.

### Before and after in the galaxy's own slots, High and Low

`lambda-bwing-high.webp` and `lambda-bwing-low.webp` are `scripts/galaxy-ships-shot.mjs` on `main` (its files and its `lighterCuts.js`) and on this branch, a row a ship: before close, after close, before far copy, after far copy. Software rendering (SwiftShader), so no timing is read from them. The Lambda keeps its frame and gains its panel lines; the B-wing is now DrEgguin's mesh, flown with its foils open as in the films' attack runs, where today's flies folded. The X-wing traffic's pair is `three-gate.jpg`. Making them, two tests caught what the move left behind: the B-wing's and the Lambda's collision hulls were remade from the new files (`scripts/bf2017-hulls.mjs --only bwing,shuttle`, both fit at 0.00 %), and the X-wing traffic and its Mid cut were given their baked occlusion (`scripts/bake-ao.mjs`, mean 0.514).
