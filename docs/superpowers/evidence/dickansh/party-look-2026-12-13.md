# The party at Granby Ct, its look (2026-12-13)

The party-look lane of the work on Dickansh’s world: the ground, the light in the air and the near field at the party. Measured by `node scripts/dickansh-cost.mjs --tiers low,mid --places party,party-foot`, `main` at `e05941a9` against the branch, 1280 × 800, software GL (counts, bytes and pictures; frame times here say nothing). The pictures were looked at, at `low` and `mid`, from the overview, the carpet, the porch (`x 6, z −22`) and the lawn by the floor (`x 17, z 20`); they are not committed (`--shots <dir>` remakes them).

## What it costs

| the party | low | mid |
| --- | --- | --- |
| draws, overview | 224 → 225 | 297 → 304 |
| draws, on foot | 219 → 220 | 299 → 305 |
| triangles, overview | 684,768 → 684,784 | 1,641,445 → 1,641,477 |
| triangles, on foot | 678,879 → 678,895 | 1,734,406 → 1,734,446 |
| textures | 169 → 170 | 211 → 221 |
| programs | 147 → 147 | 173 → 174 |
| downloaded at the overview | 14.0 → 14.0 MB | 19.8 → 20.6 MB |

- **One draw on every tier**: the rave’s heads’ pools on the grass (`herorave.js`, one instanced glow; no light, so the venue’s lights stay as many as they were built). Its picture is the tenth more texture on `low`.
- **Six more on `mid`**: the materials the house kit’s scans are worn on (`herosurfaces.js`) leave the merged plain draws (`herokit.js` `flatten` keeps a scanned material its own): the lawn, the turf, the drive, the carpet, the gold, the stall timber, the trusses, the scaffold, the brass, the white plinths and the pool deck, most of which were already draws of their own (only those the same but for their colour merge above `low`).
- **0.74 MB more on `mid`**: the house kit’s grass scan (`public/cc0/galaxy/grass`, 740 KB). The metal plate and the sandstone were already loaded by the time the party is (the bytes rose by the grass alone); the velvet’s relief is 9 KB. No file is added to the repository; the carpet’s pile is a picture made in code (256 a side). Dickansh’s world has no `WORLD_MB` row (its own loading screen, behind its password), so none changes.
- **Triangles**: the same, but for the pools’ quads.

## The garbage a step makes

The smooth lane’s measure (`scripts/dickansh-smooth.mjs --tiers low --parts steady`, from its pull request #2008, run on this branch with that one merged in a scratch copy) found the tube men’s sway (`heroprops.js` `tubeMen`) taking a new matrix at every joint, every frame. They take kept ones now:

| low | before | after |
| --- | --- | --- |
| the tube men’s own site, overview | 26.6 KB a step | gone from the list |
| the tube men’s own site, on foot | 29.7 KB a step | gone from the list |
| all of the step, overview | 366.1 KB | 366.7 KB |
| all of the step, on foot | 506.4 KB | 470.0 KB |

The overview’s total held because another site, a string `replace` that isn’t in this lane’s files, measured 38 KB in the second run. Most of what is left is three’s `multiplyMatrices` (about 100 KB, from every caller: the crowd’s, the walk’s), the crowd’s `update` (`crowd.js`, 54 KB, the people-animation lane’s) and on foot `granbyplan.js`’s `blocked` (89 KB, which the smooth lane has in hand).

## What it looks like

- **The air**, overview and on foot, `low` and `mid`: the lasers were hard lines to the frame’s edges, a dozen at once in a groove; they are threads of light now, 50 m long (were 70) at about half the strength, fading along their length and through the air between them and the eye (`herobeams.js` `HAZE`, 0.009 a metre: from the overview, 60 m off, a beam keeps about three fifths). The beams’ hot spot at the lamp is 1.8 times the rest (was 2.5) and their fall along the cone is squared; a beam fades out between 24 and 4 m from the eye (was 16 and 3). The rave’s heads are at 0.65 (were 1), the couple’s spotlight at 0.28 (was 0.55: across the lawn it was a solid cream wedge).
- **The near field**, on the carpet: petals and paper filled the frame, drawn 0.2 to 0.24 m and up to 6% of the screen. They’re 0.12 to 0.15 m now, none over 3% of the screen, and within 7 m of the eye only a share of them is drawn (by each point’s seed, so none flickers), fewer and fainter the nearer (`herofx.js` `THIN`). The view down the carpet is the party, not a wall of petals.
- **The bulbs**: the arches’ and the heart’s were three times white, every one the same white disc; they’re small (5.5 cm, were 8) and 1.3 times warm amber, pink or blue, so they read as bulbs at `low` and bloom softly above it.
- **The ground**, `mid`: the turf either side of the carpet shows the grass scan’s blades; the lawn takes the same at full strength over its mown stripes, with a sheen from the moon (roughness 0.78), though in the party’s dark it reads as texture only near the eye; the carpet shows a pile.
- **The props on foot**, `mid`: in front of the porch the pool deck was flat grey; it’s stone now, as the steps are. On the lawn by the floor the heads’ beams beside the eye were white wedges to the top of the frame; they’re a faint haze now, and the beams across the floor still read.
- **`low`**: the ground stays its flat colours (the cheap path; `dress` does nothing there), but the air, the near field and the bulbs are the same changes.

## Not done

- The lawn is lit by glows (the pools, the lamps’ pools in `herolights.js`), which light no normal, and by the moon and four point lights: its grain shows near the eye only. A real light on it would rebuild every material; a brighter stripe would change the owner’s design.
- The mansion already wore its plaster, stone and tile relief (`mansionfacade.js`), and its front at `mid` read the same before and after; its roof tiles are still a picture made in code, the neighbours still boxes in the kit’s draws.
- No new maths: the shaders’ changes retune fades and constants the beams and the points already had, and add one `smoothstep` of the same kind, so nothing is proved in Lean.
- The white boards along the carpet show blank under the made-up museum the measures seal: look at them with the owner’s.
- `heroset.js` is 835 lines, over the 800 a file keeps to (it was 829): its fx rows (paper, petals, sparks) are the part to move out next.
- Meshy, which the owner now prefers to anything of poor quality, was not used in this pass: the rope posts, the arches and the gold read well with their scans, but the food stalls, the mansion’s roof and the near houses, all built in code, are the next candidates for Meshy models (with a `.lo` cut each, paid for in triangles).
