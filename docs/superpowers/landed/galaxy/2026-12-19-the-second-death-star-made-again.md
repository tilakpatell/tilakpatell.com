# The second Death Star made again

**The second Death Star made again** (2026-12-19, `claude/deathstar2-ilm-perfection`). The galaxy's second Death Star is the site's own, made in code ([the decision](../../../decisions/2026-12-19-the-second-death-star-is-made-in-code.md)), and its shield is all but clear, with a beam that projects it up from Endor. It answers gal_94's row 4.

**The station.** `scripts/blender/deathstar2/`:

- `shape.py` is where its plating stops: a ragged bite out of one side, with course-by-course fingers, strips and islands of plating across it, the equatorial band kept, and the dish where `stationFx.js`'s `DISH` says.
- `maps.py` paints one equirectangular set over the hull and the dish (8,192 × 4,096 at most). Latitude bands are split into sectors and engineered sub-panels, nine levels deep. Seams are levelled by depth, and scattered greebles come in two sizes. The albedo runs from `#6e7378` to `#969ca2`; metal and roughness vary within 0.38–0.72. Thousands of small lights sit in warm-amber and cool-white clusters, with work lights along the broken edge and rows along the trench. The dish has ribs, conduits, lenses and its bowl's occlusion. Two tiled sets cover the skeleton: the frames, and the decks' lit facades.
- `geometry.py` builds three cuts. Each has the hull with real edge walls, a sub-skin, the girder lattice and main frames, and decks stepped back with lit facades. It also has a lit inner wall, the trench's lit walls and floor, and the concave dish: a faceted bowl, 8 major and 16 minor ribs, conduit rings, eight lens cylinders, the spire and its ring. A reactor shaft runs to a chamber and its glowing core.
- `build.py` exports them through Blender, and renders the Cycles views (`render`, with `--glb` for any other model).

`scripts/deathstar2-ilm.mjs` packs the files: KTX2 (UASTC normals and emissive, ETC1S colour and ORM), meshopt, four materials and four draws each.

| file | level | triangles | bytes | maps on the GPU |
| --- | --- | --- | --- | --- |
| `deathstar2.hq.glb` | Ultra | 495,042 | 20.5 MB | ~141 MB |
| `deathstar2.glb` | High | 161,286 | 7.7 MB | ~37 MB |
| `deathstar2.lo.glb` | Mid, Low (`LIGHT_STATIONS`) | 53,658 | 2.7 MB | ~13 MB |
| `lod/deathstar2.glb` | far off | 3,429 | 28.5 KB | — |

N8's model was 12,214 triangles in 10 draws: 9.3 MB and ~252 MB of maps on Ultra, and 3.4 MB and ~110 MB on the other levels. That counts its WebP decoded to RGBA, with mips. The Death Star interiors' view out takes the light cut on Mid and Low too (`deathstar/inside/scene/views.js`'s `EXTERIOR`). `deathstar-hd.mjs`'s `ds2` and `lod` steps refuse to run. The credit is `public/games/credits.json`'s `galaxy/deathstar2`.

**The shield.**

- `galaxy/shieldBeam.js` (tested) builds the bubble and the beam on either renderer.
- `galaxy/shieldShell.js` is the bubble's GLSL, moved out of `world.js` (one site moved, none added: `glsl-sites` stays 694).
- `galaxy/nodes/shieldShell.js` is its TSL twin, moved out of `nodes/worldParts.js`, which had not followed the GLSL's hexagons. It is now line for line again, and its fragment program is built in `shieldBeam.test.js`.

The bubble is all but clear face on: a Fresnel rim to the 14th power, shimmering as two slow waves cross it. A lattice of hexagons (30 a cube face) shows only near that rim, where a ship struck it (`shieldHit(at)`: a flash and a ring running out from there; `scene.js` hands it the ship), and where the beam feeds it. The beam is a narrow white-blue core in a soft glow, a little wider as it rises, with pulses running up it, a glow on the ground and a splash at the shield. It is an axial billboard of `MeshBasicMaterial` (no GLSL) and fades with the shield.

**Measured.** The live `/galaxy` frames, FPS and the Cycles before and after are in gal_114 (`gal_114_deathstar2_ilm_perfection_before_after.png`, kept off the repo).
