# The core worlds, audited: Coruscant, Naboo, Kamino, Geonosis

2026-12-06, the lane “The core worlds” of the owner’s audit of every landable world (pull request #1694). Everything here was drawn in headless Chromium on software GL (SwiftShader, 4 cores), through the dev server with `VITE_ASSET_BASE=https://assets.tilakpatell.com`, so the three worlds with a level pack (Naboo, Kamino, Geonosis) drew the game’s levels from the public bucket: it is reachable from the cloud now (the hand-off said not). Frame times mean nothing here; draw calls, triangles, heights and positions do. No pictures are kept: each is remade by the command beside it.

## How it was looked at

- **The row.** `QUALITY=mid VIEW=640x360 JSON=1 BUDGET=1 BUDGET_REPORT=1 node scripts/galaxy-check.mjs surface <world>`.
- **The places.** A probe script of the session’s own (not committed: it is `scripts/surface-shot.mjs` with more verbs) kept one page open a world and, for each place, teleported there (`__surfaceDo('teleport', …)`), waited for the level’s cells, and took the picture from two sides near and one from the air (`__surfaceScene.view`); it read every person’s height against the ground under them (`scene.children` named `life`, each holder’s y beside `__surfaceScene.heightAt`), and every floor over a spot by teleporting down through it (`teleport(x, z, null, y)` gives the highest floor at or under y).
- **What the calls go on.** `DIAG=1` is not usable on the node renderer: it turns `info.autoReset` off and counts across two frames, so “all” reads twice the frame (Coruscant: “all 621” beside “calls 312”) and each group’s share is a running total. Instead: the visible meshes under each of the scene’s top groups, a material a draw.
- **The game’s levels, offline.** A pack’s `level.json` and its cells’ instance records (`src/lib/level/instances.js`) say which meshes a tier keeps and where each instance stands; its `terrain/near.png` through `src/lib/level/png16.js` is the ground’s height anywhere. Both were read in Node, which is how the canal under Naboo’s Royal Starship, the mesa under Dooku’s hangar and Kamino’s missing walkways were measured without waiting ten minutes a picture.

## What was wrong, and what was done

| world | what was wrong | what was done |
| --- | --- | --- |
| Coruscant | Free roam ran on the city’s floor 330 m under the platforms: camps, tents and lookouts laid on it, their “?” marks on the compass 1.3 km off, none reachable | `roam: false` on the site, read by `roam.js`’s `roamOn` |
| Coruscant | A 2 m slot the width of the plaza between the Temple’s plaza (to z 330) and the Temple’s foot (z 332); the Temple’s door 70 m back across the plaza | the plaza runs to z 334, under the foot; the door at z 327.5 |
| Coruscant | The Senate’s drum 24 m from its plaza across open air, its pods beyond the plaza’s edge | the Senate against the plaza’s edge, the pods on the plaza |
| Coruscant | 500 Republica’s model (101 m across, 330 m tall) stood on the platforms’ level with nothing under it; the built tower’s veranda went when the model came, so the bridge ran 14 m into its wall and C-3PO stood inside it; a teleport to the veranda fell | a column of the city under it, the veranda a deck of its own against the wall where the bridge comes in |
| Coruscant | The Senate’s aides and CoCo Town’s walkers walked a straight line that left their bridges (6 m off the deck by its far end); the Jedi on the plaza, the mouse droids, the commuters and Order 66’s clones could wander off their decks; off a deck a person is drawn on the city’s floor, 330 m down | a lane each way along the bridge (`lane`); spreads and roams inside the decks; `sites/coruscant.test.js` holds every person, want, door, ride and quest spot to a deck |
| Coruscant | Dex’s door 3 m inside the diner’s wall (the prompt came only pressed against it); the Outlander Club solid over the built club’s 16 m depth, 3.5 m of air before the model’s front | the door at the diner’s own arch; the club solid over the model’s walls, its door at its portal |
| Geonosis | Count Dooku’s hangar across the slope of a mesa (the game’s ground 0 m at its top and -45 m at its foot within 40 m), buried to its roof, its mouth to the slope | its mouth where the face meets the plain, its back to the rock, its pad on the plain, the sailer on the pad |
| Geonosis | People stood on the highest thing the level has over their spot: the forward post’s clones at 15 to 66 m on the canyon’s rim (ground 0), the droids by the wreck at 44 to 55 (ground 17 to 30), a foundry worker at 58 (ground -2) | `level` on those rows; the droids on the easy ground below the wreck |
| Naboo | The same: the palace guards on the palace’s roof at 53 to 60 m, citizens on roofs at 14 and 18, Jar Jar at 20, Gungans at the battle at 14 to 36, Padmé and Anakin on Varykino’s roof at 11 (out of reach of a word) | `level` on every row near a roof; the guards on the terrace before the doors; Padmé and Anakin on the lawn |
| Naboo | The Royal Starship lay in a canal: the ground at [-250, 10] is 3.4 m down, 1.3 m under the water | on dry ground east of the canal, by the hangar |
| Naboo | The palace’s plaza was meadow to the palace’s steps: tall grass, and the ground the meadow’s green | a place, “The Palace Plaza”, whose flat keeps the grass and the cover off, and its paving in the ground map |
| Kamino | Each of the game’s three pads an island at every tier: the level’s fit leaves out 76 of its 91 walkway and corridor floors at mid (82 at low, 77 at high), so the parade ground and Jango Fett’s platform could not be walked to, and the quest that sends you to the platform could not be done | seven flights of walkway from the landing pad’s rim (-26.19 m) up to the parade pad’s (-22.77), 231 m, and a bridge on to Jango’s platform |
| Kamino | The facility’s three Kaminoans stood 43 m under their floor (no floor at -22 there: the next under it is at -65.5); Boba Fett stood on the sea’s floor (no deck at [160, 300]); Jango Fett and his quest’s spawn stood inside the ship parked on his platform | the Kaminoans on the landing pad; Boba and Jango on the platform’s clear deck |
| Kamino | “Take the gunship up to the Venator” at the pad’s edge, and no gunship | a gunship standing off the pad there |

## What the calls go on

The landing’s view at mid, visible meshes by the scene’s group (a material a draw; shadow casters draw again in the sun’s cascades):

| world | the frame | the crowd (`life`) | the ground war’s figures (`ground`) | `things` | the level (`level`) |
| --- | --- | --- | --- | --- | --- |
| Coruscant | 312 calls, 0.86M | 173 | 190 (150 casting) | 213 | none |
| Kamino | 465 to 750 calls, 0.45M to 0.67M | 122 (105 casting) | 154 (140 casting) | 21 | 69 batches |
| Naboo | 959 to 1,455 calls, 1.26M to 1.41M | 444 (238 casting) | 396 (360 casting) | 234 | 24 batches |
| Geonosis | 801 calls, 3.4M | not split | not split | not split | 16 batches, 0.93M |

So the “extra draw calls on the sea worlds never traced” (the hand-off’s “The seas and bases”) are the people: a figure is 4 to 18 meshes, each its own draw and most of them shadow casters, and Naboo’s landing has some sixty of them in view between the crowd and the ground war. The sea is one draw. The lever is in the engine’s figures (`actors.js`, `ground/groundFigures.js`), not in a site’s data.

## The level packs, as they draw

- **Kept by the fit.** Naboo at mid draws 3,177 of its 17,229 instances (540 of 795 meshes dropped: the plaza’s paving, most of the palace’s walls, the canals’ walls); roofs stand with no walls under them. Kamino drops 825 of 1,084 meshes at mid, its walkways’ decks among them.
- **Maps the bucket lacks.** Naboo logs `the naboo level is incomplete: tex/t_nab_building_12_nam__orm_….256.ktx2 did not load`, one of the 15 its pack’s README lists; the meshes that wear them draw flat blue-grey, and the palace’s domes near black.
- **The baselines.** `lab/baseline/surface-{mid,high}.json` were made with no pack loaded (Geonosis at mid: 164 calls, 0.66M triangles), so `BUDGET=1` fails every pack world on its +10 % rule whatever a lane does: with its pack Geonosis draws 801 calls and 3.4M triangles at the landing, over mid’s row (500, 1.5M) too.

## The numbers, before and after

`QUALITY=mid JSON=1 BUDGET=1 BUDGET_REPORT=1 node scripts/galaxy-check.mjs surface <world>`, software GL, the landing’s view. “Before” is this branch’s first run (main as it was, 2026-12-06 morning); “after” is with the lane’s changes and main’s engine fixes (#1685) merged in.

| world | before: calls, triangles | after: calls, triangles | the mid row (500, 1.5M) | baseline row before (made with no pack) |
| --- | --- | --- | --- | --- |
| Coruscant | 312, 0.86M | 326, 0.93M (things 107 visible meshes, from 213) | under | 220, 1.10M: made again |
| Geonosis | 801, 3.41M | 790, 3.41M | **over**: the level alone is 0.93M of 2,062 instances | 164, 0.66M: not made again |
| Naboo | 959 to 1,455 (views) | 917, 1.21M (the level 14 batches, 0.20M; 3 of its maps failed) | **over** on calls | 586, 1.39M: not made again |
| Kamino | 465 to 750 (views) | 678, 0.59M (the level 69 batches, 0.21M) | **over** on calls | 99, 0.70M: not made again |

Coruscant’s calls are its people (the crowd 165, the war’s figures 85 at the landing); the waysides on the city’s floor and the statues’ thirty draws are gone from `things`. The pack worlds’ rows were not made again: all three are over mid’s row with their pack in (Geonosis on calls and triangles, Naboo and Kamino on calls), and a new baseline would hide it; and under software GL the check, run two worlds at once, waited out its ten minutes before Naboo’s and Kamino’s cells were in (each was run again alone, with `DRAW_WAIT=2400000`, for the numbers here). Geonosis is the worst; its split is the level 16 batches and 0.93M triangles, the rest the site’s rock scatter, the people and the war.

## Left

In the hand-off’s “Left” (`docs/superpowers/HANDOFF-galaxy.md`, “The core worlds, what the audit left”).
