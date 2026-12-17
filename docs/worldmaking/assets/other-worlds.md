# Ice, sea and city worlds

Part of [assets](README.md). What to take for the next three worlds the owner named, Hoth, Kamino and Coruscant, so that each is unlike Tatooine and unlike the others, at the same quality. Every Poly Haven asset named here was looked up in its interface on 17 December 2026 (`https://api.polyhaven.com/info/<id>`): sizes, resolution and authors are as it gave them. Everything on this page is **planned**: none of these worlds has been started. The whole plan for each world (its sources, land, light, sessions) is on its own page, [Hoth](../planets/hoth.md), [Kamino](../planets/kamino.md) and [Coruscant](../planets/coruscant.md); this page is only where their assets come from. What is shared between worlds in general: [what worlds share](../shared-between-worlds.md). The sizes and places of named things come from the sources lane, as Tatooine's did, never from this page.

## What every world shares, and what it must not

**Shared**, because it is method and not look:

- the door every asset goes through, with the same scripts and the same `credit.json` ([deriving](deriving.md));
- the rules: true size, no light in the colour, relief as geometry, texels a metre by the nearest shot ([the rules](README.md#ten-rules-every-asset-keeps));
- the camera's response and the solved sky ([weather and light](../weather-and-light.md));
- the weathering tool (`claude/tatooine-weathering`), which is built for every lane: on Tatooine it lays dust and sand-blasting; on an ice world the same causes (what faces the wind, what faces up, what is sheltered) lay frost and drifted snow; on a sea world, salt and rain streaks; in a city, soot and grime;
- the recolouring of scans to a world's own rock (`recolour.py`, `texprep.py`): it is how one scan library makes rocks for many worlds.

**Not shared**, or the worlds look alike:

- **The same scan in the same colour.** Poly Haven's rock comes from a few places. A Namaqualand boulder recoloured to limestone on Tatooine must not appear as itself on Hoth. Keep a list per world of which scans it uses, and let a scan serve a second world only recoloured to a different rock and broken differently.
- **The same tiles.** A tile seen on two worlds is a repeat across worlds that a visitor who flies between them will find.
- **The same sky**: each world's is solved from its own star, air and dust ([making planets different](../making-planets-different.md)).

## Hoth: ice and rock

The films show snow fields, ice ridges and dark rock, filmed in winter at Finse in Norway, by the Hardangerjøkulen glacier (a real filming place, so a reference for form and light, below the films themselves).

**Snow** (Poly Haven, CC0, 8K):

| asset | authors | tile, m | texels a metre | for |
| --- | --- | --- | --- | --- |
| `snow_02` | Rob Tuytel | 2.0 | 4,096 | clean snow near the camera |
| `snow_03` | Rob Tuytel | 2.0 | 4,096 | dirty, trodden snow round the base |
| `snow_04` | Rob Tuytel | 4.0 | 2,048 | wider snow fields |
| `snow_field_aerial` | Rob Tuytel | 80 | 102 | ground seen from 100 m and over |
| `asphalt_snow` | eye-candy.xyz | 2.0 | 4,096 | snow over a made floor (a hangar's apron) |
| `snow_01`, `snow_05` | — | 2.0, 3.0 | | more snow; read their pages before use |

ambientCG adds seven snows made from photogrammetry, `Snow005`, `Snow006` and `Snow011` to `Snow015` (its `creationMethod` field, read 17 December; `Snow007` to `Snow010` and the rest are procedural, so not evidence of real snow), and four ice materials, `Ice001` to `Ice004`, made by procedure and 4K at most (so ice must be made from its physics, [what worlds share](../shared-between-worlds.md#where-shared-sources-come-from)); all CC0 ([sources](sources.md#ambientcg)).

**What no library holds, so it is made** (as Tatooine's ripples and pavement are):

- **wind-carved snow**: sastrugi (ridges cut by the wind), drifts in the lee of everything, cornices on ridges. The same family of model as the sand ripples ([surfaces](../surfaces.md)): snow lifted and dropped downwind, with its own hop and its own cohesion. Its numbers must be measured before it is made, as the ripples' were;
- **glacier ice**: blue in depth, with bubbles, layers and crevasses. A volume and a mesh in Houdini, never a flat texture, because its colour comes from light passing through it;
- **frost and rime** on rock and metal: a layer of the weathering tool;
- **footprints and tracks**: displacement from the placement lane's contact maps, as for sand.

**Rock through the snow.** Scans of grey rock, recoloured to the rock of the reference photographs, and with any green taken out:

| asset | authors | size, m | resolution | for |
| --- | --- | --- | --- | --- |
| `rock_face_03` (texture) | Dario Barresi, Rico Cilliers | 2.70 tile | 16K | rock faces near the camera |
| `cliff_side` (texture) | James Ray Cock, Jenelle van Heerden, Dario Barresi | 1.83 tile | 16K | the close-up layer, as on Tatooine |
| `coast_rocks_01` (model) | Rob Tuytel, Rico Cilliers | 59.5 × 42.5 × 3.3 | 8K, 1.27 million triangles | a large outcrop |
| `coast_line_01` (model) | Rob Tuytel, Rico Cilliers | 54.6 × 43.0 × 2.6 | 8K | a long rock shelf |
| `rock_moss_set_01` (model) | Kless Gyzen | 8.0 × 6.9 × 1.8 | 8K | boulders, once the moss is taken out; check how much is left |

**Real ground**: ArcticDEM or REMA at 2 m for the form of ice caps and nunataks (rock peaks that stand out of the ice), and Kartverket's 1 m terrain for Finse itself ([sources](sources.md#height-of-real-ground)).

**The owner's files**: the bucket holds the 2017 game's Hoth (11,758 files under `models/galaxy/bf2017/levels/hoth/`). Its buildings, trenches, guns and machines are the start for those things, brought to our bar as Mos Eisley's were ([the game's own](the-game-and-rigs.md)).

**Light**: a white ground throws most of the light back up, so shadows are blue and soft and the exposure is the camera's hardest case. Look at one asset under `snowy_park_01` (Poly Haven HDRI, Oliksiy Yakovlyev, 17,000 × 8,500, overcast, CC0) before it goes in the world.

## Kamino: sea, storm and a city on stilts

The films show an ocean under constant storm, and a white city standing on legs above it.

**Water is never scanned.** It is simulated:

- the sea surface from a wave spectrum (Houdini's ocean tools, which sum waves of many lengths by a fast Fourier transform), with its numbers set from measured sea states for the wind the recipe names;
- foam, spray and whitecaps from where the waves break (Houdini's whitewater solver), and rain as particles;
- wetness on every surface: darker colour and lower roughness, a layer of the weathering tool.

**Coastal rock**, if any shows. Poly Haven's coastal set is wet English coast, which was its weakness on Tatooine and is its strength here:

| asset | authors | size, m | resolution |
| --- | --- | --- | --- |
| `coast_rocks_01`, `_02`, `_03` (models) | Rob Tuytel, Rico Cilliers | 59.5 × 42.5; 46.0 × 49.5; 21.1 × 28.3 | 8K |
| `coastal_cliff_01`, `_02`, `_04` (models) | Rob Tuytel and others | 92, 41 and 87 long | 8K |
| `low_tide_rocks` (texture) | Dimitrios Savva | 2.17 | 8K |
| `seaside_rock` (texture) | Dimitrios Savva | 2.0 | 8K |
| `damp_beach_sand` (texture) | Dimitrios Savva | 2.0 | 8K |
| `coast_sand_03` (texture) | Rob Tuytel | 3.0 | 16K |

**The city**: smooth white panels, metal and glass. No scan exists of it; it is modelled, and its surfaces take their fine wear from real ones:

| asset | authors | tile, m | resolution | for |
| --- | --- | --- | --- | --- |
| `concrete_layers_02` | Rob Tuytel | 2.0 | 16K | the legs and the platforms' undersides |
| `concrete_wall_009` | Charlotte Baglioni | 1.8 | 16K | walls |
| `blue_metal_plate` | Rob Tuytel | 2.5 | 16K | metal panels, recoloured |
| `container_side` | Dimitrios Savva | 1.94 | 8K | ribbed metal |

Glass is a shader, never a texture. Rain streaks, salt and stains come from the weathering tool by cause (under every sill, along every seam).

**The owner's files**: the 2017 game's Kamino is on the bucket (5,558 files under `levels/kamino/`, and 2,348 under `levels/sb_kamino/`).

**Light**: an overcast sky with no sun disc. To look at one asset in that light: `fish_hoek_beach` (Poly Haven HDRI, 16,384 wide, overcast coast) or `dalkey_view` (overcast, coast). Kamino's own sky is still solved, with its own cloud and rain.

## Coruscant: a city that covers the planet

The films show towers to the horizon in every direction, traffic in the air, and levels going down out of the light.

**Surfaces** (Poly Haven, CC0):

| asset | authors | tile, m | resolution | for |
| --- | --- | --- | --- | --- |
| `concrete_floor_damaged_01` | Rob Tuytel | 5.0 | 16K | worn floors, platforms |
| `concrete_wall_009` | Charlotte Baglioni | 1.8 | 16K | walls |
| `concrete_layers_02` | Rob Tuytel | 2.0 | 16K | cast concrete |
| `asphalt_04` | Jenelle van Heerden, Sergej Majboroda | 4.04 | 16K | landing pads, walkways |
| `corrugated_iron_02` | Jenelle van Heerden, Sergej Majboroda | 2.7 | 16K | the lower levels' patched shacks |
| `blue_metal_plate` | Rob Tuytel | 2.5 | 16K | panels |
| `beige_wall_002` | Dimitrios Savva, Rico Cilliers | 3.0 | 32,767 × 8,192 | long facades |

**Things**: Poly Haven's real props (lamps, poles, barriers, carts: `modular_electricity_poles` 13.1 m, `flood_lights`, `hanging_industrial_lamp`, `concrete_road_barrier`, `hand_truck`) give true size and true wear to the streets of the lower levels. They are Earth's things: recolour, rename and change their shape before they stand on another world.

**What is made**: the towers, by rule in Houdini from a kit of parts, so that no two are alike; their windows' light at night as emission maps; the traffic. Two open pull requests already make city pieces: #3194 (a city kit) and #2988 (Coruscant towers), listed in the characters and models lane's inventory (comment 7801824041 on issue 3001). Read them before starting.

**Layout**: a real city's density and street pattern from OpenStreetMap (ODbL, "© OpenStreetMap contributors"), as a measure, not a plan to copy.

**The owner's files**: the bucket's list of the 2017 game's places has no Coruscant (its 21 places are Bespin, the Death Star, Endor, Felucia, Fondor, Geonosis, Hoth, Kamino, Kashyyyk, Kessel, Naboo, Pillio, Scarif, Sullust, Tatooine, Vardos, Yavin, and space battles). So this world is made, not mended.

**Light**: to look at one asset at night in a city, `night_bridge` (16,500 wide) or `donkin_reserve` (urban, night, overcast); by day `potsdamer_platz` or `canary_wharf` (16,384 wide, urban, partly cloudy). All CC0.

## Before any of the three starts

1. The sources lane makes its file for every place and thing of the world, with true sizes, as Tatooine's `sources/` did.
2. This page's lists are read against what the libraries hold that day: Poly Haven adds assets every week. Run the catalogue again (`https://api.polyhaven.com/assets?type=textures`) and search it by tag (`snow`, `ice`, `wet`, `concrete`).
3. Each world names its own rock beds and their colours once, in its surfaces recipe, before any scan is recoloured.
