# The town: Mos Eisley's houses and first street

Part of [making a world](README.md). Held by `tat-town`, who writes it as the work is done. Tools: `scripts/houdini/world/town/`. Numbers: `scripts/houdini/world/recipes/tatooine/town.json`. Shared data: `tatooine-master/town/`.

## What goes in

- **The plan** (`town/plan.json`, `plan.py`): every house's footprint, storeys, height, roof (flat, dome, vault, terrace), doors and windows, in the plan frame (metres, x east, z north from the middle of the first district; USD z = -north). The plan's origin lies at region (-1370, 2340).
- **The film's town, measured.** The street was filmed in Ajim, Djerba. One photograph of the film's own Ajim house (Wikimedia Commons, CC BY 2.0, `town/refs/`) gave the plaster's colour: the sunlit wall reads linear r/g 1.14 and b/g 0.80, the older ochre dome 1.33 and 0.64. Its exposure is unknown, so only the chroma is taken. The photograph also shows how the plaster fails: it comes off in sheets and shows the rubble stone under it, most of all at the foot of the wall.
- **Scans, all Poly Haven CC0.** Plaster: `beige_wall_001` (3 m, 8K) for colour, `clay_plaster` (2 m, 8K) for trowel marks, cracks and the older coat, `coral_fort_wall_01` (1.36 m, 8K) for the rubble where the plaster is gone, `plastered_stone_wall` (8K) for blotches. Street ground (notes/next-surfaces.md): `sand_01` (1.5 m), `park_sand` (2 m), `sandy_gravel_02` (2.53 m), `dry_ground_01` (4 m), `baseball_playground` (3 m), all 4K. Props: 19 scanned models (jars, drums, crates, a bin, a broom, baskets, pots, stools, cans), 4K maps.
- **The game's own landmarks** (PLAN.md: landmarks start from the game's pieces). Battlefront II (2017), level `tatooine_01`, is Mos Eisley. Its meshes sit in the site's bucket by content hash (`src/data/galaxyAssets.json`); where each piece stands came from the level's cell files (32 bytes an instance: position, a 16-bit quaternion, scale). The cantina's exterior, dome and interior share one origin. The game's meshes are low (6,900 triangles for the cantina's outside), so they give only the form; our remesh, plaster and displacement give the surface.

## The tool

| step | command | what it does |
| --- | --- | --- |
| game pieces | `python -I game_pieces.py`, then `node game_unpack.cjs M/town/work/game M/town/work/game/plain` | fetch the cantina and tower meshes; decode meshopt, drop the KTX2 maps (Houdini reads neither) |
| dressing kit | `python -I bf_dress.py fetch`, `... decode`, `... maps [i/n]`, `... fix`, `hython bf_dress.py usd` | the game's own Mos Eisley dressing (151 meshes of `tatooine_01`: stalls, market awnings, goods, wall add-ons, posters, hanging cloth and carpets, chimneys and tanks, crates, junk, the landspeeder, cables) at the game's size, every map rebuilt to 4K by the models lane's bucket tools (`models/_bucket/tools`: the game's map upscaled, a tiled scan of the same surface adding the relief) (`fix` rebuilds the sets the tools class wrongly, `FORCE`, and keeps the game's decals as cut-outs, `DECALS`) into one kit with shared textures (a new version starts with the last one's maps hard-linked, so only added sets are made): `town/dress/vNNN/<piece>.usd`, `meta.json` (each piece's role and size), `current.json` |
| houses | `hython make_houses.py --district first` (through `take_place.py`, kind `solve`) | every house of the first district and the landmarks, one versioned folder each, then `town/town.usd` |
| ground masks | `python -I ground_masks.py M/town/ground/street/vNNN` (venv: numpy, scipy, OpenEXR) | where each ground scan lies, from causes |
| onto the land | `hython town_onto_land.py` | moves a town built on the old stand-in onto `ground.py`'s land without building the houses again (a house is built in its own frame; only its translate changes) |
| a new land | `python reland.py --from v001` (pxr and numpy, no Houdini licence) | moves the published town from one land/region version to the next: a house, landmark or hero model by the change of the lowest ground under its footprint, a bay by its centre, props, fittings, cameras and scale figures by their point, the street ground point by point (normals again where it moved over 1 cm); town.usd, hero.usda and street.usda in place (old copies in `town/work/reland-<from>/`), fittings and street ground as new versions |
| house coats and wear | `python tone_spread.py` (pxr and numpy) | gives each house its own coat (55/25/15/5% wall, old ochre, whitewash and patched-over earth, from the recipe's measured coats) and age. The 81 full houses keep their plaster with a multiply. The ~3,630 light houses (100-point shells without make_houses' foot, dirt and chipmask primvars) are bound to 4 shared plasters copied from light houses: those masks come from position as make_houses' VEX makes them, plus sand on flat roofs in the town ground's colour, all driven by the house's constant `tat_*` primvars. It also applies MaterialBindingAPI to the banked sand's binding. Writes `town/tone/vNNN/tone.usda` over town.usd |
| town ground | `python -I town_masks.py masks` (venv: numpy, scipy, OpenEXR), then `python town_masks.py usd` (pxr) | lays the street ground's four scans over the whole 2 km town ring, not only the first street. Masks at 0.5 m come from the plan's causes: R trodden (streets at their widths, ruts at 0.9 and 2.6 m from the centre line, squares, door aprons); G sand banked at walls, drifted further on the windward side (290°); B crust by doors and the 92 water tanks; A stony open ground. The ring is bound to `town_ground`, a copy of street_ground that reads `town_masks.exr` through the ring's `uvm` |
| roofs | `python roofs.py` (pxr, numpy) | puts the game's roof pieces (water tanks, chimneys, purifiers, vents), crates, scrap and small shades on 60% of the standing flat and terraced roofs, 1 to 3 each. Each piece sits on the house's own deck: its widest up-facing level, which a piece's footprint plus 0.3 m must fit, so nothing straddles a parapet. Instanceable references, `town/roofs/vNNN` |
| street life | `python life.py` (pxr, numpy) | places townsfolk (tat-people's three, 0.95 to 1.04 of 1.80 m), the game's droids and scurriers, parked landspeeders, moorings and crates along every street of the plan, about one per 22 m, on ground.py's ground and kept out of the bays. The beasts of burden have no model yet. Instanceable references, `town/life/vNNN` |
| ground | `hython street_ground.py M/town/ground/street/vNNN` | the street mesh, its material, the far ground; the pointer |
| street | `hython street.py` | the props converted and set down; the fittings (`fittings.py`, and with the kit `dress.py`: the game's posters, wall machines and lean-to awnings on the walls, carpets over parapets, chimneys and tanks on flat roofs, a stall at each market site, speeders, crates, junk and moorings at their places, cables across the lanes, the game's 4K floor in the large bays); `town/street.usda` with cameras and the 1.8 m person |
| frames | `take_place.py tat-town ... card -- hython render_town.py street morning --usd M/town/street.usda --size 960x540 --spp 64 --renders M/renders --no-lock` | Karma XPU through the stage tools' camera response and air |

Settings that matter:

- **Faces of 0.3 m, true displacement.** A house is built as solids (`house_solids.py`: walls leaning in 1 to 3 degrees, rooms, doors and windows cut by Houdini's Boolean, domes, vaults, buttresses, steps), then remeshed to 0.3 m with its hard edges kept, never smoothed. PLAN.md's 11:56 note: a mesh finer than 0.25 m carries no displacement (it filled the 32 GB card). At 0.3 m the plaster's relief is real displacement: the scan's trowel marks (14 mm), the hand's lumps (4 mm), cracks (3 mm deep) and a 3 cm step down to the rubble where the plaster broke.
- **Masks from the geometry**, written on the points by a wrangle: `dirt` (streaks under every top and sill, found by looking up through the wall), `foot` (the damp band 0.3 to 0.6 m high), `polish` (round the doors), `chipmask` (where edges break). The material reads them; nothing is painted by noise alone.
- **Colour.** The scan's own colour, multiplied per channel so its mean lands on the measured chroma. Each house moves it a few per cent. Never a picked colour.
- **UVs ready for wear.** Every shell carries `st`, face-varying, in metres, projected per face along its main axis: the weathering tool can lay wear at true size with no stretch.
- **Which houses are full.** The 78 houses the street camera sees (within 25 m of the eye, or within 130 m and 40 degrees of its line) are full; the other 280 of the district are light (the Boolean result, no remesh, no displacement).
- **The landmarks.** The cantina is the game's at its own size (33 x 42 m, dome 16.5 m across and 11.8 m high), turned so its front faces the cantina square, the front wall on the plan's line (z 50). It is bigger than the plan's cantina (39 x 23 m, which was ours), so 21 plan houses behind it are not built (`clear` in the recipe). The market spire is the game's tower 02a, scaled to the plan's footprint.
- **The ground.** 0.4 m faces on `ground.py`'s heights, displaced: tat-land's `land/region` through its pointer (4 m, bilinear), with only the sand's fine relief on it (cells under 20 m, under 0.07 m in all), so a house the placement lane seats on the bare land still meets it. Heights are metres above the land at the plan origin (61.28 m over the datum sphere on land/region v001); the town goes into the region with a translate of (-1370, 61.283, -2340), which `town.usd`'s customData (`regionTranslate`) and the ground's `meta.json` state. Mos Eisley sits on a playa there: the first district varies 0.2 m. Five scans, each at its scanned size, each read twice (turned 37 degrees and moved) and the two mixed by a 12 m noise so no tile repeats in sight. Where each lies: trodden (`sand_01`) from the weathering traces' paths, prints and sweeps, and a worn lane down every street; loose sand (`park_sand`) within 1.8 m of a wall; crust (`dry_ground_01`) in hollows below the ground's 6 m mean; small stones (`sandy_gravel_02`) where nobody walks and no wall shelters; hard earth (`baseball_playground`) under all. They meet by their own heights. The material keeps the shader names the weathering traces lay over (`albedo`, `dsep`, `displacement`, `surface`), so `weathering/traces/street/` adds its prints, paths and drifts on top.
- **Props.** Each kind goes to the places `things.json` names and to the doors the camera sees; each piece is pushed back against the nearest wall within 3 m, turned at random, kept apart, sunk 1 cm. The `Barrel_01` keeps its oxide grey maps (orders.md).

## Round 2: hand-made form, fittings (houses v002)

- **Form.** A full house is remeshed to 0.25 m (the finest a displaced mesh may be) and renders as Catmull-Clark, so every edge and corner rounds by about half a face (12 cm). Before that the wrangle moves points: bulges of 2 to 5 cm over 2 to 4 m (plaster laid thicker in places), tops that rise and sag 5 to 12 cm over a few metres (no level parapet), and edges and corners worn back 3 to 10 cm, unevenly. The walls already lean in 1 to 3 degrees.
- **Under the plaster.** Where the plaster has broken (the chip mask from the geometry: edges, corners, the foot) there is mud brick (`clay_block_wall`, Poly Haven CC0, 2 m, 4K) 2 to 4 cm down, with rubble stone (`coral_fort_wall_01`) at the foot, as on the Ajim house. The break's rim stands a few mm proud and is lighter.
- **Patches** of the older coat are now about four times smaller, ragged at 7 a metre, feathered, and stand 6 mm proud. **Cracks** are 2 to 6 mm wide and 12 mm deep. **Rain runnels** are vertical grooves under the tops where the dirt streaks run. The dust band at the foot is darker.
- **Door frames**: a timber lintel and jambs (`weathered_planks`) proud of the wall, following its lean.
- **Fittings** (`fittings.py`, `town/fittings/vNNN/`), by cause, on the houses the cameras see: utility cabinets on the ground against the wall beside doors and wall boxes at 1.3 to 1.6 m (where the power comes in), pipes down from the roof at a corner (`rusty_metal_shutter` on a 10 cm tube), units on flat roofs (`exterior_aircon_unit`), hessian awnings on timber poles over a third of the street doors and over the market's goods (`hessian_230`, bleached by the recipe's `cloth`), two vaporators in yards (tegnemaskin, CC BY 4.0, scaled to 2.7 m, sizes.json as filmed), and the cantina's own (a wall box by the door, a power cart, gas bottles).
- **Market.** Goods sites along the street edge of both market strips; the street camera sees the north one.
- Cameras added (recipe `cameras`): `street_back` (down the street from the cantina square) and `district_high` (40 m over the south-west of the district).
- Cables between houses are not made yet: there is no scanned cable material.

## Round 3: the whole town, the game's houses and bays

- All 3,893 plan houses, not only the first district.
- A plan house outside the cameras' sight becomes the game's own house (Battlefront II 2017, `tatooine_01`) when one of its size (within 15% on both sides) and roof kind exists (recipe `bucket_houses`): the 02a to 02j houses, the domes, house 01a, 03a, 04, the junkyard house. It is turned to the footprint's longest edge, re-textured with our 8K plaster scans (the game's maps are 128 to 512 px and are not used).
- Every docking bay is the game's own: the Falcon's bay (`dockingbay_01`, 62 m, floor 8.56 m down) where the plan's bay is 24 m in radius or more, otherwise the round pit (`moseisley_dockingbay_01a`, 35 m, 13.1 m deep). The ground's pit takes the piece's radius and is cut 0.4 m deeper than its floor; plan houses within the piece and 1.5 m are not built. `make_houses.py` builds each bay as one plastered shell from the game's meshes; with the dressing kit, `dress.bays` switches the shell off and sets the same meshes with their own maps in its place (the plaster atlas, the grime decals blended by their mask, the stone floor and concrete pad, all rebuilt at 4K), so a bay shows its panels and floor instead of house plaster all over.

## Round 4: the bucket's hero models and Tatooine textures

- `hero.py` (`maps`, `fix`, `usd`, `place`) takes the bucket's `models/tatooine/*.ultra.glb` (decoded by the models lane's `decode.mjs`, maps rebuilt to 4K by `prep`/`remat`) to `town/hero/vNNN/`, each scaled once to its sourced size: Docking Bay 94 50 m across (the file is 42 m), towers 15 m (20 m), the Mos Espa house 10 m (14 m); the dome compound, arch house, stall, tanks and junk are already in the town's ranges. honeycomb (an outcrop) and courtyard (the homestead's pit) are converted, not placed.
- `town/hero.usda` sits over `town.usd`: Docking Bay 94 in a 6 m pit (recipe `bays.hero`; `make_houses.bay_specs` cuts the pit and builds no game bay there), towers and dome compounds on the street camera's skyline, arch and domed houses in place of plainer plan houses of their size, stalls, junk and tanks every 34 m along every street, clear of houses, doors and bays. The houses they stand for are switched off in the layer; every model is an instance. The plastered hero models (bay 94, towers, dome compounds, arch and Espa houses) are toned in `hero.py usd`: a multiply after each map takes its mean colour to the recipe's plaster (the film's wall; the domes' older coat), as the houses' scans are, since their own maps run ochre (r/b 2.6 to 3.3 against the walls' 1.4) and read as gold in the town aerial.
- `bucket_textures.py` brings `textures/tatooine/{adobe,stucco,paintedmetal,baremetal}` in at 4K (PNG and EXR, Karma reads no WebP). `house_look.py` takes stucco as the plaster coat and adobe as the mud behind broken plaster; blast doors take painted metal, shutters and the fittings' pipes bare metal.
- `material_audit.py` checks every visible mesh of `street.usda` and writes `notes/material-audit.md`. Kit pieces with an untextured material (glass aside) are left out of the dressing (`dress.untextured`).
- Wear's plaster layer is not in `street.usda`: it puts displacement on every house's plaster, all 3,818 houses, and ran the 5090 out of memory at 960x540.

- **Sky in a scan (18 Dec).** The espahouse is a photo scan of a real house, and about 7% of its albedo is sky the scan projected onto the roof's edges. In the town it read as blue-white sheets on the roofs. `hero.py desky` paints the sky out: light texels where blue leads red, grown into the blown-out whites beside them, filled push-pull from the plaster around, with the map's own grain put back. The result is written under a new name (`*_albedo_nosky.jpg`) so Karma's old `.rat` cache is not used. The tone is measured again; hero v003.

## What comes out

| what | where |
| --- | --- |
| a house | `town/houses/<name>/v001/<name>.usdc`, `meta.json` (measured bounds, plan size, faces, materials), `credit.json`; pointer `town/houses/<name>/<name>.usd` and `current.json` |
| the landmarks | `town/houses/cantina/`, `town/houses/market_spire/` (same layout; `credit.json` names the game's pieces) |
| the town | `town/town.usd`: 358 houses and 2 landmarks under `/World/Town`, plan frame |
| the street ground | `town/ground/street/v003/` (`ground.usdc`, `masks.exr`, `meta.json`); pointer `street_ground.usd` |
| props | `town/props/<scan>/v001/` with measured bounds against Poly Haven's stated size |
| the street | `town/street.usda`: traces, town, ground, 80 props, cameras `street` and `town`, the person |

## How it is checked

Measured bounds in every `meta.json`. Props: 18 of 19 within 5% of Poly Haven's stated size (the toolbox's depth differs). Frames at 960 x 540 under tat-weather's morning sky, beside the Ajim photograph.

## How long it took

Houses: 360 in 34 s (four threads). Ground: masks about a minute, USD under a second. Street: a few seconds. A 480 x 270 gate frame: 257 s on the card. A 960 x 540 frame at 64 samples: 291 s, 43.6 GB of memory at most: the first try stopped at the queue's 40 GB while Karma wrote its .rat copies of every new texture, so street frames ask `--memory 56`.

## The frames

| frame | what it showed |
| --- | --- |
| `renders/2026-12-17-street-morning-houses-gate` (480 x 270) | houses and cantina right; the street a black mirror (the shader names, below) |
| `renders/2026-12-17-street-morning-houses-v001` (960 x 540, ground v002) | plaster reads as plaster, with breaks to rubble and old ochre coat; the ground grey, like concrete, its relief too low |
| `renders/2026-12-17-street-morning-houses-v001-ground-v003` (960 x 540, ground v003) | the ground warmer, ripples in the loose sand at the walls; the worst thing left: the street is an open plaza with almost nothing in it, and the ochre patches are too large and too clean-edged |

## What failed, and why

- **The first gate frame showed a black mirror for a street.** The weathering traces connect to shaders by name (`albedo`, `dsep`); the material helper numbers every shader (`albedo057`), so the traces' connections pointed at nothing, the colour fell to zero and the roughness to zero. The helper now takes `exact=True` for a name others read. Lesson: a layer that is laid over another names its inputs; keep those names exact and test the join with one small frame.
- **Two scans' height maps start with an alpha channel** (`sand_01`, `dry_ground_01`: channels A, Y). An image node reads the first channel, which is all ones, and the relief would be flat. They are rewritten with Y alone (`*_dispY_4k.exr`).
- **The game's meshes could not be read by Houdini**: meshopt compression and KTX2 maps. Decoded with glTF Transform first.
- **The town stood on a stand-in plane until land/region came** (17 Dec, 19:48 UTC): `land/mouth-v2` covers region x 3976 to 6024 and the town lies at (-1370, 2340). Since then `ground.py` reads `land/region`. The region's land has no docking-bay pits: in a stage that holds both, the land's faces over the town's ground box must be dropped, or the land covers the bays.

## On other worlds

The recipe file holds every number: footprint sizes and the plan come from `plan.py`; the plaster's chroma from one photograph of the filming place; the ground's scans and their causes. A different town needs a different photograph, different scans and a different plan, not different code.
