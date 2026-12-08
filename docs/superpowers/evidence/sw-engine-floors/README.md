# Floors and heights: who stands on what

The numbers behind the entry of the same name in `docs/superpowers/landed/galaxy.md` (2026-12-06, `claude/sw-engine-floors`).

## The names

Every `level.json` under `public/models/galaxy/bf2017/levels/` (29 packs and districts) was read for meshes the game places and never draws, and for ceilings.

| name | packs that place it | what it is | before | now |
| --- | --- | --- | --- | --- |
| `square_shadow_01` | bespin 5, endor 4, endor/bunker 14, endor/station 5, geonosis 1, geonosis/second 8, kashyyyk 24, kashyyyk/second 33, kessel 4, naboo 3, naboo/hangar 3, naboo/market 7, tatooine 2, kamino/venator 5 | a 10 m square of two triangles that only casts a shadow | drawn, and a floor at its height | `PROXY`: dropped on every tier |
| `square_invisible_castshadow_castradiosity` | kessel 3 | the same | the same | `PROXY` |
| `forestbase_treeshadow_01` | endor/village 4 | a tree’s shadow caster, 18 m wide and 0.7 m thick | the same | `PROXY` |
| `arcticbase_shadowplane_01`, `kes_enlightenshadowblocker_01`, `…enlightenproxy…` | none (the builder leaves them out) | lighting stand-ins | not placed | `PROXY`, should a pack place one |
| `…ceiling…` (not `floorceiling`) | 194 mesh names placed 4,399 times over bespin, endor, geonosis, hoth, kamino, kashyyyk, kessel, naboo, scarif, tatooine, yavin and a space map; 1,979 of those placings thin and 2 m wide by their bounds | ceilings and their lights | a floor where thin and 2 m wide, or 4 m wide with a hull | a box, never a floor (`lid`) |

Left as they were: `fakeshadow_01` (bespin/m2bes 15, paint), the `…occlusion…` domes on Kamino (under a metre), `towerhugesection07_gameplaycollision` (Bespin, drawn on ultra only), `csg_planeblack_01`.

## Who stands at what height

Counted in a browser (software GL, `?quality=mid`, 640 × 360, the packs from the bucket) at the landing, once the level round it had streamed in: every figure the site’s people hold that the fog does not hide, by the height it is stood at, rounded to a metre. Before is `main` at `be3cfd19`; after is this branch. Both runs hold the clock and seed the random numbers alike, so the same people are compared one by one (a roamer’s spot differs by a few metres between runs).

| world | figures counted | before | after | the same, one by one |
| --- | --- | --- | --- | --- |
| Coruscant (decks of its own, no pack) | 34 of 60 | 31 at 0 m, 3 at −330 m | 33 at 0 m, 1 at −330 m | 32 of 34: the two Senate aides |
| Utapau (ground, no pack) | 25 of 25 | 18 at 4 m, 4 at −1 m, 1 each at 3, 28 and 32 m | 17 at 4 m, 1 at 6 m, the rest the same | 24 of 25: one roamer up a 1.2 m step, onto a floor at 5.6 m |
| Kamino (pack; every figure has a `level`) | 44 of 44 | 29 at −23 m, 8 at −26 m, Boba Fett at −31 m | 28 at −23 m, 8 at −26 m, Boba Fett at −31 m | 38 of 44: three Kaminoans, three aiwha in flight |
| Bespin (pack; `main`’s data, before its lane’s repairs) | 38 of 63 | 13 at 1 m, 7 at 12 m (four of them on the shadow plane’s 11.8 m), 3 at the fall line; you at −40 m | 16 at 1 m, 3 at 12 m, 3 at the fall line; you at 0.68 m, on the platform | 30 of 38; see below |

Coruscant’s two: the Senate aides’ spot (290, 40) has a deck that is built after they are first stood; on `main` they walked the land 330 m under it until then and were 49 m off when it came. They now wait (`overVoid`) and are set down on it. C-3PO at −306, 70 has no floor within 6 m and stays: his lane’s.

Kamino’s three Kaminoans (`level: -22`, with no floor within 18 m under it) stood at −50.7 and −40.4 m on small pieces they had walked under, lifted onto them; they are now on the −65.5 m floor they were set down on, or moved to the −40.4 m piece nearest them. Their `level` is their lane’s. Boba Fett’s spot (160, 300) is 2 m off his pad’s footprint: on `main` he reached the pad by walking the sea bed until it streamed in over him; one run of this branch before `nearestFloor` left him waiting 340 m down, and with it he is on the pad.

Bespin’s eight: the four who stood on the shadow plane (11.8 m, inside the central tower) stand on a floor (three at 10.1 m, one at −6.3 m); two who were on pieces at 5.8 and 10.8 m are on the 0.8 m floor, one of them with a 10.1 m floor over him that no longer lifts him; one who stood on a roof at 36.8 m with nothing under it but the fall line is on the 0.8 m floor 13 m away, where he waited for it; a cloud car flies. A ceiling at 8.4 m under Vader is gone from his stack, but Vader, Luke and a guard still stand at 11.77 m, on a roof over a floor at 0.67 m: a real piece with a hull, which no name tells from a deck (the lane has since moved them, its pull request #1697). You, at the landing, stood at the fall line in every run of `main` (the platform’s floor streams in after you are put down) and stand on the platform now (`resettle`).

## Put somewhere, and walked under

The same browser, on Bespin with `main`’s data; each line is the height in metres you or a figure stood at.

| what was done | before | after |
| --- | --- | --- |
| the dev `teleport` to −3.7, −15.7, inside the central tower | 11.8 (the shadow plane) | 10.1 (the floor) |
| the dev `teleport` to 0, 20 (`surface-shot.mjs bespin 0,-10,30,0`’s stand) | 11.8 | 5.8 |
| stand at the corridor’s door (−20, −100, the floor at 1.48), go in, wait six seconds, come out | −40: the level’s cells went while you were in, the door’s floor was not back, and you stayed at the fall line | 0.84: the floor at the way out (−20, −106), set down as its cell came back |
| one of the site’s people walked a metre a step along 13 m of the tower’s floor, through a 1 m hole in it | 5.8, 5.8, −40, then 10.9, 10.9, 10.9, 10.9, 10.8, 10.8, 10.9, 10.9, 10.9, 11.8: lifted from the hole onto ceilings and the shadow plane 50 m over it | 0.8, 0.8, −40 and there it stays: nothing lifts it (and of its own accord it does not step into the hole: `drops`, `overVoid`) |

On Utapau the same walk across Pau City’s bridge found the deck 0.3 m over the pit’s floor at its middle (−41.3 over −41.6), the same before and after: the 20 m the audit saw is not at that spot in `main`’s data, and the rule is held by `walker.test.js`’s bridge (20 m over the land: under it for 80 m, never lifted; on it, walked to its end and down).

## Set down from the sky, on a game level over real ground

Before `firstFrom`, every figure with no `level` was first set down on the highest floor over its spot. The core worlds’ lane measured Naboo’s palace guards on the palace roof and Geonosis’s clones on the canyon’s rim. Counted here the same way (`main`’s data, the branch before `firstFrom` against after it): every figure with no `level` that stood more than 6 m over the land, a flyer’s own `y` aside.

| world | over 6 m with no `level`, before | after |
| --- | --- | --- |
| Naboo | 10: two clone troopers on the palace roof (52.8, 60.3 m), three Theed citizens on roofs (13.9 to 20.3 m), Jar Jar (20.7 m), Qui-Gon (16.2 m), three shaak on roofs (21.9 to 39 m) | 0 (the highest, 7 m, on a floor 4 m up a step) |
| Geonosis | 10: four clones on the rim (15.2 to 66.4 m over their post), four Hutt enforcers 28 to 34 m over theirs, two 6 m over theirs | 1: an enforcer on a terrace 6.1 m up |
| Kashyyyk | 7: three Wookiees in the tree’s crown (41.6, 66.7 and 336.1 m), two battle droids and an AT-RT on the canopy (9.8 to 11.3 m) | 0 |
| Tatooine, Scarif | 0 | 0 |

None of the 27 was meant to stand there: no site with a pack over real ground puts its people more than 6 m up without a `level`. The worlds of decks (Bespin, Coruscant, Kamino, a `fall` line) keep the highest floor.

## The soldier’s body on a level’s decks

Kamino at mid, the level’s Rapier engine running: the dev `teleport` to a spot, then your height read three times over six seconds.

| spot | before | after |
| --- | --- | --- |
| the landing pad (0, 0: the level’s own collider) | −26.24, grounded | −26.19, grounded |
| the parade pad (231, 167: a site floor at −22.77) | −23.41, grounded: on the level’s plate under the site’s deck, sunk 0.64 m into it | −22.77, grounded, still |

The core worlds’ lane measured the same spot falling (−23.87, vy −5.9) and being set back, over and over; here it came to rest on the plate under the deck. Either way the engine had no deck. The walkways and the bridge (110, 88 and 232, 233) are that lane’s, not yet on `main`, so they were not probed here.
