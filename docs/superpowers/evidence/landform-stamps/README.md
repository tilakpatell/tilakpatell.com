# Landform stamps, slice 1: six real places as stamps, and set into a ground

16 Dec 2026, the landform presets lane (coordination issue #3001; CLAIM 7776935548; PR #3231). The pictures are CPU shaded relief made in a cloud container, not renders. No renderer reads a stamp yet, so a desktop run at 3840 × 2160 waits on the bake's hook (`src/astra/bake/`, the baked-geology lane).

## The six stamps

![six stamps: shaded relief above, mask below](2026-12-16-six-stamps.webp)

Each stamp is 256 × 256, cleaned by `scripts/stamps/build.mjs` from a window fetched by `scripts/stamps/fetch.py`. Top row: shaded relief, lit from the north-west, ×2. Bottom row: the mask, where the form is.

| stamp | kind | source | window | relief | gzipped | a photograph of the place |
| --- | --- | --- | --- | --- | --- | --- |
| `grand-canyon` | canyon | Copernicus GLO-90 | 120 km | 1,141 m | 215 KB | [Pima Point](https://commons.wikimedia.org/wiki/File:Grand_Canyon_view_from_Pima_Point_2010.jpg) |
| `crater-lake` | caldera | Copernicus GLO-90 | 24 km | 966 m | 194 KB | [Crater Lake](https://commons.wikimedia.org/wiki/File:Crater_lake_oregon.jpg) |
| `fuji` | stratovolcano | Copernicus GLO-90 | 50 km | 3,247 m | 211 KB | [Fuji from Hakkai](https://commons.wikimedia.org/wiki/File:080103_hakkai_fuji.jpg) |
| `sognefjord` | fjord | Copernicus GLO-90 | 110 km | 1,310 m | 220 KB | [Sognefjord from the air](https://commons.wikimedia.org/wiki/File:Sognefjord_from_the_air.jpg) |
| `olympus-mons` | shield | MOLA MEGDR, 128 a degree | 800 km | 21,815 m | 186 KB | [Olympus Mons, Viking mosaic](https://commons.wikimedia.org/wiki/File:Olympus_Mons_alt.jpg) |
| `tycho` | crater with a central peak | LOLA GDR, 64 a degree | 170 km | 2,919 m | 213 KB | [Tycho, LRO](https://commons.wikimedia.org/wiki/File:Tycho_crater_on_the_Moon.jpg) |

- The photographs are linked rather than set beside the stamps: Wikimedia refuses downloads from a cloud container.
- **Relief** is from the window's ring median after the tilt is taken out, so it is less than the place's full height. The Grand Canyon's rim-to-river is about 1.8 km, but the ring sits between the Kaibab Plateau and the river.
- **What the masks show:**
  - The masks follow the form. Crater Lake's lake is part of its caldera (a closed hollow is filled).
  - Fuji, Olympus Mons and Tycho end at their recipe's radius, so the ranges beside Fuji and the craters round Tycho are not part of them.
  - Sognefjord's form fills its window, so it fades over its outer half-radius, round.

## Fifteen more, the same day

![twenty-one stamps, shaded relief](2026-12-16-twenty-one-stamps.webp)

The recipes in `scripts/stamps/recipes.json`, cleaned the same way.
- **Earth, from Copernicus GLO-90:**
  - the Main Ethiopian Rift (rift, 160 km);
  - the Bernese Alps (alpine range, 110 km);
  - Yosemite Valley (glacial valley, 30 km);
  - the Matterhorn (cirques and arêtes, 16 km);
  - Aso (caldera, 34 km);
  - the Virunga volcanoes (volcanic chain, 80 km);
  - Monument Valley (mesas and buttes, 28 km);
  - Guilin (karst towers, 24 km);
  - Badain Jaran (star dunes, 40 km);
  - the Namib (linear dunes, 40 km);
  - Death Valley's fans (alluvial fans, 24 km);
  - Badwater Basin (salt pan, 30 km).
- **Mars, from MOLA:** Valles Marineris (600 km) and Gale (230 km).
- **The Moon, from LOLA:** Copernicus (150 km).

**What is weak:**
- The detail stamps (the Matterhorn, Guilin, Monument Valley, the dunes) are upsampled from GLO-90. GLO-30 is the right source for them, and HiRISE DTMs for Mars's small forms.
- The Ethiopian Rift's window sits mostly on the rift floor; a wider window would show both shoulders.

## Set into a ground, and eroded again

![left: the ground; middle: five stamps set in; right: after 25 steps of stream power](2026-12-16-blend-cpu.webp)

`node scripts/stamps/blend-view.mjs --in <build dir> --out <file> --steps 25`.
- The patch is 400 km at 781 m a texel: hashed fBm on a tilt.
- The stamps go in by `blendStamps`:
  - the canyon, caldera, fjord and crater with `set` (on the local level, keeping 20 to 40% of the ground's own relief);
  - Fuji with `add`.
- Then 25 steps of implicit stream power on the flat patch.

**What it shows:**
- **No square outline.** The first run (before this commit) showed Sognefjord as a hard square, because a stamp that fills its window was tapered to the window's edge. The taper is round now, and the outline is warped at two scales.
- **Rivers cross the stamps' edges after erosion,** and the fjord's arms join the patch's network.
- **The straight streaks in the right panel are the proxy's, not the bake's.** This stand-in eroder routes over filled flats along priority-flood order. The bake's own eroder (`src/astra/bake/erode.js`, with ε and `settle`) is the one that counts.
- **Left for the bake to show:**
  - from orbit and at 10 km on a baked world;
  - each stamp's contrast against eroded ground of its own roughness (here the ground is smoother than the stamps, so they stand out more than they will).

## Tatooine's filming places (16 Dec, evening)

![eight stamps from the places the films were shot](2026-12-16-tatooine-filming-places.webp)

The owner put Tatooine first (#3001, 7783848902), so these come from the real places the films were shot, from Copernicus GLO-30 at 512 a side. All eight are on R2 and in `library.json`.

| stamp | kind | the place | window | relief | what it is for |
| --- | --- | --- | --- | --- | --- |
| `chott-el-djerid` | salt pan | Chott el Djerid, Tunisia, and the ridge on its north shore | 50 km | 415 m | the chotts |
| `lars-homestead` | salt pan | the Lars homestead's site on the chott's edge, by Nefta | 8 km | 19 m | the homestead's flat |
| `sidi-bouhlel` | canyon | Sidi Bouhlel ("Star Wars canyon"), Jebel en Negueb, by Tozeur | 12 km | 257 m | Jundland, Beggar's Canyon |
| `matmata` | badlands | Matmata, Tunisia | 10 km | 174 m | badland hills round the homestead's crater |
| `twenty-mule-team` | badlands | Twenty Mule Team Canyon, Death Valley | 10 km | 402 m | Jundland's badlands |
| `dantes-view` | canyon (escarpment) | Dantes View, Death Valley, the Mos Eisley overlook | 16 km | 935 m | the escarpment over Mos Eisley |
| `mesquite-flat-dunes` | star dunes | Mesquite Flat dunes, Death Valley | 6 km | 78 m | dune fields |
| `buttercup-valley` | barchan dunes | the Algodones dunes at Buttercup Valley | 12 km | 62 m | the Dune Sea at Carkoon |

**What was dropped or corrected:**
- Mos Espa's dunes and Ong Jemel: too small for GLO-30 to show.
- Sidi Bouhlel's first window sat on the chott's flat edge; it was moved onto the ridge after a 70 km relief map of Tozeur.
- Buttercup Valley's first window showed Interstate 8 and the All-American Canal; it was moved north, off them.
- Mesquite Flat was moved twice onto its dunes, with a round mask that keeps out the fans below.
