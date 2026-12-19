# Ship hit shapes against the ships as drawn

What every ship a visitor can shoot, be shot in or fly into is tested against, and how far that is from the model as drawn, ranked worst first. Measured 2026-12-17 on the cloud builder (software, no GPU) by

```
node --import ./scripts/lib/src-imports.mjs scripts/ship-hit-shapes.mjs --md
```

(2,000 rays a ship, seed 1, as `scripts/hull-fit.mjs` casts them; `scripts/ship-hit-shapes.test.mjs` holds the method).

## 1. What a shot and a crash are tested against

| where | what is tested | against |
| --- | --- | --- |
| the map, your bolt on a hunter | `src/components/universe/hunterRules.js:1377` and `:1383` | a swept sphere (`hitRadius`, `size × 0.9 + 0.12`, or the hull's radius), then the kind's drawn hull (`segmentHit`, `grazeHit`) from `src/components/universe/hitHulls.js`, made from the model the fleet hands out: 900 triangles for a fighter, 4,000 big, 16,000 a capital (`HULL_TRIS`); a sphere alone until that hull is made |
| the map, a hunter's bolt on you | `src/components/universe/hunterRules.js:1347` | a swept sphere round you (`SHIP_R`, or your `hitR`): **a sphere** |
| the map, a hunter ramming you | `src/components/universe/hunterRules.js:1245` | a swept sphere (`RAM.reach + size`): **a sphere** |
| the map, your ship into a hull | `src/components/universe/shipHits.js:85` | a sphere of your body (`probeSphere`) against the other's hull |
| the wars' battles | `src/components/universe/battle.js:178` (`shipHit`), `:192` (crash) | a swept sphere, then the hull where there is one; a crash is a probe sphere against the hull |
| the galaxy's fights | `src/components/galaxy/hulls.js` | the hull files of their own (`public/models/galaxy/hulls/<kind>.bin`, `src/data/galaxyHulls.json`) |
| the capital fight | `src/runtime/imperial/capital/battle.js:123` | **a sphere** (`foe.radius`); parts by `PART_REACH` round a point. The capital ships lane's to replace (7800614079): listed, left |

## 2. How far each is from the model, worst first

`budget` is the hull's triangles: a ship's parts row's (`lib/combat/shipParts.js`), or, for a ship with none, the 900 the map's `hitHulls.js` keeps for a fighter. `disagree` is the share of rays on which the hull and the model differ (one meets the ship and the other does not, or they meet over a twentieth of its length apart). `worst miss` is an upper bound: where they meet apart, the distance between the two points; where one meets and the other does not, the depth of the ship along that ray. It is in metres at the length `src/data/hulls.js` gives, or in lengths where the table has no row. `own regions` counts each gun, engine, bridge, shield and turret with a region of its own, with those placed by hand in brackets.

| ship | file | budget | disagree | worst miss | a bolt | own regions (by hand) | row |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `deathstar2` | `models/galaxy/deathstar2.glb` | 574 | 42.8% **over 3%** | 0.580 of its length (no row) | 3.2 µs | none: a parts row is owed | the galaxy's model table |
| `freighter` | `models/galaxy/freighter.glb` | 678 | 33.8% **over 3%** | 33.9 m | 3.1 µs | none: a parts row is owed | the galaxy's model table |
| `xwing65` | `models/galaxy/hero/xwing.glb` | 618 | 21.6% **over 3%** | 9.6 m | 2.2 µs | none: a parts row is owed | the galaxy's model table |
| `trifighter` | `models/galaxy/trifighter.glb` | 624 | 17.5% **over 3%** | 3.4 m | 1.8 µs | none: a parts row is owed | the galaxy's model table |
| `hacienda` | `models/universe/war/hacienda.glb` | 842 | 16.0% **over 3%** | 1100.7 m | 2.3 µs | none: a parts row is owed | the galaxy's model table |
| `fang` | `models/galaxy/fang.glb` | 613 | 13.8% **over 3%** | 0.619 of its length (no row) | 1.6 µs | none: a parts row is owed | the galaxy's model table |
| `eta2` | `models/galaxy/hero/eta2.glb` | 636 | 13.1% **over 3%** | 0.621 of its length (no row) | 1.7 µs | none: a parts row is owed | the galaxy's model table |
| `punishingone` | `models/galaxy/punishingone.glb` | 746 | 11.2% **over 3%** | 0.578 of its length (no row) | 2.1 µs | none: a parts row is owed | the galaxy's model table |
| `gunboat` | `models/galaxy/gunboat.glb` | 831 | 10.4% **over 3%** | 0.549 of its length (no row) | 2.3 µs | none: a parts row is owed | the galaxy's model table |
| `zeta` | `models/galaxy/zeta.glb` | 815 | 10.2% **over 3%** | 0.909 of its length (no row) | 2.1 µs | none: a parts row is owed | the galaxy's model table |
| `twilight` | `models/galaxy/twilight.glb` | 755 | 10.1% **over 3%** | 0.831 of its length (no row) | 1.5 µs | none: a parts row is owed | the galaxy's model table |
| `bwing` | `models/galaxy/bwing.glb` | 845 | 9.6% **over 3%** | 30.6 m | 1.6 µs | none: a parts row is owed | the galaxy's model table |
| `fedbattleship` | `models/universe/war/fedbattleship.glb` | 778 | 9.4% **over 3%** | 580.2 m | 2.0 µs | none: a parts row is owed | the galaxy's model table |
| `naboocruiser` | `models/galaxy/naboocruiser.glb` | 831 | 8.8% **over 3%** | 0.807 of its length (no row) | 1.5 µs | none: a parts row is owed | the galaxy's model table |
| `arc170` | `models/galaxy/arc170.glb` | 724 | 8.7% **over 3%** | 10.5 m | 1.6 µs | none: a parts row is owed | the galaxy's model table |
| `coreship` | `models/galaxy/coreship.glb` | 861 | 8.3% **over 3%** | 0.612 of its length (no row) | 2.0 µs | none: a parts row is owed | the galaxy's model table |
| `ghost` | `models/galaxy/ghost.glb` | 817 | 8.1% **over 3%** | 27.0 m | 2.7 µs | none: a parts row is owed | the galaxy's model table |
| `gauntlet` | `models/galaxy/gauntlet.glb` | 796 | 7.6% **over 3%** | 0.521 of its length (no row) | 1.5 µs | 7 (3) | the galaxy's model table |
| `shuttle` | `models/galaxy/shuttle.glb` | 772 | 7.3% **over 3%** | 16.1 m | 4.6 µs | none: a parts row is owed | the galaxy's model table |
| `razorcrest` | `models/galaxy/surface/razorcrest.glb` | 740 | 7.2% **over 3%** | 0.476 of its length (no row) | 2.7 µs | none: a parts row is owed | the galaxy's model table |
| `uwing` | `models/galaxy/uwing.glb` | 614 | 7.1% **over 3%** | 7.0 m | 1.8 µs | none: a parts row is owed | the galaxy's model table |
| `executor` | `models/galaxy/executor.glb` | 832 | 7.0% **over 3%** | 0.177 of its length (no row) | 3.0 µs | none: a parts row is owed | the galaxy's model table |
| `nubian` | `models/galaxy/nubian.glb` | 622 | 6.7% **over 3%** | 0.527 of its length (no row) | 1.4 µs | none: a parts row is owed | the galaxy's model table |
| `superlab` | `models/universe/war/superlab.glb` | 795 | 6.4% **over 3%** | 228.9 m | 3.2 µs | none: a parts row is owed | the galaxy's model table |
| `moncal` | `models/galaxy/moncal.glb` | 864 | 6.3% **over 3%** | 385.4 m | 3.0 µs | none: a parts row is owed | the galaxy's model table |
| `vwing` | `models/galaxy/vwing.glb` | 884 | 6.0% **over 3%** | 2.6 m | 2.2 µs | none: a parts row is owed | the galaxy's model table |
| `ig2000` | `models/galaxy/ig2000.glb` | 626 | 5.9% **over 3%** | 0.363 of its length (no row) | 2.6 µs | none: a parts row is owed | the galaxy's model table |
| `hyena` | `models/galaxy/hyena.glb` | 869 | 5.5% **over 3%** | 5.4 m | 3.7 µs | none: a parts row is owed | the galaxy's model table |
| `councildread` | `models/universe/war/councildread.glb` | 713 | 5.5% **over 3%** | 241.8 m | 1.4 µs | none: a parts row is owed | the galaxy's model table |
| `cloudcar` | `models/galaxy/cloudcar.glb` | 871 | 5.1% **over 3%** | 0.354 of its length (no row) | 2.1 µs | none: a parts row is owed | the galaxy's model table |
| `vulture` | `models/galaxy/vulture.glb` | 808 | 4.5% **over 3%** | 2.6 m | 2.7 µs | none: a parts row is owed | the galaxy's model table |
| `sentinel` | `models/galaxy/sentinel.glb` | 799 | 4.2% **over 3%** | 0.776 of its length (no row) | 1.5 µs | none: a parts row is owed | the galaxy's model table |
| `houndstooth` | `models/galaxy/houndstooth.glb` | 894 | 3.9% **over 3%** | 0.398 of its length (no row) | 1.4 µs | none: a parts row is owed | the galaxy's model table |
| `delta7` | `models/galaxy/delta7.glb` | 820 | 3.8% **over 3%** | 2.9 m | 2.7 µs | none: a parts row is owed | the galaxy's model table |
| `n1` | `models/galaxy/n1.glb` | 633 | 3.5% **over 3%** | 0.544 of its length (no row) | 1.3 µs | none: a parts row is owed | the galaxy's model table |
| `tiestriker` | `models/imperial/tie-striker.glb` | 3694 | 2.9% | 9.9 m | 4.7 µs | 4 (0) | its parts row |
| `providence` | `models/galaxy/providence.glb` | 2486 | 2.9% | 243.9 m | 2.5 µs | 7 (5) | its parts row |
| `cruiser` | `games/meshy/saucer.glb` | 5539 | 2.8% | 3.3 m | 5.2 µs | 2 (0) | its parts row |
| `tie` | `models/imperial/tie-fighter.glb` | 3158 | 2.8% | 8.0 m | 3.8 µs | 4 (0) | its parts row |
| `transport` | `models/galaxy/transport.glb` | 5955 | 2.7% | 20.4 m | 11.4 µs | 7 (3) | its parts row |
| `falcon` | `models/universe/arrivals/falcon-sm.glb` | 5604 | 2.6% | 17.4 m | 5.4 µs | 8 (3) | its parts row |
| `destroyer` | `models/imperial/star-destroyer.glb` | 6478 | 2.6% | 154.9 m | 5.1 µs | 18 (2) | its parts row |
| `lightcruiser` | `models/galaxy/lightcruiser.glb` | 3960 | 2.6% | 136.2 m | 4.3 µs | 9 (5) | its parts row |
| `acclamator` | `models/galaxy/acclamator.glb` | 1479 | 2.6% | 252.5 m | 2.7 µs | 10 (4) | its parts row |
| `interdictor` | `models/galaxy/interdictor.glb` | 2332 | 2.5% | 98.3 m | 2.1 µs | 9 (5) | its parts row |
| `tiedefender` | `models/imperial/tie-defender.glb` | 15018 | 2.5% | 8.2 m | 14.1 µs | 8 (0) | its parts row |
| `venator` | `models/galaxy/venator.glb` | 3764 | 2.5% | 261.3 m | 5.6 µs | 13 (1) | its parts row |
| `awing` | `models/galaxy/hero/awing.glb` | 6780 | 2.5% | 2.4 m | 2.6 µs | 4 (0) | its parts row |
| `interceptor` | `models/imperial/tie-interceptor.glb` | 10717 | 2.4% | 8.0 m | 8.8 µs | 6 (0) | its parts row |
| `corvette` | `models/galaxy/corvette.glb` | 3752 | 2.3% | 45.5 m | 3.8 µs | 15 (1) | its parts row |
| `rv` | `models/universe/rv-wings.glb` | 3022 | 2.3% | 3.6 m | 6.7 µs | 2 (0) | its parts row |
| `munificent` | `models/galaxy/munificent.glb` | 5687 | 2.1% | 127.4 m | 2.9 µs | 6 (1) | its parts row |
| `gozanti` | `models/galaxy/gozanti.glb` | 5099 | 2.1% | 10.2 m | 6.7 µs | 7 (1) | its parts row |
| `lucrehulk` | `models/galaxy/lucrehulk.glb` | 5739 | 2.1% | 1097.6 m | 3.7 µs | 10 (0) | its parts row |
| `tieadvanced` | `models/imperial/tie-advanced.glb` | 5582 | 2.1% | 8.0 m | 6.9 µs | 4 (0) | its parts row |
| `xwing` | `models/galaxy/hero/xwing.glb` | 14803 | 1.9% | 6.4 m | 6.0 µs | 9 (1) | its parts row |
| `hammerhead` | `models/galaxy/hammerhead.glb` | 3902 | 1.9% | 84.5 m | 2.2 µs | 10 (4) | its parts row |
| `tiebomber` | `models/imperial/tie-bomber.glb` | 10073 | 1.5% | 3.3 m | 10.6 µs | 3 (0) | its parts row |
| `deathstar` | `models/universe/death-star.glb` | 688 | 0.9% | 0.134 of its length (no row) | 1.9 µs | none: a parts row is owed | the galaxy's model table |
| `ywing` | `models/galaxy/ywing.glb` | 6913 | 0.0% | 0.0 m | 3.6 µs | 4 (0) | its parts row |
| `nebulon` | `models/galaxy/nebulon.glb` | 3942 | 0.0% | 0.0 m | 2.6 µs | 7 (5) | its parts row |
| `slave1` | `models/galaxy/surface/slave1.glb` | — | not measured: ENOENT: no such file or directory, open 'public/models/galaxy/surface/slave1.glb' | | | | the galaxy's model table |
| `scimitar` | `models/galaxy/surface/scimitar.glb` | — | not measured: ENOENT: no such file or directory, open 'public/models/galaxy/surface/scimitar.glb' | | | | the galaxy's model table |

**Read with it:**
- Every ship over 3% is one with no parts row, hit with a 900-triangle hull. Every ship with a parts row is inside 3%.
- The galaxy's own fights hit with their `.bin` hulls, not with these 900. The rows from the galaxy's model table say what the *map* would test them against if one flew there, or until their row is made.
- `moncal` measures 6.3% here at 900; its parts row (#3385, not yet on `main`) fits **97.2%** at 1,500.
- The capital guns are counted in #3327 and are not counted again here.

## 3. Each gun, engine, bridge and shield dome

- **Has a region.** Every ship with a parts row has a region for each of its guns, engines, bridges, shields and turrets: the `own regions` column.
- **Placed by hand.** The bracketed count, mostly a capital ship's shields, sensors and batteries (the Providence 5 of 7, the Interdictor 5 of 9, the Nebulon-B 5 of 7). Those regions are not read off the model; how far each sits from the part as drawn is not measured here, because the model names no node for them.
- **No row at all.** The 35 ships without a parts row have no part regions: a hit on them is the hull or the sphere, never a part.

## 4. What the tests cost a frame

A bolt against a hull costs 1.3 to 14.1 µs on this machine (the `a bolt` column; the TIE Defender's 15,018 triangles are the dearest). A swept sphere is under 0.1 µs and runs first, so a bolt meets a hull only when it is already near.

With a full pack (six hunters and a capital ship in the fight) and about 40 bolts in flight, under one bolt in ten is inside a hunter's sphere on a frame. That is about 4 hull tests: 0.06 ms at the worst row's cost, and 0.02 ms at a typical one. This is an estimate from the per-bolt cost, not a frame timed in a browser; the RTX 5090 run is the manager's.

## 5. What could not be measured, and why

- `slave1` and `scimitar`: the galaxy's model table names `public/models/galaxy/surface/slave1.glb` and `scimitar.glb`, and neither file is in the repository at that path (`ENOENT`).
- The ships built in code are not read in node, because they need the scene's builders: the hunters of `fleetStarwars.js`, `fleetRickmorty.js`, `fleetRickmortyFoes.js` and `fleetBreakingbad.js`, and the traffic's `trafficModels.js`. Their hulls are made from the built model at run time (`hitHulls.js`). A browser run of the same rays is what measures them.
- The galaxy's `.bin` hulls are a different hull from these and are not cast against here.
