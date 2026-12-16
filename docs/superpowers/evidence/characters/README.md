# Characters: the census and what each fix measured

The Characters lane (16 December 2026): every figure a player sees or plays, its model, materials, skeleton, weights and clips. This folder holds what was measured; the titled sheets (each figure front, side, back, face, hand, walk, run and action; old and new for a fix) are on the branch `claude/pictures-characters` under `pictures/characters/`, never merged, with the census's own scripts beside them in `pictures/characters/tools/`.

## The census of 16 December 2026

[`2026-12-16-census.md`](2026-12-16-census.md): all 356 rigged models committed under `public/`, worst first, the playable ones at the top; [`2026-12-16-census-game.md`](2026-12-16-census-game.md): the 77 game bodies the cast table loads from the bucket (every one with the game's colour, normal, roughness-metal and occlusion maps). The game's own cycles that do not loop: Luke's walk 5.9° (his four skins), the three astromechs' walk and run 15° at the head, Dooku's run 16° at his weapon bone (three skins), the profogg's and the pillio shrimp's walk 25°; and the B2's idle, 178° at the right hand (a menu clip standing in for its idle: left alone, as easing half a turn would spin the hand). Drawn in headless Chromium on SwiftShader (software drawing, not a GPU frame), a 1.80 m pole beside each.

A game body's walk and run are drawn from the humanoid pack and its own; the site lays its stance pack over them (`node scripts/hero-clips.mjs` lists which: Han's `stance-u-han`, the soldiers' `stance-u`), so Han's and the soldiers' sheets show the humanoid's rifle walk where the site plays their stance's. What was measured, by file: triangles, the largest map in each material layer (colour, normal, roughness-and-metal, occlusion, emissive), the skeleton's joints and whether it has fingers, the clips in the file or beside it (`<name>-idle.glb`, `-walk`, `-run`), the height at its idle, the hands' height and span at rest (a T-pose), and each looping clip's seam (the worst bone turn between its first and last frame).

| fault | files of 356 |
| --- | --- |
| no normal map | 292 |
| no roughness or metal map | 305 |
| colour map under 1,024 px | 56 |
| no finger bones (a Meshy hand closes on a grip by a morph instead: `src/lib/three/grip.js`) | 281 |
| under 8,000 triangles | 47 |
| a cycle that does not loop (over 3°) | 16: the Invincible cast's walk 17° and run 12 to 15° at the knee (11 files), the bantha's walk 21°, the Ithorian's walk 7.5°, the Hulk's run 12.5°, two pilots' runs 3.1° |
| T-pose at rest | 3 (`deathstar/obiwan`, `crew/battledroid`, `crew/rodian`; each is moved by the shared library, so the rest pose is seen only before its first clip) |
| height out of its kind | the farm animals' files at 4 to 7 m and Cybertron's and the rancor's, scaled by their scenes; `universe/peoples/serpent` 0.12 m |

### The playable

| figure | body | maps | skeleton | its clips | faults |
| --- | --- | --- | --- | --- | --- |
| Vader | the 2017 game's (`bf2017/crew/vader`, bucket) | colour, normal, roughness-metal, occlusion: 1,024 (`crew`), 2,048 (`ultra`) | the game's, 250 joints with fingers | his own 45: idle, walk, run, sprint, turns, blocks, the saber's light, heavy and aerial strokes, choke, rage, throw, dodges, hits, die, jump | none by the measures; his seams 1° or less |
| Luke | the game's | the same | 254 joints | his own 46 | his walk parted 5.9° at the right knee: closed at load |
| Han | the game's | the same | 248 | the humanoid's and `stance-u-han` (his pistol stance); his own pack holds only `die` | no hero set of his own |
| Chewie | the game's | the same | 249 | the humanoid's and `stance-u`, his own melee and slam | — |
| the officer (Piett's deck) | the game's (`officer`, 2,048 maps) | the same | 248 | the humanoid's and `stance-u` | no set of his own |
| Rick, Morty | Meshy's (`games/meshy/rick`, `morty`) | one 2,048 colour map | Meshy's 24, no fingers | idle, walk, run, sit of their own; the shared library | no normal, roughness or metal map (their fingers close round a gun by a morph, `src/lib/three/grip.js`: no bones needed) |
| Walt, Jesse | Meshy's (`albuquerque/walt`, `jesse`) | one 2,048 colour map | Meshy's 24, no fingers | none in the file: the shared library | no normal, roughness or metal map |

## Fixes

- **Loops closed at load** (`src/lib/three/loopSeam.js`, in `animator.js` and `ownRig.js`): a looping clip whose last frame is 3° to 90° from its first has its rotations eased onto the first frame over its last fifth (at most 0.25 s). Measured on the real files: the Invincible cast's walk 17° → 0.7 to 1°, run 15° → under 1°; Luke's walk 5.9° → 0.8°. The game's clips, which wrap frame to frame about 1° apart, are left alone. Tested: `loopSeam.test.js`, and `animator.test.js`'s "a looping cycle with a seam".
- **Rick's materials, tried and not shipped.** A Meshy re-texture on his own UVs (8K, PBR, 15 credits) guided by words lost him (white hair, goggles painted on his eyes, brown drool). His own colour map with the re-texture's normal and roughness under it gave his coat and trousers cloth, but creased his eye-whites even where the normal map was masked flat; MikkTSpace tangents took the speckle off his neck and left faint lines on the eyes. A second re-texture guided by his own picture (15 credits) was worse again: all of him white, his trousers gold metal. Not plainly better, so nothing swapped: the sheets are on the pictures branch. Meshy's re-texture does not hold a cartoon figure's look; a cartoon figure's layers want making from its own colour map's regions instead.
- **Artoo in the X-wing's socket** (`src/components/cockpit/vehicles/xwingDroid.js`'s `fitGameArtoo`): the site's `surface/r2d2.glb` (3,150 triangles, one 512 colour map, a dark grey dome) gave way to the 2017 game's astromech (12,157 triangles, colour, normal and roughness at 2,048, a silver dome with worn paint), on his own skeleton, his dome turned by his head joint. Drawn from the seat, from his side and from behind with the real `droid()` in software: the game's is plainly better at every camera.
- **Artoo on foot** (`src/components/universe/footFigures.js`'s `PARTY.xwing`): the droid built from code shapes against the game's astromech, drawn at the same cameras (front, side, back, close, walking): the built one is a white cylinder with three blue boxes and stick legs, the game's the real droid with worn paint and his own walk. The game's is better at every camera and is the one walked now.
- **Rick from scratch, compared** (the owner's word of the day: build from scratch as well as improving, compare, take the best): Meshy's multi-image to 3D from pictures of his own model (front, side, back, drawn without the pole and floor) with the prompt "rick" (task `01a27dd9-d60e-72a0-ab60-903a667ccb66`). Against his own model at the same cameras it loses: his hair comes out white instead of blue, the drool is gone, the face flatter, the trousers a pale tan. His own model stays; it was not rigged (its remesh was started, no rig). With the two re-textures before it, every route tried on Rick so far keeps his own model ahead.
- **The TIE pilot** (`public/models/galaxy/crew/tiepilot.glb`): Meshy's text to 3D declined him twice by its safety check (named, then by his costume); given his own pictures instead (front, side and back of the old file, drawn without the pole and floor) with the prompt "pilot", multi-image to 3D made him (task `01a27db4-87c4-76e0-b923-b600512c49ff`, 1,284,252 triangles, 8K colour, 4K normal and roughness-metal), remeshed to 300,000 and rigged at 1.80 m on Meshy's 24 bones, cut to 60,000 triangles and 2,048 maps (1.93 MB; the old was 6,008 triangles, one 512 colour map, 279 KB). On Rick's walk, run and shoot the skin holds. Plainly better: a modelled helmet, hoses and chest box with real material where the old read as a black silhouette. Faults left: Meshy copied his chest box onto his back, and his black reads a shade grey.
