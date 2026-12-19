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
| `deathstar2.hq.glb` | Ultra | 495,042 | 20.5 MiB | ~141 MB |
| `deathstar2.glb` | High | 161,286 | 7.7 MiB | ~37 MB |
| `deathstar2.lo.glb` | Mid, Low (`LIGHT_STATIONS`) | 53,658 | 2.7 MiB | ~13 MB |
| `lod/deathstar2.glb` | far off | 3,429 | 27.9 KiB | — |

It replaces N8’s model, which main carried repainted by the [capital restore](../../../assets/capital-restore.md): one 6.1 MB file on High and Ultra, 12,214 triangles in 10 draws, ~85 MB of maps (its WebP decoded to RGBA, with mips). Before the restore it was 9.3 MB and ~252 MB on Ultra, 3.4 MB and ~110 MB on the other levels. The Death Star interiors' view out takes the light cut on Mid and Low too (`deathstar/inside/scene/views.js`'s `EXTERIOR`). `deathstar-hd.mjs`'s `ds2` and `lod` steps refuse to run. The credit is `public/games/credits.json`'s `galaxy/deathstar2`.

**The shield.**

- `galaxy/shieldBeam.js` (tested) builds the bubble and the beam on either renderer.
- `galaxy/shieldShell.js` is the bubble's GLSL, moved out of `world.js` (one site moved, none added: `glsl-sites` is 688 of 694, as on main).
- `galaxy/nodes/shieldShell.js` is its TSL twin, moved out of `nodes/worldParts.js`, which had not followed the GLSL's hexagons. It is now line for line again, and its fragment program is built in `shieldBeam.test.js`.

The bubble is all but clear face on: a Fresnel rim to the 14th power, shimmering as two slow waves cross it. A lattice of hexagons (30 a cube face) shows only near that rim, where a ship struck it (`shieldHit(at)`: a flash and a ring running out from there; `scene.js` hands it the ship), and where the beam feeds it. The beam is a narrow white-blue core in a soft glow, a little wider as it rises, with pulses running up it, a glow on the ground and a splash at the shield. It is an axial billboard of `MeshBasicMaterial` (no GLSL) and fades with the shield.

**The Star Destroyers' turrets.** `lib/three/destroyerTurrets.js` (tested): a mounted gun's record now gives a copy only its numbers. `Object3D.copy` takes `userData` through JSON. Every slot's copy of a Star Destroyer used to write each of the eight gun houses out whole, its 4,096 maps drawn into PNGs, and that held `/galaxy/endor`'s page on Ultra for minutes (main's too). `gunOf` still finds a copy's own parts.

**Measured** (gal_114, `gal_114_deathstar2_ilm_perfection_before_after.png`, kept off the repo):

- The setup: Cycles before and after, and live `/galaxy/endor` on Ultra at 2,560 × 1,440 in Edge (ANGLE D3D11, RTX 5090). Both checkouts ran three r187 and carried the turret fix.
- Frame rates, main | this branch, the median of three 3-second runs (near 240 is the display's cap):
  - gal_94's framing: 238 | 240
  - orbit: 172 | 240 (main's runs were 172, 44 and 231)
  - the unfinished side: 239 | 240
  - the trench: 239 | 232
  - the dish filling the frame: 240 | 220 (this branch's runs were 88, 220 and 239)
  - beside the beam: 239 | 239 (main's frame is another view, with no beam)
- Draw calls in view were 43–61 here, against 50–63 on main. No page errors.
- The JS heap after load was 750–907 MB, against 584–742 MB.
- Both checkouts compile one depth program in mid-frame on the station's first shadow pass (`frameGuard`). Main compiles one for each of two meshes; this branch compiles one for `ds2-core`.
