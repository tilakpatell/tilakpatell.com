# The capital ships’ guns, counted (2026-12-17)

What every capital ship fires in the site’s own rules, against what is drawn there, on `main` at the day’s head. Read from the code and the files alone, nothing rendered. Made by `node scripts/capital-armament.mjs --write docs/superpowers/evidence/capital-ship/2026-12-17-the-guns-counted.md`; the table’s facts and the allowance of undrawn guns are held by `scripts/capital/armament.test.mjs`.

The owner, 17 December (#3001, 7798238728): “make sure that the turrents on destroyers and cruisers are all made and properly there”. What a hull should carry is what the site’s rules give her to fight with, not a count from a film or a game.

## Three fights, three sets of rules

- **The tour** (`src/runtime/imperial/capital/`): the Star Destroyer from her stations. `destroyerGuns.js` gives her 8 heavy guns at her own turret stacks, and 2 ion and 4 point-defence guns where `lib/capital/batteries.js`’s `layoutFor` guesses them from her length.
- **A foe** (`damageRules.js`): each ship she fights, there and on the map’s roam, fires heavy bolts from its own guns in turn (`galaxy/capitalHardpoints.js`’s `gunsOf`: the model’s own, or the kit’s places), or from its middle when it has none.
- **The map’s battles** (`universe/battleCapitals.js`): each point of `universe/wars.js`’s `TURRETS` fires turbolasers at ships and flak at fighters. No gun is drawn at any of them; a turret knocked out is a burst at its point.

## What it says

1. **The map’s battles draw no gun at all.** 123 turrets on 20 kinds (the Executor 16, the Destroyer 12, the Venator 9, the Mon Calamari cruiser 8) fire from bare points. This is the largest gap by far, and it is on every capital ship.
2. **The Destroyer’s ion and point-defence guns** (6) fire from a point stood on the plating by a ray: no house, no barrel.
3. **A Destroyer met as a foe** fires from her middle: `gunsOf('destroyer')` is null, though her own eight houses exist for the tour.
4. **Every foe gun is fired as a heavy gun.** The kit’s point-defence (50 of them) and ion guns (6) are drawn as what they are and fire heavy bolts at the Destroyer.
5. **No foe gun fires from a muzzle.** The kit names `Muzzle_n` in each file (2 or 4); the bolt leaves `gunAt`, the mount’s foot. The Venator’s and Lucrehulk’s own turrets have no barrels to lift.
6. **The Destroyer’s houses are not darkened when knocked out**; the foes’ are. Her mouths are a 4 × 2 grid laid on the barrels’ box (`destroyerTurrets.js`’s `mountTurrets`); the file names no `Muzzle_n` and no `Turret`.
7. **Files.** The kit (four guns, four cuts, 24k triangles at base and 120k at Ultra, 2K to 4K maps) is in metres, 10 m wide, as `docs/health/SCALE.md` asks. The Destroyer’s house (24k triangles, 4K maps) is in its own units, 37,689 across, fitted to 26 m in code. Eleven ship-specific gun files under `public/models/gen3d/` (`gun-venator-*`, `gun-mc80-*`, `gun-nebulon-*`, `gun-arquitens-*`, `gun-cr90-*`, `gun-gozanti-*`) are loaded by nothing, name no part and are about 62,000 units across: not in metres, not split into a base, a turret and barrels, and never judged.
8. **Nothing here has been seen on a graphics card.** Every drawn gun’s “seen on a card” is no.
9. **Seven ships no capital fight arms as a foe** (the Rick and Morty and Breaking Bad hulls, built in code): they fight only in the map’s battles. `fedcruiser` is armed by no fight.

What draws today, in software GL at Low (`node scripts/capital-refs.mjs --quality low --size 1024x1024`, the close pass down each port flank, 1,024 px a kind): [the contact sheet](2026-12-17-the-guns-counted-software-gl.jpg). The kit stands on the plating of each of its ten ships; the Venator’s and Lucrehulk’s own turrets are their models’. Software GL shows what draws, not how it looks: nothing here is judged as a picture.

To check in piece 2: every kit file’s barrels and `Muzzle_n` lie along −z, while `capitalFoes.js`’s `KIT.rest` says +z, so a kit gun may lay itself half a turn from its target; and the heavy twin’s two muzzles stand 0.66 and 0.85 of the file’s units forward, the shorter left barrel the record names.

<!-- table -->
## The count, ship by ship

Fights: `tour`, the Star Destroyer from her stations; `foe`, the ships she fights there and on the map’s roam; `map`, the universe map’s battles; `none`, no fight arms her. “Kit” rows are the guns stood on the ship, each fired by the rules as a heavy gun whatever it was designed as.

| ship | m | fight | battery | rules fire | drawn | file | drawn at (m) | turns | lifts | from its muzzle | dark when out | seen on a card |
| --- | --: | --- | --- | --: | --: | --- | --: | --- | --- | --- | --- | --- |
| corvette | 150 | foe | heavy | 3 | 3 | — | — | yes | yes | no | yes | no |
| corvette | 150 | foe | kit:heavy-twin | 0 | 1 | `gen3d/gun-kit-heavy-twin.glb` | 4 | yes | yes | no | yes | no |
| corvette | 150 | foe | kit:point-defence | 0 | 2 | `gen3d/gun-kit-point-defence.glb` | 2.5 | yes | yes | no | yes | no |
| corvette | 150 | map | turret | 4 | 0 | — | — | — | — | — | — | — |
| gozanti | 63.8 | foe | heavy | 2 | 2 | — | — | no | no | no | no | no |
| gozanti | 63.8 | foe | kit:point-defence | 0 | 2 | `gen3d/gun-kit-point-defence.glb` | 2 | yes | yes | no | yes | no |
| gozanti | 63.8 | map | turret | 4 | 0 | — | — | — | — | — | — | — |
| nebulon | 300 | foe | heavy | 6 | 6 | — | — | yes | yes | no | yes | no |
| nebulon | 300 | foe | kit:heavy-twin | 0 | 2 | `gen3d/gun-kit-heavy-twin.glb` | 6 | yes | yes | no | yes | no |
| nebulon | 300 | foe | kit:point-defence | 0 | 4 | `gen3d/gun-kit-point-defence.glb` | 3 | yes | yes | no | yes | no |
| nebulon | 300 | map | turret | 4 | 0 | — | — | — | — | — | — | — |
| lightcruiser | 325 | foe | heavy | 6 | 6 | — | — | yes | yes | no | yes | no |
| lightcruiser | 325 | foe | kit:heavy-twin | 0 | 2 | `gen3d/gun-kit-heavy-twin.glb` | 7 | yes | yes | no | yes | no |
| lightcruiser | 325 | foe | kit:point-defence | 0 | 4 | `gen3d/gun-kit-point-defence.glb` | 3 | yes | yes | no | yes | no |
| lightcruiser | 325 | map | turret | 4 | 0 | — | — | — | — | — | — | — |
| moncal | 1200 | foe | heavy | 16 | 16 | — | — | yes | yes | no | yes | no |
| moncal | 1200 | foe | kit:heavy-twin | 0 | 6 | `gen3d/gun-kit-heavy-twin.glb` | 20 | yes | yes | no | yes | no |
| moncal | 1200 | foe | kit:point-defence | 0 | 8 | `gen3d/gun-kit-point-defence.glb` | 5 | yes | yes | no | yes | no |
| moncal | 1200 | foe | kit:ion-cannon | 0 | 2 | `gen3d/gun-kit-ion-cannon.glb` | 14 | yes | yes | no | yes | no |
| moncal | 1200 | map | turret | 8 | 0 | — | — | — | — | — | — | — |
| destroyer | 1600 | tour | heavy | 8 | 8 | `imperial/turrets/turbolaser.glb` | 26 | yes | yes | yes | no | no |
| destroyer | 1600 | tour | ion | 2 | 0 | — | — | — | — | — | — | — |
| destroyer | 1600 | tour | defence | 4 | 0 | — | — | — | — | — | — | — |
| destroyer | 1600 | foe | heavy | 1 | 0 | none: fires from her middle | — | — | — | — | — | — |
| destroyer | 1600 | map | turret | 12 | 0 | — | — | — | — | — | — | — |
| hammerhead | 315 | foe | heavy | 6 | 6 | — | — | yes | yes | no | yes | no |
| hammerhead | 315 | foe | kit:heavy-twin | 0 | 2 | `gen3d/gun-kit-heavy-twin.glb` | 7 | yes | yes | no | yes | no |
| hammerhead | 315 | foe | kit:point-defence | 0 | 4 | `gen3d/gun-kit-point-defence.glb` | 3 | yes | yes | no | yes | no |
| hammerhead | 315 | map | turret | 4 | 0 | — | — | — | — | — | — | — |
| interdictor | 600 | foe | heavy | 10 | 10 | — | — | yes | yes | no | yes | no |
| interdictor | 600 | foe | kit:heavy-twin | 0 | 4 | `gen3d/gun-kit-heavy-twin.glb` | 11 | yes | yes | no | yes | no |
| interdictor | 600 | foe | kit:point-defence | 0 | 6 | `gen3d/gun-kit-point-defence.glb` | 3.5 | yes | yes | no | yes | no |
| interdictor | 600 | map | turret | 6 | 0 | — | — | — | — | — | — | — |
| acclamator | 752 | foe | heavy | 10 | 10 | — | — | yes | yes | no | yes | no |
| acclamator | 752 | foe | kit:heavy-twin | 0 | 4 | `gen3d/gun-kit-heavy-twin.glb` | 14 | yes | yes | no | yes | no |
| acclamator | 752 | foe | kit:point-defence | 0 | 6 | `gen3d/gun-kit-point-defence.glb` | 4 | yes | yes | no | yes | no |
| acclamator | 752 | map | turret | 4 | 0 | — | — | — | — | — | — | — |
| munificent | 825 | foe | heavy | 12 | 12 | — | — | yes | yes | no | yes | no |
| munificent | 825 | foe | kit:heavy-twin-sep | 0 | 4 | `gen3d/gun-kit-heavy-twin-sep.glb` | 15 | yes | yes | no | yes | no |
| munificent | 825 | foe | kit:point-defence | 0 | 6 | `gen3d/gun-kit-point-defence.glb` | 4 | yes | yes | no | yes | no |
| munificent | 825 | foe | kit:ion-cannon | 0 | 2 | `gen3d/gun-kit-ion-cannon.glb` | 11 | yes | yes | no | yes | no |
| munificent | 825 | map | turret | 4 | 0 | — | — | — | — | — | — | — |
| providence | 1088 | foe | heavy | 16 | 16 | — | — | yes | yes | no | yes | no |
| providence | 1088 | foe | kit:heavy-twin-sep | 0 | 6 | `gen3d/gun-kit-heavy-twin-sep.glb` | 18 | yes | yes | no | yes | no |
| providence | 1088 | foe | kit:point-defence | 0 | 8 | `gen3d/gun-kit-point-defence.glb` | 5 | yes | yes | no | yes | no |
| providence | 1088 | foe | kit:ion-cannon | 0 | 2 | `gen3d/gun-kit-ion-cannon.glb` | 12.9 | yes | yes | no | yes | no |
| providence | 1088 | map | turret | 6 | 0 | — | — | — | — | — | — | — |
| venator | 1137 | foe | heavy | 8 | 8 | `galaxy/venator.glb` | — | yes | no | no | yes | no |
| venator | 1137 | map | turret | 9 | 0 | — | — | — | — | — | — | — |
| lucrehulk | 3170 | foe | heavy | 18 | 18 | `galaxy/lucrehulk.glb` | — | yes | no | no | yes | no |
| lucrehulk | 3170 | map | turret | 6 | 0 | — | — | — | — | — | — | — |
| federation | 300 | map | turret | 4 | 0 | — | — | — | — | — | — | — |
| fedcruiser | 600 | none | none | 0 | 0 | — | — | — | — | — | — | — |
| fedbattleship | 1400 | map | turret | 5 | 0 | — | — | — | — | — | — | — |
| councildread | 1200 | map | turret | 6 | 0 | — | — | — | — | — | — | — |
| madrigal | 400 | map | turret | 4 | 0 | — | — | — | — | — | — | — |
| superlab | 1000 | map | turret | 7 | 0 | — | — | — | — | — | — | — |
| hacienda | 1100 | map | turret | 6 | 0 | — | — | — | — | — | — | — |
| executor | no row | map | turret | 16 | 0 | — | — | — | — | — | — | — |

## The gun files

Every gun model under `public/models/`: its triangles (its base cut, and its Ultra cut), its maps, its own bounds in the file’s units (x × y × z), the parts it names and who loads it.

| file | cuts | triangles | Ultra triangles | maps | Ultra maps | bounds | parts | Muzzle_n | loaded by |
| --- | --- | --: | --: | --- | --- | --- | --- | --: | --- |
| `gen3d/gun-arquitens-dual-turbolaser.glb` | base, .lo, .hq, .ultra | 23998 | 119994 | 2048×2048, 1024×1024 | 4096×4096, 2048×2048 | 61944.5 × 25674.3 × 37933.9 | none named | 0 | **nothing** |
| `gen3d/gun-arquitens-quad-laser.glb` | base, .lo, .hq, .ultra | 24000 | 119998 | 2048×2048, 1024×1024 | 4096×4096, 2048×2048 | 49289.7 × 62235.6 × 50938.4 | none named | 0 | **nothing** |
| `gen3d/gun-cr90-dual-turbolaser.glb` | base, .lo, .hq, .ultra | 24000 | 119998 | 2048×2048, 1024×1024 | 4096×4096, 2048×2048 | 35306.2 × 38187.9 × 62284.8 | none named | 0 | **nothing** |
| `gen3d/gun-cr90-single-laser.glb` | base, .lo, .hq, .ultra | 24000 | 120000 | 2048×2048, 1024×1024 | 4096×4096, 2048×2048 | 17376.4 × 27280.8 × 62315 | none named | 0 | **nothing** |
| `gen3d/gun-gozanti-laser-turret.glb` | base, .lo, .hq, .ultra | 23999 | 119999 | 2048×2048, 1024×1024 | 4096×4096, 2048×2048 | 48974.5 × 57110.6 × 62288.8 | none named | 0 | **nothing** |
| `gen3d/gun-kit-heavy-twin.glb` | base, .lo, .hq, .ultra | 24000 | 119990 | 2048×2048, 1024×1024 | 4096×4096, 2048×2048 | 10 × 5.1 × 18.2 | Base, Turret, Barrels | 2 | `src/components/galaxy/capitalFoes.js` |
| `gen3d/gun-kit-heavy-twin-sep.glb` | base, .lo, .hq, .ultra | 24000 | 120000 | 2048×2048, 1024×1024 | 4096×4096, 2048×2048 | 10 × 5.6 × 20.5 | Base, Turret, Barrels | 2 | `src/components/galaxy/capitalFoes.js` |
| `gen3d/gun-kit-ion-cannon.glb` | base, .lo, .hq, .ultra | 24000 | 119994 | 2048×2048, 1024×1024 | 4096×4096, 2048×2048 | 10 × 11.5 × 20.6 | Base, Turret, Barrels | 2 | `src/components/galaxy/capitalFoes.js` |
| `gen3d/gun-kit-point-defence.glb` | base, .lo, .hq, .ultra | 24000 | 120000 | 2048×2048, 1024×1024 | 4096×4096, 2048×2048 | 10 × 10.6 × 17.7 | Base, Turret, Barrels | 4 | `src/components/galaxy/capitalFoes.js` |
| `gen3d/gun-mc80-ion-cannon-blister.glb` | base, .lo, .hq, .ultra | 23998 | 120000 | 2048×2048, 1024×1024 | 4096×4096, 2048×2048 | 62304.7 × 23724.3 × 51489.3 | none named | 0 | **nothing** |
| `gen3d/gun-mc80-turbolaser-blister.glb` | base, .lo, .hq, .ultra | 24000 | 120000 | 2048×2048, 1024×1024 | 4096×4096, 2048×2048 | 62260.1 × 29149.2 × 42421.3 | none named | 0 | **nothing** |
| `gen3d/gun-nebulon-turbolaser.glb` | base, .lo, .hq, .ultra | 23998 | 119994 | 2048×2048, 1024×1024 | 4096×4096, 2048×2048 | 62204.1 × 30193.7 × 28637 | none named | 0 | **nothing** |
| `gen3d/gun-venator-heavy-turbolaser.glb` | base, .lo, .hq, .ultra | 23990 | 119996 | 2048×2048, 1024×1024 | 4096×4096, 2048×2048 | 62337.2 × 38159.1 × 32489.8 | none named | 0 | **nothing** |
| `gen3d/gun-venator-medium-turbolaser.glb` | base, .lo, .hq, .ultra | 24000 | 119998 | 2048×2048, 1024×1024 | 4096×4096, 2048×2048 | 62346.5 × 19295.5 × 35006.3 | none named | 0 | **nothing** |
| `gen3d/gun-venator-point-defence.glb` | base, .lo, .hq, .ultra | 24000 | 119998 | 2048×2048, 1024×1024 | 4096×4096, 2048×2048 | 44583.7 × 54761 × 62297.4 | none named | 0 | **nothing** |
| `imperial/turrets/turbolaser.glb` | base | 23992 | 23992 | 4096×4096, 2048×2048 | 4096×4096, 2048×2048 | 37688.8 × 23787.9 × 49242.3 | House, Barrels | 0 | `src/lib/three/destroyerTurrets.js` |
| `imperial/turrets/turbolaser.lo.glb` | base | 6170 | 6170 | 1024×1024, 512×512 | 1024×1024, 512×512 | 37686.6 × 23775.1 × 49216 | House, Barrels | 0 | `src/lib/three/destroyerTurrets.js` |

## The gaps, worst first

| # | where | what | how many |
| --: | --- | --- | --: |
| 1 | `map:executor:turret` | fires from no drawn gun | 16 |
| 2 | `map:destroyer:turret` | fires from no drawn gun | 12 |
| 3 | `map:lucrehulk:turret` | fires from no drawn gun | 6 |
| 4 | `map:venator:turret` | fires from no drawn gun | 9 |
| 5 | `map:moncal:turret` | fires from no drawn gun | 8 |
| 6 | `map:councildread:turret` | fires from no drawn gun | 6 |
| 7 | `map:fedbattleship:turret` | fires from no drawn gun | 5 |
| 8 | `map:superlab:turret` | fires from no drawn gun | 7 |
| 9 | `map:hacienda:turret` | fires from no drawn gun | 6 |
| 10 | `map:providence:turret` | fires from no drawn gun | 6 |
| 11 | `tour:destroyer:defence` | fires from no drawn gun | 4 |
| 12 | `map:interdictor:turret` | fires from no drawn gun | 6 |
| 13 | `map:munificent:turret` | fires from no drawn gun | 4 |
| 14 | `tour:destroyer:ion` | fires from no drawn gun | 2 |
| 15 | `map:acclamator:turret` | fires from no drawn gun | 4 |
| 16 | `foe:destroyer:heavy` | fires from no drawn gun | 1 |
| 17 | `map:madrigal:turret` | fires from no drawn gun | 4 |
| 18 | `map:lightcruiser:turret` | fires from no drawn gun | 4 |
| 19 | `map:hammerhead:turret` | fires from no drawn gun | 4 |
| 20 | `map:federation:turret` | fires from no drawn gun | 4 |
| 21 | `map:nebulon:turret` | fires from no drawn gun | 4 |
| 22 | `map:corvette:turret` | fires from no drawn gun | 4 |
| 23 | `map:gozanti:turret` | fires from no drawn gun | 4 |
| 24 | `foe:moncal:kit:point-defence` | a gun of another kind, fired as a heavy gun | 8 |
| 25 | `foe:providence:kit:point-defence` | a gun of another kind, fired as a heavy gun | 8 |
| 26 | `foe:munificent:kit:point-defence` | a gun of another kind, fired as a heavy gun | 6 |
| 27 | `foe:acclamator:kit:point-defence` | a gun of another kind, fired as a heavy gun | 6 |
| 28 | `foe:interdictor:kit:point-defence` | a gun of another kind, fired as a heavy gun | 6 |
| 29 | `foe:moncal:kit:ion-cannon` | a gun of another kind, fired as a heavy gun | 2 |
| 30 | `foe:providence:kit:ion-cannon` | a gun of another kind, fired as a heavy gun | 2 |
| 31 | `foe:munificent:kit:ion-cannon` | a gun of another kind, fired as a heavy gun | 2 |
| 32 | `foe:lightcruiser:kit:point-defence` | a gun of another kind, fired as a heavy gun | 4 |
| 33 | `foe:hammerhead:kit:point-defence` | a gun of another kind, fired as a heavy gun | 4 |
| 34 | `foe:nebulon:kit:point-defence` | a gun of another kind, fired as a heavy gun | 4 |
| 35 | `foe:corvette:kit:point-defence` | a gun of another kind, fired as a heavy gun | 2 |
| 36 | `foe:gozanti:kit:point-defence` | a gun of another kind, fired as a heavy gun | 2 |
| 37 | `foe:lucrehulk:heavy` | the bolt leaves the mount’s foot, not a muzzle | 18 |
| 38 | `foe:moncal:kit:point-defence` | the bolt leaves the mount’s foot, not a muzzle | 8 |
| 39 | `foe:venator:heavy` | the bolt leaves the mount’s foot, not a muzzle | 8 |
| 40 | `foe:providence:kit:point-defence` | the bolt leaves the mount’s foot, not a muzzle | 8 |
| 41 | `foe:moncal:kit:heavy-twin` | the bolt leaves the mount’s foot, not a muzzle | 6 |
| 42 | `foe:providence:kit:heavy-twin-sep` | the bolt leaves the mount’s foot, not a muzzle | 6 |
| 43 | `foe:munificent:kit:point-defence` | the bolt leaves the mount’s foot, not a muzzle | 6 |
| 44 | `foe:acclamator:kit:point-defence` | the bolt leaves the mount’s foot, not a muzzle | 6 |
| 45 | `foe:interdictor:kit:point-defence` | the bolt leaves the mount’s foot, not a muzzle | 6 |
| 46 | `foe:munificent:kit:heavy-twin-sep` | the bolt leaves the mount’s foot, not a muzzle | 4 |
| 47 | `foe:acclamator:kit:heavy-twin` | the bolt leaves the mount’s foot, not a muzzle | 4 |
| 48 | `foe:interdictor:kit:heavy-twin` | the bolt leaves the mount’s foot, not a muzzle | 4 |
| 49 | `foe:moncal:kit:ion-cannon` | the bolt leaves the mount’s foot, not a muzzle | 2 |
| 50 | `foe:providence:kit:ion-cannon` | the bolt leaves the mount’s foot, not a muzzle | 2 |
| 51 | `foe:munificent:kit:ion-cannon` | the bolt leaves the mount’s foot, not a muzzle | 2 |
| 52 | `foe:lightcruiser:kit:point-defence` | the bolt leaves the mount’s foot, not a muzzle | 4 |
| 53 | `foe:hammerhead:kit:point-defence` | the bolt leaves the mount’s foot, not a muzzle | 4 |
| 54 | `foe:nebulon:kit:point-defence` | the bolt leaves the mount’s foot, not a muzzle | 4 |
| 55 | `foe:lightcruiser:kit:heavy-twin` | the bolt leaves the mount’s foot, not a muzzle | 2 |
| 56 | `foe:hammerhead:kit:heavy-twin` | the bolt leaves the mount’s foot, not a muzzle | 2 |
| 57 | `foe:nebulon:kit:heavy-twin` | the bolt leaves the mount’s foot, not a muzzle | 2 |
| 58 | `foe:corvette:kit:point-defence` | the bolt leaves the mount’s foot, not a muzzle | 2 |
| 59 | `foe:corvette:kit:heavy-twin` | the bolt leaves the mount’s foot, not a muzzle | 1 |
| 60 | `foe:gozanti:kit:point-defence` | the bolt leaves the mount’s foot, not a muzzle | 2 |
| 61 | `foe:lucrehulk:heavy` | barrels do not lift | 18 |
| 62 | `tour:destroyer:heavy` | still drawn whole when knocked out | 8 |
| 63 | `foe:venator:heavy` | barrels do not lift | 8 |
| 64 | `foe:lucrehulk:heavy` | not yet seen on a graphics card | 18 |
| 65 | `tour:destroyer:heavy` | not yet seen on a graphics card | 8 |
| 66 | `foe:moncal:kit:point-defence` | not yet seen on a graphics card | 8 |
| 67 | `foe:venator:heavy` | not yet seen on a graphics card | 8 |
| 68 | `foe:providence:kit:point-defence` | not yet seen on a graphics card | 8 |
| 69 | `foe:moncal:kit:heavy-twin` | not yet seen on a graphics card | 6 |
| 70 | `foe:providence:kit:heavy-twin-sep` | not yet seen on a graphics card | 6 |
| 71 | `foe:munificent:kit:point-defence` | not yet seen on a graphics card | 6 |
| 72 | `foe:acclamator:kit:point-defence` | not yet seen on a graphics card | 6 |
| 73 | `foe:interdictor:kit:point-defence` | not yet seen on a graphics card | 6 |
| 74 | `foe:munificent:kit:heavy-twin-sep` | not yet seen on a graphics card | 4 |
| 75 | `foe:acclamator:kit:heavy-twin` | not yet seen on a graphics card | 4 |
| 76 | `foe:interdictor:kit:heavy-twin` | not yet seen on a graphics card | 4 |
| 77 | `foe:moncal:kit:ion-cannon` | not yet seen on a graphics card | 2 |
| 78 | `foe:providence:kit:ion-cannon` | not yet seen on a graphics card | 2 |
| 79 | `foe:munificent:kit:ion-cannon` | not yet seen on a graphics card | 2 |
| 80 | `foe:lightcruiser:kit:point-defence` | not yet seen on a graphics card | 4 |
| 81 | `foe:hammerhead:kit:point-defence` | not yet seen on a graphics card | 4 |
| 82 | `foe:nebulon:kit:point-defence` | not yet seen on a graphics card | 4 |
| 83 | `foe:lightcruiser:kit:heavy-twin` | not yet seen on a graphics card | 2 |
| 84 | `foe:hammerhead:kit:heavy-twin` | not yet seen on a graphics card | 2 |
| 85 | `foe:nebulon:kit:heavy-twin` | not yet seen on a graphics card | 2 |
| 86 | `foe:corvette:kit:point-defence` | not yet seen on a graphics card | 2 |
| 87 | `foe:corvette:kit:heavy-twin` | not yet seen on a graphics card | 1 |
| 88 | `foe:gozanti:kit:point-defence` | not yet seen on a graphics card | 2 |
<!-- /table -->
