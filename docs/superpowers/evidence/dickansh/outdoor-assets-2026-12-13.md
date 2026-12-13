# The party’s grounds on the asset packs, and the flicker out of doors (2026-12-13)

The owner saw the trees at Granby Ct as made in code rather than from the asset packs, and a lot of flickering; later the same day he asked for the house and city packs on the houses. This lane covers the grounds, the court, the neighbourhood and the street to the mela (`herogrounds.js`, `granbyhorizon.js`, `granbyhorizonplan.js`, `granbyct.js`, `herokit.js`, `mansion.js`’s palms). Measured by `node scripts/dickansh-cost.mjs --tiers low,mid,high --places party,party-foot` and `node scripts/dickansh-flicker.mjs --tiers low,mid`, `main` at `2492bc0a` against the branch (at `4b424297`, from a checkout of its own, so no edit reloaded a page part way through), 1280 × 800 for the cost and 800 × 500 for the flicker, software GL (counts, bytes and pictures; frame times here say nothing). The pictures are not committed (`--shots <dir>` remakes them).

## The audit: what was made in code out of doors

| what | made of, on `main` | a real asset? | now |
| --- | --- | --- | --- |
| the coconut palms round the lawn (12) | a trunk of nine cylinders, nine flat boxes for fronds, four spheres for coconuts (`mansion.js` `palm`) | the Stylized Nature Pack’s five palms, OBJ only in the pack, not yet in the site | the pack’s palms, `public/kit/nature/palmtree.glb` |
| the court’s neems (the island’s and one a yard, 6) | a cylinder and three to six spheres each (`granbyct.js` `tree`) | the nature megakit’s common trees (their round crown) | `CommonTree_1`, `_2`, in the garden’s batches |
| the tulsi in each yard (5) | a sphere | the megakit’s bush | `Bush_Common` on its stand |
| the tree line and the far yard trees (149 on `low` to 434 on `ultra`) | the kit’s far stand-in, a puff: 80 cards and a six-sided trunk, about 170 triangles, its cut-out turned by the wind by design (“so the crown’s edge crawls”, `lib/three/puffs.js`) | the same models’ LOD1, 1,000 to 1,850 triangles each: too many for 149 to 434 trees | two crossed cards a tree wearing a picture of the model’s LOD1, drawn once (`treecards.js`): four triangles a tree, nothing moving at its edge |
| the garden’s shade trees, cherry blossoms, border, grass, flowers | already the megakit (`CommonTree_1`…`5`, `CherryBlossom_*`, bushes, grass) | yes | as they were |
| the neighbours’ front doors (48 on `low`, 92 on `mid` and up, and the court’s 5) | a teak box in a frame box | the city kit’s doors and wooden door frame | the city kit’s pair of doors in its frame (`granbydress.js`) |
| the neighbours’ houses themselves | plastered boxes with sills, frames, roofs (the party-look lane dressed them) | the city kit’s three buildings are brick downtown blocks; Kenney’s City Kit (Suburban) is in the owner’s R2 bucket, out of this session’s reach | as they were, with real doors: “Left” |
| the hedge round the lawn | 48 boxes, 1.8 m high | the megakit’s bushes would do, at about 128 bushes | as it was: “Left” |
| the street lamps (court and lanes) | a pole, an arm, a head: four boxes | the street kit’s lamps are post-top lanterns a quarter size, no arm over the road as Granby’s design has | as they were: “Left” |
| the cars at the kerb and in the yards | boxes and cylinders | no car in any kit the site has | as they were: “Left” |
| the compound walls, lanes, kerbs, skyline, clouds | boxes, planes and the sky’s shader | walls and roads are fine as built; the city kit’s are its own downtown | as they were |

What the owner was most likely looking at: the palms (the flat-box fronds read as polygons from the overview and on foot alike), the court’s neem on the circle (spheres on a stick, the first thing on the way out of the gate) and, from the overview, the puffs past the houses.

## What it costs

| the party | low | mid | high |
| --- | --- | --- | --- |
| draws, overview | 228 → 232 | 307 → 315 | 315 → 324 |
| draws, on foot | 199 → 203 | 285 → 290 | 297 → 303 |
| triangles, overview | 694,385 → 676,552 | 1,657,109 → 1,624,981 | 1,916,623 → 2,002,937 |
| triangles, on foot | 697,859 → 678,133 | 1,714,128 → 1,672,162 | 1,956,320 → 2,032,322 |
| textures | 177 → 182 | 227 → 236 | 228 → 235 |
| programs | 161 → 167 | 190 → 197 | 190 → 196 |
| downloaded at the overview | 14,229 → 15,244 KB | 22,946 → 23,961 KB | 25,690 → 26,706 KB |

- **Triangles** are down on `low` (−18k overview, −20k on foot) and `mid` (−32k, −42k): the code-built palms and neems were heavier than the pack’s palms (472 triangles, 166 at LOD1) and the megakit’s trees at their LOD1, and the puffs (about 170) heavier than the cards (4). On `high` they are up 86k and 76k: the palms and neems drawn at their full mesh, the doors at theirs.
- **Draws** are up 4 on `low`: one palm kind (its trunk and its leaves), the door frame’s two parts and the doors; the palms take one kind on `low`, two on `mid`, three on `high` (`herogrounds.js` `LEVELS`) for that reason, five kinds at two to four draws each having cost 10 on `low`. The far cards are a draw a kind, as the puffs were.
- **Bytes** grow 1.0 MB on every tier’s first load: the city kit’s `doorframe.glb` (574 KB) and `door.glb` (185 KB), and the palms’ `palmtree.glb` (220 KB). The kit’s AC unit was tried on the near houses and left out: its `prop.glb` is 768 KB for a 136-triangle box.
- **Textures** are the palms’ bark, its relief and its leaves, the city kit’s trim and glass, and each far kind’s picture (256 × 512, its mipmaps made by the chip).
- **Programs**: the cards’ Lambert, the beads’ and the dots’ steadier shaders, the palms’ and the doors’ materials.

## The flicker: how it was found

`scripts/dickansh-flicker.mjs` (its counting in `scripts/lib/flicker.mjs`, tested) holds the scene’s clock by hand and takes sixteen frames at each place two ways: `still`, the camera held and the party’s clock going on (what flickers by itself), and `pan`, the clock held and the camera turned 1.2 mrad a frame, about two thirds of a pixel (what crawls or pops as you look round). A pixel counts when its lightness changes by more than 12 (of 255) and straight back the next frame; smooth motion, the dancers’ and the camera’s, doesn’t. The flashing is turned off (`calm`), so the strobe and the drops aren’t counted. Each run also paints the pixels that reversed red over the frame, which is how each cause below was found.

Share of the frame that reversed, `main` → the branch:

| place | low, still | low, pan | mid, still | mid, pan |
| --- | ---: | ---: | ---: | ---: |
| the overview (`aim(0)`) | 4.7 → 7.6 % | 21.0 → 20.8 % | 20.5 → 12.8 % | 33.8 → 33.9 % |
| the overview from the west lawn (`aim(−1.2)`) | 5.8 → 7.3 % | 17.3 → 17.2 % | 15.4 → 16.3 % | 29.1 → 27.4 % |
| on foot on the carpet | 6.5 → 7.0 % | 12.7 → 12.5 % | 14.2 → 15.9 % | 19.6 → 19.1 % |
| on foot on the east lawn | 0.09 → 0.13 % | 2.9 → 3.1 % | 0.08 → 0.09 % | 4.0 → 4.2 % |
| on foot before the west house’s door (the branch only) | 0.01 % | 0.6 % | 0.01 % | 0.9 % |
| on foot in the court | 0.04 → 0.05 % | 2.5 → 2.8 % | 0.09 → 0.14 % | 3.4 → 3.9 % |
| on foot in the street, toward the mela | 0.20 → 0.20 % | 3.8 → 3.8 % | 0.25 → 0.25 % | 5.6 → 5.5 % |
| on foot in the street, back to the gate | 1.1 → 0.5 % | 4.6 → 4.6 % | 1.6 → 2.3 % | 5.8 → 6.3 % |

**Read with care.** The probe holds the clock it renders at, but the party’s show runs on its own clock from the moment the venue was built (`herostage.js` `partyT`), so two runs catch the beams, the lasers and the floor at different moments. At the overview and on the carpet, where the show fills the frame, the numbers say more about which beams were on than about any change: the `low` overview’s rise is a fan of stage beams over the screen that was pointing elsewhere in `main`’s run; the `mid` overview’s fall is the reverse. Out on the lawn, in the court and in the street the show is a small part of the frame, and there **nothing this lane changed moved the numbers beyond the runs’ own noise**; the court turning on `mid` is a little worse (3.4 → 3.9 %), where the palms’ leaves and the doors’ panels add fine detail.

## The causes, each ruled in or out

- **The lasers and the stage beams (ruled in: the most of the overview’s red with the camera held).** Beams 8 mm to 6 cm across (`herorave.js`) are a fifth of a pixel from 60 m and read as dashes. A beam (`herobeams.js`) is now never drawn under 1.5 px across, widened to it and dimmed by as much. The probe can’t show the gain: a beam that sweeps reverses every pixel it crosses whatever its width, so it counts the sweep, not the dashes. It is the standard cure for lines under a pixel, and is left in for a look on a real chip (“Left”).
- **Lit bulbs under a pixel (ruled in: the street’s and the court’s red as the eye turns).** The fairy lights down the houses, the mela’s strings, the wheel’s lamps: beads a few centimetres across that blink as they cross pixel centres. A lit bead (`herokit.js` `beadGrow`, tested) and the horizon’s fairy-light points are now never under 1.5 px, dimmed by the area they grew. In the street the share turning is the same (3.8 → 3.8 % on `low`, 5.6 → 5.5 % on `mid`): a dot of a pixel and a half still steps from pixel to pixel at a 12-level threshold. The mansion’s serial lights already kept 1.5 px (`herolights.js`).
- **The far trees’ crawling edge (ruled in, removed).** The puffs’ cut-out is turned by the wind by design; the far cards wear a still picture, mipmapped, cut at 0.4. The tree line is a few per cent of any frame here, so its share is inside the noise.
- **The crowd’s near and far cut (ruled in, the back-and-forth removed).** A copy at the 10 m cut was swapped between its two models on whichever side of it the eye was that frame, so a walker’s bobbing camera could swap someone to and fro. Now a copy is swapped only half a metre past the cut, either way (`lib/three/crowd.js` `closeOf`, tested); the one pop as you pass is left. The probe’s walker stands still, so it doesn’t show this either way.
- **The garden’s LOD swaps (ruled out).** `herogrounds.js` already keeps two cut-offs apart (`plantLod`: 42 and 54 px), so a plant at its threshold holds its shape.
- **Far surfaces fighting in depth (ruled out at these places).** The road’s dashes stand 6 mm proud of the asphalt and the lanes 15 mm over the ground; with the foot planes (0.15 to 1,400 m, 24 bits) the step at 100 m is about 4 mm and at 200 m 16 mm, so the street’s far dashes could fight past about 120 m, but no dash or lane is red in any heat map: the haze has them by then.
- **Shadows (ruled out).** Only his spotlight casts one (none on `low`); no shadow edge is red at any place.
- **The sky’s and the fog’s banding, the sprites’ sorting, a stale bound (ruled out).** None is red in a heat map: the clouds drift too slowly to reverse in a frame, the glows add (no order to get wrong), and the garden’s batches test each plant against the frustum themselves.
- **What remains.** At the overview and on the carpet: the LED floor’s patterns, the paper and petals falling, the moving heads and the beams sweeping, a pixel or two across from 60 m and moving by design (the calm switch stills only the flashing). In the court and the street, turning: the windows’ glazing bars, the railings, the kerbs’ stripes and the bulbs, fine high-contrast detail at a pixel’s width. That is the antialiasing’s job (four samples on `mid`, FXAA on `low`), and in software GL at 800 × 500 the probe sees more of it than a real screen would.

## Left

- **The houses from a house pack.** Kenney’s City Kit (Suburban), CC0, is in the owner’s R2 bucket (`docs/assets/city-packs.md`) and kenney.nl refuses this container (403 for every page); with his keys `node scripts/r2-packs.mjs fetch kenney/city-kit-suburban`, then its houses, recoloured to Granby’s plaster, could stand in the near rows. The city kit’s three buildings were looked at again and left: brick downtown blocks of four to eight storeys.
- **The hedge**: still 48 boxes; the megakit’s `Bush_Large` along it would be about 128 bushes, 44k triangles at LOD1, more than `low` can take without something else going.
- **The street lamps**: the street kit’s lamps are post-top lanterns; a lamp with an arm over the road is a model to ask for (a gen3d job on the owner’s desktop, `desktop-jobs`; not filed).
- **The cars**: no kit has one.
- **The crowd’s one pop at 10 m**: a dithered cross-fade over the half-metre band would hide it.
- **The tulsi** is the megakit’s common bush, which reads red-flowered at night; a plant closer to holy basil isn’t in the kits.
- **The gate and the island** weren’t measured in this lane: the probe’s places are the party’s and the court’s.
- **The flicker the owner sees is not shown to be less.** The probe found its causes, but at the places a visitor stands outside the show its numbers did not move. The next steps: look on a real chip and a supported tablet at the overview and the street, before and after (the 1.5 px floors, the far cards); give the probe the show’s clock (`partyT` held with the frame’s) so the overview’s runs compare; and if the glazing bars and the kerbs crawl there too, a temporal antialiasing pass is the cure that fits, a decision for the whole world.
- **A real chip**: all of this is software GL.
